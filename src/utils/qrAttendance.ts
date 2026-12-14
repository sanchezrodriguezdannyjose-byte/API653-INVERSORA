import { INSTITUTIONAL_META, TankId } from '../data/activitiesData';
import { PersonnelMember } from '../types/personnel';
import { emitLocalStoreChanged } from './cloudSyncBus';

export type AttendanceStatus = 'En Jornada' | 'Completada';
export type AttendanceScanMethod = 'QR Cámara' | 'QR Imagen' | 'Manual';

export interface PersonnelAttendanceRecord {
  id: string;
  memberId: string;
  memberName: string;
  nationalId: string;
  especialidad: string;
  tank: TankId;
  otCode?: string;
  dateYmd: string;
  checkInAt: string;
  checkInTime: string;
  checkOutAt?: string;
  checkOutTime?: string;
  workedHh: number;
  status: AttendanceStatus;
  method: AttendanceScanMethod;
  updatedAt: string;
}

export const ATTENDANCE_STORAGE_KEY = 'sgm_api653_attendance_hh_v1';

export function formatTimeLocalHms(isoOrDate: string | Date): string {
  const dt = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(dt.getTime())) return '--:--:--';
  return `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(
    2,
    '0'
  )}:${String(dt.getSeconds()).padStart(2, '0')}`;
}

export function formatDurationHms(ms: number): string {
  const safeSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(safeSec / 3600);
  const mins = Math.floor((safeSec % 3600) / 60);
  const secs = safeSec % 60;
  return `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m ${String(
    secs
  ).padStart(2, '0')}s`;
}

export function getLocalYmdNow(date: Date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`;
}

/**
 * Computes a compact deterministic checksum token for a worker so each badge QR
 * is unique and verifiable offline.
 */
export function buildMemberQrToken(member: PersonnelMember): string {
  const seed = `${member.id}|${member.nationalId}|${member.createdAt || 'SGM653'}`;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `QR-${member.id}-${(hash >>> 0).toString(36).toUpperCase().padStart(6, '0')}`;
}

export function buildMemberQrPayload(member: PersonnelMember): string {
  return JSON.stringify({
    app: 'SGM-API653',
    v: 1,
    kind: 'PERSONNEL_ATTENDANCE',
    id: member.id,
    ci: member.nationalId,
    token: buildMemberQrToken(member),
  });
}

export function parseMemberQrPayload(
  rawText: string,
  roster: PersonnelMember[]
): { member: PersonnelMember | null; tokenValid: boolean; reason?: string } {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { member: null, tokenValid: false, reason: 'Código QR vacío.' };
  }

  // 1. JSON payload format
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as {
        app?: string;
        kind?: string;
        id?: string;
        ci?: string;
        token?: string;
      };
      if (parsed.app === 'SGM-API653' && parsed.id) {
        const found = roster.find((m) => m.id === parsed.id);
        if (!found) {
          return {
            member: null,
            tokenValid: false,
            reason: `Trabajador (${parsed.id}) no encontrado en la nómina activa.`,
          };
        }
        const expectedToken = buildMemberQrToken(found);
        const tokenMatches = !parsed.token || parsed.token === expectedToken;
        return {
          member: found,
          tokenValid: tokenMatches,
          reason: tokenMatches ? undefined : 'Token de carnet desactualizado.',
        };
      }
    } catch {
      // Fall through to compact formats
    }
  }

  // 2. Pipe-delimited format SGM653|PER|PER-001|...
  if (trimmed.startsWith('SGM653|')) {
    const parts = trimmed.split('|');
    const memberId = parts[2];
    const found = roster.find((m) => m.id === memberId);
    return found
      ? { member: found, tokenValid: true }
      : { member: null, tokenValid: false, reason: 'ID de trabajador no existe en nómina.' };
  }

  // 3. Direct member ID or token or nationalId fallback
  const byToken = roster.find((m) => buildMemberQrToken(m) === trimmed);
  if (byToken) return { member: byToken, tokenValid: true };

  const byId = roster.find((m) => m.id === trimmed);
  if (byId) return { member: byId, tokenValid: true };

  const byCi = roster.find(
    (m) => m.nationalId && m.nationalId !== 'Por Registrar' && m.nationalId === trimmed
  );
  if (byCi) return { member: byCi, tokenValid: true };

  return {
    member: null,
    tokenValid: false,
    reason: 'El código QR escaneado no corresponde a un trabajador de SGM API 653.',
  };
}

export function loadAttendanceRecords(): PersonnelAttendanceRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(ATTENDANCE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as PersonnelAttendanceRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveAttendanceRecords(records: PersonnelAttendanceRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ATTENDANCE_STORAGE_KEY, JSON.stringify(records));
    emitLocalStoreChanged('attendance');
  } catch {
    // Ignore storage errors
  }
}

export function resetAttendanceStorageToZero(): PersonnelAttendanceRecord[] {
  saveAttendanceRecords([]);
  return [];
}

export function resolveMemberDefaultTank(member: PersonnelMember): TankId {
  if (INSTITUTIONAL_META.tanques.includes(member.assignedTank as TankId)) {
    return member.assignedTank as TankId;
  }
  if ((member.assignedTank as string) === 'T-2303') {
    return 'T-23-03';
  }
  return INSTITUTIONAL_META.tanques[0];
}

export interface ProcessQrScanResult {
  action: 'check_in' | 'check_out';
  record: PersonnelAttendanceRecord;
  nextRecords: PersonnelAttendanceRecord[];
}

export function registerMemberQrAttendance(params: {
  records: PersonnelAttendanceRecord[];
  member: PersonnelMember;
  tankOverride?: TankId;
  otCode?: string;
  method?: AttendanceScanMethod;
  now?: Date;
}): ProcessQrScanResult {
  const {
    records,
    member,
    tankOverride,
    otCode,
    method = 'QR Cámara',
    now = new Date(),
  } = params;

  const nowIso = now.toISOString();
  const dateYmd = getLocalYmdNow(now);
  const timeHms = formatTimeLocalHms(now);
  const tank = tankOverride ?? resolveMemberDefaultTank(member);

  // Check if worker has an open shift today (or most recent open shift)
  const openIdx = records.findIndex(
    (r) => r.memberId === member.id && r.status === 'En Jornada' && r.dateYmd === dateYmd
  );

  if (openIdx >= 0) {
    const openRec = records[openIdx];
    const startMs = Date.parse(openRec.checkInAt);
    const endMs = now.getTime();
    const diffHours =
      Number.isFinite(startMs) && endMs > startMs ? (endMs - startMs) / 3600000 : 0;
    const workedHh = Math.max(0.01, Math.round(diffHours * 100) / 100);

    const closedRec: PersonnelAttendanceRecord = {
      ...openRec,
      checkOutAt: nowIso,
      checkOutTime: timeHms,
      workedHh,
      status: 'Completada',
      otCode: otCode || openRec.otCode,
      method,
      updatedAt: nowIso,
    };

    const nextRecords = [...records];
    nextRecords[openIdx] = closedRec;
    return {
      action: 'check_out',
      record: closedRec,
      nextRecords,
    };
  }

  const created: PersonnelAttendanceRecord = {
    id: `ATT-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    memberId: member.id,
    memberName: member.fullName,
    nationalId: member.nationalId,
    especialidad: member.especialidad,
    tank,
    otCode: otCode || undefined,
    dateYmd,
    checkInAt: nowIso,
    checkInTime: timeHms,
    workedHh: 0,
    status: 'En Jornada',
    method,
    updatedAt: nowIso,
  };

  return {
    action: 'check_in',
    record: created,
    nextRecords: [created, ...records],
  };
}

export function closeAttendanceRecordManually(
  records: PersonnelAttendanceRecord[],
  recordId: string,
  now: Date = new Date()
): { closedRecord: PersonnelAttendanceRecord | null; nextRecords: PersonnelAttendanceRecord[] } {
  const idx = records.findIndex((r) => r.id === recordId);
  if (idx < 0) return { closedRecord: null, nextRecords: records };
  const openRec = records[idx];
  if (openRec.status === 'Completada') {
    return { closedRecord: openRec, nextRecords: records };
  }

  const nowIso = now.toISOString();
  const startMs = Date.parse(openRec.checkInAt);
  const endMs = now.getTime();
  const diffHours =
    Number.isFinite(startMs) && endMs > startMs ? (endMs - startMs) / 3600000 : 0;
  const workedHh = Math.max(0.01, Math.round(diffHours * 100) / 100);

  const closedRec: PersonnelAttendanceRecord = {
    ...openRec,
    checkOutAt: nowIso,
    checkOutTime: formatTimeLocalHms(now),
    workedHh,
    status: 'Completada',
    method: 'Manual',
    updatedAt: nowIso,
  };

  const nextRecords = [...records];
  nextRecords[idx] = closedRec;
  return { closedRecord: closedRec, nextRecords };
}
