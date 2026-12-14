import { INSTITUTIONAL_META, TankId } from '../data/activitiesData';
import { ScadaPhaseId, ScadaTankSimState } from './scadaPlcEngine';
import { emitLocalStoreChanged } from './cloudSyncBus';

export type ScadaHeatmapZoneId =
  | 'ESPACIO_VAPOR_ATMOSFERA'
  | 'TECHO_SELLO_INLET'
  | 'DESCARGA_BOMBA_P101'
  | 'PARED_REVESTIMIENTO'
  | 'ANILLO_SCI_DILUVIO'
  | 'FONDO_DRENAJE_LOTO';

export type ScadaHeatmapEventKind = 'ALARMA' | 'PARADA_AUTO';

export interface ScadaHeatmapZoneDef {
  id: ScadaHeatmapZoneId;
  shortLabel: string;
  label: string;
  equipmentTags: string;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  badgeX: number;
  badgeY: number;
}

export interface ScadaAlarmHistoryRecord {
  id: string;
  tankId: TankId;
  zoneId: ScadaHeatmapZoneId;
  kind: ScadaHeatmapEventKind;
  phase: ScadaPhaseId;
  tag: string;
  message: string;
  timestamp: string; // ISO string
}

export type ScadaHeatmapFilterMode = 'ALL' | 'PARADA_AUTO' | 'ALARMA';

export const SCADA_ALARM_HEATMAP_STORAGE_KEY = 'sgm_scada_alarm_heatmap_v1';
const MAX_RECORDS_PER_TANK = 250;

export const SCADA_HEATMAP_ZONES: ScadaHeatmapZoneDef[] = [
  {
    id: 'ESPACIO_VAPOR_ATMOSFERA',
    shortLabel: 'Atmósfera / BL-101',
    label: 'Espacio Vapor, Atmósfera Interna & Venturi BL-101',
    equipmentTags: 'AT-101 · AT-102 · BL-101',
    cx: 420,
    cy: 142,
    rx: 138,
    ry: 48,
    badgeX: 384,
    badgeY: 122,
  },
  {
    id: 'TECHO_SELLO_INLET',
    shortLabel: 'Sello / Succión XV-101',
    label: 'Sello Techo Flotante, Nivel LT-101 & Succión XV-101',
    equipmentTags: 'LT-101 · XV-101 · Sello Techo',
    cx: 235,
    cy: 205,
    rx: 122,
    ry: 50,
    badgeX: 162,
    badgeY: 152,
  },
  {
    id: 'DESCARGA_BOMBA_P101',
    shortLabel: 'Bombeo P-101 / XV-102',
    label: 'Estación de Bombeo P-101, Vibración VT-101 & Salida XV-102',
    equipmentTags: 'P-101 · VT-101 · XV-102',
    cx: 695,
    cy: 240,
    rx: 95,
    ry: 50,
    badgeX: 762,
    badgeY: 204,
  },
  {
    id: 'PARED_REVESTIMIENTO',
    shortLabel: 'Pared / Psicrometría',
    label: 'Pared Interna, Blasting/Pintura & Deshumidificador DH-101',
    equipmentTags: 'MT-101 · DH-101 · SSPC-SP10',
    cx: 420,
    cy: 205,
    rx: 125,
    ry: 46,
    badgeX: 384,
    badgeY: 218,
  },
  {
    id: 'ANILLO_SCI_DILUVIO',
    shortLabel: 'Anillo SCI P-201',
    label: 'Anillo Contra Incendio NFPA 15, Válvula XV-201 & Bomba P-201',
    equipmentTags: 'P-201 · XV-201 · PT-104',
    cx: 595,
    cy: 102,
    rx: 142,
    ry: 40,
    badgeX: 545,
    badgeY: 74,
  },
  {
    id: 'FONDO_DRENAJE_LOTO',
    shortLabel: 'Fondo / AODD P-102',
    label: 'Fondo Anular, Drenaje P-102 AODD, CP-101 & Corte General E-STOP',
    equipmentTags: 'P-102 · CP-101 · E-STOP',
    cx: 530,
    cy: 286,
    rx: 160,
    ry: 42,
    badgeX: 492,
    badgeY: 304,
  },
];

export function createEmptyScadaAlarmHistory(): Record<TankId, ScadaAlarmHistoryRecord[]> {
  const empty = {} as Record<TankId, ScadaAlarmHistoryRecord[]>;
  INSTITUTIONAL_META.tanques.forEach((tankId) => {
    empty[tankId] = [];
  });
  return empty;
}

export function resetScadaAlarmHistoryToZero(): Record<TankId, ScadaAlarmHistoryRecord[]> {
  const empty = createEmptyScadaAlarmHistory();
  saveScadaAlarmHistory(empty);
  return empty;
}

export function loadScadaAlarmHistory(): Record<TankId, ScadaAlarmHistoryRecord[]> {
  if (typeof window === 'undefined') {
    return createEmptyScadaAlarmHistory();
  }
  try {
    const raw = window.localStorage.getItem(SCADA_ALARM_HEATMAP_STORAGE_KEY);
    if (!raw) {
      const empty = createEmptyScadaAlarmHistory();
      window.localStorage.setItem(SCADA_ALARM_HEATMAP_STORAGE_KEY, JSON.stringify(empty));
      return empty;
    }
    const parsed = JSON.parse(raw) as Record<string, ScadaAlarmHistoryRecord[]>;
    const stripLegacySeeds = (list?: ScadaAlarmHistoryRecord[]) =>
      Array.isArray(list)
        ? list.filter((r) => r && typeof r.id === 'string' && !r.id.startsWith('seed-'))
        : [];
    const cleaned = createEmptyScadaAlarmHistory();
    INSTITUTIONAL_META.tanques.forEach((tankId) => {
      const fallback = tankId === 'T-23-03' ? parsed['T-2303'] : undefined;
      cleaned[tankId] = stripLegacySeeds(parsed[tankId] ?? fallback);
    });
    return cleaned;
  } catch {
    return createEmptyScadaAlarmHistory();
  }
}

export function saveScadaAlarmHistory(data: Record<TankId, ScadaAlarmHistoryRecord[]>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SCADA_ALARM_HEATMAP_STORAGE_KEY, JSON.stringify(data));
    emitLocalStoreChanged('scada_alarms');
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export interface DetectedScadaIncident {
  signature: string;
  zoneId: ScadaHeatmapZoneId;
  kind: ScadaHeatmapEventKind;
  tag: string;
  message: string;
}

/**
 * Classifies an active SCADA alarm or automatic interlock shutdown into its
 * physical tank zone so edge-triggered transitions can be logged in localStorage.
 */
export function detectScadaIncident(state: ScadaTankSimState): DetectedScadaIncident | null {
  if (state.eStop) {
    return {
      signature: `${state.tankId}|ESTOP|${state.phase}`,
      zoneId: 'FONDO_DRENAJE_LOTO',
      kind: 'PARADA_AUTO',
      tag: 'E-STOP',
      message: 'Paro de emergencia (E-STOP) activado — Desenergización total de bobinas PLC',
    };
  }

  const gasTrip = state.lelPct >= 1.0 || state.o2Pct < 19.5 || state.h2sPpm >= 10;
  if (gasTrip && state.phase !== 'OP_NORMAL') {
    return {
      signature: `${state.tankId}|GAS|${state.phase}`,
      zoneId: 'ESPACIO_VAPOR_ATMOSFERA',
      kind: 'PARADA_AUTO',
      tag: 'AT-101/102',
      message: `Bloqueo atmósfera SIAHO (LEL ${state.lelPct.toFixed(1)}% · O₂ ${state.o2Pct.toFixed(1)}%)`,
    };
  }

  const psychroInhibit = state.humidityPct >= state.spHumidityMaxPct || state.dewPointDeltaC < 3.0;
  if (state.phase === 'FASE_V' && psychroInhibit) {
    return {
      signature: `${state.tankId}|PSYCHRO|${state.phase}`,
      zoneId: 'PARED_REVESTIMIENTO',
      kind: 'PARADA_AUTO',
      tag: 'MT-101 HR/ΔT',
      message: `Inhibición psicrométrica (HR ${state.humidityPct.toFixed(0)}% · ΔT +${state.dewPointDeltaC.toFixed(1)}°C)`,
    };
  }

  if (state.levelPct >= 92) {
    return {
      signature: `${state.tankId}|LAHH|${state.phase}`,
      zoneId: 'TECHO_SELLO_INLET',
      kind: 'PARADA_AUTO',
      tag: 'LAHH LT-101',
      message: `Alarma Nivel Alto-Alto (${state.levelPct.toFixed(1)}%) — Cierre automático XV-101`,
    };
  }

  if (state.vibrationMmS >= 4.5 || state.faultHighVib) {
    return {
      signature: `${state.tankId}|VIB|${state.phase}`,
      zoneId: 'DESCARGA_BOMBA_P101',
      kind: 'PARADA_AUTO',
      tag: 'VT-101',
      message: `Disparo por alta vibración ISO 10816-3 (${state.vibrationMmS.toFixed(1)} mm/s) en P-101`,
    };
  }

  if (state.phase === 'OP_NORMAL' && state.masterRun && state.levelPct <= 6) {
    return {
      signature: `${state.tankId}|LALL|OP_NORMAL`,
      zoneId: 'DESCARGA_BOMBA_P101',
      kind: 'PARADA_AUTO',
      tag: 'LALL LT-101',
      message: `Parada automática bomba P-101 por nivel bajo (${state.levelPct.toFixed(1)}%)`,
    };
  }

  if (state.phase === 'FASE_IV' && state.masterRun && !state.actuators.xv201DelugeOpen && state.pressurePsi < 40 && state.actuators.p201SciPumpOn) {
    return {
      signature: `${state.tankId}|SCI_LOWP|FASE_IV`,
      zoneId: 'ANILLO_SCI_DILUVIO',
      kind: 'ALARMA',
      tag: 'PT-104 SCI',
      message: `Presión anillo SCI en rampa/insuficiente (${state.pressurePsi.toFixed(1)} PSI < 40 PSI)`,
    };
  }

  if (state.alarmActive) {
    return {
      signature: `${state.tankId}|GENERIC|${state.phase}|${state.alarmMessage}`,
      zoneId: state.phase === 'FASE_IV' ? 'ANILLO_SCI_DILUVIO' : 'FONDO_DRENAJE_LOTO',
      kind: 'ALARMA',
      tag: 'SCADA ALM',
      message: state.alarmMessage,
    };
  }

  return null;
}

export function appendScadaAlarmRecord(
  history: Record<TankId, ScadaAlarmHistoryRecord[]>,
  tankId: TankId,
  incident: DetectedScadaIncident,
  phase: ScadaPhaseId
): Record<TankId, ScadaAlarmHistoryRecord[]> {
  const record: ScadaAlarmHistoryRecord = {
    id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    tankId,
    zoneId: incident.zoneId,
    kind: incident.kind,
    phase,
    tag: incident.tag,
    message: incident.message,
    timestamp: new Date().toISOString(),
  };

  const existing = history[tankId] ?? [];
  return {
    ...history,
    [tankId]: [record, ...existing].slice(0, MAX_RECORDS_PER_TANK),
  };
}

export interface ZoneHeatmapStats {
  zone: ScadaHeatmapZoneDef;
  totalCount: number;
  alarmCount: number;
  autoStopCount: number;
  filteredCount: number;
  intensity: number; // 0..1 relative to hottest zone
  lastEvent?: ScadaAlarmHistoryRecord;
}

export function computeTankHeatmapStats(
  records: ScadaAlarmHistoryRecord[],
  filterMode: ScadaHeatmapFilterMode = 'ALL'
): {
  zones: ZoneHeatmapStats[];
  totalEvents: number;
  totalAutoStops: number;
  totalAlarms: number;
  hottestZone: ZoneHeatmapStats | null;
} {
  const byZone = new Map<ScadaHeatmapZoneId, ScadaAlarmHistoryRecord[]>();
  for (const z of SCADA_HEATMAP_ZONES) {
    byZone.set(z.id, []);
  }

  let totalAutoStops = 0;
  let totalAlarms = 0;

  for (const r of records) {
    const arr = byZone.get(r.zoneId);
    if (arr) arr.push(r);
    if (r.kind === 'PARADA_AUTO') totalAutoStops += 1;
    else totalAlarms += 1;
  }

  const rawCounts = SCADA_HEATMAP_ZONES.map((zone) => {
    const list = byZone.get(zone.id) ?? [];
    const autoStopCount = list.filter((x) => x.kind === 'PARADA_AUTO').length;
    const alarmCount = list.filter((x) => x.kind === 'ALARMA').length;
    const filteredCount =
      filterMode === 'ALL'
        ? list.length
        : filterMode === 'PARADA_AUTO'
          ? autoStopCount
          : alarmCount;
    return {
      zone,
      totalCount: list.length,
      alarmCount,
      autoStopCount,
      filteredCount,
      lastEvent: list[0],
    };
  });

  const maxFiltered = Math.max(1, ...rawCounts.map((z) => z.filteredCount));
  const zones: ZoneHeatmapStats[] = rawCounts.map((z) => ({
    ...z,
    intensity: z.filteredCount === 0 ? 0 : Math.max(0.18, z.filteredCount / maxFiltered),
  }));

  const sorted = [...zones].sort((a, b) => b.filteredCount - a.filteredCount);
  const hottestZone = sorted[0] && sorted[0].filteredCount > 0 ? sorted[0] : null;

  return {
    zones,
    totalEvents: records.length,
    totalAutoStops,
    totalAlarms,
    hottestZone,
  };
}
