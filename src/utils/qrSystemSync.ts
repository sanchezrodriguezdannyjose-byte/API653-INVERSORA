import { INSTITUTIONAL_META, TankId, Modality } from '../data/activitiesData';
import { CustomActivityRecord, FieldStateMap, OrderFieldState } from '../types/fieldState';
import { PersonnelMember, RealHhOverrideMap } from '../types/personnel';
import { EppInspectionRecord, SiahoIncidentRecord, UnsafeActRecord } from '../types/siaho';
import {
  ConsumableInventoryOverride,
  DailyConsumptionLogEntry,
  ReplenishmentOrderRecord,
} from './consumablesInventory';
import { PersonnelAttendanceRecord } from './qrAttendance';
import { QaQualityReportRecord } from './qaReportPdf';
import { ScadaAlarmHistoryRecord } from './scadaAlarmHeatmap';
import { ProgramStartState } from '../components/ProgramStartModal';
import { BudgetRates } from '../components/modules/ProcurementBudgetPersonalViews';
import {
  EvidenceRecord,
  clearAllEvidences,
  listAllEvidences,
  saveEvidence,
} from './evidenceStorage';
import {
  TankApi653EvaluationsMap,
  normalizeLoadedTankApi653Map,
} from './api653SystemIntegration';

export interface SerializedEvidenceRecord {
  id: string;
  otCode: string;
  tank: TankId;
  modality: Modality;
  kind: 'image' | 'video';
  title: string;
  notes: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  base64Data: string;
}

export interface SystemSyncSnapshot {
  v: 1 | 2;
  packageId?: string;
  checksum?: string;
  generatedAt: string;
  senderName: string;
  programStartState: ProgramStartState;
  fieldStateMap: FieldStateMap;
  customActivities: CustomActivityRecord[];
  consumablesConfig: Record<string, ConsumableInventoryOverride>;
  bitacoraLogs: DailyConsumptionLogEntry[];
  siahoIncidents: SiahoIncidentRecord[];
  siahoUnsafeActs: UnsafeActRecord[];
  siahoEppInspections: EppInspectionRecord[];
  attendanceRecords: PersonnelAttendanceRecord[];
  qaReports: QaQualityReportRecord[];
  personnelRoster: PersonnelMember[];
  hiddenModules?: string[];
  procurementMap?: Record<string, boolean>;
  replenishmentOrders?: ReplenishmentOrderRecord[];
  budgetRates?: BudgetRates;
  realHhOverrides?: RealHhOverrideMap;
  dailyHhOverrides?: Record<string, number>;
  scadaAlarmHistory?: Record<TankId, ScadaAlarmHistoryRecord[]>;
  tankApi653Evaluations?: TankApi653EvaluationsMap;
  evidences?: SerializedEvidenceRecord[];
}

export interface TransferValidationResult {
  valid: boolean;
  error?: string;
  summary?: {
    packageId: string;
    otTracked: number;
    bitacoraCount: number;
    siahoCount: number;
    attendanceCount: number;
    qaReportsCount: number;
    customActivitiesCount: number;
    evidencesCount: number;
  };
}

export interface QrSyncPacketSet {
  mode: 'session' | 'single' | 'multi';
  rawEncoded: string;
  /** Full shareable URL / QR payload frames */
  qrFrames: string[];
  compressedBytes: number;
  packageId: string;
  sessionInfo?: {
    sessionId: string;
    accessToken: string;
    expiresAt: string;
    sizeBytes: number;
  };
  warningNote?: string;
  summary: {
    otTracked: number;
    bitacoraCount: number;
    siahoCount: number;
    attendanceCount: number;
    qaReportsCount: number;
    customActivitiesCount: number;
    evidencesCount: number;
  };
}

const SINGLE_PREFIX = 'SGM653SYNC1:';
const MULTI_PREFIX = 'SGM653SYNC2:';
const SESSION_PREFIX = 'SGM653SES:';
const MAX_SINGLE_QR_CHARS = 1500;
const MULTI_CHUNK_SIZE = 1050;
const SESSION_ID_REGEX = /^[a-f0-9]{16,32}$/;
const SESSION_TOKEN_REGEX = /^[a-f0-9]{16,64}$/;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function base64UrlToBytes(b64u: string): Uint8Array {
  const b64 = b64u.replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
  return base64ToBytes(b64 + pad);
}

async function computeChecksumHex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
      return Array.from(new Uint8Array(digest))
        .slice(0, 12)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      // Fallback if subtle digest fails
    }
  }
  let h = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i += 1) {
    h ^= bytes[i];
    h = Math.imul(h, 0x01000193);
  }
  return `fnv-${(h >>> 0).toString(16).padStart(8, '0')}`;
}

export function generateUniquePackageId(): string {
  const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `PKG-${Date.now().toString(36).toUpperCase()}-${rand}`;
}

async function compressString(plainText: string): Promise<{ tag: 'z' | 'r'; data: string }> {
  const inputBytes = new TextEncoder().encode(plainText);
  if (typeof CompressionStream !== 'undefined') {
    try {
      const cs = new CompressionStream('deflate-raw');
      const writer = cs.writable.getWriter();
      await writer.write(inputBytes as BufferSource);
      await writer.close();
      const compressedBuf = await new Response(cs.readable).arrayBuffer();
      const compressedBytes = new Uint8Array(compressedBuf);
      if (compressedBytes.length < inputBytes.length) {
        return { tag: 'z', data: bytesToBase64Url(compressedBytes) };
      }
    } catch {
      // Fallback to raw base64url if deflate-raw is unsupported
    }
  }
  return { tag: 'r', data: bytesToBase64Url(inputBytes) };
}

async function decompressString(tag: 'z' | 'r', data: string): Promise<string> {
  const bytes = base64UrlToBytes(data);
  if (tag === 'r') {
    return new TextDecoder().decode(bytes);
  }
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Este navegador no soporta descompresión QR (DecompressionStream).');
  }
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  await writer.write(bytes as BufferSource);
  await writer.close();
  const outBuf = await new Response(ds.readable).arrayBuffer();
  return new TextDecoder().decode(outBuf);
}

/**
 * Step 1: Package all registered app data (including IndexedDB photo/video witnesses)
 * into a single structured JSON block with unique packageId and integrity checksum.
 */
export async function packageAllAppDataForTransfer(
  baseSnapshot: SystemSyncSnapshot,
  includeMediaEvidences = true
): Promise<SystemSyncSnapshot> {
  let serializedEvidences: SerializedEvidenceRecord[] = [];

  if (includeMediaEvidences) {
    const rawEvidences = await listAllEvidences();
    const capped = rawEvidences.slice(0, 24);
    for (const ev of capped) {
      try {
        const buf = await ev.blob.arrayBuffer();
        if (buf.byteLength > 8 * 1024 * 1024) continue; // Skip >8MB single video clip
        serializedEvidences.push({
          id: ev.id,
          otCode: ev.otCode,
          tank: ev.tank,
          modality: ev.modality,
          kind: ev.kind,
          title: ev.title,
          notes: ev.notes,
          mimeType: ev.mimeType,
          sizeBytes: ev.sizeBytes,
          createdAt: ev.createdAt,
          base64Data: bytesToBase64(new Uint8Array(buf)),
        });
      } catch {
        // Skip unreadable blob cleanly
      }
    }
  }

  const normalizedStartState: ProgramStartState = {
    isStarted: Boolean(baseSnapshot.programStartState.isStarted),
    startDate: baseSnapshot.programStartState.startDate,
    startedAt: baseSnapshot.programStartState.startedAt ?? null,
  };
  const packageId = baseSnapshot.packageId ?? generateUniquePackageId();
  const bodyForHash = JSON.stringify({
    programStartState: normalizedStartState,
    fieldStateMap: baseSnapshot.fieldStateMap,
    customActivities: baseSnapshot.customActivities,
    bitacoraLogs: baseSnapshot.bitacoraLogs,
    siahoIncidents: baseSnapshot.siahoIncidents,
    attendanceRecords: baseSnapshot.attendanceRecords,
    qaReports: baseSnapshot.qaReports,
    tankApi653Evaluations: baseSnapshot.tankApi653Evaluations,
    evidencesCount: serializedEvidences.length,
  });
  const checksum = await computeChecksumHex(bodyForHash);

  return {
    ...baseSnapshot,
    v: 2,
    packageId,
    checksum,
    generatedAt: new Date().toISOString(),
    evidences: serializedEvidences,
  };
}

/**
 * Step 4 Validator: Verify completeness and integrity of any imported package.
 */
export async function validateSyncSnapshot(
  raw: unknown
): Promise<TransferValidationResult & { snapshot?: SystemSyncSnapshot }> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, error: 'El bloque de datos recibido no tiene formato JSON válido.' };
  }

  const candidate = raw as Partial<SystemSyncSnapshot>;
  if (candidate.v !== 1 && candidate.v !== 2) {
    return { valid: false, error: 'Versión de paquete de transferencia no compatible.' };
  }
  if (
    !candidate.programStartState ||
    typeof candidate.programStartState.startDate !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(candidate.programStartState.startDate)
  ) {
    return {
      valid: false,
      error: 'Falta la configuración de fecha de inicio de campaña en el paquete.',
    };
  }
  if (!candidate.fieldStateMap || typeof candidate.fieldStateMap !== 'object') {
    return {
      valid: false,
      error: 'Falta el mapa de órdenes de trabajo (fieldStateMap) en el paquete.',
    };
  }

  const normalized: SystemSyncSnapshot = {
    v: candidate.v,
    packageId: candidate.packageId || 'PKG-LEGACY',
    checksum: candidate.checksum,
    generatedAt:
      typeof candidate.generatedAt === 'string'
        ? candidate.generatedAt
        : new Date().toISOString(),
    senderName:
      typeof candidate.senderName === 'string' && candidate.senderName.trim()
        ? candidate.senderName
        : 'Dispositivo Emisor',
    programStartState: {
      isStarted: Boolean(candidate.programStartState.isStarted),
      startDate: candidate.programStartState.startDate,
      startedAt: candidate.programStartState.startedAt ?? null,
    },
    fieldStateMap: candidate.fieldStateMap,
    customActivities: Array.isArray(candidate.customActivities) ? candidate.customActivities : [],
    consumablesConfig:
      candidate.consumablesConfig && typeof candidate.consumablesConfig === 'object'
        ? candidate.consumablesConfig
        : {},
    bitacoraLogs: Array.isArray(candidate.bitacoraLogs) ? candidate.bitacoraLogs : [],
    siahoIncidents: Array.isArray(candidate.siahoIncidents) ? candidate.siahoIncidents : [],
    siahoUnsafeActs: Array.isArray(candidate.siahoUnsafeActs) ? candidate.siahoUnsafeActs : [],
    siahoEppInspections: Array.isArray(candidate.siahoEppInspections)
      ? candidate.siahoEppInspections
      : [],
    attendanceRecords: Array.isArray(candidate.attendanceRecords)
      ? candidate.attendanceRecords
      : [],
    qaReports: Array.isArray(candidate.qaReports) ? candidate.qaReports : [],
    personnelRoster: Array.isArray(candidate.personnelRoster) ? candidate.personnelRoster : [],
    hiddenModules: Array.isArray(candidate.hiddenModules) ? candidate.hiddenModules : [],
    procurementMap:
      candidate.procurementMap && typeof candidate.procurementMap === 'object'
        ? candidate.procurementMap
        : {},
    replenishmentOrders: Array.isArray(candidate.replenishmentOrders)
      ? candidate.replenishmentOrders
      : [],
    budgetRates: candidate.budgetRates,
    realHhOverrides:
      candidate.realHhOverrides && typeof candidate.realHhOverrides === 'object'
        ? candidate.realHhOverrides
        : {},
    dailyHhOverrides:
      candidate.dailyHhOverrides && typeof candidate.dailyHhOverrides === 'object'
        ? candidate.dailyHhOverrides
        : {},
    scadaAlarmHistory: candidate.scadaAlarmHistory,
    tankApi653Evaluations: candidate.tankApi653Evaluations
      ? normalizeLoadedTankApi653Map(candidate.tankApi653Evaluations)
      : undefined,
    evidences: Array.isArray(candidate.evidences) ? candidate.evidences : [],
  };

  if (normalized.v === 2 && normalized.checksum) {
    const bodyForHash = JSON.stringify({
      programStartState: normalized.programStartState,
      fieldStateMap: normalized.fieldStateMap,
      customActivities: normalized.customActivities,
      bitacoraLogs: normalized.bitacoraLogs,
      siahoIncidents: normalized.siahoIncidents,
      attendanceRecords: normalized.attendanceRecords,
      qaReports: normalized.qaReports,
      evidencesCount: normalized.evidences?.length ?? 0,
    });
    const expected = await computeChecksumHex(bodyForHash);
    if (expected !== normalized.checksum) {
      return {
        valid: false,
        error: 'La verificación de integridad (checksum) falló: el paquete puede estar incompleto o dañado.',
      };
    }
  }

  return {
    valid: true,
    snapshot: normalized,
    summary: {
      packageId: normalized.packageId ?? 'PKG-SYNC',
      otTracked: Object.keys(normalized.fieldStateMap).length,
      bitacoraCount: normalized.bitacoraLogs.length,
      siahoCount:
        normalized.siahoIncidents.length +
        normalized.siahoUnsafeActs.length +
        normalized.siahoEppInspections.length,
      attendanceCount: normalized.attendanceRecords.length,
      qaReportsCount: normalized.qaReports.length,
      customActivitiesCount: normalized.customActivities.length,
      evidencesCount: normalized.evidences?.length ?? 0,
    },
  };
}

/**
 * Step 4 Persistence: Save imported binary photos/videos into IndexedDB without duplicating existing IDs.
 */
export async function importEvidencesWithoutDuplicates(
  incoming: SerializedEvidenceRecord[],
  mode: 'merge' | 'replace'
): Promise<{ added: number; skippedDuplicates: number }> {
  if (mode === 'replace') {
    await clearAllEvidences();
  }
  if (!incoming || incoming.length === 0) {
    return { added: 0, skippedDuplicates: 0 };
  }

  const existing = mode === 'replace' ? [] : await listAllEvidences();
  const existingIds = new Set(existing.map((e) => e.id));

  let added = 0;
  let skippedDuplicates = 0;

  for (const item of incoming) {
    if (!item || typeof item.id !== 'string' || !item.base64Data) continue;
    if (existingIds.has(item.id)) {
      skippedDuplicates += 1;
      continue;
    }

    const safeMime =
      typeof item.mimeType === 'string' &&
      (item.mimeType.startsWith('image/') || item.mimeType.startsWith('video/'))
        ? item.mimeType
        : 'image/jpeg';

    try {
      const bytes = base64ToBytes(item.base64Data);
      const blob = new Blob([bytes as BlobPart], { type: safeMime });
      const record: EvidenceRecord = {
        id: item.id,
        otCode: item.otCode,
        tank: item.tank,
        modality: item.modality,
        kind: item.kind === 'video' ? 'video' : 'image',
        title: String(item.title || 'Testigo importado').slice(0, 120),
        notes: String(item.notes || '').slice(0, 400),
        mimeType: safeMime,
        sizeBytes: blob.size,
        createdAt: item.createdAt || new Date().toISOString(),
        blob,
      };
      await saveEvidence(record);
      existingIds.add(item.id);
      added += 1;
    } catch {
      // Skip malformed binary entry safely
    }
  }

  return { added, skippedDuplicates };
}

interface CompactOrderTuple {
  c?: string[];
  s?: string;
  h?: number;
  r?: 1;
  n?: string;
  ai?: string;
  an?: string;
  dp?: string;
  do?: number;
  u?: string;
}

interface CompactWireSnapshot {
  v: 1;
  pid?: string;
  g: string;
  sn: string;
  ps: ProgramStartState;
  fs: Record<string, CompactOrderTuple>;
  ca?: CustomActivityRecord[];
  cc?: Record<string, ConsumableInventoryOverride>;
  bl?: DailyConsumptionLogEntry[];
  si?: SiahoIncidentRecord[];
  sa?: UnsafeActRecord[];
  se?: EppInspectionRecord[];
  ar?: PersonnelAttendanceRecord[];
  qa?: QaQualityReportRecord[];
  pr?: PersonnelMember[];
  hm?: string[];
  pm?: Record<string, boolean>;
  ro?: ReplenishmentOrderRecord[];
  br?: BudgetRates;
  rh?: RealHhOverrideMap;
  dh?: Record<string, number>;
  sh?: Record<TankId, ScadaAlarmHistoryRecord[]>;
  a6?: TankApi653EvaluationsMap;
}

function packSnapshot(snapshot: SystemSyncSnapshot): CompactWireSnapshot {
  const fs: Record<string, CompactOrderTuple> = {};
  Object.entries(snapshot.fieldStateMap).forEach(([otCode, st]) => {
    const checkedKeys = Object.entries(st.checkedSteps || {})
      .filter(([, val]) => Boolean(val))
      .map(([k]) => k);
    const sigMask = `${st.signatures?.residente ? '1' : '0'}${st.signatures?.siaho ? '1' : '0'}${
      st.signatures?.qaqc ? '1' : '0'
    }${st.signatures?.frente ? '1' : '0'}`;

    const hasContent =
      checkedKeys.length > 0 ||
      sigMask !== '0000' ||
      typeof st.executedHh === 'number' ||
      Boolean(st.needsReview) ||
      Boolean(st.notes?.trim()) ||
      Boolean(st.assignedToId) ||
      Boolean(st.dailyPlanDate);

    if (!hasContent) return;

    const tuple: CompactOrderTuple = {};
    if (checkedKeys.length > 0) tuple.c = checkedKeys;
    if (sigMask !== '0000') tuple.s = sigMask;
    if (typeof st.executedHh === 'number') tuple.h = st.executedHh;
    if (st.needsReview) tuple.r = 1;
    if (st.notes?.trim()) tuple.n = st.notes.trim().slice(0, 600);
    if (st.assignedToId) tuple.ai = st.assignedToId;
    if (st.assignedToName) tuple.an = st.assignedToName;
    if (st.dailyPlanDate) tuple.dp = st.dailyPlanDate;
    if (typeof st.dailyPriorityOrder === 'number') tuple.do = st.dailyPriorityOrder;
    if (st.updatedAt) tuple.u = st.updatedAt;
    fs[otCode] = tuple;
  });

  const wire: CompactWireSnapshot = {
    v: 1,
    pid: snapshot.packageId,
    g: snapshot.generatedAt,
    sn: snapshot.senderName,
    ps: snapshot.programStartState,
    fs,
  };
  if (snapshot.customActivities.length > 0) wire.ca = snapshot.customActivities;
  if (Object.keys(snapshot.consumablesConfig).length > 0) wire.cc = snapshot.consumablesConfig;
  if (snapshot.bitacoraLogs.length > 0) wire.bl = snapshot.bitacoraLogs.slice(0, 60);
  if (snapshot.siahoIncidents.length > 0) wire.si = snapshot.siahoIncidents.slice(0, 40);
  if (snapshot.siahoUnsafeActs.length > 0) wire.sa = snapshot.siahoUnsafeActs.slice(0, 40);
  if (snapshot.siahoEppInspections.length > 0) wire.se = snapshot.siahoEppInspections.slice(0, 40);
  if (snapshot.attendanceRecords.length > 0) wire.ar = snapshot.attendanceRecords.slice(0, 60);
  if (snapshot.qaReports.length > 0) wire.qa = snapshot.qaReports.slice(0, 96);
  if (snapshot.personnelRoster.length > 0) wire.pr = snapshot.personnelRoster;
  if (snapshot.hiddenModules && snapshot.hiddenModules.length > 0) wire.hm = snapshot.hiddenModules;
  if (snapshot.procurementMap && Object.keys(snapshot.procurementMap).length > 0) {
    wire.pm = snapshot.procurementMap;
  }
  if (snapshot.replenishmentOrders && snapshot.replenishmentOrders.length > 0) {
    wire.ro = snapshot.replenishmentOrders.slice(0, 40);
  }
  if (snapshot.budgetRates) {
    const br = snapshot.budgetRates;
    const hasRates =
      Object.keys(br.hhRates).length > 0 ||
      br.materialesPorTanque > 0 ||
      br.equiposPorTanque > 0 ||
      br.ndtExternosPorTanque > 0;
    if (hasRates) wire.br = br;
  }
  if (snapshot.realHhOverrides && Object.keys(snapshot.realHhOverrides).length > 0) {
    wire.rh = snapshot.realHhOverrides;
  }
  if (snapshot.dailyHhOverrides && Object.keys(snapshot.dailyHhOverrides).length > 0) {
    wire.dh = snapshot.dailyHhOverrides;
  }
  if (snapshot.scadaAlarmHistory) {
    const hasScada = Object.values(snapshot.scadaAlarmHistory).some((arr) => arr.length > 0);
    if (hasScada) {
      const compactHistory = {} as Record<TankId, typeof snapshot.scadaAlarmHistory[TankId]>;
      INSTITUTIONAL_META.tanques.forEach((tankId) => {
        compactHistory[tankId] = (snapshot.scadaAlarmHistory?.[tankId] ?? []).slice(0, 40);
      });
      wire.sh = compactHistory;
    }
  }
  if (snapshot.tankApi653Evaluations) {
    const hasEval = Object.values(snapshot.tankApi653Evaluations).some(
      (rec) =>
        rec &&
        (Object.values(rec.evaluatedSteps || {}).some(Boolean) ||
          Boolean(rec.updatedAt) ||
          (rec.syncedOtCodes && rec.syncedOtCodes.length > 0))
    );
    if (hasEval) {
      wire.a6 = snapshot.tankApi653Evaluations;
    }
  }
  return wire;
}

function unpackSnapshot(wire: CompactWireSnapshot): SystemSyncSnapshot {
  const fieldStateMap: FieldStateMap = {};
  Object.entries(wire.fs || {}).forEach(([otCode, tuple]) => {
    const checkedSteps: Record<string, boolean> = {};
    (tuple.c ?? []).forEach((k) => {
      checkedSteps[k] = true;
    });
    const mask = tuple.s ?? '0000';
    const order: OrderFieldState = {
      checkedSteps,
      signatures: {
        residente: mask[0] === '1',
        siaho: mask[1] === '1',
        qaqc: mask[2] === '1',
        frente: mask[3] === '1',
      },
      executedHh: typeof tuple.h === 'number' ? tuple.h : undefined,
      needsReview: tuple.r === 1,
      notes: tuple.n ?? '',
      assignedToId: tuple.ai,
      assignedToName: tuple.an,
      dailyPlanDate: tuple.dp,
      dailyPriorityOrder: tuple.do,
      updatedAt: tuple.u ?? wire.g,
    };
    fieldStateMap[otCode] = order;
  });

  return {
    v: 1,
    packageId: wire.pid ?? 'PKG-QR',
    generatedAt: wire.g,
    senderName: wire.sn || 'Operador SGM',
    programStartState: wire.ps,
    fieldStateMap,
    customActivities: wire.ca ?? [],
    consumablesConfig: wire.cc ?? {},
    bitacoraLogs: wire.bl ?? [],
    siahoIncidents: wire.si ?? [],
    siahoUnsafeActs: wire.sa ?? [],
    siahoEppInspections: wire.se ?? [],
    attendanceRecords: wire.ar ?? [],
    qaReports: wire.qa ?? [],
    personnelRoster: wire.pr ?? [],
    hiddenModules: wire.hm ?? [],
    procurementMap: wire.pm ?? {},
    replenishmentOrders: wire.ro ?? [],
    budgetRates: wire.br,
    realHhOverrides: wire.rh ?? {},
    dailyHhOverrides: wire.dh ?? {},
    scadaAlarmHistory: wire.sh,
    tankApi653Evaluations: wire.a6 ? normalizeLoadedTankApi653Map(wire.a6) : undefined,
    evidences: [],
  };
}

/**
 * Step 2 Upload: Store full JSON package (with images/files) in temporary backend session store
 * and return compact session link to put in the QR code.
 */
async function uploadPackageToTempSession(pkg: SystemSyncSnapshot): Promise<{
  sessionId: string;
  accessToken: string;
  expiresAt: string;
  sizeBytes: number;
}> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch('/api/qr-transfer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        payload: {
          schema: 'SGM_API653_TRANSFER_V2',
          v: 2,
          packageId: pkg.packageId,
          checksum: pkg.checksum,
          generatedAt: pkg.generatedAt,
          senderName: pkg.senderName,
          records: {
            programStartState: pkg.programStartState,
            fieldStateMap: pkg.fieldStateMap,
            customActivities: pkg.customActivities,
            consumablesConfig: pkg.consumablesConfig,
            bitacoraLogs: pkg.bitacoraLogs,
            siahoIncidents: pkg.siahoIncidents,
            siahoUnsafeActs: pkg.siahoUnsafeActs,
            siahoEppInspections: pkg.siahoEppInspections,
            attendanceRecords: pkg.attendanceRecords,
            qaReports: pkg.qaReports,
            personnelRoster: pkg.personnelRoster,
            hiddenModules: pkg.hiddenModules ?? [],
            procurementMap: pkg.procurementMap ?? {},
            replenishmentOrders: pkg.replenishmentOrders ?? [],
            budgetRates: pkg.budgetRates,
            realHhOverrides: pkg.realHhOverrides ?? {},
            dailyHhOverrides: pkg.dailyHhOverrides ?? {},
            scadaAlarmHistory: pkg.scadaAlarmHistory,
            tankApi653Evaluations: pkg.tankApi653Evaluations,
            evidences: pkg.evidences ?? [],
          },
        },
      }),
    });

    const data = (await response.json().catch(() => null)) as {
      ok?: boolean;
      sessionId?: string;
      accessToken?: string;
      expiresAt?: string;
      sizeBytes?: number;
      error?: string;
    } | null;

    if (!response.ok || !data?.ok || !data.sessionId || !data.accessToken) {
      throw new Error(data?.error || 'Error subiendo datos al almacenamiento temporal.');
    }

    return {
      sessionId: data.sessionId,
      accessToken: data.accessToken,
      expiresAt: data.expiresAt || '',
      sizeBytes: data.sizeBytes || 0,
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

/**
 * Step 3 Download: Retrieve package from temporary session storage using sessionId & token from QR.
 */
export async function fetchTransferPackageFromSession(
  sessionId: string,
  accessToken: string
): Promise<{ ok: true; snapshot: SystemSyncSnapshot } | { ok: false; error: string }> {
  if (!SESSION_ID_REGEX.test(sessionId) || !SESSION_TOKEN_REGEX.test(accessToken)) {
    return {
      ok: false,
      error: 'El código de sesión QR no cumple el formato de seguridad esperado.',
    };
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(
      `/api/qr-transfer/${encodeURIComponent(sessionId)}?token=${encodeURIComponent(accessToken)}`,
      { method: 'GET', signal: controller.signal }
    );
    const data = (await response.json().catch(() => null)) as {
      ok?: boolean;
      error?: string;
      payload?: {
        v?: number;
        packageId?: string;
        checksum?: string;
        generatedAt?: string;
        senderName?: string;
        records?: Partial<SystemSyncSnapshot>;
      };
    } | null;

    if (!response.ok || !data?.ok || !data.payload) {
      return {
        ok: false,
        error:
          data?.error ||
          'No se pudo descargar el paquete desde el almacenamiento temporal (sesión expirada o inexistente).',
      };
    }

    const p = data.payload;
    const r = (p.records ?? p) as Partial<SystemSyncSnapshot>;
    const candidate: SystemSyncSnapshot = {
      v: 2,
      packageId: p.packageId ?? r.packageId,
      checksum: p.checksum ?? r.checksum,
      generatedAt: p.generatedAt ?? r.generatedAt ?? new Date().toISOString(),
      senderName: p.senderName ?? r.senderName ?? 'Dispositivo Emisor',
      programStartState: r.programStartState!,
      fieldStateMap: r.fieldStateMap!,
      customActivities: r.customActivities ?? [],
      consumablesConfig: r.consumablesConfig ?? {},
      bitacoraLogs: r.bitacoraLogs ?? [],
      siahoIncidents: r.siahoIncidents ?? [],
      siahoUnsafeActs: r.siahoUnsafeActs ?? [],
      siahoEppInspections: r.siahoEppInspections ?? [],
      attendanceRecords: r.attendanceRecords ?? [],
      qaReports: r.qaReports ?? [],
      personnelRoster: r.personnelRoster ?? [],
      hiddenModules: r.hiddenModules ?? [],
      procurementMap: r.procurementMap ?? {},
      replenishmentOrders: r.replenishmentOrders ?? [],
      budgetRates: r.budgetRates,
      realHhOverrides: r.realHhOverrides ?? {},
      dailyHhOverrides: r.dailyHhOverrides ?? {},
      scadaAlarmHistory: r.scadaAlarmHistory,
      tankApi653Evaluations: r.tankApi653Evaluations
        ? normalizeLoadedTankApi653Map(r.tankApi653Evaluations)
        : undefined,
      evidences: r.evidences ?? [],
    };

    const validation = await validateSyncSnapshot(candidate);
    if (!validation.valid || !validation.snapshot) {
      return {
        ok: false,
        error: validation.error || 'El paquete descargado está incompleto o corrupto.',
      };
    }

    return { ok: true, snapshot: validation.snapshot };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      error: isAbort
        ? 'Tiempo de espera agotado al descargar la sesión QR. Verifique la señal de red e intente de nuevo.'
        : 'Sin conexión al servidor de transferencia temporal. Verifique su red o use el QR directo sin imágenes.',
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

/**
 * Step 2 Main Builder: Automatically uploads heavy/media packages to temporary session store
 * and puts ONLY the session URL/code in the QR; uses compressed direct QR for lightweight offline payloads.
 */
export async function buildQrSyncPackets(
  baseSnapshot: SystemSyncSnapshot,
  appBaseUrl?: string,
  preferSessionCloud = false
): Promise<QrSyncPacketSet> {
  const fullPkg = await packageAllAppDataForTransfer(baseSnapshot, true);
  const wire = packSnapshot(fullPkg);
  const jsonStr = JSON.stringify(wire);
  const { tag, data } = await compressString(jsonStr);
  const rawEncoded = `${SINGLE_PREFIX}${tag}:${data}`;

  const summary = {
    otTracked: Object.keys(wire.fs).length,
    bitacoraCount: wire.bl?.length ?? 0,
    siahoCount:
      (wire.si?.length ?? 0) + (wire.sa?.length ?? 0) + (wire.se?.length ?? 0),
    attendanceCount: wire.ar?.length ?? 0,
    qaReportsCount: wire.qa?.length ?? 0,
    customActivitiesCount: wire.ca?.length ?? 0,
    evidencesCount: fullPkg.evidences?.length ?? 0,
  };

  const singleUrlCandidate = appBaseUrl
    ? `${appBaseUrl}?sgm_sync=${encodeURIComponent(`${tag}:${data}`)}`
    : rawEncoded;

  const hasBinaryFiles = summary.evidencesCount > 0;
  const isHeavyPayload = singleUrlCandidate.length > MAX_SINGLE_QR_CHARS;

  // Step 2 Rule: If payload has images/files or is heavy (or session preferred), upload first & encode ONLY session link in QR
  if (hasBinaryFiles || isHeavyPayload || preferSessionCloud) {
    try {
      const session = await uploadPackageToTempSession(fullPkg);
      const sessionTokenPair = `${session.sessionId}.${session.accessToken}`;
      const qrFrame = appBaseUrl
        ? `${appBaseUrl}?sgm_session=${sessionTokenPair}`
        : `${SESSION_PREFIX}${session.sessionId}:${session.accessToken}`;

      return {
        mode: 'session',
        rawEncoded: `${SESSION_PREFIX}${session.sessionId}:${session.accessToken}`,
        qrFrames: [qrFrame],
        compressedBytes: session.sizeBytes,
        packageId: fullPkg.packageId ?? generateUniquePackageId(),
        sessionInfo: session,
        summary,
      };
    } catch {
      // Offline / unreachable server fallback for lightweight text/records
      if (hasBinaryFiles) {
        // Re-encode text/records cleanly if offline and warn user
        const fallbackFrames = buildOfflineFallbackFrames(
          singleUrlCandidate,
          rawEncoded,
          tag,
          data
        );
        return {
          mode: fallbackFrames.length === 1 ? 'single' : 'multi',
          rawEncoded,
          qrFrames: fallbackFrames,
          compressedBytes: rawEncoded.length,
          packageId: fullPkg.packageId ?? generateUniquePackageId(),
          warningNote:
            'Modo sin conexión: se empaquetaron todos los registros sin archivos binarios pesados. Conéctese para incluir fotos/videos mediante enlace de sesión.',
          summary: { ...summary, evidencesCount: 0 },
        };
      }
    }
  }

  if (singleUrlCandidate.length <= MAX_SINGLE_QR_CHARS) {
    return {
      mode: 'single',
      rawEncoded,
      qrFrames: [singleUrlCandidate],
      compressedBytes: rawEncoded.length,
      packageId: fullPkg.packageId ?? generateUniquePackageId(),
      summary,
    };
  }

  const fallbackFrames = buildOfflineFallbackFrames(singleUrlCandidate, rawEncoded, tag, data);
  return {
    mode: fallbackFrames.length === 1 ? 'single' : 'multi',
    rawEncoded,
    qrFrames: fallbackFrames,
    compressedBytes: rawEncoded.length,
    packageId: fullPkg.packageId ?? generateUniquePackageId(),
    summary,
  };
}

function buildOfflineFallbackFrames(
  singleUrlCandidate: string,
  rawEncoded: string,
  tag: 'z' | 'r',
  data: string
): string[] {
  if (singleUrlCandidate.length <= MAX_SINGLE_QR_CHARS) {
    return [singleUrlCandidate];
  }
  if (rawEncoded.length <= MAX_SINGLE_QR_CHARS) {
    return [rawEncoded];
  }
  const batchId = Date.now().toString(36).slice(-5);
  const fullPayload = `${tag}:${data}`;
  const totalChunks = Math.ceil(fullPayload.length / MULTI_CHUNK_SIZE);
  const qrFrames: string[] = [];
  for (let i = 0; i < totalChunks; i += 1) {
    const chunk = fullPayload.slice(i * MULTI_CHUNK_SIZE, (i + 1) * MULTI_CHUNK_SIZE);
    qrFrames.push(`${MULTI_PREFIX}${batchId}:${i + 1}/${totalChunks}:${chunk}`);
  }
  return qrFrames;
}

export type DecodedQrSyncInput =
  | { kind: 'complete'; snapshot: SystemSyncSnapshot }
  | { kind: 'session'; sessionId: string; accessToken: string }
  | {
      kind: 'chunk';
      batchId: string;
      index: number;
      total: number;
      chunk: string;
    }
  | { kind: 'invalid'; error: string };

/**
 * Step 3 Parser: Decode scanned QR text (Session Link, Direct Compressed Token, or Multi-QR Chunk).
 */
export async function decodeQrSyncToken(rawText: string): Promise<DecodedQrSyncInput> {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { kind: 'invalid', error: 'Código QR vacío.' };
  }

  // 1. Check URL ?sgm_session=... or ?sgm_sync=...
  try {
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      const url = new URL(trimmed);
      const sessionParam = url.searchParams.get('sgm_session');
      if (sessionParam) {
        const [sessionId, accessToken] = sessionParam.split('.');
        if (
          sessionId &&
          accessToken &&
          SESSION_ID_REGEX.test(sessionId) &&
          SESSION_TOKEN_REGEX.test(accessToken)
        ) {
          return { kind: 'session', sessionId, accessToken };
        }
        return { kind: 'invalid', error: 'Enlace de sesión QR inválido o incompleto.' };
      }

      const syncParam = url.searchParams.get('sgm_sync');
      if (syncParam) {
        return decodeTagAndData(syncParam);
      }
    }
  } catch {
    // Ignore URL parse error and try raw token formats
  }

  // 2. Check raw SGM653SES:<sessionId>:<accessToken>
  if (trimmed.startsWith(SESSION_PREFIX)) {
    const parts = trimmed.slice(SESSION_PREFIX.length).split(':');
    const [sessionId, accessToken] = parts;
    if (
      sessionId &&
      accessToken &&
      SESSION_ID_REGEX.test(sessionId) &&
      SESSION_TOKEN_REGEX.test(accessToken)
    ) {
      return { kind: 'session', sessionId, accessToken };
    }
    return { kind: 'invalid', error: 'Código de sesión QR inválido.' };
  }

  // 3. Check raw <sessionId>.<accessToken> pasted manually
  if (/^[a-f0-9]{16,32}\.[a-f0-9]{16,64}$/.test(trimmed)) {
    const [sessionId, accessToken] = trimmed.split('.');
    return { kind: 'session', sessionId, accessToken };
  }

  // 4. Raw parameter form z:... or r:...
  if (trimmed.startsWith('z:') || trimmed.startsWith('r:')) {
    return decodeTagAndData(trimmed);
  }

  // 5. Single QR prefix
  if (trimmed.startsWith(SINGLE_PREFIX)) {
    return decodeTagAndData(trimmed.slice(SINGLE_PREFIX.length));
  }

  // 6. Multi-QR chunk prefix
  if (trimmed.startsWith(MULTI_PREFIX)) {
    const rest = trimmed.slice(MULTI_PREFIX.length);
    const firstColon = rest.indexOf(':');
    const secondColon = rest.indexOf(':', firstColon + 1);
    if (firstColon === -1 || secondColon === -1) {
      return { kind: 'invalid', error: 'Formato de paquete QR multiparte inválido.' };
    }
    const batchId = rest.slice(0, firstColon);
    const partMeta = rest.slice(firstColon + 1, secondColon);
    const chunk = rest.slice(secondColon + 1);
    const [idxStr, totalStr] = partMeta.split('/');
    const index = Number(idxStr);
    const total = Number(totalStr);
    if (!batchId || !Number.isInteger(index) || !Number.isInteger(total) || index < 1 || index > total) {
      return { kind: 'invalid', error: 'Encabezado de secuencia QR inválido.' };
    }
    return { kind: 'chunk', batchId, index, total, chunk };
  }

  return {
    kind: 'invalid',
    error: 'Este QR no corresponde a una transferencia válida del sistema SGM API 653.',
  };
}

export async function decodeTagAndData(tagAndData: string): Promise<DecodedQrSyncInput> {
  const colonIdx = tagAndData.indexOf(':');
  if (colonIdx !== 1) {
    return { kind: 'invalid', error: 'Payload de sincronización corrupto o incompleto.' };
  }
  const tag = tagAndData[0];
  if (tag !== 'z' && tag !== 'r') {
    return { kind: 'invalid', error: 'Tipo de codificación QR no soportado.' };
  }
  const payload = tagAndData.slice(2);
  try {
    const jsonStr = await decompressString(tag, payload);
    const parsed = JSON.parse(jsonStr) as CompactWireSnapshot;
    if (!parsed || parsed.v !== 1 || !parsed.ps || !parsed.fs) {
      return { kind: 'invalid', error: 'Estructura de datos del sistema no válida.' };
    }
    const unpacked = unpackSnapshot(parsed);
    const validation = await validateSyncSnapshot(unpacked);
    if (!validation.valid || !validation.snapshot) {
      return { kind: 'invalid', error: validation.error || 'Paquete inválido.' };
    }
    return { kind: 'complete', snapshot: validation.snapshot };
  } catch (err) {
    return {
      kind: 'invalid',
      error:
        err instanceof Error
          ? `No se pudo decodificar el paquete QR: ${err.message}`
          : 'Error decodificando el código QR.',
    };
  }
}

export function mergeByIdNewest<T extends { id: string }>(existing: T[], incoming: T[]): T[] {
  const map = new Map<string, T>();
  existing.forEach((item) => map.set(item.id, item));
  incoming.forEach((item) => {
    map.set(item.id, item);
  });
  return Array.from(map.values());
}

export function mergeCustomActivitiesByCode(
  existing: CustomActivityRecord[],
  incoming: CustomActivityRecord[]
): CustomActivityRecord[] {
  const map = new Map<string, CustomActivityRecord>();
  existing.forEach((a) => map.set(a.code, a));
  incoming.forEach((a) => map.set(a.code, a));
  return Array.from(map.values());
}
