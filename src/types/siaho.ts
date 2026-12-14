import { INSTITUTIONAL_META, TankId, WorkOrder } from '../data/activitiesData';
import { FieldStateMap } from '../types/fieldState';
import { emitLocalStoreChanged } from '../utils/cloudSyncBus';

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
    emitLocalStoreChanged('siaho_incidents');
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
    emitLocalStoreChanged('siaho_unsafe_acts');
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
    emitLocalStoreChanged('siaho_epp');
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

export interface PredictiveTankRiskRecommendation {
  tank: TankId;
  unsafeActs4w: number;
  pendingActs4w: number;
  criticalOrHighActs4w: number;
  incidents4w: number;
  riskScore: number;
  priorityLevel: 'Crítica' | 'Alta' | 'Moderada' | 'Preventiva';
  dominantCategory: SafetyRiskCategory;
  suggestedEppCategory: EppInspectionRecord['eppCategory'];
  recommendedInspectionTitle: string;
  recommendedInspectionProtocol: string;
  suggestedFrequency: string;
  activeCriticalPermitOts: number;
  sourceMode: 'unsafe_acts_4w' | 'operational_exposure';
}

export interface SiahoPredictiveRiskSummary {
  windowStartYmd: string;
  windowEndYmd: string;
  totalUnsafeActs4w: number;
  totalIncidents4w: number;
  tanksWithIncidence4w: number;
  recommendations: PredictiveTankRiskRecommendation[];
  hasHistoricalUnsafeActs4w: boolean;
}

function parseYmdUtcMs(ymd: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!m) return null;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function addDaysYmdSimple(ymd: string, deltaDays: number): string {
  const ms = parseYmdUtcMs(ymd);
  if (ms === null) return ymd;
  const d = new Date(ms + deltaDays * 86400000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getInspectionSuggestionForCategory(category: SafetyRiskCategory): {
  eppCategory: EppInspectionRecord['eppCategory'];
  title: string;
  protocol: string;
} {
  switch (category) {
    case 'Altura':
      return {
        eppCategory: 'Altura (Arnés 4 Argollas y Eslinga)',
        title: 'Inspección Preventiva Reforzada de Trabajo en Altura y Andamios',
        protocol:
          'Auditar arnés de 4 argollas, eslingas con absorbedor, líneas de vida certificadas, tarjetas de andamio y rodapiés en envolvente/techo.',
      };
    case 'Atmósfera / LEL':
      return {
        eppCategory: 'Detección Multigas y Bloqueo LOTO',
        title: 'Monitoreo Multigas Adicional y Control de Atmósfera Confinada',
        protocol:
          'Ejecutar prueba continua de O₂ (19.5%-23.5%), LEL (0%) y H₂S/CO previo a cada turno, verificar extractores neumáticos y vigía en boca de visita.',
      };
    case 'Caliente / Soldadura':
      return {
        eppCategory: 'Soldadura (Careta, Peto y Guantes)',
        title: 'Inspección Extra de Trabajos en Caliente y Control de Chispas',
        protocol:
          'Verificar mantas ignífugas, extintores PQS 20 lb operativos a <5 m, vigía de fuego 30 min post-corte y prueba de explosividad continua.',
      };
    case 'Mecánico / Izaje':
      return {
        eppCategory: 'EPP Básico (Casco, FRC, Lentes, Botas)',
        title: 'Auditoria Preventiva de Aparejos, Eslingas y Zona de Izaje',
        protocol:
          'Inspeccionar grilletes, eslingas textiles/acero, vientos guía, delimitación de radio de giro de grúa y certificación vigente del operador.',
      };
    case 'Químico / Derrame':
      return {
        eppCategory: 'Respiratorio / SCBA / Escafandra',
        title: 'Control Preventivo de Vapores Orgánicos, Contención y EPP Químico',
        protocol:
          'Revisar cartuchos respiratorios/SCBA, trajes Tyvek o FRC, diques portátiles antiderrame, hojas HDS/MSDS y kit de absorción en cubeto.',
      };
    case 'Eléctrico / LOTO':
    default:
      return {
        eppCategory: 'Detección Multigas y Bloqueo LOTO',
        title: 'Auditoría Extra de Bloqueo, Etiquetado (LOTO) y Puesta a Tierra',
        protocol:
          'Comprobar candados y tarjetas personales LOTO en tableros/bombas, ausencia de tensión cero, cableado de soldadoras y puesta a tierra de tanque.',
      };
  }
}

export function buildSiahoPredictiveRiskAnalysis(params: {
  unsafeActs: UnsafeActRecord[];
  incidents: SiahoIncidentRecord[];
  workOrders: WorkOrder[];
  fieldStateMap: FieldStateMap;
  todayYmd: string;
}): SiahoPredictiveRiskSummary {
  const { unsafeActs, incidents, workOrders, fieldStateMap, todayYmd } = params;
  const windowEndYmd = todayYmd;
  const windowStartYmd = addDaysYmdSimple(todayYmd, -28);
  const endMs = parseYmdUtcMs(windowEndYmd) ?? Date.now();
  const startMs = endMs - 28 * 86400000;

  const inLast4Weeks = (dateYmd: string): boolean => {
    const ms = parseYmdUtcMs(dateYmd);
    if (ms === null) return false;
    return ms >= startMs && ms <= endMs + 86400000;
  };

  const recentActs = unsafeActs.filter((a) => inLast4Weeks(a.dateYmd));
  const recentIncidents = incidents.filter((i) => inLast4Weeks(i.dateYmd));

  const riskWeights: Record<RiskLevel, number> = {
    Crítico: 28,
    Alto: 18,
    Medio: 10,
    Bajo: 5,
  };

  const perTankScores: PredictiveTankRiskRecommendation[] = INSTITUTIONAL_META.tanques.map(
    (tank) => {
      const tankActs = recentActs.filter((a) => a.tank === tank);
      const tankInc = recentIncidents.filter((i) => i.tank === tank);
      const tankOrders = workOrders.filter((w) => w.tank === tank);
      const activeCriticalPermitOts = tankOrders.filter((w) => {
        const st = fieldStateMap[w.otCode];
        const isDone =
          st && Object.values(st.signatures).filter(Boolean).length === 4;
        if (isDone) return false;
        const p = w.permitType.toLowerCase();
        return (
          p.includes('confinado') ||
          p.includes('caliente') ||
          p.includes('altura') ||
          w.priority === 'Crítica'
        );
      }).length;

      const categoryWeights = new Map<SafetyRiskCategory, number>();
      let weightedActScore = 0;
      let criticalOrHighActs4w = 0;
      let pendingActs4w = 0;

      tankActs.forEach((act) => {
        const base = riskWeights[act.riskLevel] ?? 10;
        const pendingBoost = act.status === 'Pendiente' ? 12 : 0;
        const totalActW = base + pendingBoost;
        weightedActScore += totalActW;
        if (act.riskLevel === 'Crítico' || act.riskLevel === 'Alto') {
          criticalOrHighActs4w += 1;
        }
        if (act.status === 'Pendiente') {
          pendingActs4w += 1;
        }
        categoryWeights.set(
          act.category,
          (categoryWeights.get(act.category) ?? 0) + totalActW
        );
      });

      tankInc.forEach((inc) => {
        const incW = inc.status === 'Cerrado' ? 12 : 24;
        weightedActScore += incW;
        categoryWeights.set(
          inc.category,
          (categoryWeights.get(inc.category) ?? 0) + incW
        );
      });

      let dominantCategory: SafetyRiskCategory =
        tank === 'T-23-03' || tank === 'T-23-04' || tank === 'T-23-05' || tank === 'T-23-06'
          ? 'Atmósfera / LEL'
          : 'Caliente / Soldadura';
      let bestCatWeight = -1;
      categoryWeights.forEach((w, cat) => {
        if (w > bestCatWeight) {
          bestCatWeight = w;
          dominantCategory = cat;
        }
      });

      const hasActs = tankActs.length > 0 || tankInc.length > 0;
      const fallbackExposureScore = Math.min(48, activeCriticalPermitOts * 6);
      const rawScore = hasActs
        ? weightedActScore + Math.min(18, activeCriticalPermitOts * 2)
        : fallbackExposureScore;
      const riskScore = Math.min(100, Math.round(rawScore));

      const priorityLevel: PredictiveTankRiskRecommendation['priorityLevel'] =
        riskScore >= 65
          ? 'Crítica'
          : riskScore >= 38
            ? 'Alta'
            : riskScore >= 18
              ? 'Moderada'
              : 'Preventiva';

      const suggestion = getInspectionSuggestionForCategory(dominantCategory);
      const suggestedFrequency =
        priorityLevel === 'Crítica'
          ? 'Cada 4 horas (Doble ronda diaria + pre-turno)'
          : priorityLevel === 'Alta'
            ? '2 inspecciones diarias (Inicio y mitad de jornada)'
            : priorityLevel === 'Moderada'
              ? '1 inspección adicional cada 48 horas'
              : 'Ronda preventiva estándar de inicio de turno';

      return {
        tank,
        unsafeActs4w: tankActs.length,
        pendingActs4w,
        criticalOrHighActs4w,
        incidents4w: tankInc.length,
        riskScore,
        priorityLevel,
        dominantCategory,
        suggestedEppCategory: suggestion.eppCategory,
        recommendedInspectionTitle: suggestion.title,
        recommendedInspectionProtocol: suggestion.protocol,
        suggestedFrequency,
        activeCriticalPermitOts,
        sourceMode: hasActs ? 'unsafe_acts_4w' : 'operational_exposure',
      };
    }
  );

  const sorted = [...perTankScores].sort(
    (a, b) =>
      b.unsafeActs4w - a.unsafeActs4w ||
      b.riskScore - a.riskScore ||
      b.pendingActs4w - a.pendingActs4w ||
      b.activeCriticalPermitOts - a.activeCriticalPermitOts
  );

  return {
    windowStartYmd,
    windowEndYmd,
    totalUnsafeActs4w: recentActs.length,
    totalIncidents4w: recentIncidents.length,
    tanksWithIncidence4w: perTankScores.filter((r) => r.unsafeActs4w > 0).length,
    recommendations: sorted,
    hasHistoricalUnsafeActs4w: recentActs.length > 0,
  };
}

