import { INSTITUTIONAL_META, TankId, WorkOrder } from '../data/activitiesData';
import { FieldStateMap } from '../types/fieldState';

export type IncidentSeverity =
  | 'Cuasi-Incidente'
  | 'Primeros Auxilios'
  | 'Atención Médica'
  | 'Incidente Ambiental'
  | 'Desviación Atmosférica';

export type SafetyRiskCategory =
  | 'Atmósfera / LEL'
  | 'Altura'
  | 'Caliente / Soldadura'
  | 'Mecánico / Izaje'
  | 'Químico / Derrame'
  | 'Eléctrico / LOTO';

export type IncidentStatus = 'Abierto' | 'En Investigación' | 'Cerrado';

export interface SiahoIncidentRecord {
  id: string;
  code: string;
  dateYmd: string;
  tank: TankId;
  otCode: string;
  severity: IncidentSeverity;
  category: SafetyRiskCategory;
  title: string;
  description: string;
  correctiveAction: string;
  reportedBy: string;
  status: IncidentStatus;
  createdAt: string;
}

export type UnsafeActType = 'Acto Inseguro' | 'Condición Insegura';
export type RiskLevel = 'Crítico' | 'Alto' | 'Medio' | 'Bajo';

export interface UnsafeActRecord {
  id: string;
  code: string;
  dateYmd: string;
  tank: TankId;
  otCode: string;
  type: UnsafeActType;
  riskLevel: RiskLevel;
  category: SafetyRiskCategory;
  area: string;
  description: string;
  immediateAction: string;
  inspector: string;
  status: 'Pendiente' | 'Corregido';
  createdAt: string;
}

export interface EppInspectionRecord {
  id: string;
  dateYmd: string;
  tank: TankId;
  shift: 'Diurno (07:00-15:00)' | 'Extendido (07:00-19:00)';
  eppCategory:
    | 'EPP Básico (Casco, FRC, Lentes, Botas)'
    | 'Altura (Arnés 4 Argollas y Eslinga)'
    | 'Respiratorio / SCBA / Escafandra'
    | 'Soldadura (Careta, Peto y Guantes)'
    | 'Detección Multigas y Bloqueo LOTO';
  workersInspected: number;
  workersCompliant: number;
  observations: string;
  inspector: string;
  createdAt: string;
}

export const SIAHO_INCIDENTS_STORAGE_KEY = 'sgm_api653_siaho_incidents_v1';
export const SIAHO_UNSAFE_ACTS_STORAGE_KEY = 'sgm_api653_siaho_unsafe_acts_v1';
export const SIAHO_EPP_STORAGE_KEY = 'sgm_api653_siaho_epp_v1';

export function resetSiahoStorageToZero(): void {
  saveSiahoIncidents([]);
  saveUnsafeActs([]);
  saveEppInspections([]);
}

export function loadSiahoIncidents(): SiahoIncidentRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SIAHO_INCIDENTS_STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(SIAHO_INCIDENTS_STORAGE_KEY, JSON.stringify([]));
      return [];
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const cleaned = (parsed as SiahoIncidentRecord[]).filter(
      (item) => item && typeof item.id === 'string' && !item.id.startsWith('inc-seed-')
    );
    if (cleaned.length !== parsed.length) {
      window.localStorage.setItem(SIAHO_INCIDENTS_STORAGE_KEY, JSON.stringify(cleaned));
    }
    return cleaned;
  } catch {
    return [];
  }
}

export function saveSiahoIncidents(items: SiahoIncidentRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SIAHO_INCIDENTS_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadUnsafeActs(): UnsafeActRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SIAHO_UNSAFE_ACTS_STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(SIAHO_UNSAFE_ACTS_STORAGE_KEY, JSON.stringify([]));
      return [];
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const cleaned = (parsed as UnsafeActRecord[]).filter(
      (item) => item && typeof item.id === 'string' && !item.id.startsWith('act-seed-')
    );
    if (cleaned.length !== parsed.length) {
      window.localStorage.setItem(SIAHO_UNSAFE_ACTS_STORAGE_KEY, JSON.stringify(cleaned));
    }
    return cleaned;
  } catch {
    return [];
  }
}

export function saveUnsafeActs(items: UnsafeActRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SIAHO_UNSAFE_ACTS_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadEppInspections(): EppInspectionRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SIAHO_EPP_STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(SIAHO_EPP_STORAGE_KEY, JSON.stringify([]));
      return [];
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const cleaned = (parsed as EppInspectionRecord[]).filter(
      (item) => item && typeof item.id === 'string' && !item.id.startsWith('epp-seed-')
    );
    if (cleaned.length !== parsed.length) {
      window.localStorage.setItem(SIAHO_EPP_STORAGE_KEY, JSON.stringify(cleaned));
    }
    return cleaned;
  } catch {
    return [];
  }
}

export function saveEppInspections(items: EppInspectionRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SIAHO_EPP_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

export interface TankEppPieSummary {
  tank: TankId;
  workersInspected: number;
  workersCompliant: number;
  workersNonCompliant: number;
  compliancePct: number;
  incidentsTotal: number;
  incidentsOpen: number;
  unsafeActsTotal: number;
  unsafeActsPending: number;
  otSiahoSigned: number;
  otTotal: number;
  pieData: { name: string; value: number; color: string }[];
}

export function buildSiahoDashboardStats(params: {
  incidents: SiahoIncidentRecord[];
  unsafeActs: UnsafeActRecord[];
  eppInspections: EppInspectionRecord[];
  workOrders: WorkOrder[];
  fieldStateMap: FieldStateMap;
}) {
  const { incidents, unsafeActs, eppInspections, workOrders, fieldStateMap } = params;
  const tanks: TankId[] = INSTITUTIONAL_META.tanques;

  const perTank: TankEppPieSummary[] = tanks.map((tank) => {
    const tankEpp = eppInspections.filter((e) => e.tank === tank);
    const workersInspected = tankEpp.reduce((s, e) => s + Math.max(0, e.workersInspected), 0);
    const workersCompliant = tankEpp.reduce(
      (s, e) => s + Math.min(Math.max(0, e.workersInspected), Math.max(0, e.workersCompliant)),
      0
    );
    const workersNonCompliant = Math.max(0, workersInspected - workersCompliant);
    const compliancePct =
      workersInspected > 0 ? Math.round((workersCompliant / workersInspected) * 100) : 0;

    const tankInc = incidents.filter((i) => i.tank === tank);
    const incidentsOpen = tankInc.filter((i) => i.status !== 'Cerrado').length;

    const tankActs = unsafeActs.filter((a) => a.tank === tank);
    const unsafeActsPending = tankActs.filter((a) => a.status === 'Pendiente').length;

    const tankOrders = workOrders.filter((w) => w.tank === tank);
    const otSiahoSigned = tankOrders.filter(
      (w) => Boolean(fieldStateMap[w.otCode]?.signatures.siaho)
    ).length;

    const pieData =
      workersInspected > 0
        ? [
            { name: 'Cumple EPP', value: workersCompliant, color: '#059669' },
            { name: 'Observación / No Conforme', value: workersNonCompliant, color: '#DC2626' },
          ]
        : [{ name: 'Sin Inspecciones', value: 1, color: '#CBD5E1' }];

    return {
      tank,
      workersInspected,
      workersCompliant,
      workersNonCompliant,
      compliancePct,
      incidentsTotal: tankInc.length,
      incidentsOpen,
      unsafeActsTotal: tankActs.length,
      unsafeActsPending,
      otSiahoSigned,
      otTotal: tankOrders.length,
      pieData,
    };
  });

  const totalInspected = perTank.reduce((s, t) => s + t.workersInspected, 0);
  const totalCompliant = perTank.reduce((s, t) => s + t.workersCompliant, 0);
  const globalEppCompliancePct =
    totalInspected > 0 ? Math.round((totalCompliant / totalInspected) * 100) : 0;

  const openIncidentsCount = incidents.filter((i) => i.status !== 'Cerrado').length;
  const closedIncidentsCount = incidents.length - openIncidentsCount;
  const pendingUnsafeActsCount = unsafeActs.filter((a) => a.status === 'Pendiente').length;
  const correctedUnsafeActsCount = unsafeActs.length - pendingUnsafeActsCount;
  const unsafeActsCorrectionPct =
    unsafeActs.length > 0 ? Math.round((correctedUnsafeActsCount / unsafeActs.length) * 100) : 0;

  const totalOtSiahoSigned = workOrders.filter(
    (w) => Boolean(fieldStateMap[w.otCode]?.signatures.siaho)
  ).length;

  // Risk category summary for consolidated pie/bar view
  const riskCategories: SafetyRiskCategory[] = [
    'Atmósfera / LEL',
    'Altura',
    'Caliente / Soldadura',
    'Mecánico / Izaje',
    'Químico / Derrame',
    'Eléctrico / LOTO',
  ];
  const categoryColors: Record<SafetyRiskCategory, string> = {
    'Atmósfera / LEL': '#DC2626',
    Altura: '#4F46E5',
    'Caliente / Soldadura': '#D97706',
    'Mecánico / Izaje': '#0284C7',
    'Químico / Derrame': '#0D9488',
    'Eléctrico / LOTO': '#7C3AED',
  };

  const categoryBreakdown = riskCategories
    .map((cat) => {
      const incCount = incidents.filter((i) => i.category === cat).length;
      const actCount = unsafeActs.filter((a) => a.category === cat).length;
      return {
        category: cat,
        incidents: incCount,
        unsafeActs: actCount,
        total: incCount + actCount,
        color: categoryColors[cat],
      };
    })
    .filter((row) => row.total > 0);

  return {
    perTank,
    totalInspected,
    totalCompliant,
    globalEppCompliancePct,
    openIncidentsCount,
    closedIncidentsCount,
    pendingUnsafeActsCount,
    correctedUnsafeActsCount,
    unsafeActsCorrectionPct,
    totalOtSiahoSigned,
    totalOts: workOrders.length,
    categoryBreakdown,
  };
}
