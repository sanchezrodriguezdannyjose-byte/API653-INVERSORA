import {
  ActivityArchetype,
  INSTITUTIONAL_META,
  TANK_INFO,
  TankId,
  WorkOrder,
  buildLevelsForArchetype,
} from '../data/activitiesData';
import { resolveMm001Binding } from '../data/mmMantApi001Catalog';

export type SignatureRole = 'residente' | 'siaho' | 'qaqc' | 'frente';

export interface SignatureStampMetadata {
  signedAt: string;
  signerName: string;
  roleTitle: string;
  certId: string;
  verificationCode: string;
}

export interface Api653ClosureOverride {
  mode: 'justificacion_tecnica' | 'reparacion_previa';
  justification: string;
  repairRefOtOrCert?: string;
  violationSummary: string;
  approvedBy: string;
  recordedAt: string;
}

export interface OrderFieldState {
  checkedSteps: Record<string, boolean>;
  signatures: Record<SignatureRole, boolean>;
  signatureDetails?: Partial<Record<SignatureRole, SignatureStampMetadata>>;
  notes: string;
  executedHh?: number;
  needsReview?: boolean;
  dailyPlanDate?: string; // YYYY-MM-DD assigned in Planificador Diario
  dailyPriorityOrder?: number; // 1-based execution priority within dailyPlanDate
  assignedToId?: string; // Usuario asignado / responsable directo de la OT
  assignedToName?: string;
  api653ClosureOverride?: Api653ClosureOverride;
  lastKnownStatus?: OrderStatus;
  statusChangedAt?: string;
  updatedAt?: string;
}

export interface UserProfile {
  id: string;
  name: string;
  roleLabel: string;
  specialtyNote: string;
}

export const DEFAULT_USER_PROFILES: UserProfile[] = [
  {
    id: 'PER-001',
    name: 'Ing. Sánchez Danny',
    roleLabel: 'Ing. Residente · Dirección API 653',
    specialtyNote: 'Fases I, VI, Rutinas y aprobaciones críticas',
  },
  {
    id: 'USR-PLAN',
    name: INSTITUTIONAL_META.planificador,
    roleLabel: 'Planificadora Principal · EDT, Cronograma y Reportes',
    specialtyNote: 'Planificación EDT, Cronograma Gantt, Planificador Diario e Informes de Gestión',
  },
  {
    id: 'USR-SIAHO',
    name: 'Supervisor SIAHO',
    roleLabel: 'Supv. Seguridad e Higiene Ocupacional / Ambiental',
    specialtyNote: 'Permisología, Control Atmosférico, Ambulancia, Paramédico y Gestión Ambiental',
  },
  {
    id: 'USR-QAQC',
    name: 'Inspector QA/QC API 653',
    roleLabel: 'Coord. Gestión de la Calidad · NDT Nivel II/III',
    specialtyNote: 'Fase II NDT, Holiday Test, Pruebas Finales y Dossier',
  },
  {
    id: 'USR-MEC',
    name: 'Supervisor Mecánico / Frente',
    roleLabel: 'Supv. de Ejecución de Mantenimiento · Obreros y Técnicos',
    specialtyNote: 'Fase III Mecánica, Sand Blasting y Pintura Fase V',
  },
  {
    id: 'USR-SCI',
    name: 'Técnico Sistemas Críticos / SCI',
    roleLabel: 'Personal Técnico · Sellos, Drenaje y SCI',
    specialtyNote: 'Fase IV Sistemas Críticos y Pruebas Hidrostáticas',
  },
];

export interface ResolvedOrderAssignee {
  userId: string;
  userName: string;
  isExplicit: boolean;
}

export function resolveOrderAssignee(
  wo: WorkOrder,
  state?: OrderFieldState
): ResolvedOrderAssignee {
  if (state?.assignedToId && state?.assignedToName) {
    return {
      userId: state.assignedToId,
      userName: state.assignedToName,
      isExplicit: true,
    };
  }

  const cuadrillaLower = wo.cuadrilla.toLowerCase();
  if (wo.phaseId === 'FASE_II' || cuadrillaLower.includes('qa/qc') || cuadrillaLower.includes('ndt')) {
    return {
      userId: 'USR-QAQC',
      userName: 'Inspector QA/QC API 653',
      isExplicit: false,
    };
  }
  if (wo.phaseId === 'FASE_IV' || cuadrillaLower.includes('sci') || cuadrillaLower.includes('sistemas')) {
    return {
      userId: 'USR-SCI',
      userName: 'Técnico Sistemas Críticos / SCI',
      isExplicit: false,
    };
  }
  if (
    wo.archetypeCode === 'P01' ||
    wo.archetypeCode === 'P03' ||
    wo.permitType === 'Espacio Confinado' && wo.phaseId === 'FASE_I'
  ) {
    if (wo.archetypeCode === 'P03') {
      return {
        userId: 'USR-SIAHO',
        userName: 'Supervisor SIAHO',
        isExplicit: false,
      };
    }
    return {
      userId: 'PER-001',
      userName: 'Ing. Sánchez Danny',
      isExplicit: false,
    };
  }
  if (wo.phaseId === 'FASE_VI' || wo.priority === 'Crítica' && wo.phaseId === 'RUTINAS') {
    return {
      userId: 'PER-001',
      userName: 'Ing. Sánchez Danny',
      isExplicit: false,
    };
  }
  if (wo.phaseId === 'FASE_III' || wo.phaseId === 'FASE_V') {
    return {
      userId: 'USR-MEC',
      userName: 'Supervisor Mecánico / Frente',
      isExplicit: false,
    };
  }
  return {
    userId: 'PER-001',
    userName: 'Ing. Sánchez Danny',
    isExplicit: false,
  };
}

export type FieldStateMap = Record<string, OrderFieldState>;

export type OrderStatus = 'Programada' | 'En Ejecución' | 'Completada';

export const EMPTY_ORDER_STATE: OrderFieldState = {
  checkedSteps: {},
  signatures: {
    residente: false,
    siaho: false,
    qaqc: false,
    frente: false,
  },
  notes: '',
  needsReview: false,
};

export function getOrderStatus(state?: OrderFieldState): OrderStatus {
  if (!state) return 'Programada';
  const sigCount = Object.values(state.signatures).filter(Boolean).length;
  if (sigCount === 4) return 'Completada';
  const anyStep = Object.values(state.checkedSteps).some(Boolean);
  const hasLoggedHh = typeof state.executedHh === 'number' && state.executedHh > 0;
  if (sigCount > 0 || anyStep || state.notes.trim().length > 0 || hasLoggedHh) {
    return 'En Ejecución';
  }
  return 'Programada';
}

export function getOrderProgress(
  arch: ActivityArchetype,
  state?: OrderFieldState
): { checked: number; total: number; signatures: number } {
  const levels = buildLevelsForArchetype(arch);
  const total = levels.reduce((acc, lvl) => acc + lvl.steps.length, 0);
  if (!state) return { checked: 0, total, signatures: 0 };

  let checked = 0;
  levels.forEach((lvl, lIdx) => {
    lvl.steps.forEach((_, sIdx) => {
      if (state.checkedSteps[`${lIdx}-${sIdx}`]) checked += 1;
    });
  });

  const signatures = Object.values(state.signatures).filter(Boolean).length;
  return { checked, total, signatures };
}

export type HhAlertSeverity = 'none' | 'warning' | 'critical';

export interface OrderHhDeviation {
  severity: HhAlertSeverity;
  estimatedHh: number;
  actualProgressPct: number;
  earnedHh: number;
  recordedHh: number | null;
  scheduledElapsedHh: number;
  effectiveConsumedHh: number;
  excessHh: number;
  overEstimatedHh: number;
  daysOverdue: number;
  reasonLabel: string;
  source: 'manual' | 'schedule' | 'none';
}

function formatLocalYmdDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function diffYmdDays(fromYmd: string, toYmd: string): number {
  const a = parseIsoUtc(fromYmd);
  const b = parseIsoUtc(toYmd);
  return Math.round((b - a) / 86400000);
}

export function evaluateOrderHhDeviation(
  wo: WorkOrder,
  arch: ActivityArchetype | undefined,
  state: OrderFieldState | undefined,
  referenceDate: Date = new Date(),
  isProgramStarted: boolean = true
): OrderHhDeviation {
  const status = getOrderStatus(state);
  const prog = arch
    ? getOrderProgress(arch, state)
    : { checked: 0, total: 0, signatures: 0 };

  let actualProgressPct = 0;
  if (status === 'Completada') {
    actualProgressPct = 100;
  } else if (prog.total > 0) {
    const stepRatio = prog.checked / prog.total;
    const sigRatio = prog.signatures / 4;
    actualProgressPct = Math.round((stepRatio * 0.85 + sigRatio * 0.15) * 100);
  } else {
    actualProgressPct = Math.round((prog.signatures / 4) * 100);
  }

  const earnedHh = Math.round((wo.hh * actualProgressPct) / 100);
  const recordedHh =
    typeof state?.executedHh === 'number' &&
    Number.isFinite(state.executedHh) &&
    state.executedHh >= 0
      ? Math.round(state.executedHh * 10) / 10
      : null;

  const todayYmd = formatLocalYmdDate(referenceDate);
  let scheduledElapsedRatio = 0;
  let daysOverdue = 0;

  if (isProgramStarted) {
    if (todayYmd > wo.endDate) {
      scheduledElapsedRatio = 1;
      daysOverdue = Math.max(1, diffYmdDays(wo.endDate, todayYmd));
    } else if (todayYmd >= wo.startDate) {
      const elapsedDays = Math.max(1, diffYmdDays(wo.startDate, todayYmd) + 1);
      scheduledElapsedRatio = Math.min(1, elapsedDays / Math.max(1, wo.days));
    }
  }

  const scheduledElapsedHh = Math.round(wo.hh * scheduledElapsedRatio);
  const effectiveConsumedHh = recordedHh !== null ? recordedHh : scheduledElapsedHh;

  if (status === 'Completada') {
    if (recordedHh !== null && recordedHh > wo.hh) {
      const overEst = Math.round((recordedHh - wo.hh) * 10) / 10;
      return {
        severity: 'critical',
        estimatedHh: wo.hh,
        actualProgressPct: 100,
        earnedHh: wo.hh,
        recordedHh,
        scheduledElapsedHh,
        effectiveConsumedHh,
        excessHh: overEst,
        overEstimatedHh: overEst,
        daysOverdue: 0,
        reasonLabel: `Cerrada con exceso de +${overEst} HH sobre el estimado (${wo.hh} HH)`,
        source: 'manual',
      };
    }

    return {
      severity: 'none',
      estimatedHh: wo.hh,
      actualProgressPct: 100,
      earnedHh: wo.hh,
      recordedHh,
      scheduledElapsedHh,
      effectiveConsumedHh,
      excessHh: 0,
      overEstimatedHh: 0,
      daysOverdue: 0,
      reasonLabel: 'Completada dentro de las HH estimadas',
      source: 'none',
    };
  }

  if (recordedHh !== null) {
    const overEst = Math.max(0, Math.round((recordedHh - wo.hh) * 10) / 10);
    const excessVsEarned = Math.max(0, Math.round((recordedHh - earnedHh) * 10) / 10);

    if (recordedHh > wo.hh) {
      return {
        severity: 'critical',
        estimatedHh: wo.hh,
        actualProgressPct,
        earnedHh,
        recordedHh,
        scheduledElapsedHh,
        effectiveConsumedHh,
        excessHh: excessVsEarned,
        overEstimatedHh: overEst,
        daysOverdue,
        reasonLabel: `Superó HH estimadas (+${overEst} HH) con ${actualProgressPct}% de avance real`,
        source: 'manual',
      };
    }

    const toleranceHh = Math.max(2, Math.round(wo.hh * 0.08));
    if (recordedHh > earnedHh + toleranceHh) {
      return {
        severity: 'warning',
        estimatedHh: wo.hh,
        actualProgressPct,
        earnedHh,
        recordedHh,
        scheduledElapsedHh,
        effectiveConsumedHh,
        excessHh: excessVsEarned,
        overEstimatedHh: 0,
        daysOverdue,
        reasonLabel: `HH reales (${recordedHh} HH) superan avance (${earnedHh} HH · ${actualProgressPct}%)`,
        source: 'manual',
      };
    }

    return {
      severity: 'none',
      estimatedHh: wo.hh,
      actualProgressPct,
      earnedHh,
      recordedHh,
      scheduledElapsedHh,
      effectiveConsumedHh,
      excessHh: 0,
      overEstimatedHh: 0,
      daysOverdue,
      reasonLabel: 'HH reales alineadas con el avance registrado',
      source: 'none',
    };
  }

  if (daysOverdue > 0) {
    const excessVsEarned = Math.max(0, wo.hh - earnedHh);
    return {
      severity: 'critical',
      estimatedHh: wo.hh,
      actualProgressPct,
      earnedHh,
      recordedHh: null,
      scheduledElapsedHh,
      effectiveConsumedHh,
      excessHh: excessVsEarned,
      overEstimatedHh: 0,
      daysOverdue,
      reasonLabel: `Plazo vencido (+${daysOverdue}d) · ${wo.hh} HH est. vs ${actualProgressPct}% avance`,
      source: 'schedule',
    };
  }

  const scheduleToleranceHh = Math.max(4, Math.round(wo.hh * 0.15));
  if (scheduledElapsedHh > earnedHh + scheduleToleranceHh) {
    const excessVsEarned = scheduledElapsedHh - earnedHh;
    return {
      severity: 'warning',
      estimatedHh: wo.hh,
      actualProgressPct,
      earnedHh,
      recordedHh: null,
      scheduledElapsedHh,
      effectiveConsumedHh,
      excessHh: excessVsEarned,
      overEstimatedHh: 0,
      daysOverdue: 0,
      reasonLabel: `Ritmo HH programado (${scheduledElapsedHh} HH) supera avance real (${actualProgressPct}%)`,
      source: 'schedule',
    };
  }

  return {
    severity: 'none',
    estimatedHh: wo.hh,
    actualProgressPct,
    earnedHh,
    recordedHh: null,
    scheduledElapsedHh,
    effectiveConsumedHh,
    excessHh: 0,
    overEstimatedHh: 0,
    daysOverdue: 0,
    reasonLabel: isProgramStarted
      ? 'Dentro de la ventana y HH estimadas'
      : 'Programa sin iniciar · Conteo base en 0',
    source: 'none',
  };
}

export interface OrderExpiryAlert {
  isExpiringUnder48h: boolean;
  isOverdue: boolean;
  hoursRemaining: number;
  urgencyLabel: string;
}

export function evaluateOrderExpiry48h(
  wo: WorkOrder,
  state: OrderFieldState | undefined,
  referenceDate: Date = new Date(),
  isProgramStarted: boolean = true
): OrderExpiryAlert {
  if (!isProgramStarted) {
    return {
      isExpiringUnder48h: false,
      isOverdue: false,
      hoursRemaining: Infinity,
      urgencyLabel: 'Sin iniciar',
    };
  }
  const status = getOrderStatus(state);
  if (status === 'Completada') {
    return {
      isExpiringUnder48h: false,
      isOverdue: false,
      hoursRemaining: Infinity,
      urgencyLabel: 'Completada',
    };
  }

  const [y, m, d] = wo.endDate.split('-').map(Number);
  if (!y || !m || !d) {
    return {
      isExpiringUnder48h: false,
      isOverdue: false,
      hoursRemaining: Infinity,
      urgencyLabel: 'Sin fecha',
    };
  }

  // Expiry happens at end of scheduled endDate (23:59:59 local)
  const endOfDayMs = new Date(y, m - 1, d, 23, 59, 59, 999).getTime();
  const hoursRemaining = (endOfDayMs - referenceDate.getTime()) / 3600000;

  if (hoursRemaining <= 0) {
    const overdueHours = Math.abs(hoursRemaining);
    const overdueDays = Math.max(1, Math.ceil(overdueHours / 24));
    return {
      isExpiringUnder48h: false,
      isOverdue: true,
      hoursRemaining,
      urgencyLabel: `Vencida (+${overdueDays}d)`,
    };
  }

  if (hoursRemaining < 48) {
    const roundedHours = Math.max(1, Math.ceil(hoursRemaining));
    return {
      isExpiringUnder48h: true,
      isOverdue: false,
      hoursRemaining,
      urgencyLabel: `Vence en ${roundedHours}h (<48h)`,
    };
  }

  return {
    isExpiringUnder48h: false,
    isOverdue: false,
    hoursRemaining,
    urgencyLabel: 'En plazo',
  };
}

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

export function isOrderUpdatedLast24h(
  state?: OrderFieldState,
  nowMs: number = Date.now()
): boolean {
  if (!state?.updatedAt) return false;
  const parsed = Date.parse(state.updatedAt);
  if (Number.isNaN(parsed)) return false;
  const diff = nowMs - parsed;
  return diff >= 0 && diff <= TWENTY_FOUR_HOURS_MS;
}

export function isOrderRecentOrNeedsReview(
  state?: OrderFieldState,
  nowMs: number = Date.now()
): boolean {
  if (!state) return false;
  if (state.needsReview) return true;
  if (isOrderUpdatedLast24h(state, nowMs)) return true;
  if (getOrderStatus(state) === 'En Ejecución') return true;
  return false;
}

export function isOrderPlannedForDate(
  state: OrderFieldState | undefined,
  dateYmd: string
): boolean {
  if (!state?.dailyPlanDate || !dateYmd) return false;
  return state.dailyPlanDate === dateYmd;
}

export interface DailyPlannedOrderEntry {
  wo: WorkOrder;
  priorityRank: number;
}

export function getDailyPlannedOrders(
  workOrders: WorkOrder[],
  fieldStateMap: FieldStateMap,
  dateYmd: string
): DailyPlannedOrderEntry[] {
  const entries: DailyPlannedOrderEntry[] = [];
  workOrders.forEach((wo) => {
    const st = fieldStateMap[wo.otCode];
    if (st?.dailyPlanDate === dateYmd) {
      const rank =
        typeof st.dailyPriorityOrder === 'number' &&
        Number.isFinite(st.dailyPriorityOrder) &&
        st.dailyPriorityOrder > 0
          ? st.dailyPriorityOrder
          : Number.MAX_SAFE_INTEGER;
      entries.push({ wo, priorityRank: rank });
    }
  });
  entries.sort(
    (a, b) =>
      a.priorityRank - b.priorityRank ||
      a.wo.startDay - b.wo.startDay ||
      a.wo.otCode.localeCompare(b.wo.otCode)
  );
  return entries.map((entry, idx) => ({
    wo: entry.wo,
    priorityRank: idx + 1,
  }));
}

export interface CustomActivityRecord extends ActivityArchetype {
  isCustom: true;
  assignedTanks: TankId[];
  useFastTrackingStagger: boolean;
  startDateBase: string; // YYYY-MM-DD
  createdAt: string;
}

const BASE_CAMPAIGN_UTC = Date.UTC(2026, 10, 10);

function parseIsoUtc(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map((n) => Number(n));
  if (!y || !m || !d) return BASE_CAMPAIGN_UTC;
  return Date.UTC(y, m - 1, d);
}

function formatUtcIso(utcMs: number): string {
  const dt = new Date(utcMs);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function buildCustomWorkOrders(
  customList: CustomActivityRecord[],
  programStartDate: string = INSTITUTIONAL_META.inicioCampana
): WorkOrder[] {
  const list: WorkOrder[] = [];
  const tanksOrder: TankId[] = INSTITUTIONAL_META.tanques;
  const campaignOriginUtc = parseIsoUtc(programStartDate);

  customList.forEach((arch) => {
    const baseUtc = parseIsoUtc(arch.startDateBase);
    const activeTanks = tanksOrder.filter((t) => arch.assignedTanks.includes(t));

    activeTanks.forEach((tank) => {
      const tankNum = tank.replace('T-', '');
      const shiftDays = arch.useFastTrackingStagger ? TANK_INFO[tank].desfaseDias : 0;
      const startUtc = baseUtc + shiftDays * 86400000;
      const endUtc = startUtc + Math.max(0, arch.days - 1) * 86400000;
      const startDay = Math.max(1, Math.round((startUtc - campaignOriginUtc) / 86400000) + 1);
      const endDay = startDay + Math.max(1, arch.days) - 1;

      const mm = resolveMm001Binding(arch.code, {
        phaseId: arch.phaseId,
        modality: arch.modality,
        name: arch.name,
        mmSystemGroup: arch.mmSystemGroup,
        mmProgramCodes: arch.mmProgramCodes,
        mmFrequencyCode: arch.mmFrequencyCode,
      });

      list.push({
        otCode: `OT-${tankNum}-${arch.code}`,
        tank,
        archetypeCode: arch.code,
        edt: arch.edt,
        phaseId: arch.phaseId,
        phaseLabel: arch.phaseLabel,
        name: arch.name,
        norma: arch.norma,
        formatoNormativo: arch.formatoNormativo,
        modality: arch.modality,
        priority: arch.priority,
        startDate: formatUtcIso(startUtc),
        endDate: formatUtcIso(endUtc),
        startDay,
        endDay,
        days: arch.days,
        hh: arch.hh,
        headcount: arch.headcount,
        turno: arch.turno,
        permitType: arch.permitType,
        permisoSiaho: `PT-${tankNum}-${arch.permitCodeSuffix}`,
        cuadrilla: arch.cuadrilla,
        mmProgramCodes: mm.mmProgramCodes,
        mmSopSection: mm.mmSopSection,
        mmSopId: mm.mmSopId,
        mmFrequencyCode: mm.mmFrequencyCode,
        mmSystemGroup: mm.mmSystemGroup,
      });
    });
  });

  return list;
}

export interface UserOrderStatusChangeItem {
  wo: WorkOrder;
  status: OrderStatus;
  previousStatus: OrderStatus;
  updatedAt: string;
  assigneeName: string;
  isUnseen: boolean;
}

export function doesOrderBelongToModuleScope(
  wo: WorkOrder,
  moduleId: string
): boolean {
  switch (moduleId) {
    case 'tanques':
    case 'programa':
    case 'planificacion':
    case 'ordenes_trabajo':
    case 'indicadores':
    case 'seguimiento':
    case 'formatos':
    case 'testigos_valuacion':
    case 'libro_obras':
    case 'revision_plan_procura':
    case 'calculo_limpieza':
    case 'avance_fibra':
    case 'tornilleria_torque':
    case 'catalogo_valvulas_bridas':
    case 'cierre_t2307':
    case 'minuta_t2301':
    case 'comunicado_paralizacion':
    case 'red_contraincendios_t2301':
    case 'inicio_api653':
    case 'enciclopedia_api653':
    case 'suite_api651_653':
    case 'calibracion_tanques':
    case 'valuaciones_t2301':
    case 'manual_integral':
    case 'pareto_analisis':
    case 'kanban_critico':
      return true;
    case 'personal':
      return wo.headcount > 0;
    case 'gestion_procura':
      return wo.phaseId !== 'RUTINAS';
    case 'automatizacion_scada':
      return (
        wo.phaseId === 'FASE_I' ||
        wo.phaseId === 'FASE_IV' ||
        wo.phaseId === 'FASE_V' ||
        wo.phaseId === 'FASE_VI' ||
        wo.phaseId === 'RUTINAS'
      );
    default:
      return true;
  }
}

export function getUserAssignedOrderUpdates(params: {
  workOrders: WorkOrder[];
  fieldStateMap: FieldStateMap;
  activeUserId: string;
  lastSeenAtIso?: string | null;
}): UserOrderStatusChangeItem[] {
  const { workOrders, fieldStateMap, activeUserId, lastSeenAtIso } = params;
  const lastSeenMs = lastSeenAtIso ? Date.parse(lastSeenAtIso) : 0;
  const validLastSeenMs = Number.isNaN(lastSeenMs) ? 0 : lastSeenMs;

  const updates: UserOrderStatusChangeItem[] = [];

  workOrders.forEach((wo) => {
    const state = fieldStateMap[wo.otCode];
    if (!state?.updatedAt) return;
    const assignee = resolveOrderAssignee(wo, state);
    if (assignee.userId !== activeUserId) return;

    const currentStatus = getOrderStatus(state);
    const hasStatusProgress =
      currentStatus !== 'Programada' ||
      Boolean(state.statusChangedAt) ||
      Boolean(state.needsReview);

    if (!hasStatusProgress) return;

    const updatedMs = Date.parse(state.updatedAt);
    if (Number.isNaN(updatedMs)) return;

    const isUnseen = validLastSeenMs === 0 || updatedMs > validLastSeenMs;
    const prevStatus: OrderStatus =
      state.lastKnownStatus && state.lastKnownStatus !== currentStatus
        ? state.lastKnownStatus
        : currentStatus === 'Completada'
          ? 'En Ejecución'
          : 'Programada';

    updates.push({
      wo,
      status: currentStatus,
      previousStatus: prevStatus,
      updatedAt: state.updatedAt,
      assigneeName: assignee.userName,
      isUnseen,
    });
  });

  updates.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  return updates;
}

