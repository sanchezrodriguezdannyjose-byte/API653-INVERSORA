import {
  EMPTY_ORDER_STATE,
  FieldStateMap,
  OrderFieldState,
  SignatureRole,
} from '../types/fieldState';

export const FIELD_STATE_STORAGE_KEY = 'sgm_api653_field_state_v1';
export const FIELD_STATE_BACKUP_KEY = 'sgm_api653_field_state_backup_v1';
export const FIELD_STATE_META_KEY = 'sgm_api653_field_state_meta_v1';
const SYNC_CHANNEL_NAME = 'sgm_api653_field_sync_v1';

interface PersistedFieldStateEnvelope {
  version: 2;
  updatedAt: string;
  revision: number;
  checksum: string;
  data: FieldStateMap;
}

export interface FieldSyncMeta {
  lastSyncedAt: string | null;
  revision: number;
  status: 'synced' | 'syncing' | 'error';
  persistedOrders: number;
  errorMessage?: string;
}

const SIGNATURE_ROLES: SignatureRole[] = ['residente', 'siaho', 'qaqc', 'frente'];

function fnv1aHash(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function sanitizeOrderFieldState(raw: unknown): OrderFieldState | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;

  const checkedSteps: Record<string, boolean> = {};
  if (obj.checkedSteps && typeof obj.checkedSteps === 'object' && !Array.isArray(obj.checkedSteps)) {
    Object.entries(obj.checkedSteps as Record<string, unknown>).forEach(([key, val]) => {
      if (val === true) {
        checkedSteps[key] = true;
      }
    });
  }

  const signatures: Record<SignatureRole, boolean> = {
    ...EMPTY_ORDER_STATE.signatures,
  };
  if (obj.signatures && typeof obj.signatures === 'object' && !Array.isArray(obj.signatures)) {
    const rawSigs = obj.signatures as Record<string, unknown>;
    SIGNATURE_ROLES.forEach((role) => {
      signatures[role] = rawSigs[role] === true;
    });
  }

  let signatureDetails: OrderFieldState['signatureDetails'];
  if (
    obj.signatureDetails &&
    typeof obj.signatureDetails === 'object' &&
    !Array.isArray(obj.signatureDetails)
  ) {
    const rawDetails = obj.signatureDetails as Record<string, unknown>;
    const cleanedDetails: NonNullable<OrderFieldState['signatureDetails']> = {};
    SIGNATURE_ROLES.forEach((role) => {
      const entry = rawDetails[role];
      if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
        const d = entry as Record<string, unknown>;
        if (typeof d.signedAt === 'string' && typeof d.signerName === 'string') {
          cleanedDetails[role] = {
            signedAt: d.signedAt,
            signerName: d.signerName,
            roleTitle: typeof d.roleTitle === 'string' ? d.roleTitle : '',
            certId: typeof d.certId === 'string' ? d.certId : '',
            verificationCode: typeof d.verificationCode === 'string' ? d.verificationCode : '',
          };
        }
      }
    });
    if (Object.keys(cleanedDetails).length > 0) {
      signatureDetails = cleanedDetails;
    }
  }

  const notes = typeof obj.notes === 'string' ? obj.notes : '';
  const executedHh =
    typeof obj.executedHh === 'number' &&
    Number.isFinite(obj.executedHh) &&
    obj.executedHh >= 0
      ? Math.round(obj.executedHh * 10) / 10
      : undefined;
  const needsReview = obj.needsReview === true;
  const dailyPlanDate =
    typeof obj.dailyPlanDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.dailyPlanDate)
      ? obj.dailyPlanDate
      : undefined;
  const dailyPriorityOrder =
    dailyPlanDate &&
    typeof obj.dailyPriorityOrder === 'number' &&
    Number.isFinite(obj.dailyPriorityOrder) &&
    obj.dailyPriorityOrder >= 1
      ? Math.round(obj.dailyPriorityOrder)
      : undefined;
  const assignedToId =
    typeof obj.assignedToId === 'string' && obj.assignedToId.trim()
      ? obj.assignedToId
      : undefined;
  const assignedToName =
    assignedToId && typeof obj.assignedToName === 'string' && obj.assignedToName.trim()
      ? obj.assignedToName
      : undefined;
  const lastKnownStatus =
    obj.lastKnownStatus === 'Programada' ||
    obj.lastKnownStatus === 'En Ejecución' ||
    obj.lastKnownStatus === 'Completada'
      ? obj.lastKnownStatus
      : undefined;
  const statusChangedAt =
    typeof obj.statusChangedAt === 'string' && !Number.isNaN(Date.parse(obj.statusChangedAt))
      ? obj.statusChangedAt
      : undefined;
  const updatedAt =
    typeof obj.updatedAt === 'string' && !Number.isNaN(Date.parse(obj.updatedAt))
      ? obj.updatedAt
      : undefined;

  let api653ClosureOverride: OrderFieldState['api653ClosureOverride'];
  if (
    obj.api653ClosureOverride &&
    typeof obj.api653ClosureOverride === 'object' &&
    !Array.isArray(obj.api653ClosureOverride)
  ) {
    const rawOv = obj.api653ClosureOverride as Record<string, unknown>;
    if (
      (rawOv.mode === 'justificacion_tecnica' || rawOv.mode === 'reparacion_previa') &&
      typeof rawOv.justification === 'string' &&
      rawOv.justification.trim().length > 0
    ) {
      api653ClosureOverride = {
        mode: rawOv.mode,
        justification: rawOv.justification.trim(),
        ...(typeof rawOv.repairRefOtOrCert === 'string' && rawOv.repairRefOtOrCert.trim()
          ? { repairRefOtOrCert: rawOv.repairRefOtOrCert.trim() }
          : {}),
        violationSummary:
          typeof rawOv.violationSummary === 'string' ? rawOv.violationSummary : '',
        approvedBy:
          typeof rawOv.approvedBy === 'string' && rawOv.approvedBy.trim()
            ? rawOv.approvedBy.trim()
            : 'Ingeniero Residente',
        recordedAt:
          typeof rawOv.recordedAt === 'string' && !Number.isNaN(Date.parse(rawOv.recordedAt))
            ? rawOv.recordedAt
            : new Date().toISOString(),
      };
    }
  }

  return {
    checkedSteps,
    signatures,
    ...(signatureDetails ? { signatureDetails } : {}),
    notes,
    executedHh,
    needsReview,
    dailyPlanDate,
    dailyPriorityOrder,
    assignedToId,
    assignedToName,
    ...(api653ClosureOverride ? { api653ClosureOverride } : {}),
    lastKnownStatus,
    statusChangedAt,
    updatedAt,
  };
}

export function isOrderStateEmpty(state: OrderFieldState): boolean {
  const hasSteps = Object.values(state.checkedSteps).some(Boolean);
  const hasSigs = Object.values(state.signatures).some(Boolean);
  const hasNotes = state.notes.trim().length > 0;
  const hasExecutedHh = typeof state.executedHh === 'number';
  const hasDailyPlan = Boolean(state.dailyPlanDate);
  const hasAssignee = Boolean(state.assignedToId);
  const hasApi653Override = Boolean(state.api653ClosureOverride);
  return (
    !hasSteps &&
    !hasSigs &&
    !hasNotes &&
    !hasExecutedHh &&
    !state.needsReview &&
    !hasDailyPlan &&
    !hasAssignee &&
    !hasApi653Override
  );
}

export function sanitizeFieldStateMap(raw: unknown): FieldStateMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: FieldStateMap = {};
  Object.entries(raw as Record<string, unknown>).forEach(([otCode, entry]) => {
    if (!otCode || typeof otCode !== 'string') return;
    const cleaned = sanitizeOrderFieldState(entry);
    if (cleaned && !isOrderStateEmpty(cleaned)) {
      result[otCode] = cleaned;
    }
  });
  return result;
}

function parseEnvelopeOrLegacy(rawText: string): {
  map: FieldStateMap;
  updatedAt: string | null;
  revision: number;
  checksumValid: boolean;
} | null {
  try {
    const parsed = JSON.parse(rawText) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;

    const candidate = parsed as Record<string, unknown>;
    if (
      candidate.version === 2 &&
      candidate.data &&
      typeof candidate.data === 'object' &&
      !Array.isArray(candidate.data)
    ) {
      const sanitized = sanitizeFieldStateMap(candidate.data);
      const serializedData = JSON.stringify(candidate.data);
      const expectedChecksum = fnv1aHash(serializedData);
      const checksumValid =
        typeof candidate.checksum === 'string' && candidate.checksum === expectedChecksum;
      const updatedAt =
        typeof candidate.updatedAt === 'string' && !Number.isNaN(Date.parse(candidate.updatedAt))
          ? candidate.updatedAt
          : null;
      const revision =
        typeof candidate.revision === 'number' && Number.isFinite(candidate.revision)
          ? candidate.revision
          : 1;
      return {
        map: sanitized,
        updatedAt,
        revision,
        checksumValid,
      };
    }

    // Backward compatibility with legacy v1 plain FieldStateMap JSON
    const legacyMap = sanitizeFieldStateMap(parsed);
    let latestMs = 0;
    let latestIso: string | null = null;
    Object.values(legacyMap).forEach((entry) => {
      if (entry.updatedAt) {
        const ms = Date.parse(entry.updatedAt);
        if (!Number.isNaN(ms) && ms > latestMs) {
          latestMs = ms;
          latestIso = entry.updatedAt;
        }
      }
    });

    return {
      map: legacyMap,
      updatedAt: latestIso,
      revision: Object.keys(legacyMap).length > 0 ? 1 : 0,
      checksumValid: true,
    };
  } catch {
    return null;
  }
}

export function mergeFieldStateMaps(
  current: FieldStateMap,
  incoming: FieldStateMap,
  incomingUpdatedAt?: string | null
): { merged: FieldStateMap; changed: boolean } {
  const allKeys = new Set([...Object.keys(current), ...Object.keys(incoming)]);
  const merged: FieldStateMap = {};
  let changed = false;
  const incomingEnvelopeMs =
    incomingUpdatedAt && !Number.isNaN(Date.parse(incomingUpdatedAt))
      ? Date.parse(incomingUpdatedAt)
      : 0;

  allKeys.forEach((otCode) => {
    const a = current[otCode];
    const b = incoming[otCode];

    if (a && !b) {
      const aMs = a.updatedAt ? Date.parse(a.updatedAt) : 0;
      const safeAMs = Number.isNaN(aMs) ? 0 : aMs;
      if (incomingEnvelopeMs > 0 && incomingEnvelopeMs >= safeAMs) {
        changed = true;
        return;
      }
      merged[otCode] = a;
      return;
    }
    if (!a && b) {
      merged[otCode] = b;
      changed = true;
      return;
    }
    if (!a || !b) return;

    const aMs = a.updatedAt ? Date.parse(a.updatedAt) : 0;
    const bMs = b.updatedAt ? Date.parse(b.updatedAt) : 0;
    const safeAMs = Number.isNaN(aMs) ? 0 : aMs;
    const safeBMs = Number.isNaN(bMs) ? 0 : bMs;

    if (safeBMs > safeAMs) {
      merged[otCode] = b;
      if (JSON.stringify(a) !== JSON.stringify(b)) {
        changed = true;
      }
    } else {
      merged[otCode] = a;
    }
  });

  return { merged, changed };
}

export function loadFieldStateWithRecovery(): {
  map: FieldStateMap;
  meta: FieldSyncMeta;
} {
  if (typeof window === 'undefined') {
    return {
      map: {},
      meta: {
        lastSyncedAt: null,
        revision: 0,
        status: 'synced',
        persistedOrders: 0,
      },
    };
  }

  let primaryParsed: ReturnType<typeof parseEnvelopeOrLegacy> = null;
  let backupParsed: ReturnType<typeof parseEnvelopeOrLegacy> = null;

  try {
    const rawPrimary = window.localStorage.getItem(FIELD_STATE_STORAGE_KEY);
    if (rawPrimary) primaryParsed = parseEnvelopeOrLegacy(rawPrimary);
  } catch {
    primaryParsed = null;
  }

  try {
    const rawBackup = window.localStorage.getItem(FIELD_STATE_BACKUP_KEY);
    if (rawBackup) backupParsed = parseEnvelopeOrLegacy(rawBackup);
  } catch {
    backupParsed = null;
  }

  let chosen = primaryParsed;
  if (
    (!primaryParsed || !primaryParsed.checksumValid) &&
    backupParsed &&
    backupParsed.checksumValid
  ) {
    chosen = backupParsed;
  } else if (primaryParsed && backupParsed && backupParsed.checksumValid) {
    // Merge if backup happens to have newer OT timestamps
    const { merged, changed } = mergeFieldStateMaps(primaryParsed.map, backupParsed.map);
    if (changed) {
      chosen = {
        map: merged,
        updatedAt: backupParsed.updatedAt ?? primaryParsed.updatedAt,
        revision: Math.max(primaryParsed.revision, backupParsed.revision),
        checksumValid: true,
      };
    }
  }

  let metaTimestamp = chosen?.updatedAt ?? null;
  try {
    const rawMeta = window.localStorage.getItem(FIELD_STATE_META_KEY);
    if (rawMeta) {
      const parsedMeta = JSON.parse(rawMeta) as { lastSyncedAt?: string };
      if (
        !metaTimestamp &&
        typeof parsedMeta.lastSyncedAt === 'string' &&
        !Number.isNaN(Date.parse(parsedMeta.lastSyncedAt))
      ) {
        metaTimestamp = parsedMeta.lastSyncedAt;
      }
    }
  } catch {
    // Ignore meta parse errors
  }

  const map = chosen?.map ?? {};
  return {
    map,
    meta: {
      lastSyncedAt: metaTimestamp,
      revision: chosen?.revision ?? 0,
      status: 'synced',
      persistedOrders: Object.keys(map).length,
    },
  };
}

export function persistFieldStateAtomically(
  map: FieldStateMap,
  previousRevision: number
): FieldSyncMeta {
  const cleaned = sanitizeFieldStateMap(map);
  const nowIso = new Date().toISOString();
  const nextRevision = previousRevision + 1;
  const serializedData = JSON.stringify(cleaned);
  const envelope: PersistedFieldStateEnvelope = {
    version: 2,
    updatedAt: nowIso,
    revision: nextRevision,
    checksum: fnv1aHash(serializedData),
    data: cleaned,
  };
  const envelopeJson = JSON.stringify(envelope);

  try {
    window.localStorage.setItem(FIELD_STATE_STORAGE_KEY, envelopeJson);

    // Read-back verification ensures storage wasn't silently truncated
    const readBack = window.localStorage.getItem(FIELD_STATE_STORAGE_KEY);
    if (readBack !== envelopeJson) {
      throw new Error('La verificación de escritura en localStorage no coincidió.');
    }

    // Write redundant backup + metadata mirror
    try {
      window.localStorage.setItem(FIELD_STATE_BACKUP_KEY, envelopeJson);
      window.localStorage.setItem(
        FIELD_STATE_META_KEY,
        JSON.stringify({ lastSyncedAt: nowIso, revision: nextRevision })
      );
    } catch {
      // Primary save already succeeded and verified; ignore backup quota failure
    }

    // Notify other open tabs on the same origin
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        const ch = new BroadcastChannel(SYNC_CHANNEL_NAME);
        ch.postMessage({
          type: 'FIELD_STATE_UPDATED',
          updatedAt: nowIso,
          revision: nextRevision,
        });
        ch.close();
      } catch {
        // Ignore BroadcastChannel errors
      }
    }

    return {
      lastSyncedAt: nowIso,
      revision: nextRevision,
      status: 'synced',
      persistedOrders: Object.keys(cleaned).length,
    };
  } catch (err) {
    return {
      lastSyncedAt: null,
      revision: previousRevision,
      status: 'error',
      persistedOrders: Object.keys(cleaned).length,
      errorMessage:
        err instanceof Error
          ? err.message
          : 'No se pudo guardar en localStorage (cuota o modo privado).',
    };
  }
}

export function resetFieldStateStorageToZero(): FieldSyncMeta {
  const nowIso = new Date().toISOString();
  const emptyEnvelope: PersistedFieldStateEnvelope = {
    version: 2,
    updatedAt: nowIso,
    revision: 0,
    checksum: fnv1aHash('{}'),
    data: {},
  };
  const envelopeJson = JSON.stringify(emptyEnvelope);

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(FIELD_STATE_STORAGE_KEY, envelopeJson);
      window.localStorage.setItem(FIELD_STATE_BACKUP_KEY, envelopeJson);
      window.localStorage.setItem(
        FIELD_STATE_META_KEY,
        JSON.stringify({ lastSyncedAt: nowIso, revision: 0 })
      );
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel(SYNC_CHANNEL_NAME);
        ch.postMessage({
          type: 'FIELD_STATE_UPDATED',
          updatedAt: nowIso,
          revision: 0,
        });
        ch.close();
      }
    } catch {
      // Ignore storage errors
    }
  }

  return {
    lastSyncedAt: nowIso,
    revision: 0,
    status: 'synced',
    persistedOrders: 0,
  };
}

export function subscribeCrossTabFieldSync(
  onExternalChange: (incoming: {
    map: FieldStateMap;
    updatedAt: string | null;
    revision: number;
  }) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  const handleStorage = (e: StorageEvent) => {
    if (e.key !== FIELD_STATE_STORAGE_KEY || !e.newValue) return;
    const parsed = parseEnvelopeOrLegacy(e.newValue);
    if (!parsed) return;
    onExternalChange({
      map: parsed.map,
      updatedAt: parsed.updatedAt,
      revision: parsed.revision,
    });
  };

  window.addEventListener('storage', handleStorage);

  let channel: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
      channel.onmessage = () => {
        const loaded = loadFieldStateWithRecovery();
        onExternalChange({
          map: loaded.map,
          updatedAt: loaded.meta.lastSyncedAt,
          revision: loaded.meta.revision,
        });
      };
    } catch {
      channel = null;
    }
  }

  return () => {
    window.removeEventListener('storage', handleStorage);
    if (channel) {
      channel.close();
    }
  };
}

export function formatSyncTimestampLabel(
  isoString: string | null,
  nowMs: number = Date.now()
): { shortTime: string; relative: string } {
  if (!isoString) {
    return {
      shortTime: 'Sin cambios locales',
      relative: 'Listo para guardar',
    };
  }

  const parsedMs = Date.parse(isoString);
  if (Number.isNaN(parsedMs)) {
    return {
      shortTime: 'Sincronizado',
      relative: '',
    };
  }

  const d = new Date(parsedMs);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const mo = String(d.getMonth() + 1).padStart(2, '0');

  const diffSec = Math.max(0, Math.floor((nowMs - parsedMs) / 1000));
  let relative = 'justo ahora';
  if (diffSec >= 5 && diffSec < 60) {
    relative = `hace ${diffSec} s`;
  } else if (diffSec >= 60 && diffSec < 3600) {
    relative = `hace ${Math.floor(diffSec / 60)} min`;
  } else if (diffSec >= 3600 && diffSec < 86400) {
    relative = `hace ${Math.floor(diffSec / 3600)} h`;
  } else if (diffSec >= 86400) {
    relative = `hace ${Math.floor(diffSec / 86400)} d`;
  }

  return {
    shortTime: `${dd}/${mo} ${hh}:${mm}:${ss}`,
    relative,
  };
}
