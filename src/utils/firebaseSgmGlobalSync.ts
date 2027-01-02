import {
  CollectionReference,
  DocumentData,
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  INSTITUTIONAL_META,
  Modality,
  PHASE_GROUPS,
  PhaseId,
  TankId,
  normalizeAssetMediaUrl,
  normalizeModality,
  normalizeTankId,
} from '../data/activitiesData';
import {
  OperationType,
  db,
  handleFirestoreError,
  isTransientFirestoreOfflineError,
} from '../firebase';
import {
  CustomActivityRecord,
  EMPTY_ORDER_STATE,
  FieldStateMap,
  OrderFieldState,
  SignatureRole,
} from '../types/fieldState';
import {
  PersonnelMember,
  RealHhOverrideMap,
} from '../types/personnel';
import {
  EppInspectionRecord,
  SiahoIncidentRecord,
  UnsafeActRecord,
} from '../types/siaho';
import {
  TankApi653EvaluationRecord,
  TankApi653EvaluationsMap,
  createDefaultTankApi653Input,
} from './api653SystemIntegration';
import {
  ArchiveFileRecord,
  ArchiveFolderRecord,
  ArchiveMovementRecord,
} from './archiveStorage';
import {
  BrochureProfileConfig,
  BrochureTextOverrideMap,
  DEFAULT_BROCHURE_PROFILE,
} from './brochureDefaults';
import {
  DailyConsumptionLogEntry,
  MaterialReceiptScanRecord,
  ReplenishmentOrderRecord,
} from './consumablesInventory';
import {
  CorrectiveMaintenanceReportRecord,
} from './correctiveReportsHistory';
import {
  SiahoDailyTalkLogRecord,
} from './siahoDailyTalks';
import { EvidenceRecord } from './evidenceStorage';
import {
  PROCURA_WORKSPACE_ID,
  ProcuraActorIdentity,
  TrackedCollectionState,
  toFirestoreDocId,
} from './firebaseProcuraSync';
import { HydrostaticTestReportRecord } from './hydrostaticTestReports';
import { OperationalFormatPackage } from './operationalFormatsData';
import {
  NormativeProcurementItem,
  buildDefaultNormativeProcurements,
} from './procurementNormativeEngine';
import { QaQualityReportRecord } from './qaReportPdf';
import { PersonnelAttendanceRecord } from './qrAttendance';
import { ScadaAlarmHistoryRecord } from './scadaAlarmHeatmap';
import { TpmAuditState } from './tpmAuditStorage';
import type { ProgramStartState } from '../components/ProgramStartModal';
import type {
  BudgetRates,
  DailyHhOverrideMap,
} from './workspaceLocalStorageHelpers';

// -----------------------------------------------------------------------------
// Canonical JSON, Deep-Undefined Stripping & Media Compression Utilities
// -----------------------------------------------------------------------------

export function clampStr(val: unknown, maxLen: number, fallback = ''): string {
  const s = typeof val === 'string' ? val : val == null ? fallback : String(val);
  return s.slice(0, maxLen);
}

export function clampNonNeg(val: unknown, fallback = 0): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return n;
}

export function stripUndefinedDeep<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (typeof value === 'object') {
    if (value instanceof Date || value instanceof Timestamp) return value;
    const out: Record<string, unknown> = {};
    Object.entries(value as Record<string, unknown>).forEach(([k, v]) => {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    });
    return out as T;
  }
  if (typeof value === 'number' && !Number.isFinite(value)) {
    return 0 as unknown as T;
  }
  return value;
}

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(',')}}`;
}

function stripAuditFields<T extends Record<string, unknown>>(docData: T): T {
  const copy = { ...docData };
  delete copy.workspaceId;
  delete copy.createdAt;
  delete copy.updatedAt;
  delete copy.updatedByUid;
  delete copy.updatedByName;
  return copy;
}

function clampMapKeys(
  raw: Record<string, unknown> | undefined | null,
  maxKeys: number
): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const entries = Object.entries(raw)
    .filter(([, v]) => v !== undefined)
    .slice(0, maxKeys);
  const out: Record<string, unknown> = {};
  entries.forEach(([k, v]) => {
    out[k] = stripUndefinedDeep(v);
  });
  return out;
}

// -----------------------------------------------------------------------------
// Blob / Base64 / Image Downscaling Helpers for Cloud Sync
// -----------------------------------------------------------------------------

export async function blobToBase64(blob: Blob): Promise<string> {
  if (typeof FileReader !== 'undefined') {
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = typeof reader.result === 'string' ? reader.result : '';
        const commaIdx = res.indexOf(',');
        resolve(commaIdx >= 0 ? res.slice(commaIdx + 1) : '');
      };
      reader.onerror = () => reject(reader.error ?? new Error('FileReader error'));
      reader.readAsDataURL(blob);
    });
  }
  const buf = await blob.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

export function base64ToBlob(base64: string, mimeType = 'application/octet-stream'): Blob {
  const clean = base64.includes(',') ? base64.slice(base64.indexOf(',') + 1) : base64;
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType || 'application/octet-stream' });
}

export function dataUrlToBlob(dataUrl: string, fallbackMime = 'image/jpeg'): Blob {
  const match = /^data:([^;,]+)?(?:;base64)?,(.*)$/i.exec(dataUrl);
  if (!match) {
    return new Blob([], { type: fallbackMime });
  }
  const mime = match[1] || fallbackMime;
  return base64ToBlob(match[2] || '', mime);
}

export async function blobToDataUrl(blob: Blob): Promise<string> {
  if (typeof FileReader !== 'undefined') {
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.onerror = () => reject(reader.error ?? new Error('Error leyendo blob'));
      reader.readAsDataURL(blob);
    });
  }
  const b64 = await blobToBase64(blob);
  return `data:${blob.type || 'application/octet-stream'};base64,${b64}`;
}

export async function downscaleImageBlobForCloud(
  blob: Blob,
  maxChars = 720_000
): Promise<string | null> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    const raw = await blobToDataUrl(blob);
    return raw.length <= maxChars ? raw : null;
  }

  const directUrl = await blobToDataUrl(blob);
  if (directUrl.length > 0 && directUrl.length <= maxChars && directUrl.startsWith('data:image/')) {
    return directUrl;
  }

  const objUrl = URL.createObjectURL(blob);
  try {
    return await new Promise<string | null>((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const attempts = [
            { maxDim: 1200, q: 0.78 },
            { maxDim: 960, q: 0.68 },
            { maxDim: 720, q: 0.56 },
          ];
          for (const attempt of attempts) {
            let w = img.naturalWidth || 960;
            let h = img.naturalHeight || 720;
            if (w > attempt.maxDim || h > attempt.maxDim) {
              if (w >= h) {
                h = Math.max(1, Math.round((h / w) * attempt.maxDim));
                w = attempt.maxDim;
              } else {
                w = Math.max(1, Math.round((w / h) * attempt.maxDim));
                h = attempt.maxDim;
              }
            }
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            if (!ctx) continue;
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            const encoded = canvas.toDataURL('image/jpeg', attempt.q);
            if (encoded.length <= maxChars) {
              resolve(encoded);
              return;
            }
          }
          resolve(null);
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = objUrl;
    });
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}

// -----------------------------------------------------------------------------
// Extended Tracked Collection Engine (Terminal-Lock & Canonical Fingerprint)
// -----------------------------------------------------------------------------

export interface SgmTrackedCollectionState extends TrackedCollectionState {
  terminalIdsInCloud: Set<string>;
}

export function createSgmTrackedState(): SgmTrackedCollectionState {
  return {
    fingerprints: new Map(),
    existsInCloud: new Set(),
    terminalIdsInCloud: new Set(),
  };
}

export function subscribeSgmCollection<T>(params: {
  collectionName: string;
  tracked: SgmTrackedCollectionState;
  isTerminalDoc?: (rawDoc: Record<string, unknown>) => boolean;
  toCanonicalSanitized?: (rawDoc: Record<string, unknown>) => Record<string, unknown>;
  fromFirestore: (docSnapId: string, rawDoc: Record<string, unknown>) => T;
  onData: (
    items: T[],
    meta: { lastEditorName: string | null; isInitialSnapshot: boolean }
  ) => void;
  onError?: (error: unknown) => void;
  limitCount?: number;
}): () => void {
  const {
    collectionName,
    tracked,
    isTerminalDoc,
    fromFirestore,
    onData,
    onError,
    limitCount = 500,
  } = params;

  const colQuery = query(
    collection(db, collectionName),
    where('workspaceId', '==', PROCURA_WORKSPACE_ID),
    limit(limitCount)
  );

  let initial = true;
  return onSnapshot(
    colQuery,
    (snapshot) => {
      const nextItems: T[] = [];
      const nextFingerprints = new Map<string, string>();
      const nextExists = new Set<string>();
      const nextTerminals = new Set<string>();
      let latestEditor: string | null = null;
      let latestMillis = 0;

      snapshot.docs.forEach((docSnap) => {
        const raw = docSnap.data() as Record<string, unknown>;
        const updatedAt = raw.updatedAt as Timestamp | undefined;
        const ms = updatedAt && typeof updatedAt.toMillis === 'function' ? updatedAt.toMillis() : 0;
        if (ms >= latestMillis && typeof raw.updatedByName === 'string') {
          latestMillis = ms;
          latestEditor = raw.updatedByName;
        }
        const stripped = stripAuditFields(raw);
        nextExists.add(docSnap.id);
        if (isTerminalDoc?.(raw)) {
          nextTerminals.add(docSnap.id);
        }
        nextFingerprints.set(docSnap.id, canonicalJson({ id: docSnap.id, ...stripped }));
        nextItems.push(fromFirestore(docSnap.id, raw));
      });

      tracked.fingerprints = nextFingerprints;
      tracked.existsInCloud = nextExists;
      tracked.terminalIdsInCloud = nextTerminals;

      const isInitialSnapshot = initial;
      initial = false;
      onData(nextItems, { lastEditorName: latestEditor, isInitialSnapshot });
    },
    (error) => {
      onError?.(error);
      if (isTransientFirestoreOfflineError(error)) return;
      handleFirestoreError(error, OperationType.LIST, collectionName);
    }
  );
}

export async function syncSgmCollectionDiff<T>(params: {
  collectionName: string;
  items: T[];
  tracked: SgmTrackedCollectionState;
  actor: ProcuraActorIdentity;
  isAdminOnline?: boolean;
  allowDelete?: boolean;
  sanitize: (
    item: T,
    actor: ProcuraActorIdentity
  ) => { id: string; mutable: Record<string, unknown> } | null;
}): Promise<number> {
  const {
    collectionName,
    items,
    tracked,
    actor,
    isAdminOnline = false,
    allowDelete = true,
    sanitize,
  } = params;

  const nextMap = new Map<string, Record<string, unknown>>();
  const nextFingerprints = new Map<string, string>();

  for (const item of items) {
    const sanitized = sanitize(item, actor);
    if (!sanitized) continue;
    const { id, mutable } = sanitized;
    const cleanMutable = stripUndefinedDeep(mutable);
    nextMap.set(id, cleanMutable);

    const domainOnly: Record<string, unknown> = { id, ...cleanMutable };
    delete domainOnly.updatedByUid;
    delete domainOnly.updatedByName;
    nextFingerprints.set(id, canonicalJson(domainOnly));
  }

  const colRef = collection(db, collectionName) as CollectionReference<DocumentData>;
  const operations: Array<() => Promise<void>> = [];

  for (const [id, mutable] of nextMap.entries()) {
    const nextFp = nextFingerprints.get(id)!;
    const prevFp = tracked.fingerprints.get(id);
    if (prevFp === nextFp) continue;

    if (tracked.existsInCloud.has(id)) {
      if (tracked.terminalIdsInCloud.has(id) && !isAdminOnline) {
        // Non-admins cannot update locked terminal records in Firestore rules
        continue;
      }
      const ref = doc(colRef, id);
      tracked.fingerprints.set(id, nextFp);
      operations.push(async () => {
        try {
          await updateDoc(ref, {
            ...mutable,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `${collectionName}/${id}`);
        }
      });
    } else {
      const ref = doc(colRef, id);
      tracked.existsInCloud.add(id);
      tracked.fingerprints.set(id, nextFp);
      operations.push(async () => {
        try {
          await setDoc(ref, {
            workspaceId: PROCURA_WORKSPACE_ID,
            id,
            ...mutable,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, `${collectionName}/${id}`);
        }
      });
    }
  }

  if (allowDelete) {
    for (const prevId of Array.from(tracked.existsInCloud)) {
      if (!nextMap.has(prevId)) {
        if (tracked.terminalIdsInCloud.has(prevId) && !isAdminOnline) {
          continue;
        }
        tracked.existsInCloud.delete(prevId);
        tracked.fingerprints.delete(prevId);
        operations.push(async () => {
          try {
            await deleteDoc(doc(colRef, prevId));
          } catch (error) {
            handleFirestoreError(error, OperationType.DELETE, `${collectionName}/${prevId}`);
          }
        });
      }
    }
  }

  for (const op of operations) {
    await op();
  }
  return operations.length;
}

// -----------------------------------------------------------------------------
// 1. sgm_workspace_config/{configId} (docId: pd_guatire)
// -----------------------------------------------------------------------------

export interface SgmWorkspaceConfigPayload {
  programStartState: ProgramStartState;
  hiddenModules: string[];
  hiddenExtraTiles: string[];
  realHhOverrides: RealHhOverrideMap;
  dailyHhOverrides: DailyHhOverrideMap;
  procurementMap: Record<string, boolean>;
  budgetRates: BudgetRates;
  brochureProfile: BrochureProfileConfig;
  brochureTextOverrides: BrochureTextOverrideMap;
  archiveDeletedSystemFolderIds: string[];
}

export function sanitizeWorkspaceConfigPayload(
  cfg: SgmWorkspaceConfigPayload,
  actor: ProcuraActorIdentity
) {
  const realHh: Record<string, number> = {};
  Object.entries(cfg.realHhOverrides || {})
    .slice(0, 400)
    .forEach(([k, v]) => {
      realHh[clampStr(k, 80)] = clampNonNeg(v, 0);
    });

  const dailyHh: Record<string, number> = {};
  Object.entries(cfg.dailyHhOverrides || {})
    .slice(0, 400)
    .forEach(([k, v]) => {
      dailyHh[clampStr(k, 64)] = clampNonNeg(v, 0);
    });

  const procMap: Record<string, boolean> = {};
  Object.entries(cfg.procurementMap || {})
    .slice(0, 400)
    .forEach(([k, v]) => {
      procMap[clampStr(k, 80)] = Boolean(v);
    });

  const sanitizedHhRates: Record<string, number> = {};
  Object.entries(cfg.budgetRates?.hhRates || {})
    .slice(0, 40)
    .forEach(([k, v]) => {
      sanitizedHhRates[clampStr(k, 80)] = clampNonNeg(v, 0);
    });

  const brochureTextOverrides: Record<string, string> = {};
  Object.entries(cfg.brochureTextOverrides || {})
    .slice(0, 300)
    .forEach(([k, v]) => {
      brochureTextOverrides[clampStr(k, 120)] = clampStr(v, 2000);
    });

  const cleanProfile = clampMapKeys(
    {
      ...DEFAULT_BROCHURE_PROFILE,
      ...(cfg.brochureProfile || {}),
      commercialContactRows: (cfg.brochureProfile?.commercialContactRows || []).slice(0, 30),
    } as unknown as Record<string, unknown>,
    60
  );

  return {
    programStartState: {
      isStarted: Boolean(cfg.programStartState?.isStarted),
      startDate: clampStr(
        cfg.programStartState?.startDate || INSTITUTIONAL_META.inicioCampana,
        20
      ),
      startedAt: clampStr(cfg.programStartState?.startedAt ?? '', 40),
    },
    hiddenModules: (cfg.hiddenModules || []).slice(0, 60).map((s) => clampStr(s, 64)),
    hiddenExtraTiles: (cfg.hiddenExtraTiles || []).slice(0, 60).map((s) => clampStr(s, 64)),
    realHhOverrides: realHh,
    dailyHhOverrides: dailyHh,
    procurementMap: procMap,
    budgetRates: {
      hhRates: sanitizedHhRates,
      materialesPorTanque: clampNonNeg(cfg.budgetRates?.materialesPorTanque, 0),
      equiposPorTanque: clampNonNeg(cfg.budgetRates?.equiposPorTanque, 0),
      ndtExternosPorTanque: clampNonNeg(cfg.budgetRates?.ndtExternosPorTanque, 0),
    },
    brochureProfile: cleanProfile,
    brochureTextOverrides,
    archiveDeletedSystemFolderIds: (cfg.archiveDeletedSystemFolderIds || [])
      .slice(0, 60)
      .map((s) => clampStr(s, 128)),
    updatedByUid: actor.uid,
    updatedByName: clampStr(actor.name || 'Usuario SGM', 120) || 'Usuario SGM',
  };
}

export function hydrateWorkspaceConfigFromDoc(
  raw: Record<string, unknown>
): SgmWorkspaceConfigPayload {
  const psRaw = (raw.programStartState || {}) as Record<string, unknown>;
  const brRaw = (raw.budgetRates || {}) as Record<string, unknown>;
  const bpRaw = (raw.brochureProfile || {}) as Partial<BrochureProfileConfig>;

  return {
    programStartState: {
      isStarted: psRaw.isStarted === true,
      startDate:
        typeof psRaw.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(psRaw.startDate)
          ? psRaw.startDate
          : INSTITUTIONAL_META.inicioCampana,
      startedAt:
        typeof psRaw.startedAt === 'string' && psRaw.startedAt.trim().length > 0
          ? psRaw.startedAt
          : null,
    },
    hiddenModules: Array.isArray(raw.hiddenModules)
      ? raw.hiddenModules.filter((s): s is string => typeof s === 'string')
      : [],
    hiddenExtraTiles: Array.isArray(raw.hiddenExtraTiles)
      ? raw.hiddenExtraTiles.filter((s): s is string => typeof s === 'string')
      : [],
    realHhOverrides:
      raw.realHhOverrides && typeof raw.realHhOverrides === 'object'
        ? (raw.realHhOverrides as RealHhOverrideMap)
        : {},
    dailyHhOverrides:
      raw.dailyHhOverrides && typeof raw.dailyHhOverrides === 'object'
        ? (raw.dailyHhOverrides as DailyHhOverrideMap)
        : {},
    procurementMap:
      raw.procurementMap && typeof raw.procurementMap === 'object'
        ? (raw.procurementMap as Record<string, boolean>)
        : {},
    budgetRates: {
      hhRates:
        brRaw.hhRates && typeof brRaw.hhRates === 'object'
          ? (brRaw.hhRates as Record<string, number>)
          : {},
      materialesPorTanque: clampNonNeg(brRaw.materialesPorTanque, 0),
      equiposPorTanque: clampNonNeg(brRaw.equiposPorTanque, 0),
      ndtExternosPorTanque: clampNonNeg(brRaw.ndtExternosPorTanque, 0),
    },
    brochureProfile: {
      ...DEFAULT_BROCHURE_PROFILE,
      ...bpRaw,
      commercialContactRows:
        Array.isArray(bpRaw.commercialContactRows) && bpRaw.commercialContactRows.length > 0
          ? bpRaw.commercialContactRows
          : DEFAULT_BROCHURE_PROFILE.commercialContactRows,
    },
    brochureTextOverrides:
      raw.brochureTextOverrides && typeof raw.brochureTextOverrides === 'object'
        ? (raw.brochureTextOverrides as BrochureTextOverrideMap)
        : {},
    archiveDeletedSystemFolderIds: Array.isArray(raw.archiveDeletedSystemFolderIds)
      ? raw.archiveDeletedSystemFolderIds.filter((s): s is string => typeof s === 'string')
      : [],
  };
}

export function subscribeSgmWorkspaceConfig(params: {
  onData: (
    config: SgmWorkspaceConfigPayload | null,
    meta: { exists: boolean; fingerprint: string | null; lastEditorName: string | null }
  ) => void;
  onError?: (error: unknown) => void;
}): () => void {
  const ref = doc(db, 'sgm_workspace_config', PROCURA_WORKSPACE_ID);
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
      params.onData(hydrateWorkspaceConfigFromDoc(raw), {
        exists: true,
        fingerprint: fp,
        lastEditorName: editor,
      });
    },
    (error) => {
      params.onError?.(error);
      if (isTransientFirestoreOfflineError(error)) return;
      handleFirestoreError(error, OperationType.GET, `sgm_workspace_config/${PROCURA_WORKSPACE_ID}`);
    }
  );
}

export async function saveSgmWorkspaceConfigToFirestore(
  config: SgmWorkspaceConfigPayload,
  actor: ProcuraActorIdentity,
  existsInCloudHint: boolean
): Promise<string> {
  const ref = doc(db, 'sgm_workspace_config', PROCURA_WORKSPACE_ID);
  const mutable = sanitizeWorkspaceConfigPayload(config, actor);
  const fpObj = { ...mutable } as Record<string, unknown>;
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
    handleFirestoreError(error, OperationType.WRITE, `sgm_workspace_config/${PROCURA_WORKSPACE_ID}`);
  }
}

// -----------------------------------------------------------------------------
// 2. sgm_work_orders/{otId}
// -----------------------------------------------------------------------------

export function sanitizeWorkOrderStatePayload(
  otCode: string,
  st: OrderFieldState,
  actor: ProcuraActorIdentity
) {
  const id = toFirestoreDocId(otCode, 'ot');
  const checkedSteps: Record<string, boolean> = {};
  Object.entries(st.checkedSteps || {})
    .slice(0, 40)
    .forEach(([k, v]) => {
      if (v === true) checkedSteps[clampStr(k, 80)] = true;
    });

  const signatures = {
    residente: Boolean(st.signatures?.residente),
    siaho: Boolean(st.signatures?.siaho),
    qaqc: Boolean(st.signatures?.qaqc),
    frente: Boolean(st.signatures?.frente),
  };

  const signatureDetails: Record<string, unknown> = {};
  if (st.signatureDetails && typeof st.signatureDetails === 'object') {
    (['residente', 'siaho', 'qaqc', 'frente'] as SignatureRole[]).forEach((role) => {
      const d = st.signatureDetails?.[role];
      if (d && d.signedAt && d.signerName) {
        signatureDetails[role] = {
          signedAt: clampStr(d.signedAt, 40),
          signerName: clampStr(d.signerName, 120),
          roleTitle: clampStr(d.roleTitle, 120),
          certId: clampStr(d.certId, 80),
          verificationCode: clampStr(d.verificationCode, 80),
        };
      }
    });
  }

  const hasExecutedHh = typeof st.executedHh === 'number' && Number.isFinite(st.executedHh) && st.executedHh >= 0;
  const dailyPlanDate =
    typeof st.dailyPlanDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(st.dailyPlanDate)
      ? st.dailyPlanDate
      : '';
  const dailyPriorityOrder =
    dailyPlanDate &&
    typeof st.dailyPriorityOrder === 'number' &&
    Number.isFinite(st.dailyPriorityOrder) &&
    st.dailyPriorityOrder >= 1
      ? Math.round(st.dailyPriorityOrder)
      : 0;

  const api653ClosureOverride: Record<string, unknown> = st.api653ClosureOverride
    ? stripUndefinedDeep({
        mode: st.api653ClosureOverride.mode,
        justification: clampStr(st.api653ClosureOverride.justification, 1500),
        ...(st.api653ClosureOverride.repairRefOtOrCert
          ? { repairRefOtOrCert: clampStr(st.api653ClosureOverride.repairRefOtOrCert, 160) }
          : {}),
        violationSummary: clampStr(st.api653ClosureOverride.violationSummary, 1000),
        approvedBy: clampStr(st.api653ClosureOverride.approvedBy, 120),
        recordedAt: clampStr(st.api653ClosureOverride.recordedAt, 40),
      })
    : {};

  return {
    id,
    mutable: {
      otCode: clampStr(otCode, 64) || id,
      checkedSteps,
      signatures,
      signatureDetails,
      notes: clampStr(st.notes, 4000),
      hasExecutedHh,
      executedHh: hasExecutedHh ? Math.round((st.executedHh as number) * 10) / 10 : 0,
      needsReview: Boolean(st.needsReview),
      dailyPlanDate,
      dailyPriorityOrder,
      assignedToId: clampStr(st.assignedToId ?? '', 64),
      assignedToName: clampStr(st.assignedToName ?? '', 120),
      api653ClosureOverride,
      lastKnownStatus: clampStr(st.lastKnownStatus ?? '', 32),
      statusChangedAt: clampStr(st.statusChangedAt ?? '', 40),
      updatedAtIso: clampStr(st.updatedAt ?? new Date().toISOString(), 40),
      updatedByUid: actor.uid,
      updatedByName: clampStr(actor.name || 'Usuario SGM', 120) || 'Usuario SGM',
    },
  };
}

export function hydrateWorkOrderFromDoc(
  docId: string,
  raw: Record<string, unknown>
): { otCode: string; state: OrderFieldState } {
  const otCode = typeof raw.otCode === 'string' && raw.otCode ? raw.otCode : docId;
  const sigDetailsRaw =
    raw.signatureDetails && typeof raw.signatureDetails === 'object'
      ? (raw.signatureDetails as Record<string, unknown>)
      : {};
  const hasSigDetails = Object.keys(sigDetailsRaw).length > 0;
  const ovRaw =
    raw.api653ClosureOverride && typeof raw.api653ClosureOverride === 'object'
      ? (raw.api653ClosureOverride as Record<string, unknown>)
      : {};
  const hasOverride = typeof ovRaw.justification === 'string' && ovRaw.justification.length > 0;
  const dailyPlanDate =
    typeof raw.dailyPlanDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.dailyPlanDate)
      ? raw.dailyPlanDate
      : undefined;

  const state: OrderFieldState = {
    checkedSteps:
      raw.checkedSteps && typeof raw.checkedSteps === 'object'
        ? (raw.checkedSteps as Record<string, boolean>)
        : {},
    signatures: {
      residente: Boolean((raw.signatures as Record<string, unknown> | undefined)?.residente),
      siaho: Boolean((raw.signatures as Record<string, unknown> | undefined)?.siaho),
      qaqc: Boolean((raw.signatures as Record<string, unknown> | undefined)?.qaqc),
      frente: Boolean((raw.signatures as Record<string, unknown> | undefined)?.frente),
    },
    ...(hasSigDetails ? { signatureDetails: sigDetailsRaw as OrderFieldState['signatureDetails'] } : {}),
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    executedHh:
      raw.hasExecutedHh === true && typeof raw.executedHh === 'number'
        ? raw.executedHh
        : undefined,
    needsReview: raw.needsReview === true,
    dailyPlanDate,
    dailyPriorityOrder:
      dailyPlanDate && typeof raw.dailyPriorityOrder === 'number' && raw.dailyPriorityOrder >= 1
        ? Math.round(raw.dailyPriorityOrder)
        : undefined,
    assignedToId:
      typeof raw.assignedToId === 'string' && raw.assignedToId ? raw.assignedToId : undefined,
    assignedToName:
      typeof raw.assignedToName === 'string' && raw.assignedToName ? raw.assignedToName : undefined,
    ...(hasOverride ? { api653ClosureOverride: ovRaw as unknown as OrderFieldState['api653ClosureOverride'] } : {}),
    lastKnownStatus:
      raw.lastKnownStatus === 'Programada' ||
      raw.lastKnownStatus === 'En Ejecución' ||
      raw.lastKnownStatus === 'Completada'
        ? raw.lastKnownStatus
        : EMPTY_ORDER_STATE.lastKnownStatus,
    statusChangedAt:
      typeof raw.statusChangedAt === 'string' && raw.statusChangedAt
        ? raw.statusChangedAt
        : undefined,
    updatedAt:
      typeof raw.updatedAtIso === 'string' && raw.updatedAtIso ? raw.updatedAtIso : undefined,
  };
  return { otCode, state };
}

export async function syncWorkOrdersMapToFirestore(
  fieldStateMap: FieldStateMap,
  tracked: SgmTrackedCollectionState,
  actor: ProcuraActorIdentity,
  isAdminOnline: boolean
): Promise<number> {
  const entries = Object.entries(fieldStateMap).map(([otCode, state]) => ({
    otCode,
    state,
  }));
  return syncSgmCollectionDiff({
    collectionName: 'sgm_work_orders',
    items: entries,
    tracked,
    actor,
    isAdminOnline,
    allowDelete: true,
    sanitize: (entry, act) => sanitizeWorkOrderStatePayload(entry.otCode, entry.state, act),
  });
}

// -----------------------------------------------------------------------------
// 3. sgm_custom_activities/{actId}
// -----------------------------------------------------------------------------

export function sanitizeCustomActivityPayload(
  act: CustomActivityRecord,
  actor: ProcuraActorIdentity
) {
  const id = toFirestoreDocId(act.code, 'act');
  const nivel4Steps = (Array.isArray(act.nivel4Steps) ? act.nivel4Steps : [])
    .slice(0, 40)
    .map((s) => clampStr(s, 300));

  return {
    id,
    mutable: {
      code: clampStr(act.code || id, 64) || id,
      name: clampStr(act.name, 220) || id,
      shortName: clampStr(act.shortName || act.name, 160) || id,
      edt: clampStr(act.edt, 40),
      phaseId: clampStr(act.phaseId, 32),
      phaseLabel: clampStr(act.phaseLabel, 120),
      modality: clampStr(act.modality, 32, 'Preventivo'),
      priority: clampStr(act.priority, 32, 'Alta'),
      startDateBase: clampStr(act.startDateBase, 20),
      days: clampNonNeg(act.days, 1),
      hh: clampNonNeg(act.hh, 0),
      headcount: clampNonNeg(act.headcount, 1),
      turno: clampStr(act.turno, 64),
      permitType: clampStr(act.permitType, 64),
      permitCodeSuffix: clampStr(act.permitCodeSuffix, 40),
      cuadrilla: clampStr(act.cuadrilla, 120),
      norma: clampStr(act.norma, 200),
      formatoNormativo: clampStr(act.formatoNormativo, 120),
      formatoDescripcion: clampStr(act.formatoDescripcion, 240),
      criterioQaQc: clampStr(act.criterioQaQc, 500),
      equipos: clampStr(act.equipos, 500),
      herramientas: clampStr(act.herramientas, 500),
      instrumentos: clampStr(act.instrumentos, 500),
      materiales: clampStr(act.materiales, 500),
      limitesSiaho: clampStr(act.limitesSiaho, 500),
      eppEspecializado: clampStr(act.eppEspecializado, 500),
      nivel4RoleTitle: clampStr(act.nivel4RoleTitle, 140),
      nivel4Steps,
      assignedTanks: (act.assignedTanks || []).slice(0, 20).map((t) => clampStr(t, 24)),
      useFastTrackingStagger: Boolean(act.useFastTrackingStagger),
      createdAtIso: clampStr(act.createdAt || new Date().toISOString(), 40),
      updatedByUid: actor.uid,
      updatedByName: clampStr(actor.name || 'Usuario SGM', 120) || 'Usuario SGM',
    },
  };
}

export function hydrateCustomActivityFromDoc(
  docId: string,
  raw: Record<string, unknown>
): CustomActivityRecord {
  const code = clampStr(raw.code || docId, 64) || docId;
  const phaseId = (clampStr(raw.phaseId, 32) || 'FASE_III') as PhaseId;
  const phaseObj = PHASE_GROUPS.find((p) => p.id === phaseId);
  const modality = normalizeModality(clampStr(raw.modality, 32) as Modality);
  const name = clampStr(raw.name, 220) || code;
  const formatoNormativo = clampStr(raw.formatoNormativo, 120);
  const cuadrilla = clampStr(raw.cuadrilla, 120) || 'Cuadrilla Multidisciplinaria';
  const assignedTanks = Array.isArray(raw.assignedTanks)
    ? raw.assignedTanks.map((t) => normalizeTankId(String(t))).filter(Boolean)
    : ([INSTITUTIONAL_META.tanques[0]] as TankId[]);

  const nivel4Steps =
    Array.isArray(raw.nivel4Steps) && raw.nivel4Steps.length > 0
      ? raw.nivel4Steps.map((s) => clampStr(s, 300)).filter(Boolean)
      : [
          'Verificar permiso de trabajo vigente, charla SIAHO y análisis de riesgos (ART).',
          'Ejecutar actividad técnica conforme a norma aplicable y registrar controles en campo.',
          'Realizar inspección QA/QC y cargar evidencias fotográficas para cierre Nivel IV.',
        ];

  return {
    code,
    edt: clampStr(raw.edt, 40) || 'ACT-EXT',
    phaseId,
    phaseLabel:
      clampStr(raw.phaseLabel, 120) ||
      phaseObj?.shortTitle ||
      phaseObj?.title ||
      'Actividades Adicionales',
    name,
    shortName: clampStr(raw.shortName, 160) || name,
    modality,
    priority: (clampStr(raw.priority, 32) || 'Alta') as CustomActivityRecord['priority'],
    days: Math.max(1, clampNonNeg(raw.days, 1)),
    hh: clampNonNeg(raw.hh, 8),
    headcount: Math.max(1, clampNonNeg(raw.headcount, 2)),
    turno: (clampStr(raw.turno, 64) || 'Diurno (07:00-15:00)') as CustomActivityRecord['turno'],
    equipos: clampStr(raw.equipos, 500) || 'Según requerimiento técnico de campo',
    herramientas:
      clampStr(raw.herramientas, 500) || 'Herramientas manuales y de medición certificadas',
    instrumentos: clampStr(raw.instrumentos, 500) || 'Equipos calibrados ISO 9001',
    materiales: clampStr(raw.materiales, 500) || 'Consumibles aprobados API 653',
    limitesSiaho:
      clampStr(raw.limitesSiaho, 500) || 'ART vigente, permiso de trabajo y EPP completo',
    eppEspecializado:
      clampStr(raw.eppEspecializado, 500) || 'Casco, lentes, guantes, botas y braga ignífuga',
    nivel4RoleTitle: clampStr(raw.nivel4RoleTitle, 140) || 'Supervisor de Frente / Ejecución',
    nivel4Steps,
    permitType: (clampStr(raw.permitType, 64) || 'En Frío') as CustomActivityRecord['permitType'],
    permitCodeSuffix: clampStr(raw.permitCodeSuffix, 40) || 'PT-EXT',
    cuadrilla,
    norma: clampStr(raw.norma, 200) || 'API 653 / ISO 9001',
    formatoNormativo,
    formatoDescripcion: clampStr(raw.formatoDescripcion, 240) || formatoNormativo,
    bannerTipo: 'ACTIVIDAD PROGRAMADA',
    criterioQaQc: clampStr(raw.criterioQaQc, 500) || 'Inspección y aprobación QA/QC',
    predecessors: '-',
    t2303StartOffsetDays: 0,
    isCustom: true,
    assignedTanks: assignedTanks.length > 0 ? assignedTanks : [INSTITUTIONAL_META.tanques[0]],
    useFastTrackingStagger: raw.useFastTrackingStagger !== false,
    startDateBase:
      typeof raw.startDateBase === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.startDateBase)
        ? raw.startDateBase
        : INSTITUTIONAL_META.inicioCampana,
    createdAt: clampStr(raw.createdAtIso || new Date().toISOString(), 40),
  };
}

// -----------------------------------------------------------------------------
// 4. sgm_personnel/{memberId}
// -----------------------------------------------------------------------------

export function sanitizePersonnelPayload(
  m: PersonnelMember,
  actor: ProcuraActorIdentity
) {
  const id = toFirestoreDocId(m.id, 'per');
  return {
    id,
    mutable: {
      fullName: clampStr(m.fullName, 140) || 'Trabajador SGM',
      nationalId: clampStr(m.nationalId, 40),
      phone: clampStr(m.phone, 60),
      email: clampStr(m.email, 160),
      address: clampStr(m.address, 300),
      birthDate: clampStr(m.birthDate, 20),
      bloodType: clampStr(m.bloodType, 20, 'Por Confirmar'),
      emergencyContactName: clampStr(m.emergencyContactName, 140),
      emergencyContactPhone: clampStr(m.emergencyContactPhone, 60),
      especialidad: clampStr(m.especialidad, 120),
      level: clampStr(m.level, 80),
      orgRoleId: clampStr(m.orgRoleId ?? '', 64),
      cargoEspecifico: clampStr(m.cargoEspecifico, 160),
      certificationCode: clampStr(m.certificationCode, 120),
      assignedTank: clampStr(m.assignedTank, 40, 'Multitanque (8 Activos)'),
      turno: clampStr(m.turno, 40, 'Diurno (07:00-15:00)'),
      hireDate: clampStr(m.hireDate, 20),
      aptitude: clampStr(m.aptitude, 48, 'Apto SIAHO Vigente'),
      accessPermissions: clampMapKeys(
        (m.accessPermissions || {}) as unknown as Record<string, unknown>,
        30
      ),
      notes: clampStr(m.notes, 1000),
      createdAtIso: clampStr(m.createdAt || new Date().toISOString(), 40),
      updatedByUid: actor.uid,
      updatedByName: clampStr(actor.name || 'Usuario SGM', 120) || 'Usuario SGM',
    },
  };
}

export function hydratePersonnelFromDoc(
  docId: string,
  raw: Record<string, unknown>
): PersonnelMember {
  const perms = raw.accessPermissions as PersonnelMember['accessPermissions'] | undefined;
  return {
    id: docId,
    fullName: clampStr(raw.fullName, 140) || 'Trabajador SGM',
    nationalId: clampStr(raw.nationalId, 40),
    phone: clampStr(raw.phone, 60),
    email: clampStr(raw.email, 160),
    address: clampStr(raw.address, 300),
    birthDate: clampStr(raw.birthDate, 20),
    bloodType: clampStr(raw.bloodType, 20, 'Por Confirmar') as PersonnelMember['bloodType'],
    emergencyContactName: clampStr(raw.emergencyContactName, 140),
    emergencyContactPhone: clampStr(raw.emergencyContactPhone, 60),
    especialidad: clampStr(raw.especialidad, 120),
    level: clampStr(raw.level, 80) as PersonnelMember['level'],
    ...(typeof raw.orgRoleId === 'string' && raw.orgRoleId
      ? { orgRoleId: raw.orgRoleId as PersonnelMember['orgRoleId'] }
      : {}),
    cargoEspecifico: clampStr(raw.cargoEspecifico, 160),
    certificationCode: clampStr(raw.certificationCode, 120),
    assignedTank: clampStr(raw.assignedTank, 40, 'Multitanque (8 Activos)') as PersonnelMember['assignedTank'],
    turno: clampStr(raw.turno, 40, 'Diurno (07:00-15:00)') as PersonnelMember['turno'],
    hireDate: clampStr(raw.hireDate, 20),
    aptitude: clampStr(raw.aptitude, 48, 'Apto SIAHO Vigente') as PersonnelMember['aptitude'],
    ...(perms && Object.keys(perms).length > 0 ? { accessPermissions: perms } : {}),
    notes: clampStr(raw.notes, 1000),
    createdAt: clampStr(raw.createdAtIso || new Date().toISOString(), 40),
  };
}

// -----------------------------------------------------------------------------
// 5. sgm_attendance/{attId}
// -----------------------------------------------------------------------------

export function sanitizeAttendancePayload(
  rec: PersonnelAttendanceRecord,
  actor: ProcuraActorIdentity
) {
  const id = toFirestoreDocId(rec.id, 'att');
  return {
    id,
    mutable: {
      memberId: clampStr(rec.memberId, 128),
      memberName: clampStr(rec.memberName, 140) || 'Trabajador',
      nationalId: clampStr(rec.nationalId, 40),
      especialidad: clampStr(rec.especialidad, 120),
      tank: clampStr(rec.tank, 24),
      otCode: clampStr(rec.otCode ?? '', 64),
      dateYmd: clampStr(rec.dateYmd, 20),
      checkInAt: clampStr(rec.checkInAt, 40),
      checkInTime: clampStr(rec.checkInTime, 20),
      checkOutAt: clampStr(rec.checkOutAt ?? '', 40),
      checkOutTime: clampStr(rec.checkOutTime ?? '', 20),
      workedHh: clampNonNeg(rec.workedHh, 0),
      status: rec.status === 'Completada' ? 'Completada' : 'En Jornada',
      method: clampStr(rec.method, 32, 'Manual'),
      updatedAtIso: clampStr(rec.updatedAt || new Date().toISOString(), 40),
      updatedByUid: actor.uid,
      updatedByName: clampStr(actor.name || 'Usuario SGM', 120) || 'Usuario SGM',
    },
  };
}

export function hydrateAttendanceFromDoc(
  docId: string,
  raw: Record<string, unknown>
): PersonnelAttendanceRecord {
  const otCode = clampStr(raw.otCode, 64);
  const checkOutAt = clampStr(raw.checkOutAt, 40);
  const checkOutTime = clampStr(raw.checkOutTime, 20);
  return {
    id: docId,
    memberId: clampStr(raw.memberId, 128),
    memberName: clampStr(raw.memberName, 140),
    nationalId: clampStr(raw.nationalId, 40),
    especialidad: clampStr(raw.especialidad, 120),
    tank: normalizeTankId(clampStr(raw.tank, 24)),
    ...(otCode ? { otCode } : {}),
    dateYmd: clampStr(raw.dateYmd, 20),
    checkInAt: clampStr(raw.checkInAt, 40),
    checkInTime: clampStr(raw.checkInTime, 20),
    ...(checkOutAt ? { checkOutAt } : {}),
    ...(checkOutTime ? { checkOutTime } : {}),
    workedHh: clampNonNeg(raw.workedHh, 0),
    status: raw.status === 'Completada' ? 'Completada' : 'En Jornada',
    method: clampStr(raw.method, 32, 'Manual') as PersonnelAttendanceRecord['method'],
    updatedAt: clampStr(raw.updatedAtIso || new Date().toISOString(), 40),
  };
}

// -----------------------------------------------------------------------------
// 6. SIAHO Collections: incidents, unsafe_acts, epp
// -----------------------------------------------------------------------------

export function sanitizeSiahoIncidentPayload(
  rec: SiahoIncidentRecord,
  actor: ProcuraActorIdentity
) {
  const id = toFirestoreDocId(rec.id, 'inc');
  const status =
    rec.status === 'En Investigación' || rec.status === 'Cerrado' ? rec.status : 'Abierto';
  return {
    id,
    mutable: {
      code: clampStr(rec.code, 64),
      dateYmd: clampStr(rec.dateYmd, 20),
      tank: clampStr(rec.tank, 24),
      otCode: clampStr(rec.otCode, 64),
      severity: clampStr(rec.severity, 64),
      category: clampStr(rec.category, 64),
      title: clampStr(rec.title, 220) || 'Evento SIAHO',
      description: clampStr(rec.description, 2000),
      correctiveAction: clampStr(rec.correctiveAction, 2000),
      reportedBy: clampStr(rec.reportedBy, 120),
      status,
      createdAtIso: clampStr(rec.createdAt || new Date().toISOString(), 40),
      updatedByUid: actor.uid,
      updatedByName: clampStr(actor.name || 'Usuario SGM', 120) || 'Usuario SGM',
    },
  };
}

export function hydrateSiahoIncidentFromDoc(
  docId: string,
  raw: Record<string, unknown>
): SiahoIncidentRecord {
  const status =
    raw.status === 'En Investigación' || raw.status === 'Cerrado' ? raw.status : 'Abierto';
  return {
    id: docId,
    code: clampStr(raw.code, 64),
    dateYmd: clampStr(raw.dateYmd, 20),
    tank: normalizeTankId(clampStr(raw.tank, 24)),
    otCode: clampStr(raw.otCode, 64),
    severity: clampStr(raw.severity, 64) as SiahoIncidentRecord['severity'],
    category: clampStr(raw.category, 64) as SiahoIncidentRecord['category'],
    title: clampStr(raw.title, 220),
    description: clampStr(raw.description, 2000),
    correctiveAction: clampStr(raw.correctiveAction, 2000),
    reportedBy: clampStr(raw.reportedBy, 120),
    status,
    createdAt: clampStr(raw.createdAtIso || new Date().toISOString(), 40),
  };
}

export function sanitizeSiahoUnsafeActPayload(
  rec: UnsafeActRecord,
  actor: ProcuraActorIdentity
) {
  const id = toFirestoreDocId(rec.id, 'act');
  return {
    id,
    mutable: {
      code: clampStr(rec.code, 64),
      dateYmd: clampStr(rec.dateYmd, 20),
      tank: clampStr(rec.tank, 24),
      otCode: clampStr(rec.otCode, 64),
      type: clampStr(rec.type, 40, 'Acto Inseguro'),
      riskLevel: clampStr(rec.riskLevel, 24, 'Medio'),
      category: clampStr(rec.category, 64),
      area: clampStr(rec.area, 160),
      description: clampStr(rec.description, 2000),
      immediateAction: clampStr(rec.immediateAction, 2000),
      inspector: clampStr(rec.inspector, 120),
      status: rec.status === 'Corregido' ? 'Corregido' : 'Pendiente',
      createdAtIso: clampStr(rec.createdAt || new Date().toISOString(), 40),
      updatedByUid: actor.uid,
      updatedByName: clampStr(actor.name || 'Usuario SGM', 120) || 'Usuario SGM',
    },
  };
}

export function hydrateSiahoUnsafeActFromDoc(
  docId: string,
  raw: Record<string, unknown>
): UnsafeActRecord {
  return {
    id: docId,
    code: clampStr(raw.code, 64),
    dateYmd: clampStr(raw.dateYmd, 20),
    tank: normalizeTankId(clampStr(raw.tank, 24)),
    otCode: clampStr(raw.otCode, 64),
    type: clampStr(raw.type, 40, 'Acto Inseguro') as UnsafeActRecord['type'],
    riskLevel: clampStr(raw.riskLevel, 24, 'Medio') as UnsafeActRecord['riskLevel'],
    category: clampStr(raw.category, 64) as UnsafeActRecord['category'],
    area: clampStr(raw.area, 160),
    description: clampStr(raw.description, 2000),
    immediateAction: clampStr(raw.immediateAction, 2000),
    inspector: clampStr(raw.inspector, 120),
    status: raw.status === 'Corregido' ? 'Corregido' : 'Pendiente',
    createdAt: clampStr(raw.createdAtIso || new Date().toISOString(), 40),
  };
}

export function sanitizeSiahoEppPayload(
  rec: EppInspectionRecord,
  actor: ProcuraActorIdentity
) {
  const id = toFirestoreDocId(rec.id, 'epp');
  return {
    id,
    mutable: {
      dateYmd: clampStr(rec.dateYmd, 20),
      tank: clampStr(rec.tank, 24),
      shift: clampStr(rec.shift, 48, 'Diurno (07:00-15:00)'),
      eppCategory: clampStr(rec.eppCategory, 120),
      workersInspected: clampNonNeg(rec.workersInspected, 0),
      workersCompliant: clampNonNeg(rec.workersCompliant, 0),
      observations: clampStr(rec.observations, 1500),
      inspector: clampStr(rec.inspector, 120),
      createdAtIso: clampStr(rec.createdAt || new Date().toISOString(), 40),
      updatedByUid: actor.uid,
      updatedByName: clampStr(actor.name || 'Usuario SGM', 120) || 'Usuario SGM',
    },
  };
}

export function hydrateSiahoEppFromDoc(
  docId: string,
  raw: Record<string, unknown>
): EppInspectionRecord {
  return {
    id: docId,
    dateYmd: clampStr(raw.dateYmd, 20),
    tank: normalizeTankId(clampStr(raw.tank, 24)),
    shift: clampStr(raw.shift, 48, 'Diurno (07:00-15:00)') as EppInspectionRecord['shift'],
    eppCategory: clampStr(raw.eppCategory, 120) as EppInspectionRecord['eppCategory'],
    workersInspected: clampNonNeg(raw.workersInspected, 0),
    workersCompliant: clampNonNeg(raw.workersCompliant, 0),
    observations: clampStr(raw.observations, 1500),
    inspector: clampStr(raw.inspector, 120),
    createdAt: clampStr(raw.createdAtIso || new Date().toISOString(), 40),
  };
}

export function sanitizeSiahoDailyTalkPayload(
  rec: SiahoDailyTalkLogRecord,
  actor: ProcuraActorIdentity
) {
  const id = toFirestoreDocId(rec.id, 'talk');
  return {
    id,
    mutable: {
      talkDateYmd: clampStr(rec.talkDateYmd, 20),
      topicId: clampStr(rec.topicId, 64),
      topicCode: clampStr(rec.topicCode, 40),
      title: clampStr(rec.title, 220) || 'Charla Diaria SIHO',
      category: clampStr(rec.category, 80),
      pdvsaNormRef: clampStr(rec.pdvsaNormRef, 160),
      api653Ref: clampStr(rec.api653Ref, 160),
      tank: clampStr(rec.tank, 64),
      presenter: clampStr(rec.presenter, 120) || 'Supervisor SIHO',
      attendeeCount: clampNonNeg(rec.attendeeCount, 0),
      attendeeNames: clampStr(rec.attendeeNames, 1500),
      durationSeconds: clampNonNeg(rec.durationSeconds, 300),
      observations: clampStr(rec.observations, 1500),
      createdAtIso: clampStr(rec.createdAt || new Date().toISOString(), 40),
      updatedByUid: actor.uid,
      updatedByName: clampStr(actor.name || 'Usuario SGM', 120) || 'Usuario SGM',
    },
  };
}

export function hydrateSiahoDailyTalkFromDoc(
  docId: string,
  raw: Record<string, unknown>
): SiahoDailyTalkLogRecord {
  return {
    id: docId,
    talkDateYmd: clampStr(raw.talkDateYmd, 20),
    topicId: clampStr(raw.topicId, 64),
    topicCode: clampStr(raw.topicCode, 40),
    title: clampStr(raw.title, 220),
    category: clampStr(raw.category, 80),
    pdvsaNormRef: clampStr(raw.pdvsaNormRef, 160),
    api653Ref: clampStr(raw.api653Ref, 160),
    tank: clampStr(raw.tank, 64),
    presenter: clampStr(raw.presenter, 120),
    attendeeCount: clampNonNeg(raw.attendeeCount, 0),
    attendeeNames: clampStr(raw.attendeeNames, 1500),
    durationSeconds: clampNonNeg(raw.durationSeconds, 300),
    observations: clampStr(raw.observations, 1500),
    createdAt: clampStr(raw.createdAtIso || new Date().toISOString(), 40),
  };
}

// -----------------------------------------------------------------------------
// 7. sgm_tank_evaluations/{tankId}
// -----------------------------------------------------------------------------

export function sanitizeTankEvaluationPayload(
  rec: TankApi653EvaluationRecord,
  actor: ProcuraActorIdentity
) {
  const id = toFirestoreDocId(rec.tankId, 'tank');
  return {
    id,
    mutable: {
      tankId: clampStr(rec.tankId, 24) || id,
      input: clampMapKeys(rec.input as unknown as Record<string, unknown>, 80),
      evaluatedSteps: clampMapKeys(
        rec.evaluatedSteps as unknown as Record<string, unknown>,
        30
      ),
      updatedAtIso: clampStr(rec.updatedAt ?? '', 40),
      updatedBy: clampStr(rec.updatedBy, 120),
      syncedOtCodes: (rec.syncedOtCodes || []).slice(0, 60).map((c) => clampStr(c, 64)),
      updatedByUid: actor.uid,
      updatedByName: clampStr(actor.name || 'Usuario SGM', 120) || 'Usuario SGM',
    },
  };
}

export function hydrateTankEvaluationFromDoc(
  docId: string,
  raw: Record<string, unknown>
): TankApi653EvaluationRecord {
  const tankId = normalizeTankId(clampStr(raw.tankId || docId, 24));
  const defaultInput = createDefaultTankApi653Input(tankId);
  const input = {
    ...defaultInput,
    ...((raw.input && typeof raw.input === 'object' ? raw.input : {}) as Record<string, unknown>),
  };
  return {
    tankId,
    input: input as TankApi653EvaluationRecord['input'],
    evaluatedSteps: (raw.evaluatedSteps && typeof raw.evaluatedSteps === 'object'
      ? raw.evaluatedSteps
      : {}) as TankApi653EvaluationRecord['evaluatedSteps'],
    updatedAt:
      typeof raw.updatedAtIso === 'string' && raw.updatedAtIso ? raw.updatedAtIso : null,
    updatedBy: clampStr(raw.updatedBy, 120),
    syncedOtCodes: Array.isArray(raw.syncedOtCodes)
      ? raw.syncedOtCodes.filter((s): s is string => typeof s === 'string')
      : [],
  };
}

export async function syncTankEvaluationsMapToFirestore(
  map: TankApi653EvaluationsMap,
  tracked: SgmTrackedCollectionState,
  actor: ProcuraActorIdentity
): Promise<number> {
  return syncSgmCollectionDiff({
    collectionName: 'sgm_tank_evaluations',
    items: Object.values(map),
    tracked,
    actor,
    allowDelete: false,
    sanitize: sanitizeTankEvaluationPayload,
  });
}

// -----------------------------------------------------------------------------
// 8. sgm_qa_reports/{reportId}
// -----------------------------------------------------------------------------

export function sanitizeQaReportPayload(
  rec: QaQualityReportRecord,
  actor: ProcuraActorIdentity
) {
  const id = toFirestoreDocId(rec.id, 'qar');
  const signatures = (Array.isArray(rec.signatures) ? rec.signatures : [])
    .slice(0, 10)
    .map((s) =>
      stripUndefinedDeep({
        levelRoman: clampStr(s.levelRoman, 20),
        role: clampStr(s.role, 20),
        roleTitle: clampStr(s.roleTitle, 120),
        signerName: clampStr(s.signerName, 120),
        scopeControl: clampStr(s.scopeControl, 200),
        certId: clampStr(s.certId, 80),
        signed: Boolean(s.signed),
        signedAt: s.signedAt ? clampStr(s.signedAt, 40) : null,
        verificationCode: clampStr(s.verificationCode, 80),
      })
    );

  return {
    id,
    mutable: {
      reportCode: clampStr(rec.reportCode, 64),
      otCode: clampStr(rec.otCode, 64) || id,
      tank: clampStr(rec.tank, 24),
      archetypeCode: clampStr(rec.archetypeCode, 64),
      otName: clampStr(rec.otName, 220),
      edt: clampStr(rec.edt, 40),
      norma: clampStr(rec.norma, 160),
      formatoNormativo: clampStr(rec.formatoNormativo, 120),
      modality: clampStr(rec.modality, 32),
      generatedAt: clampStr(rec.generatedAt, 40),
      triggerType: rec.triggerType === 'manual' ? 'manual' : 'auto_completion',
      stepsChecked: clampNonNeg(rec.stepsChecked, 0),
      stepsTotal: clampNonNeg(rec.stepsTotal, 0),
      estimatedHh: clampNonNeg(rec.estimatedHh, 0),
      executedHh: clampNonNeg(rec.executedHh, 0),
      criterioQaQc: clampStr(rec.criterioQaQc, 500),
      notes: clampStr(rec.notes, 4000),
      witnessCount: clampNonNeg(rec.witnessCount, 0),
      signatures,
      updatedByUid: actor.uid,
      updatedByName: clampStr(actor.name || 'Usuario SGM', 120) || 'Usuario SGM',
    },
  };
}

export function hydrateQaReportFromDoc(
  docId: string,
  raw: Record<string, unknown>
): QaQualityReportRecord {
  return {
    id: docId,
    reportCode: clampStr(raw.reportCode, 64),
    otCode: clampStr(raw.otCode, 64),
    tank: normalizeTankId(clampStr(raw.tank, 24)),
    archetypeCode: clampStr(raw.archetypeCode, 64),
    otName: clampStr(raw.otName, 220),
    edt: clampStr(raw.edt, 40),
    norma: clampStr(raw.norma, 160),
    formatoNormativo: clampStr(raw.formatoNormativo, 120),
    modality: clampStr(raw.modality, 32),
    generatedAt: clampStr(raw.generatedAt, 40),
    triggerType: raw.triggerType === 'manual' ? 'manual' : 'auto_completion',
    stepsChecked: clampNonNeg(raw.stepsChecked, 0),
    stepsTotal: clampNonNeg(raw.stepsTotal, 0),
    estimatedHh: clampNonNeg(raw.estimatedHh, 0),
    executedHh: clampNonNeg(raw.executedHh, 0),
    criterioQaQc: clampStr(raw.criterioQaQc, 500),
    notes: clampStr(raw.notes, 4000),
    witnessCount: clampNonNeg(raw.witnessCount, 0),
    signatures: Array.isArray(raw.signatures)
      ? (raw.signatures as QaQualityReportRecord['signatures'])
      : [],
  };
}

// -----------------------------------------------------------------------------
// 9. sgm_operational_formats/{pkgId}
// -----------------------------------------------------------------------------

export function sanitizeOperationalFormatPayload(
  pkg: OperationalFormatPackage,
  actor: ProcuraActorIdentity
) {
  const id = toFirestoreDocId(pkg.id, 'fmt');
  return {
    id,
    mutable: {
      tank: clampStr(pkg.tank, 24),
      correlative: clampStr(pkg.correlative, 64),
      linkedOtCode: clampStr(pkg.linkedOtCode, 64),
      packageTitle: clampStr(pkg.packageTitle, 200),
      createdAtIso: clampStr(pkg.createdAt || new Date().toISOString(), 40),
      updatedAtIso: clampStr(pkg.updatedAt || new Date().toISOString(), 40),
      irS04: clampMapKeys(pkg.irS04 as unknown as Record<string, unknown>, 40),
      irS17: clampMapKeys(pkg.irS17 as unknown as Record<string, unknown>, 40),
      certEc: clampMapKeys(pkg.certEc as unknown as Record<string, unknown>, 40),
      pi020901: clampMapKeys(pkg.pi020901 as unknown as Record<string, unknown>, 40),
      pi020301: clampMapKeys(pkg.pi020301 as unknown as Record<string, unknown>, 40),
      pi020201: clampMapKeys(pkg.pi020201 as unknown as Record<string, unknown>, 40),
      api653Asent: clampMapKeys(pkg.api653Asent as unknown as Record<string, unknown>, 40),
      pdvsaO201: clampMapKeys(pkg.pdvsaO201 as unknown as Record<string, unknown>, 40),
      sapPm: clampMapKeys(pkg.sapPm as unknown as Record<string, unknown>, 40),
      pssr: clampMapKeys(pkg.pssr as unknown as Record<string, unknown>, 40),
      updatedByUid: actor.uid,
      updatedByName: clampStr(actor.name || 'Usuario SGM', 120) || 'Usuario SGM',
    },
  };
}

export function hydrateOperationalFormatFromDoc(
  docId: string,
  raw: Record<string, unknown>
): OperationalFormatPackage {
  return {
    id: docId,
    tank: normalizeTankId(clampStr(raw.tank, 24)),
    correlative: clampStr(raw.correlative, 64),
    linkedOtCode: clampStr(raw.linkedOtCode, 64),
    packageTitle: clampStr(raw.packageTitle, 200),
    createdAt: clampStr(raw.createdAtIso || new Date().toISOString(), 40),
    updatedAt: clampStr(raw.updatedAtIso || new Date().toISOString(), 40),
    irS04: (raw.irS04 || {}) as OperationalFormatPackage['irS04'],
    irS17: (raw.irS17 || {}) as OperationalFormatPackage['irS17'],
    certEc: (raw.certEc || {}) as OperationalFormatPackage['certEc'],
    pi020901: (raw.pi020901 || {}) as OperationalFormatPackage['pi020901'],
    pi020301: (raw.pi020301 || {}) as OperationalFormatPackage['pi020301'],
    pi020201: (raw.pi020201 || {}) as OperationalFormatPackage['pi020201'],
    api653Asent: (raw.api653Asent || {}) as OperationalFormatPackage['api653Asent'],
    pdvsaO201: (raw.pdvsaO201 || {}) as OperationalFormatPackage['pdvsaO201'],
    sapPm: (raw.sapPm || {}) as OperationalFormatPackage['sapPm'],
    pssr: (raw.pssr || {}) as OperationalFormatPackage['pssr'],
  };
}

// -----------------------------------------------------------------------------
// 10. sgm_scada_alarms/{tankId}
// -----------------------------------------------------------------------------

export function sanitizeScadaAlarmTankPayload(
  tankId: TankId,
  records: ScadaAlarmHistoryRecord[],
  actor: ProcuraActorIdentity
) {
  const id = toFirestoreDocId(tankId, 'scada');
  return {
    id,
    mutable: {
      tankId: clampStr(tankId, 24) || id,
      records: (Array.isArray(records) ? records : [])
        .slice(0, 250)
        .map((r) => stripUndefinedDeep(r) as unknown as Record<string, unknown>),
      updatedByUid: actor.uid,
      updatedByName: clampStr(actor.name || 'Usuario SGM', 120) || 'Usuario SGM',
    },
  };
}

export function hydrateScadaAlarmTankFromDoc(
  docId: string,
  raw: Record<string, unknown>
): { tankId: TankId; records: ScadaAlarmHistoryRecord[] } {
  const tankId = normalizeTankId(clampStr(raw.tankId || docId, 24));
  const records = Array.isArray(raw.records)
    ? (raw.records as ScadaAlarmHistoryRecord[])
    : [];
  return { tankId, records };
}

export async function syncScadaAlarmsMapToFirestore(
  map: Record<TankId, ScadaAlarmHistoryRecord[]>,
  tracked: SgmTrackedCollectionState,
  actor: ProcuraActorIdentity
): Promise<number> {
  const entries = INSTITUTIONAL_META.tanques.map((tankId) => ({
    tankId,
    records: map[tankId] ?? [],
  }));
  return syncSgmCollectionDiff({
    collectionName: 'sgm_scada_alarms',
    items: entries,
    tracked,
    actor,
    allowDelete: false,
    sanitize: (e, act) => sanitizeScadaAlarmTankPayload(e.tankId, e.records, act),
  });
}

// -----------------------------------------------------------------------------
// 11. Consumables Logs, Replenishment Orders & Material Receipts
// -----------------------------------------------------------------------------

export function sanitizeConsumableLogPayload(
  entry: DailyConsumptionLogEntry,
  actor: ProcuraActorIdentity
) {
  const id = toFirestoreDocId(entry.id, 'clog');
  return {
    id,
    mutable: {
      dateYmd: clampStr(entry.dateYmd, 20),
      tank: clampStr(entry.tank, 24),
      otCode: clampStr(entry.otCode, 64),
      consumableId: clampStr(entry.consumableId, 80),
      quantity: clampNonNeg(entry.quantity, 0),
      operator: clampStr(entry.operator, 120),
      note: clampStr(entry.note, 600),
      createdAtIso: clampStr(entry.createdAt || new Date().toISOString(), 40),
      updatedByUid: actor.uid,
      updatedByName: clampStr(actor.name || 'Usuario SGM', 120) || 'Usuario SGM',
    },
  };
}

export function hydrateConsumableLogFromDoc(
  docId: string,
  raw: Record<string, unknown>
): DailyConsumptionLogEntry {
  return {
    id: docId,
    dateYmd: clampStr(raw.dateYmd, 20),
    tank: normalizeTankId(clampStr(raw.tank, 24)),
    otCode: clampStr(raw.otCode, 64),
    consumableId: clampStr(raw.consumableId, 80),
    quantity: clampNonNeg(raw.quantity, 0),
    operator: clampStr(raw.operator, 120),
    note: clampStr(raw.note, 600),
    createdAt: clampStr(raw.createdAtIso || new Date().toISOString(), 40),
  };
}

export function sanitizeReplenishmentOrderPayload(
  ord: ReplenishmentOrderRecord,
  actor: ProcuraActorIdentity
) {
  const id = toFirestoreDocId(ord.id, 'rep');
  return {
    id,
    mutable: {
      ocCode: clampStr(ord.ocCode, 64),
      consumableId: clampStr(ord.consumableId, 80),
      consumableCode: clampStr(ord.consumableCode, 40),
      consumableName: clampStr(ord.consumableName, 200),
      unit: clampStr(ord.unit, 32),
      orderedQty: clampNonNeg(ord.orderedQty, 0),
      avgDailyBurn30d: clampNonNeg(ord.avgDailyBurn30d, 0),
      suggestedOrderDateYmd: clampStr(ord.suggestedOrderDateYmd, 20),
      stockoutDateYmd: clampStr(ord.stockoutDateYmd ?? '', 20),
      status: ord.status === 'Recibida' ? 'Recibida' : 'Emitida',
      createdAtIso: clampStr(ord.createdAt || new Date().toISOString(), 40),
      receivedAt: clampStr(ord.receivedAt ?? '', 40),
      updatedByUid: actor.uid,
      updatedByName: clampStr(actor.name || 'Usuario SGM', 120) || 'Usuario SGM',
    },
  };
}

export function hydrateReplenishmentOrderFromDoc(
  docId: string,
  raw: Record<string, unknown>
): ReplenishmentOrderRecord {
  const stockout = clampStr(raw.stockoutDateYmd, 20);
  const receivedAt = clampStr(raw.receivedAt, 40);
  return {
    id: docId,
    ocCode: clampStr(raw.ocCode, 64),
    consumableId: clampStr(raw.consumableId, 80),
    consumableCode: clampStr(raw.consumableCode, 40),
    consumableName: clampStr(raw.consumableName, 200),
    unit: clampStr(raw.unit, 32),
    orderedQty: clampNonNeg(raw.orderedQty, 0),
    avgDailyBurn30d: clampNonNeg(raw.avgDailyBurn30d, 0),
    suggestedOrderDateYmd: clampStr(raw.suggestedOrderDateYmd, 20),
    stockoutDateYmd: stockout || null,
    status: raw.status === 'Recibida' ? 'Recibida' : 'Emitida',
    createdAt: clampStr(raw.createdAtIso || new Date().toISOString(), 40),
    ...(receivedAt ? { receivedAt } : {}),
  };
}

export function sanitizeMaterialReceiptPayload(
  rec: MaterialReceiptScanRecord,
  actor: ProcuraActorIdentity
) {
  const id = toFirestoreDocId(rec.id, 'rec');
  const hasExpectedQty =
    typeof rec.expectedQty === 'number' && Number.isFinite(rec.expectedQty) && rec.expectedQty >= 0;
  return {
    id,
    mutable: {
      scannedAt: clampStr(rec.scannedAt, 40),
      method: clampStr(rec.rawQrText || 'QR', 32),
      consumableId: clampStr(rec.consumableId, 80),
      consumableCode: clampStr(rec.consumableCode, 40),
      consumableName: clampStr(rec.consumableName, 200),
      unit: clampStr(rec.unit, 32),
      ocCode: clampStr(rec.ocCode ?? '', 64),
      lotNumber: clampStr(rec.lotNumber ?? '', 80),
      receivedQty: clampNonNeg(rec.receivedQty, 0),
      hasExpectedQty,
      expectedQty: hasExpectedQty ? clampNonNeg(rec.expectedQty, 0) : 0,
      previousStock: clampNonNeg(rec.previousStock, 0),
      newStock: clampNonNeg(rec.newStock, 0),
      alertLevel: clampStr(rec.alertLevel, 32, 'normal'),
      alertHeadline: clampStr(rec.alertHeadline, 240),
      updatedByUid: actor.uid,
      updatedByName: clampStr(actor.name || 'Usuario SGM', 120) || 'Usuario SGM',
    },
  };
}

export function hydrateMaterialReceiptFromDoc(
  docId: string,
  raw: Record<string, unknown>
): MaterialReceiptScanRecord {
  const ocCode = clampStr(raw.ocCode, 64);
  const lotNumber = clampStr(raw.lotNumber, 80);
  const validLevels = new Set(['normal', 'sobrestock', 'faltante', 'mixta']);
  const alertLevel = validLevels.has(String(raw.alertLevel))
    ? (String(raw.alertLevel) as MaterialReceiptScanRecord['alertLevel'])
    : 'normal';

  return {
    id: docId,
    scannedAt: clampStr(raw.scannedAt, 40),
    rawQrText: clampStr(raw.method, 32),
    consumableId: clampStr(raw.consumableId, 80),
    consumableCode: clampStr(raw.consumableCode, 40),
    consumableName: clampStr(raw.consumableName, 200),
    unit: clampStr(raw.unit, 32),
    ...(ocCode ? { ocCode } : {}),
    ...(lotNumber ? { lotNumber } : {}),
    receivedQty: clampNonNeg(raw.receivedQty, 0),
    expectedQty:
      raw.hasExpectedQty === true && typeof raw.expectedQty === 'number'
        ? raw.expectedQty
        : null,
    previousStock: clampNonNeg(raw.previousStock, 0),
    newStock: clampNonNeg(raw.newStock, 0),
    alertLevel,
    alertHeadline: clampStr(raw.alertHeadline, 240),
  };
}

// -----------------------------------------------------------------------------
// 12. sgm_normative_procurement/{itemId}
// -----------------------------------------------------------------------------

export function sanitizeNormativeProcurementPayload(
  item: NormativeProcurementItem,
  actor: ProcuraActorIdentity
) {
  const id = toFirestoreDocId(item.id, 'pnorm');
  return {
    id,
    mutable: {
      code: clampStr(item.code, 64),
      packageId: clampStr(item.packageId, 64),
      title: clampStr(item.title, 240) || 'Requerimiento Normativo',
      normativeClause: clampStr(item.normaRefs, 160),
      tankTag: clampStr(item.tankTag, 32, 'Todos'),
      linkedOtCode: clampStr(item.linkedOts, 64),
      quantityLabel: clampStr(`${item.quantity} ${item.unit}`.trim(), 120),
      priority: clampStr(item.priority, 32, 'Alta'),
      stage: clampStr(item.stage, 48, 'solped'),
      supplierName: clampStr(item.supplierName, 200),
      ocNumber: clampStr(item.ocNumber, 64),
      targetDateYmd: clampStr(item.targetDateYmd, 20),
      deliveryLocation: clampStr(item.deliveryLocation, 160),
      qaRequirements: clampStr(item.qaRequirements, 1000),
      preservationSpec: clampStr(item.preservationSpec, 1000),
      checklist: (Array.isArray(item.checklist) ? item.checklist : [])
        .slice(0, 30)
        .map((c) => ({
          id: clampStr(c.id, 40),
          label: clampStr(c.label, 300),
          done: Boolean(c.done),
        })),
      notes: clampStr(item.notes, 1500),
      updatedAtIso: clampStr(item.updatedAtIso || new Date().toISOString(), 40),
      updatedByUid: actor.uid,
      updatedByName: clampStr(actor.name || 'Usuario SGM', 120) || 'Usuario SGM',
    },
  };
}

let cachedDefaultNormativeById: Map<string, NormativeProcurementItem> | null = null;
function getDefaultNormativeMap(): Map<string, NormativeProcurementItem> {
  if (!cachedDefaultNormativeById) {
    cachedDefaultNormativeById = new Map();
    buildDefaultNormativeProcurements().forEach((item) => {
      cachedDefaultNormativeById!.set(item.id, item);
    });
  }
  return cachedDefaultNormativeById;
}

export function hydrateNormativeProcurementFromDoc(
  docId: string,
  raw: Record<string, unknown>,
  localMap?: Map<string, NormativeProcurementItem>
): NormativeProcurementItem {
  const defaults = getDefaultNormativeMap().get(docId);
  const existing = localMap?.get(docId);
  const qtyLabel = clampStr(raw.quantityLabel, 120);
  const qtyMatch = /^(\d+(?:\.\d+)?)\s*(.*)$/.exec(qtyLabel);
  const parsedQty = qtyMatch ? Number(qtyMatch[1]) : defaults?.quantity ?? 1;
  const parsedUnit = qtyMatch && qtyMatch[2] ? qtyMatch[2].trim() : defaults?.unit ?? 'UND';

  return {
    id: docId,
    code: clampStr(raw.code, 64) || defaults?.code || docId,
    packageId: clampStr(
      raw.packageId,
      64,
      defaults?.packageId || 'aceros_mtr'
    ) as NormativeProcurementItem['packageId'],
    title: clampStr(raw.title, 240) || defaults?.title || docId,
    description: existing?.description || defaults?.description || clampStr(raw.qaRequirements, 1000),
    phaseId: existing?.phaseId || defaults?.phaseId || 'FASE_III',
    tankTag: clampStr(raw.tankTag, 32, 'Todos') as NormativeProcurementItem['tankTag'],
    linkedOts: clampStr(raw.linkedOtCode, 64) || defaults?.linkedOts || '',
    normaRefs: clampStr(raw.normativeClause, 160) || defaults?.normaRefs || 'API 653',
    quantity: existing?.quantity ?? (Number.isFinite(parsedQty) ? parsedQty : 1),
    unit: existing?.unit ?? parsedUnit,
    estimatedCostUsd: existing?.estimatedCostUsd ?? defaults?.estimatedCostUsd ?? 0,
    priority: clampStr(raw.priority, 32, 'Alta') as NormativeProcurementItem['priority'],
    stage: clampStr(raw.stage, 48, 'solped') as NormativeProcurementItem['stage'],
    supplierName: clampStr(raw.supplierName, 200),
    ocNumber: clampStr(raw.ocNumber, 64),
    targetDateYmd: clampStr(raw.targetDateYmd, 20),
    deliveryLocation: clampStr(raw.deliveryLocation, 160),
    qaRequirements: clampStr(raw.qaRequirements, 1000),
    preservationSpec: clampStr(raw.preservationSpec, 1000),
    checklist: Array.isArray(raw.checklist)
      ? (raw.checklist as NormativeProcurementItem['checklist'])
      : defaults?.checklist ?? [],
    notes: clampStr(raw.notes, 1500),
    ...(existing?.linkedConsumableId ?? defaults?.linkedConsumableId
      ? { linkedConsumableId: existing?.linkedConsumableId ?? defaults?.linkedConsumableId }
      : {}),
    ...(existing?.manualStockAvailable !== undefined
      ? { manualStockAvailable: existing.manualStockAvailable }
      : {}),
    ...(existing?.restockSyncedQty !== undefined
      ? { restockSyncedQty: existing.restockSyncedQty }
      : {}),
    ...(existing?.estimatedLeadTimeDays ?? defaults?.estimatedLeadTimeDays
      ? { estimatedLeadTimeDays: existing?.estimatedLeadTimeDays ?? defaults?.estimatedLeadTimeDays }
      : {}),
    ...(defaults ? {} : { isCustom: true }),
    updatedAtIso: clampStr(raw.updatedAtIso || new Date().toISOString(), 40),
  };
}

// -----------------------------------------------------------------------------
// 13. Corrective Reports & Hydrostatic Reports
// -----------------------------------------------------------------------------

function shrinkWitnessesForCloud<T extends { dataUrl?: string }>(
  list: T[] | undefined,
  maxItems = 24
): T[] {
  if (!Array.isArray(list)) return [];
  return list.slice(0, maxItems).map((item) => {
    const rawUrl = typeof item.dataUrl === 'string' ? item.dataUrl : '';
    const url = rawUrl.startsWith('data:') ? rawUrl : normalizeAssetMediaUrl(rawUrl);
    // Keep public asset URLs and reasonably sized inline data URLs (< 120KB each)
    const safeUrl = url.startsWith('data:') && url.length > 140_000 ? '' : url;
    return stripUndefinedDeep({
      ...item,
      dataUrl: safeUrl,
    });
  });
}

export function sanitizeCorrectiveReportPayload(
  rec: CorrectiveMaintenanceReportRecord,
  actor: ProcuraActorIdentity
) {
  const id = toFirestoreDocId(rec.id, 'corr');
  const cleanedRecord: Record<string, unknown> = stripUndefinedDeep({
    ...rec,
    pdfDataUrl: undefined,
    photoWitnesses: shrinkWitnessesForCloud(rec.photoWitnesses, 28),
  });
  delete cleanedRecord.pdfDataUrl;

  return {
    id,
    mutable: {
      code: clampStr(rec.code, 64),
      dateYmd: clampStr(rec.dateYmd, 20),
      asset: clampStr(rec.asset, 160),
      payload: clampMapKeys(cleanedRecord, 60),
      updatedByUid: actor.uid,
      updatedByName: clampStr(actor.name || 'Usuario SGM', 120) || 'Usuario SGM',
    },
  };
}

export function hydrateCorrectiveReportFromDoc(
  docId: string,
  raw: Record<string, unknown>
): CorrectiveMaintenanceReportRecord {
  const payload =
    raw.payload && typeof raw.payload === 'object'
      ? (raw.payload as Partial<CorrectiveMaintenanceReportRecord>)
      : {};
  const normalizedPhotos = Array.isArray(payload.photoWitnesses)
    ? payload.photoWitnesses.map((w) => ({
        ...w,
        dataUrl: normalizeAssetMediaUrl(w?.dataUrl),
      }))
    : payload.photoWitnesses;
  return {
    ...(payload as CorrectiveMaintenanceReportRecord),
    id: docId,
    code: clampStr(raw.code || payload.code, 64),
    dateYmd: clampStr(raw.dateYmd || payload.dateYmd, 20),
    asset: clampStr(raw.asset || payload.asset, 160),
    ...(normalizedPhotos !== undefined ? { photoWitnesses: normalizedPhotos } : {}),
  };
}

export function sanitizeHydrostaticReportPayload(
  rec: HydrostaticTestReportRecord,
  actor: ProcuraActorIdentity
) {
  const id = toFirestoreDocId(rec.id, 'pts');
  const cleanedRecord: Record<string, unknown> = stripUndefinedDeep({
    ...rec,
    witnesses: shrinkWitnessesForCloud(rec.witnesses, 16),
  });

  return {
    id,
    mutable: {
      ptsCode: clampStr(rec.ptsCode, 64),
      reportCode: clampStr(rec.reportCode, 64),
      tankId: clampStr(rec.tankId, 24),
      testResult: clampStr(rec.testResult, 48),
      executionDateYmd: clampStr(rec.executionDateYmd, 20),
      payload: clampMapKeys(cleanedRecord, 60),
      updatedByUid: actor.uid,
      updatedByName: clampStr(actor.name || 'Usuario SGM', 120) || 'Usuario SGM',
    },
  };
}

export function hydrateHydrostaticReportFromDoc(
  docId: string,
  raw: Record<string, unknown>
): HydrostaticTestReportRecord {
  const payload =
    raw.payload && typeof raw.payload === 'object'
      ? (raw.payload as Partial<HydrostaticTestReportRecord>)
      : {};
  return {
    ...(payload as HydrostaticTestReportRecord),
    id: docId,
    ptsCode: clampStr(raw.ptsCode || payload.ptsCode, 64),
    reportCode: clampStr(raw.reportCode || payload.reportCode, 64),
    tankId: normalizeTankId(clampStr(raw.tankId || payload.tankId, 24)),
    testResult: (clampStr(raw.testResult || payload.testResult, 48) ||
      'EN EJECUCIÓN') as HydrostaticTestReportRecord['testResult'],
    executionDateYmd: clampStr(raw.executionDateYmd || payload.executionDateYmd, 20),
  };
}

// -----------------------------------------------------------------------------
// 14. sgm_tpm_audit/{auditId} (docId: pd_guatire)
// -----------------------------------------------------------------------------

export function sanitizeTpmAuditPayload(
  audit: TpmAuditState,
  actor: ProcuraActorIdentity
) {
  const cleanFlows = (audit.recordedFlows || []).slice(0, 50).map((f) =>
    stripUndefinedDeep({
      ...f,
      // Trim frames to prevent Firestore 1MB document limit overflow
      previewFramesDataUrls: (f.previewFramesDataUrls || [])
        .filter((u) => typeof u === 'string' && u.length < 40_000)
        .slice(0, 2),
    })
  );

  return {
    plantName: clampStr(audit.plantName, 160),
    standardRef: clampStr(audit.standardRef, 160),
    lastAutoSyncIso: clampStr(audit.lastAutoSyncIso ?? '', 40),
    criticalEquipment: (audit.criticalEquipment || [])
      .slice(0, 100)
      .map((x) => stripUndefinedDeep(x) as unknown as Record<string, unknown>),
    extraSpares: (audit.extraSpares || [])
      .slice(0, 100)
      .map((x) => stripUndefinedDeep(x) as unknown as Record<string, unknown>),
    sparePhysicalCounts: clampMapKeys(
      audit.sparePhysicalCounts as unknown as Record<string, unknown>,
      150
    ),
    trainingRecords: (audit.trainingRecords || [])
      .slice(0, 100)
      .map((x) => stripUndefinedDeep(x) as unknown as Record<string, unknown>),
    tools: (audit.tools || [])
      .slice(0, 100)
      .map((x) => stripUndefinedDeep(x) as unknown as Record<string, unknown>),
    calibrations: (audit.calibrations || [])
      .slice(0, 100)
      .map((x) => stripUndefinedDeep(x) as unknown as Record<string, unknown>),
    monthlyReviews: (audit.monthlyReviews || [])
      .slice(0, 50)
      .map((x) => stripUndefinedDeep(x) as unknown as Record<string, unknown>),
    actionMinutes: (audit.actionMinutes || [])
      .slice(0, 80)
      .map((x) => stripUndefinedDeep(x) as unknown as Record<string, unknown>),
    preAuditChecklist: (audit.preAuditChecklist || [])
      .slice(0, 50)
      .map((x) => stripUndefinedDeep(x) as unknown as Record<string, unknown>),
    recordedFlows: cleanFlows as unknown as Record<string, unknown>[],
    preAuditLastSignedAt: clampStr(audit.preAuditLastSignedAt ?? '', 40),
    preAuditSignedBy: clampStr(audit.preAuditSignedBy, 120),
    updatedByUid: actor.uid,
    updatedByName: clampStr(actor.name || 'Usuario SGM', 120) || 'Usuario SGM',
  };
}

export function hydrateTpmAuditFromDoc(raw: Record<string, unknown>): TpmAuditState {
  return {
    plantName: clampStr(raw.plantName, 160) || INSTITUTIONAL_META.planta,
    standardRef: clampStr(raw.standardRef, 160) || 'IATF 16949 / ISO 9001:2015',
    lastAutoSyncIso:
      typeof raw.lastAutoSyncIso === 'string' && raw.lastAutoSyncIso
        ? raw.lastAutoSyncIso
        : null,
    criticalEquipment: Array.isArray(raw.criticalEquipment)
      ? (raw.criticalEquipment as TpmAuditState['criticalEquipment'])
      : [],
    extraSpares: Array.isArray(raw.extraSpares)
      ? (raw.extraSpares as TpmAuditState['extraSpares'])
      : [],
    sparePhysicalCounts:
      raw.sparePhysicalCounts && typeof raw.sparePhysicalCounts === 'object'
        ? (raw.sparePhysicalCounts as TpmAuditState['sparePhysicalCounts'])
        : {},
    trainingRecords: Array.isArray(raw.trainingRecords)
      ? (raw.trainingRecords as TpmAuditState['trainingRecords'])
      : [],
    tools: Array.isArray(raw.tools) ? (raw.tools as TpmAuditState['tools']) : [],
    calibrations: Array.isArray(raw.calibrations)
      ? (raw.calibrations as TpmAuditState['calibrations'])
      : [],
    monthlyReviews: Array.isArray(raw.monthlyReviews)
      ? (raw.monthlyReviews as TpmAuditState['monthlyReviews'])
      : [],
    actionMinutes: Array.isArray(raw.actionMinutes)
      ? (raw.actionMinutes as TpmAuditState['actionMinutes'])
      : [],
    preAuditChecklist: Array.isArray(raw.preAuditChecklist)
      ? (raw.preAuditChecklist as TpmAuditState['preAuditChecklist'])
      : [],
    recordedFlows: Array.isArray(raw.recordedFlows)
      ? (raw.recordedFlows as TpmAuditState['recordedFlows'])
      : [],
    preAuditLastSignedAt:
      typeof raw.preAuditLastSignedAt === 'string' && raw.preAuditLastSignedAt
        ? raw.preAuditLastSignedAt
        : null,
    preAuditSignedBy: clampStr(raw.preAuditSignedBy, 120),
  };
}

export function subscribeSgmTpmAudit(params: {
  onData: (
    audit: TpmAuditState | null,
    meta: { exists: boolean; fingerprint: string | null; lastEditorName: string | null }
  ) => void;
  onError?: (error: unknown) => void;
}): () => void {
  const ref = doc(db, 'sgm_tpm_audit', PROCURA_WORKSPACE_ID);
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
      params.onData(hydrateTpmAuditFromDoc(raw), {
        exists: true,
        fingerprint: fp,
        lastEditorName: editor,
      });
    },
    (error) => {
      params.onError?.(error);
      if (isTransientFirestoreOfflineError(error)) return;
      handleFirestoreError(error, OperationType.GET, `sgm_tpm_audit/${PROCURA_WORKSPACE_ID}`);
    }
  );
}

export async function saveSgmTpmAuditToFirestore(
  audit: TpmAuditState,
  actor: ProcuraActorIdentity,
  existsInCloudHint: boolean
): Promise<string> {
  const ref = doc(db, 'sgm_tpm_audit', PROCURA_WORKSPACE_ID);
  const mutable = sanitizeTpmAuditPayload(audit, actor);
  const fpObj = { ...mutable } as Record<string, unknown>;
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
    handleFirestoreError(error, OperationType.WRITE, `sgm_tpm_audit/${PROCURA_WORKSPACE_ID}`);
  }
}

// -----------------------------------------------------------------------------
// 15. Archivador Global: folders, files, blobs, movements
// -----------------------------------------------------------------------------

export function sanitizeArchiveFolderPayload(
  f: ArchiveFolderRecord,
  actor: ProcuraActorIdentity
) {
  const id = toFirestoreDocId(f.id, 'fld');
  return {
    id,
    mutable: {
      ownerId: clampStr(f.ownerId || 'dispositivo', 128),
      name: clampStr(f.name, 160) || 'Carpeta',
      description: clampStr(f.description, 500),
      category: clampStr(f.category, 40, 'personalizado'),
      parentId: clampStr(f.parentId || 'root', 128),
      color: clampStr(f.color || 'sky', 32),
      iconKey: clampStr(f.iconKey || 'folder', 32),
      sortOrder: clampNonNeg(f.sortOrder, 100),
      isSystemFolder: Boolean(f.isSystemFolder),
      systemKey: clampStr(f.systemKey, 80),
      createdAtIso: clampStr(f.createdAtIso || new Date().toISOString(), 40),
      updatedAtIso: clampStr(f.updatedAtIso || new Date().toISOString(), 40),
      syncedToCloud: true,
      updatedByUid: actor.uid,
      updatedByName: clampStr(actor.name || 'Usuario SGM', 120) || 'Usuario SGM',
    },
  };
}

export function hydrateArchiveFolderFromDoc(
  docId: string,
  raw: Record<string, unknown>
): ArchiveFolderRecord {
  return {
    id: docId,
    ownerId: clampStr(raw.ownerId, 128),
    name: clampStr(raw.name, 160),
    description: clampStr(raw.description, 500),
    category: clampStr(raw.category, 40, 'personalizado') as ArchiveFolderRecord['category'],
    parentId: clampStr(raw.parentId || 'root', 128),
    color: clampStr(raw.color || 'sky', 32),
    iconKey: clampStr(raw.iconKey || 'folder', 32),
    sortOrder: clampNonNeg(raw.sortOrder, 100),
    isSystemFolder: Boolean(raw.isSystemFolder),
    systemKey: clampStr(raw.systemKey, 80),
    createdAtIso: clampStr(raw.createdAtIso || new Date().toISOString(), 40),
    updatedAtIso: clampStr(raw.updatedAtIso || new Date().toISOString(), 40),
    syncedToCloud: true,
  };
}

export function sanitizeArchiveFilePayload(
  f: ArchiveFileRecord,
  actor: ProcuraActorIdentity
) {
  const id = toFirestoreDocId(f.id, 'fil');
  return {
    id,
    mutable: {
      ownerId: clampStr(f.ownerId || 'dispositivo', 128),
      folderId: clampStr(f.folderId, 128),
      name: clampStr(f.name, 240) || 'archivo',
      extension: clampStr(f.extension, 32),
      mimeType: clampStr(f.mimeType, 120),
      fileCategory: clampStr(f.fileCategory, 32, 'other'),
      sizeBytes: clampNonNeg(f.sizeBytes, 0),
      chunkCount: clampNonNeg(f.chunkCount, 1),
      tankTag: clampStr(f.tankTag, 32, 'General'),
      otCode: clampStr(f.otCode, 64),
      notes: clampStr(f.notes, 1000),
      sourceType: clampStr(f.sourceType, 32, 'user_upload'),
      uploadedByEmail: clampStr(f.uploadedByEmail, 160),
      createdAtIso: clampStr(f.createdAtIso || new Date().toISOString(), 40),
      updatedAtIso: clampStr(f.updatedAtIso || new Date().toISOString(), 40),
      syncedToCloud: true,
      updatedByUid: actor.uid,
      updatedByName: clampStr(actor.name || 'Usuario SGM', 120) || 'Usuario SGM',
    },
  };
}

export function hydrateArchiveFileFromDoc(
  docId: string,
  raw: Record<string, unknown>
): ArchiveFileRecord {
  return {
    id: docId,
    ownerId: clampStr(raw.ownerId, 128),
    folderId: clampStr(raw.folderId, 128),
    name: clampStr(raw.name, 240),
    extension: clampStr(raw.extension, 32),
    mimeType: clampStr(raw.mimeType, 120),
    fileCategory: clampStr(raw.fileCategory, 32, 'other') as ArchiveFileRecord['fileCategory'],
    sizeBytes: clampNonNeg(raw.sizeBytes, 0),
    chunkCount: clampNonNeg(raw.chunkCount, 1),
    tankTag: clampStr(raw.tankTag, 32, 'General'),
    otCode: clampStr(raw.otCode, 64),
    notes: clampStr(raw.notes, 1000),
    sourceType: clampStr(raw.sourceType, 32, 'user_upload') as ArchiveFileRecord['sourceType'],
    uploadedByEmail: clampStr(raw.uploadedByEmail, 160),
    createdAtIso: clampStr(raw.createdAtIso || new Date().toISOString(), 40),
    updatedAtIso: clampStr(raw.updatedAtIso || new Date().toISOString(), 40),
    syncedToCloud: true,
  };
}

export interface CloudArchiveBlobItem {
  fileId: string;
  mimeType: string;
  dataBase64: string;
}

export function sanitizeArchiveBlobPayload(
  item: CloudArchiveBlobItem,
  actor: ProcuraActorIdentity
) {
  if (!item.dataBase64 || item.dataBase64.length > 760_000) return null;
  const id = toFirestoreDocId(item.fileId, 'blob');
  return {
    id,
    mutable: {
      fileId: id,
      mimeType: clampStr(item.mimeType || 'application/octet-stream', 120),
      dataBase64: item.dataBase64,
      updatedByUid: actor.uid,
      updatedByName: clampStr(actor.name || 'Usuario SGM', 120) || 'Usuario SGM',
    },
  };
}

export function hydrateArchiveBlobFromDoc(
  docId: string,
  raw: Record<string, unknown>
): CloudArchiveBlobItem {
  return {
    fileId: clampStr(raw.fileId || docId, 128),
    mimeType: clampStr(raw.mimeType, 120) || 'application/octet-stream',
    dataBase64: typeof raw.dataBase64 === 'string' ? raw.dataBase64 : '',
  };
}

export function sanitizeArchiveMovementPayload(
  mov: ArchiveMovementRecord,
  actor: ProcuraActorIdentity
) {
  const id = toFirestoreDocId(mov.id, 'mov');
  return {
    id,
    mutable: {
      timestampIso: clampStr(mov.timestampIso, 40),
      action: clampStr(mov.action, 48),
      title: clampStr(mov.title, 240),
      detail: clampStr(mov.detail, 600),
      updatedByUid: actor.uid,
      updatedByName: clampStr(actor.name || 'Usuario SGM', 120) || 'Usuario SGM',
    },
  };
}

export function hydrateArchiveMovementFromDoc(
  docId: string,
  raw: Record<string, unknown>
): ArchiveMovementRecord {
  return {
    id: docId,
    timestampIso: clampStr(raw.timestampIso, 40),
    action: clampStr(raw.action, 48) as ArchiveMovementRecord['action'],
    title: clampStr(raw.title, 240),
    detail: clampStr(raw.detail, 600),
  };
}

// -----------------------------------------------------------------------------
// 16. sgm_ot_evidences/{evidenceId}
// -----------------------------------------------------------------------------

export interface CloudOtEvidenceItem {
  id: string;
  otCode: string;
  tank: TankId;
  modality: Modality;
  kind: 'image';
  title: string;
  notes: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  imageDataUrl: string;
}

export async function prepareEvidencesForCloudSync(
  records: EvidenceRecord[]
): Promise<CloudOtEvidenceItem[]> {
  const out: CloudOtEvidenceItem[] = [];
  for (const rec of records) {
    if (rec.kind !== 'image' || !(rec.blob instanceof Blob)) continue;
    const dataUrl = await downscaleImageBlobForCloud(rec.blob, 740_000);
    if (!dataUrl || dataUrl.length < 10 || dataUrl.length > 760_000) continue;
    out.push({
      id: rec.id,
      otCode: rec.otCode,
      tank: rec.tank,
      modality: rec.modality,
      kind: 'image',
      title: rec.title,
      notes: rec.notes,
      mimeType: rec.mimeType || 'image/jpeg',
      sizeBytes: rec.sizeBytes,
      createdAt: rec.createdAt,
      imageDataUrl: dataUrl,
    });
  }
  return out;
}

export function sanitizeOtEvidencePayload(
  item: CloudOtEvidenceItem,
  actor: ProcuraActorIdentity
) {
  if (!item.imageDataUrl || item.imageDataUrl.length < 10 || item.imageDataUrl.length > 760_000) {
    return null;
  }
  const id = toFirestoreDocId(item.id, 'ev');
  return {
    id,
    mutable: {
      otCode: clampStr(item.otCode, 64) || 'OT-GEN',
      tank: clampStr(item.tank, 24),
      modality: clampStr(item.modality, 32),
      kind: 'image',
      title: clampStr(item.title, 200),
      notes: clampStr(item.notes, 1000),
      mimeType: clampStr(item.mimeType || 'image/jpeg', 80),
      sizeBytes: clampNonNeg(item.sizeBytes, 0),
      createdAtIso: clampStr(item.createdAt || new Date().toISOString(), 40),
      imageDataUrl: item.imageDataUrl,
      updatedByUid: actor.uid,
      updatedByName: clampStr(actor.name || 'Usuario SGM', 120) || 'Usuario SGM',
    },
  };
}

export function hydrateOtEvidenceFromDoc(
  docId: string,
  raw: Record<string, unknown>
): EvidenceRecord | null {
  const dataUrl = typeof raw.imageDataUrl === 'string' ? raw.imageDataUrl : '';
  if (!dataUrl.startsWith('data:image/')) return null;
  const mime = clampStr(raw.mimeType, 80, 'image/jpeg');
  const blob = dataUrlToBlob(dataUrl, mime);
  return {
    id: docId,
    otCode: clampStr(raw.otCode, 64),
    tank: normalizeTankId(clampStr(raw.tank, 24)),
    modality: normalizeModality(clampStr(raw.modality, 32) as Modality),
    kind: 'image',
    title: clampStr(raw.title, 200),
    notes: clampStr(raw.notes, 1000),
    mimeType: mime,
    sizeBytes: blob.size || clampNonNeg(raw.sizeBytes, 0),
    createdAt: clampStr(raw.createdAtIso || new Date().toISOString(), 40),
    blob,
  };
}
