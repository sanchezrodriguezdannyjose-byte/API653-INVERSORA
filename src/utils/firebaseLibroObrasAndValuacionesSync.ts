import {
  Timestamp,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  OperationType,
  db,
  handleFirestoreError,
  isTransientFirestoreOfflineError,
} from '../firebase';
import {
  PROCURA_WORKSPACE_ID,
  ProcuraActorIdentity,
  toFirestoreDocId,
} from './firebaseProcuraSync';
import {
  canonicalJson,
  clampNonNeg,
  clampStr,
  stripUndefinedDeep,
} from './firebaseSgmGlobalSync';
import {
  LibroObrasCustomWatermarkSlot,
  LibroObrasPartidaEntry,
  LibroObrasRecord,
  LibroObrasWatermarksConfig,
  WatermarkRotationDeg,
  createDefaultWatermarksConfig,
} from './libroObrasData';
import {
  ValuationPeriod,
  ValuationSignatureSlot,
  ValuationStore,
  createDefaultValuationSignatures,
  createNewValuationPeriod,
} from '../data/t2301EettValuacionesData';

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

function stripAuditFields<T extends Record<string, unknown>>(docData: T): T {
  const copy = { ...docData };
  delete copy.workspaceId;
  delete copy.createdAt;
  delete copy.updatedAt;
  delete copy.updatedByUid;
  delete copy.updatedByName;
  return copy;
}

function clampOpacity(val: unknown, fallback = 0.25): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(1, n));
}

function normalizeRotation(val: unknown): WatermarkRotationDeg {
  if (val === 0 || val === 90 || val === 180 || val === 270) return val;
  return 90;
}

function sanitizeImageDataUrl(raw: unknown, maxChars: number): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed.startsWith('data:image/')) return '';
  return trimmed.length <= maxChars ? trimmed : '';
}

/**
 * Downscales an inline image Data URL if it exceeds `maxChars` so Firestore
 * document payloads always stay safely under the 1 MiB document limit.
 */
export async function compactDataUrlForCloud(
  dataUrl: string | null | undefined,
  maxChars: number,
  initialMaxDim = 640
): Promise<string> {
  if (!dataUrl || typeof dataUrl !== 'string') return '';
  const trimmed = dataUrl.trim();
  if (!trimmed.startsWith('data:image/')) return '';
  if (trimmed.length <= maxChars) return trimmed;
  if (typeof document === 'undefined') return '';

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const natW = img.naturalWidth || 400;
        const natH = img.naturalHeight || 400;
        const steps = [initialMaxDim, 480, 360, 260, 180];
        for (const maxDim of steps) {
          const scale = Math.min(1, maxDim / Math.max(natW, natH));
          const w = Math.max(1, Math.round(natW * scale));
          const h = Math.max(1, Math.round(natH * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) continue;
          ctx.clearRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          const png = canvas.toDataURL('image/png');
          if (png.length <= maxChars) {
            resolve(png);
            return;
          }
          // Fallback to white-backed JPEG only if PNG is still too large
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          for (const q of [0.8, 0.65, 0.5]) {
            const jpg = canvas.toDataURL('image/jpeg', q);
            if (jpg.length <= maxChars) {
              resolve(jpg);
              return;
            }
          }
        }
        resolve('');
      } catch {
        resolve('');
      }
    };
    img.onerror = () => resolve('');
    img.src = trimmed;
  });
}

// -----------------------------------------------------------------------------
// 1. sgm_libro_obras_pages/{pageId}
// -----------------------------------------------------------------------------

export async function prepareLibroObrasRecordsForCloud(
  records: LibroObrasRecord[]
): Promise<LibroObrasRecord[]> {
  const out: LibroObrasRecord[] = [];
  for (const rec of records.slice(0, 500)) {
    const [contratistaFirma, inspectorFirma, residenteFirma] = await Promise.all([
      compactDataUrlForCloud(rec.contratistaFirmaDataUrl, 165_000, 480),
      compactDataUrlForCloud(rec.inspectorFirmaDataUrl, 165_000, 480),
      compactDataUrlForCloud(rec.residenteFirmaDataUrl, 165_000, 480),
    ]);
    out.push({
      ...rec,
      contratistaFirmaDataUrl: contratistaFirma || null,
      inspectorFirmaDataUrl: inspectorFirma || null,
      residenteFirmaDataUrl: residenteFirma || null,
    });
  }
  return out;
}

export async function deleteSgmLibroObrasPage(pageId: string): Promise<void> {
  const docId = toFirestoreDocId(pageId, 'libro');
  const ref = doc(db, 'sgm_libro_obras_pages', docId);
  try {
    await deleteDoc(ref);
  } catch (error) {
    if (isTransientFirestoreOfflineError(error)) return;
    handleFirestoreError(error, OperationType.DELETE, `sgm_libro_obras_pages/${docId}`);
  }
}

export function mergeLibroObrasRecords(
  remote: LibroObrasRecord[],
  local: LibroObrasRecord[],
  previousRemoteIds: Set<string>
): {
  merged: LibroObrasRecord[];
  hasPendingLocalPush: boolean;
} {
  const remoteById = new Map<string, LibroObrasRecord>();
  remote.forEach((item) => {
    if (item?.id) remoteById.set(item.id, item);
  });

  const mergedById = new Map<string, LibroObrasRecord>(remoteById);
  let hasPendingLocalPush = false;

  for (const loc of local) {
    if (!loc?.id) continue;
    const rem = remoteById.get(loc.id);
    if (!rem) {
      // If it existed in cloud before and is now gone, another device explicitly deleted it
      if (previousRemoteIds.has(loc.id)) continue;
      // Otherwise it is a local page not yet uploaded to cloud — preserve and upload it
      mergedById.set(loc.id, loc);
      hasPendingLocalPush = true;
      continue;
    }
    const locTs = loc.updatedAt || '';
    const remTs = rem.updatedAt || '';
    if (locTs > remTs) {
      mergedById.set(loc.id, loc);
      hasPendingLocalPush = true;
    }
  }

  const merged = Array.from(mergedById.values()).sort((a, b) =>
    (b.updatedAt || '').localeCompare(a.updatedAt || '')
  );
  return { merged, hasPendingLocalPush };
}

export function sanitizeLibroObrasPagePayload(
  rec: LibroObrasRecord,
  actor: ProcuraActorIdentity
) {
  const id = toFirestoreDocId(rec.id, 'libro');
  const selectedPartidas = Array.isArray(rec.selectedPartidas)
    ? rec.selectedPartidas
        .slice(0, 120)
        .map((c) => clampStr(c, 64))
        .filter(Boolean)
    : [];

  const partidaEntries: Array<{
    codigo: string;
    descripcion: string;
    unidad: string;
    faseNumero?: number;
    faseDetalle?: string;
    culminada?: boolean;
    fechaCulminacion?: string;
  }> = Array.isArray(rec.partidaEntries)
    ? rec.partidaEntries.slice(0, 120).map((entry) => {
        const sanitized: {
          codigo: string;
          descripcion: string;
          unidad: string;
          faseNumero?: number;
          faseDetalle?: string;
          culminada?: boolean;
          fechaCulminacion?: string;
        } = {
          codigo: clampStr(entry?.codigo, 64),
          descripcion: clampStr(entry?.descripcion, 2000),
          unidad: clampStr(entry?.unidad ?? '', 32),
        };
        if (
          typeof entry?.faseNumero === 'number' &&
          Number.isFinite(entry.faseNumero) &&
          entry.faseNumero > 0
        ) {
          sanitized.faseNumero = Math.min(999, Math.max(1, Math.round(entry.faseNumero)));
        }
        if (typeof entry?.faseDetalle === 'string' && entry.faseDetalle.trim().length > 0) {
          sanitized.faseDetalle = clampStr(entry.faseDetalle, 500);
        }
        if (typeof entry?.culminada === 'boolean') {
          sanitized.culminada = entry.culminada;
        }
        if (
          typeof entry?.fechaCulminacion === 'string' &&
          entry.fechaCulminacion.trim().length > 0
        ) {
          sanitized.fechaCulminacion = clampStr(entry.fechaCulminacion.trim(), 20);
        }
        return sanitized;
      })
    : [];

  return {
    id,
    mutable: {
      folioNumero: clampStr(rec.folioNumero, 32),
      fechaObra: clampStr(rec.fechaObra, 20),
      fechaFirma: clampStr(rec.fechaFirma, 20),
      tanqueRef: clampStr(rec.tanqueRef || 'General', 64) || 'General',
      movimientoPersonal: clampStr(rec.movimientoPersonal, 4000),
      personalInspeccion: clampStr(rec.personalInspeccion, 4000),
      maquinariaEquipo: clampStr(rec.maquinariaEquipo, 4000),
      descripcionLabor: clampStr(rec.descripcionLabor, 16000),
      observaciones: clampStr(rec.observaciones, 6000),
      estadoTiempo: clampStr(rec.estadoTiempo, 80),
      horasTrabajadas: clampStr(rec.horasTrabajadas, 80),
      controlCalidad: clampStr(rec.controlCalidad, 2000),
      revisadoPor: clampStr(rec.revisadoPor, 2000),
      resumenPartida: clampStr(rec.resumenPartida, 6000),
      contratistaNombre: clampStr(rec.contratistaNombre, 200),
      contratistaCi: clampStr(rec.contratistaCi, 40),
      contratistaFirmaDataUrl: sanitizeImageDataUrl(rec.contratistaFirmaDataUrl, 180_000),
      inspectorNombre: clampStr(rec.inspectorNombre, 200),
      inspectorCiv: clampStr(rec.inspectorCiv, 40),
      inspectorFirmaDataUrl: sanitizeImageDataUrl(rec.inspectorFirmaDataUrl, 180_000),
      residenteNombre: clampStr(rec.residenteNombre, 200),
      residenteCiv: clampStr(rec.residenteCiv, 40),
      residenteFirmaDataUrl: sanitizeImageDataUrl(rec.residenteFirmaDataUrl, 180_000),
      mostrarMarcasDeAgua: Boolean(rec.mostrarMarcasDeAgua),
      opacidadMarcaAgua: clampOpacity(rec.opacidadMarcaAgua, 0.25),
      selectedPartidas,
      partidaEntries,
      updatedAtIso: clampStr(rec.updatedAt || new Date().toISOString(), 40),
      updatedByUid: actor.uid,
      updatedByName: clampStr(actor.name || 'Usuario SGM', 120) || 'Usuario SGM',
    },
  };
}

export function hydrateLibroObrasPageFromDoc(
  docId: string,
  raw: Record<string, unknown>
): LibroObrasRecord {
  const entriesRaw = Array.isArray(raw.partidaEntries) ? raw.partidaEntries : [];
  const partidaEntries: LibroObrasPartidaEntry[] = entriesRaw
    .filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === 'object')
    .map((entry) => {
      const hydrated: LibroObrasPartidaEntry = {
        codigo: clampStr(entry.codigo, 64),
        descripcion: clampStr(entry.descripcion, 2000),
        unidad: typeof entry.unidad === 'string' && entry.unidad ? clampStr(entry.unidad, 32) : undefined,
      };
      if (
        typeof entry.faseNumero === 'number' &&
        Number.isFinite(entry.faseNumero) &&
        entry.faseNumero > 0
      ) {
        hydrated.faseNumero = Math.min(999, Math.max(1, Math.round(entry.faseNumero)));
      }
      if (typeof entry.faseDetalle === 'string' && entry.faseDetalle.trim().length > 0) {
        hydrated.faseDetalle = clampStr(entry.faseDetalle, 500);
      }
      if (typeof entry.culminada === 'boolean') {
        hydrated.culminada = entry.culminada;
      }
      if (
        typeof entry.fechaCulminacion === 'string' &&
        entry.fechaCulminacion.trim().length > 0
      ) {
        hydrated.fechaCulminacion = clampStr(entry.fechaCulminacion.trim(), 20);
      }
      return hydrated;
    })
    .filter((e) => e.codigo.length > 0);

  const selectedPartidas = Array.isArray(raw.selectedPartidas)
    ? raw.selectedPartidas.filter((s): s is string => typeof s === 'string' && s.length > 0)
    : [];

  const updatedAtTs = raw.updatedAt as Timestamp | undefined;
  const fallbackIso =
    updatedAtTs && typeof updatedAtTs.toDate === 'function'
      ? updatedAtTs.toDate().toISOString()
      : new Date().toISOString();

  const contratistaFirma = sanitizeImageDataUrl(raw.contratistaFirmaDataUrl, 180_000);
  const inspectorFirma = sanitizeImageDataUrl(raw.inspectorFirmaDataUrl, 180_000);
  const residenteFirma = sanitizeImageDataUrl(raw.residenteFirmaDataUrl, 180_000);

  return {
    id: docId,
    folioNumero: clampStr(raw.folioNumero, 32),
    fechaObra: clampStr(raw.fechaObra, 20),
    fechaFirma: clampStr(raw.fechaFirma, 20),
    tanqueRef: clampStr(raw.tanqueRef || 'General', 64) || 'General',
    movimientoPersonal: clampStr(raw.movimientoPersonal, 4000),
    personalInspeccion: clampStr(raw.personalInspeccion, 4000),
    maquinariaEquipo: clampStr(raw.maquinariaEquipo, 4000),
    descripcionLabor: clampStr(raw.descripcionLabor, 16000),
    observaciones: clampStr(raw.observaciones, 6000),
    estadoTiempo: clampStr(raw.estadoTiempo, 80),
    horasTrabajadas: clampStr(raw.horasTrabajadas, 80),
    controlCalidad: clampStr(raw.controlCalidad, 2000),
    revisadoPor: clampStr(raw.revisadoPor, 2000),
    resumenPartida: clampStr(raw.resumenPartida, 6000),
    contratistaNombre: clampStr(raw.contratistaNombre, 200),
    contratistaCi: clampStr(raw.contratistaCi, 40),
    contratistaFirmaDataUrl: contratistaFirma || null,
    inspectorNombre: clampStr(raw.inspectorNombre, 200),
    inspectorCiv: clampStr(raw.inspectorCiv, 40),
    inspectorFirmaDataUrl: inspectorFirma || null,
    residenteNombre: clampStr(raw.residenteNombre, 200),
    residenteCiv: clampStr(raw.residenteCiv, 40),
    residenteFirmaDataUrl: residenteFirma || null,
    mostrarMarcasDeAgua: raw.mostrarMarcasDeAgua !== false,
    opacidadMarcaAgua: clampOpacity(raw.opacidadMarcaAgua, 0.25),
    selectedPartidas,
    partidaEntries,
    updatedAt: clampStr(raw.updatedAtIso || fallbackIso, 40),
  };
}

// -----------------------------------------------------------------------------
// 2. sgm_libro_obras_config/{configId} (docId: pd_guatire)
// -----------------------------------------------------------------------------

export interface SgmLibroObrasConfigPayload {
  config: LibroObrasWatermarksConfig;
  mostrarMarcasDeAgua: boolean;
  opacidadMarcaAgua: number;
  hasPermanentDefaults: boolean;
  permanentSavedAt: string;
  folioAnchor: number;
}

function sanitizeWatermarkSlot(
  slot: LibroObrasCustomWatermarkSlot,
  dataUrl: string
): Record<string, unknown> {
  return {
    dataUrl,
    rotationDeg: normalizeRotation(slot.rotationDeg),
    scale: Number.isFinite(slot.scale) ? Math.max(0.4, Math.min(1.8, slot.scale)) : 1,
    scaleX:
      typeof slot.scaleX === 'number' && Number.isFinite(slot.scaleX)
        ? Math.max(0.4, Math.min(2.2, slot.scaleX))
        : 1,
    scaleY:
      typeof slot.scaleY === 'number' && Number.isFinite(slot.scaleY)
        ? Math.max(0.4, Math.min(2.2, slot.scaleY))
        : 1,
    offsetX: Number.isFinite(slot.offsetX) ? Math.max(-220, Math.min(220, slot.offsetX)) : 0,
    offsetY: Number.isFinite(slot.offsetY) ? Math.max(-220, Math.min(220, slot.offsetY)) : 0,
    grayscale: Boolean(slot.grayscale),
    removeWhiteBg: Boolean(slot.removeWhiteBg),
  };
}

function hydrateWatermarkSlot(
  raw: unknown,
  fallback: LibroObrasCustomWatermarkSlot
): LibroObrasCustomWatermarkSlot {
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Record<string, unknown>;
  const dataUrl = sanitizeImageDataUrl(obj.dataUrl, 360_000);
  return {
    dataUrl: dataUrl || null,
    rotationDeg: normalizeRotation(obj.rotationDeg),
    scale:
      typeof obj.scale === 'number' && Number.isFinite(obj.scale)
        ? Math.max(0.4, Math.min(1.8, obj.scale))
        : fallback.scale,
    scaleX:
      typeof obj.scaleX === 'number' && Number.isFinite(obj.scaleX)
        ? Math.max(0.4, Math.min(2.2, obj.scaleX))
        : fallback.scaleX ?? 1,
    scaleY:
      typeof obj.scaleY === 'number' && Number.isFinite(obj.scaleY)
        ? Math.max(0.4, Math.min(2.2, obj.scaleY))
        : fallback.scaleY ?? 1,
    offsetX:
      typeof obj.offsetX === 'number' && Number.isFinite(obj.offsetX)
        ? Math.max(-220, Math.min(220, obj.offsetX))
        : fallback.offsetX,
    offsetY:
      typeof obj.offsetY === 'number' && Number.isFinite(obj.offsetY)
        ? Math.max(-220, Math.min(220, obj.offsetY))
        : fallback.offsetY,
    grayscale: typeof obj.grayscale === 'boolean' ? obj.grayscale : fallback.grayscale,
    removeWhiteBg:
      typeof obj.removeWhiteBg === 'boolean' ? obj.removeWhiteBg : fallback.removeWhiteBg,
  };
}

export async function sanitizeLibroObrasConfigPayload(
  payload: SgmLibroObrasConfigPayload,
  actor: ProcuraActorIdentity
): Promise<Record<string, unknown>> {
  const [civUrl, fjjaUrl] = await Promise.all([
    compactDataUrlForCloud(payload.config.civ.dataUrl, 310_000, 620),
    compactDataUrlForCloud(payload.config.fjja.dataUrl, 310_000, 620),
  ]);
  const rawAnchor = Number(payload.folioAnchor);
  const folioAnchor =
    Number.isFinite(rawAnchor) && rawAnchor >= 0 ? Math.min(1_000_000, Math.round(rawAnchor)) : 0;

  return stripUndefinedDeep({
    civ: sanitizeWatermarkSlot(payload.config.civ, civUrl),
    fjja: sanitizeWatermarkSlot(payload.config.fjja, fjjaUrl),
    showCenterStrip: Boolean(payload.config.showCenterStrip),
    mostrarMarcasDeAgua: Boolean(payload.mostrarMarcasDeAgua),
    opacidadMarcaAgua: clampOpacity(payload.opacidadMarcaAgua, 0.25),
    hasPermanentDefaults: Boolean(payload.hasPermanentDefaults),
    permanentSavedAt: clampStr(payload.permanentSavedAt, 40),
    folioAnchor,
    updatedByUid: actor.uid,
    updatedByName: clampStr(actor.name || 'Usuario SGM', 120) || 'Usuario SGM',
  });
}

export function hydrateLibroObrasConfigFromDoc(
  raw: Record<string, unknown>
): SgmLibroObrasConfigPayload {
  const base = createDefaultWatermarksConfig();
  return {
    config: {
      civ: hydrateWatermarkSlot(raw.civ, base.civ),
      fjja: hydrateWatermarkSlot(raw.fjja, base.fjja),
      showCenterStrip:
        typeof raw.showCenterStrip === 'boolean' ? raw.showCenterStrip : base.showCenterStrip,
    },
    mostrarMarcasDeAgua:
      typeof raw.mostrarMarcasDeAgua === 'boolean' ? raw.mostrarMarcasDeAgua : true,
    opacidadMarcaAgua: clampOpacity(raw.opacidadMarcaAgua, 0.25),
    hasPermanentDefaults: Boolean(raw.hasPermanentDefaults),
    permanentSavedAt: clampStr(raw.permanentSavedAt, 40),
    folioAnchor: clampNonNeg(raw.folioAnchor, 0),
  };
}

export function subscribeSgmLibroObrasConfig(params: {
  onData: (
    payload: SgmLibroObrasConfigPayload | null,
    meta: { exists: boolean; fingerprint: string | null; lastEditorName: string | null }
  ) => void;
  onError?: (error: unknown) => void;
}): () => void {
  const ref = doc(db, 'sgm_libro_obras_config', PROCURA_WORKSPACE_ID);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        params.onData(null, { exists: false, fingerprint: null, lastEditorName: null });
        return;
      }
      const raw = snap.data() as Record<string, unknown>;
      const editor = typeof raw.updatedByName === 'string' ? raw.updatedByName : null;
      const stripped = stripAuditFields(raw);
      delete stripped.id;
      const fp = canonicalJson(stripped);
      params.onData(hydrateLibroObrasConfigFromDoc(raw), {
        exists: true,
        fingerprint: fp,
        lastEditorName: editor,
      });
    },
    (error) => {
      params.onError?.(error);
      if (isTransientFirestoreOfflineError(error)) return;
      handleFirestoreError(
        error,
        OperationType.GET,
        `sgm_libro_obras_config/${PROCURA_WORKSPACE_ID}`
      );
    }
  );
}

export async function saveSgmLibroObrasConfigToFirestore(
  payload: SgmLibroObrasConfigPayload,
  actor: ProcuraActorIdentity,
  existsInCloudHint: boolean
): Promise<string> {
  const ref = doc(db, 'sgm_libro_obras_config', PROCURA_WORKSPACE_ID);
  const mutable = await sanitizeLibroObrasConfigPayload(payload, actor);
  const fpObj = { ...mutable };
  delete fpObj.updatedByUid;
  delete fpObj.updatedByName;
  const fp = canonicalJson(fpObj);

  try {
    if (existsInCloudHint) {
      await updateDoc(ref, {
        ...mutable,
        updatedAt: serverTimestamp(),
      });
    } else {
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await updateDoc(ref, {
          ...mutable,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          workspaceId: PROCURA_WORKSPACE_ID,
          id: PROCURA_WORKSPACE_ID,
          ...mutable,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    return fp;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `sgm_libro_obras_config/${PROCURA_WORKSPACE_ID}`
    );
  }
}

// -----------------------------------------------------------------------------
// 3. sgm_t2301_valuaciones/{storeId} (docId: pd_guatire)
// -----------------------------------------------------------------------------

function sanitizeSignatureSlot(slot: ValuationSignatureSlot): Record<string, unknown> {
  const sig = slot.signature;
  const compactSig =
    sig && typeof sig.dataUrl === 'string' && sig.dataUrl.length <= 45_000
      ? {
          dataUrl: sig.dataUrl,
          width: clampNonNeg(sig.width, 0),
          height: clampNonNeg(sig.height, 0),
          inkColor: clampStr(sig.inkColor, 24),
          signedAt: clampStr(sig.signedAt, 40),
        }
      : undefined;

  return stripUndefinedDeep({
    id: clampStr(slot.id, 64),
    label: clampStr(slot.label, 120),
    name: clampStr(slot.name, 120),
    role: clampStr(slot.role, 120),
    organization: clampStr(slot.organization, 120),
    ...(compactSig ? { signature: compactSig } : {}),
  });
}

export function sanitizeT2301ValuacionesPayload(
  store: ValuationStore,
  actor: ProcuraActorIdentity
): Record<string, unknown> {
  const unitPrices: Record<string, number> = {};
  Object.entries(store.unitPrices || {})
    .slice(0, 250)
    .forEach(([k, v]) => {
      unitPrices[clampStr(k, 64)] = clampNonNeg(v, 0);
    });

  const periods = (store.periods || []).slice(0, 24).map((p) => {
    const entries: Record<string, unknown> = {};
    Object.entries(p.entries || {})
      .slice(0, 250)
      .forEach(([code, e]) => {
        entries[clampStr(code, 64)] = {
          qtyThisPeriod: clampNonNeg(e?.qtyThisPeriod, 0),
          checkedMilestones: Array.isArray(e?.checkedMilestones)
            ? e.checkedMilestones.slice(0, 30).map((m) => clampStr(m, 64))
            : [],
          checkedSoportes: Array.isArray(e?.checkedSoportes)
            ? e.checkedSoportes.slice(0, 30).map((s) => clampStr(s, 120))
            : [],
          nota: clampStr(e?.nota, 1000),
          autorizacionAdicionalRef: clampStr(e?.autorizacionAdicionalRef, 160),
        };
      });

    return {
      id: clampStr(p.id, 128),
      numero: clampNonNeg(p.numero, 1),
      codigoDocumento: clampStr(p.codigoDocumento, 120),
      revision: clampStr(p.revision, 40),
      titulo: clampStr(p.titulo, 240),
      fechaCorte: clampStr(p.fechaCorte, 20),
      periodoDesde: clampStr(p.periodoDesde, 20),
      periodoHasta: clampStr(p.periodoHasta, 20),
      estado:
        p.estado === 'Borrador' || p.estado === 'En Revisión' || p.estado === 'Aprobada'
          ? p.estado
          : 'Borrador',
      moneda: p.moneda === 'VES' ? 'VES' : 'USD',
      ivaPct: clampNonNeg(p.ivaPct, 0),
      retencionFielCumplimientoPct: clampNonNeg(p.retencionFielCumplimientoPct, 0),
      retencionLaboralPct: clampNonNeg(p.retencionLaboralPct, 0),
      amortizacionAnticipoPct: clampNonNeg(p.amortizacionAnticipoPct, 0),
      informeEjecucionEntregado2Dias: Boolean(p.informeEjecucionEntregado2Dias),
      evaluacionActuacionAdjunta: Boolean(p.evaluacionActuacionAdjunta),
      observaciones: clampStr(p.observaciones, 4000),
      entries,
      signatures: Array.isArray(p.signatures)
        ? p.signatures.slice(0, 10).map(sanitizeSignatureSlot)
        : [],
      resolvedDiscrepancies: Array.isArray(p.resolvedDiscrepancies)
        ? p.resolvedDiscrepancies.slice(0, 60).map((x) => clampStr(x, 80))
        : [],
    };
  });

  return stripUndefinedDeep({
    version: Math.min(100, Math.max(1, Math.round(clampNonNeg(store.version, 1)))),
    activePeriodId: clampStr(store.activePeriodId, 128),
    unitPrices,
    periods,
    updatedAtIso: new Date().toISOString(),
    updatedByUid: actor.uid,
    updatedByName: clampStr(actor.name || 'Usuario SGM', 120) || 'Usuario SGM',
  });
}

export function hydrateT2301ValuacionesFromDoc(raw: Record<string, unknown>): ValuationStore {
  const unitPrices: Record<string, number> = {};
  if (raw.unitPrices && typeof raw.unitPrices === 'object') {
    Object.entries(raw.unitPrices as Record<string, unknown>).forEach(([k, v]) => {
      const n = Number(v);
      if (Number.isFinite(n) && n >= 0) unitPrices[k] = n;
    });
  }

  const periodsRaw = Array.isArray(raw.periods) ? raw.periods : [];
  const periods: ValuationPeriod[] = periodsRaw
    .filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === 'object')
    .map((p, idx) => {
      const base = createNewValuationPeriod(clampNonNeg(p.numero, idx + 1) || idx + 1);
      return {
        ...base,
        ...(p as Partial<ValuationPeriod>),
        id: clampStr(p.id || base.id, 128),
        entries:
          p.entries && typeof p.entries === 'object'
            ? (p.entries as ValuationPeriod['entries'])
            : {},
        signatures:
          Array.isArray(p.signatures) && p.signatures.length > 0
            ? (p.signatures as ValuationSignatureSlot[])
            : createDefaultValuationSignatures(),
        resolvedDiscrepancies: Array.isArray(p.resolvedDiscrepancies)
          ? p.resolvedDiscrepancies.filter((x): x is string => typeof x === 'string')
          : [],
      };
    });

  const finalPeriods = periods.length > 0 ? periods : [createNewValuationPeriod(1)];
  const requestedActive = clampStr(raw.activePeriodId, 128);
  const activePeriodId = finalPeriods.some((p) => p.id === requestedActive)
    ? requestedActive
    : finalPeriods[0].id;

  return {
    version: Math.max(1, clampNonNeg(raw.version, 1)),
    unitPrices,
    periods: finalPeriods,
    activePeriodId,
  };
}

export function subscribeSgmT2301Valuaciones(params: {
  onData: (
    store: ValuationStore | null,
    meta: { exists: boolean; fingerprint: string | null; lastEditorName: string | null }
  ) => void;
  onError?: (error: unknown) => void;
}): () => void {
  const ref = doc(db, 'sgm_t2301_valuaciones', PROCURA_WORKSPACE_ID);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        params.onData(null, { exists: false, fingerprint: null, lastEditorName: null });
        return;
      }
      const raw = snap.data() as Record<string, unknown>;
      const editor = typeof raw.updatedByName === 'string' ? raw.updatedByName : null;
      const stripped = stripAuditFields(raw);
      delete stripped.id;
      delete stripped.updatedAtIso;
      const fp = canonicalJson(stripped);
      params.onData(hydrateT2301ValuacionesFromDoc(raw), {
        exists: true,
        fingerprint: fp,
        lastEditorName: editor,
      });
    },
    (error) => {
      params.onError?.(error);
      if (isTransientFirestoreOfflineError(error)) return;
      handleFirestoreError(
        error,
        OperationType.GET,
        `sgm_t2301_valuaciones/${PROCURA_WORKSPACE_ID}`
      );
    }
  );
}

export async function saveSgmT2301ValuacionesToFirestore(
  store: ValuationStore,
  actor: ProcuraActorIdentity,
  existsInCloudHint: boolean
): Promise<string> {
  const ref = doc(db, 'sgm_t2301_valuaciones', PROCURA_WORKSPACE_ID);
  const mutable = sanitizeT2301ValuacionesPayload(store, actor);
  const fpObj = { ...mutable };
  delete fpObj.updatedByUid;
  delete fpObj.updatedByName;
  delete fpObj.updatedAtIso;
  const fp = canonicalJson(fpObj);

  try {
    if (existsInCloudHint) {
      await updateDoc(ref, {
        ...mutable,
        updatedAt: serverTimestamp(),
      });
    } else {
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await updateDoc(ref, {
          ...mutable,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          workspaceId: PROCURA_WORKSPACE_ID,
          id: PROCURA_WORKSPACE_ID,
          ...mutable,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    return fp;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `sgm_t2301_valuaciones/${PROCURA_WORKSPACE_ID}`
    );
  }
}
