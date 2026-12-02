import {
  ActivityArchetype,
  CONSOLIDATED_HH_ROWS,
  TankId,
  WorkOrder,
  addDaysToYmd,
} from '../data/activitiesData';
import { FieldStateMap, getOrderProgress, getOrderStatus } from '../types/fieldState';
import { PersonnelMember } from '../types/personnel';
import {
  CRITICAL_CONSUMABLES,
  CriticalConsumableDef,
  DailyConsumptionLogEntry,
  EvaluatedConsumableStatus,
} from './consumablesInventory';

export interface ForecastDayRow {
  dayIndex: number;
  dateYmd: string;
  shortLabel: string;
  plannedHh: number;
  projectedHh: number;
  activeOtCount: number;
  projectedHeadcount: number;
}

export interface SpecialtyForecastRow {
  especialidad: string;
  shortLabel: string;
  activeOtCount: number;
  plannedHh30d: number;
  projectedHh30d: number;
  avgHeadcount: number;
  peakHeadcount: number;
  availableRosterCount: number;
  baselineCrewTarget: number;
  gapCount: number;
  status: 'Déficit' | 'Ajustado' | 'Cubierto';
  recommendation: string;
}

export interface ConsumableForecastRow {
  def: CriticalConsumableDef;
  currentStock: number;
  reorderPoint: number;
  historicalDailyRate: number;
  activePhaseOrdersCount: number;
  activePhaseHh30d: number;
  projected30dDemand: number;
  projectedEndStock: number;
  daysUntilReorder: number | null;
  daysUntilStockout: number | null;
  suggestedPurchaseQty: number;
  status: 'Crítico' | 'Requisitar' | 'Suficiente';
}

export interface ResourceForecast30dResult {
  baseDateYmd: string;
  endDateYmd: string;
  tankFilter: 'Todos' | TankId;
  historicalFactorRaw: number;
  historicalFactorApplied: number;
  sampledHistoricalOrders: number;
  totalPlannedHh30d: number;
  totalProjectedHh30d: number;
  peakDayHeadcount: number;
  peakDayDateYmd: string;
  activeOrdersIn30d: number;
  dailyTimeline: ForecastDayRow[];
  bySpecialty: SpecialtyForecastRow[];
  byConsumable: ConsumableForecastRow[];
  consumablesNeedingOrderCount: number;
  specialtiesWithGapCount: number;
}

const SHORT_SPECIALTY_LABELS: Record<string, string> = {
  'Ingeniero Residente (Ing. Sánchez Danny)': 'Ing. Residente',
  'Supervisor SIAHO / Control Atmosférico': 'Sup. SIAHO',
  'Inspectores QA/QC (API 653 / Nivel II-III NDT)': 'QA/QC NDT',
  'Supervisores de Área (Mecánico / Limpieza / Pintura)': 'Sup. Área',
  'Soldadores Calificados (6G / Estructural ASME IX)': 'Soldadores 6G',
  'Fabricadores / Tuberos / Caldereros': 'Fab. / Tuberos',
  'Arenadores y Pintores Industriales': 'Aren. / Pintores',
  'Operadores de Limpieza y Técnicos Sistemas Críticos': 'Limp. / Sist. Crít.',
  'Ayudantes Técnicos y Logística de Campo': 'Ayudantes / Log.',
};

// Baseline operational crew capacity per specialty (for 1–3 active tanks)
const BASELINE_CREW_PER_TANK: number[] = [1, 1, 2, 2, 4, 4, 3, 3, 4];

function doesOrderMatchSpecialty(wo: WorkOrder, specialtyIdx: number): boolean {
  const code = wo.archetypeCode;
  switch (specialtyIdx) {
    case 0:
    case 1:
    case 8:
      return true;
    case 2:
      return wo.phaseId === 'FASE_II' || code === 'P21' || code === 'P22' || code === 'P24' || code.startsWith('RUT-');
    case 3:
      return (
        wo.phaseId === 'FASE_I' ||
        wo.phaseId === 'FASE_III' ||
        wo.phaseId === 'FASE_IV' ||
        wo.phaseId === 'FASE_V' ||
        wo.phaseId === 'FASE_VI'
      );
    case 4:
      return (
        wo.phaseId === 'FASE_III' ||
        code === 'P11' ||
        code === 'P12' ||
        code === 'P13' ||
        code === 'P14' ||
        code === 'P15'
      );
    case 5:
      return (
        code === 'P01' ||
        wo.phaseId === 'FASE_III' ||
        code === 'P16' ||
        code === 'P17' ||
        code === 'P18'
      );
    case 6:
      return wo.phaseId === 'FASE_V';
    case 7:
      return (
        wo.phaseId === 'FASE_I' ||
        wo.phaseId === 'FASE_IV' ||
        wo.phaseId === 'RUTINAS' ||
        code === 'P23'
      );
    default:
      return true;
  }
}

// Weight of specialty within an active OT's HH when splitting OT load across matching specialties
function getSpecialtyShareInOrder(wo: WorkOrder, specialtyIdx: number): number {
  if (!doesOrderMatchSpecialty(wo, specialtyIdx)) return 0;
  // Direct execution specialties carry higher share than transversal supervision
  if (specialtyIdx === 0 || specialtyIdx === 1) return 0.08;
  if (specialtyIdx === 3) return 0.12;
  if (specialtyIdx === 8) return 0.16;
  if (specialtyIdx === 2 && wo.phaseId === 'FASE_II') return 0.55;
  if (specialtyIdx === 4 && wo.phaseId === 'FASE_III') return 0.34;
  if (specialtyIdx === 5 && wo.phaseId === 'FASE_III') return 0.28;
  if (specialtyIdx === 6 && wo.phaseId === 'FASE_V') return 0.52;
  if (specialtyIdx === 7 && (wo.phaseId === 'FASE_I' || wo.phaseId === 'FASE_IV' || wo.phaseId === 'RUTINAS')) {
    return 0.42;
  }
  return 0.22;
}

function formatShortDayMonth(ymd: string): string {
  const [, m, d] = ymd.split('-');
  return `${d}/${m}`;
}

export function build30DayResourceForecast(params: {
  workOrders: WorkOrder[];
  archetypes: ActivityArchetype[];
  fieldStateMap: FieldStateMap;
  personnelRoster: PersonnelMember[];
  consumablesEvalItems: EvaluatedConsumableStatus[];
  bitacoraLogs: DailyConsumptionLogEntry[];
  baseDateYmd: string;
  tankFilter: 'Todos' | TankId;
  applyHistoricalFactor: boolean;
}): ResourceForecast30dResult {
  const {
    workOrders,
    archetypes,
    fieldStateMap,
    personnelRoster,
    consumablesEvalItems,
    bitacoraLogs,
    baseDateYmd,
    tankFilter,
    applyHistoricalFactor,
  } = params;

  const HORIZON_DAYS = 30;
  const horizonDates: string[] = [];
  for (let i = 0; i < HORIZON_DAYS; i += 1) {
    horizonDates.push(addDaysToYmd(baseDateYmd, i));
  }
  const endDateYmd = horizonDates[horizonDates.length - 1];

  const archMap = new Map<string, ActivityArchetype>();
  archetypes.forEach((a) => archMap.set(a.code, a));

  const scopedOrders =
    tankFilter === 'Todos'
      ? workOrders
      : workOrders.filter((wo) => wo.tank === tankFilter);

  // 1. Calibrate historical execution HH ratio from completed / active OTs
  let histPlannedSum = 0;
  let histActualSum = 0;
  let sampledHistoricalOrders = 0;

  scopedOrders.forEach((wo) => {
    const st = fieldStateMap[wo.otCode];
    const status = getOrderStatus(st);
    const arch = archMap.get(wo.archetypeCode);
    const prog = arch
      ? getOrderProgress(arch, st)
      : { checked: 0, total: 0, signatures: 0 };

    if (typeof st?.executedHh === 'number' && st.executedHh > 0) {
      const progressFrac =
        status === 'Completada'
          ? 1
          : prog.total > 0
            ? Math.max(0.2, prog.checked / prog.total)
            : 0.5;
      histPlannedSum += wo.hh * progressFrac;
      histActualSum += st.executedHh;
      sampledHistoricalOrders += 1;
    } else if (status === 'Completada') {
      histPlannedSum += wo.hh;
      histActualSum += wo.hh;
      sampledHistoricalOrders += 1;
    }
  });

  const historicalFactorRaw =
    histPlannedSum > 0
      ? Math.round((histActualSum / histPlannedSum) * 100) / 100
      : 1.0;
  const clampedFactor = Math.min(1.45, Math.max(0.75, historicalFactorRaw));
  const historicalFactorApplied = applyHistoricalFactor ? clampedFactor : 1.0;

  // 2. Build 30-day daily timeline and specialty peak demand
  const activeOrdersIn30dSet = new Set<string>();
  const specialtyDailyHh: number[][] = CONSOLIDATED_HH_ROWS.map(() =>
    Array(HORIZON_DAYS).fill(0)
  );
  const specialtyDailyHeadcount: number[][] = CONSOLIDATED_HH_ROWS.map(() =>
    Array(HORIZON_DAYS).fill(0)
  );
  const specialtyOrdersSet: Set<string>[] = CONSOLIDATED_HH_ROWS.map(
    () => new Set<string>()
  );

  // Track active orders & HH per phase across the 30-day horizon for consumables projection
  const phaseActiveOrders30d = new Map<string, Set<string>>();
  const phaseHh30d = new Map<string, number>();

  const dailyTimeline: ForecastDayRow[] = horizonDates.map((dateYmd, dayIdx) => {
    let dayPlannedHh = 0;
    let dayActiveCount = 0;
    let dayHeadcountRaw = 0;

    scopedOrders.forEach((wo) => {
      const status = getOrderStatus(fieldStateMap[wo.otCode]);
      if (status === 'Completada') return;

      const inWindow = wo.startDate <= dateYmd && dateYmd <= wo.endDate;
      if (!inWindow) return;

      activeOrdersIn30dSet.add(wo.otCode);
      dayActiveCount += 1;

      const durationDays = Math.max(1, wo.days);
      const dailyOtHh = wo.hh / durationDays;
      dayPlannedHh += dailyOtHh;
      dayHeadcountRaw += Math.max(1, wo.headcount);

      // Phase load tracking
      const phaseSet = phaseActiveOrders30d.get(wo.phaseId) ?? new Set<string>();
      phaseSet.add(wo.otCode);
      phaseActiveOrders30d.set(wo.phaseId, phaseSet);
      phaseHh30d.set(wo.phaseId, (phaseHh30d.get(wo.phaseId) ?? 0) + dailyOtHh);

      // Split load across matching specialties proportionally
      let totalShare = 0;
      const shares = CONSOLIDATED_HH_ROWS.map((_, sIdx) => {
        const s = getSpecialtyShareInOrder(wo, sIdx);
        totalShare += s;
        return s;
      });

      if (totalShare > 0) {
        CONSOLIDATED_HH_ROWS.forEach((_, sIdx) => {
          const wShare = shares[sIdx] / totalShare;
          if (wShare <= 0) return;
          specialtyOrdersSet[sIdx].add(wo.otCode);
          specialtyDailyHh[sIdx][dayIdx] += dailyOtHh * wShare;
          specialtyDailyHeadcount[sIdx][dayIdx] += Math.max(0.25, wo.headcount * wShare);
        });
      }
    });

    const plannedRounded = Math.round(dayPlannedHh);
    const projectedRounded = Math.round(dayPlannedHh * historicalFactorApplied);
    const projectedHeadcount = Math.max(
      dayActiveCount > 0 ? 1 : 0,
      Math.round((projectedRounded / 9) * 10) / 10 || Math.round(dayHeadcountRaw)
    );

    return {
      dayIndex: dayIdx + 1,
      dateYmd,
      shortLabel: formatShortDayMonth(dateYmd),
      plannedHh: plannedRounded,
      projectedHh: projectedRounded,
      activeOtCount: dayActiveCount,
      projectedHeadcount: Math.ceil(projectedHeadcount),
    };
  });

  const totalPlannedHh30d = dailyTimeline.reduce((s, d) => s + d.plannedHh, 0);
  const totalProjectedHh30d = dailyTimeline.reduce((s, d) => s + d.projectedHh, 0);

  let peakDayHeadcount = 0;
  let peakDayDateYmd = baseDateYmd;
  dailyTimeline.forEach((d) => {
    if (d.projectedHeadcount > peakDayHeadcount) {
      peakDayHeadcount = d.projectedHeadcount;
      peakDayDateYmd = d.dateYmd;
    }
  });

  // 3. Build Specialty Staffing Projection Table
  const tankMultiplier = tankFilter === 'Todos' ? 2 : 1;
  const bySpecialty: SpecialtyForecastRow[] = CONSOLIDATED_HH_ROWS.map((row, sIdx) => {
    const plannedHh30d = Math.round(
      specialtyDailyHh[sIdx].reduce((sum, val) => sum + val, 0)
    );
    const projectedHh30d = Math.round(plannedHh30d * historicalFactorApplied);

    const dailyPeopleAdjusted = specialtyDailyHh[sIdx].map((hh) =>
      hh > 0 ? Math.max(1, Math.ceil((hh * historicalFactorApplied) / 9)) : 0
    );
    const peakHeadcount = dailyPeopleAdjusted.reduce((m, v) => Math.max(m, v), 0);
    const activeDaysCount = dailyPeopleAdjusted.filter((v) => v > 0).length;
    const avgHeadcount =
      activeDaysCount > 0
        ? Math.round(
            (dailyPeopleAdjusted.reduce((s, v) => s + v, 0) / activeDaysCount) * 10
          ) / 10
        : 0;

    const availableRosterCount = personnelRoster.filter(
      (m) =>
        m.especialidad === row.especialidad &&
        m.aptitude !== 'Reposo / No Disponible' &&
        (tankFilter === 'Todos' ||
          m.assignedTank === 'Multitanque (8 Activos)' ||
          (m.assignedTank as string) === 'Multitanque (3 Activos)' ||
          m.assignedTank === tankFilter)
    ).length;

    const baselineCrewTarget = BASELINE_CREW_PER_TANK[sIdx] * tankMultiplier;
    const effectiveCoverage = Math.max(availableRosterCount, 0);
    const gapCount = Math.max(0, peakHeadcount - effectiveCoverage);

    let status: 'Déficit' | 'Ajustado' | 'Cubierto' = 'Cubierto';
    if (peakHeadcount > 0 && availableRosterCount < peakHeadcount) {
      status = gapCount >= 2 || availableRosterCount === 0 ? 'Déficit' : 'Ajustado';
    } else if (peakHeadcount > 0 && availableRosterCount === peakHeadcount) {
      status = 'Ajustado';
    }

    let recommendation = 'Capacidad cubierta para los próximos 30 días.';
    if (peakHeadcount === 0) {
      recommendation = 'Sin carga directa asignada en esta ventana de 30 días.';
    } else if (availableRosterCount === 0) {
      recommendation = `Incorporar/asignar ${peakHeadcount} especialista(s) en nómina antes del pico.`;
    } else if (gapCount > 0) {
      recommendation = `Reforzar con +${gapCount} persona(s) o programar sobretiempo en días pico.`;
    } else if (status === 'Ajustado') {
      recommendation = 'Margen mínimo (0 holgura); prever respaldo ante ausentismo.';
    }

    return {
      especialidad: row.especialidad,
      shortLabel: SHORT_SPECIALTY_LABELS[row.especialidad] ?? row.especialidad,
      activeOtCount: specialtyOrdersSet[sIdx].size,
      plannedHh30d,
      projectedHh30d,
      avgHeadcount,
      peakHeadcount,
      availableRosterCount,
      baselineCrewTarget,
      gapCount,
      status,
      recommendation,
    };
  });

  // 4. Build 30-Day Consumables Demand Projection using historical bitacora burn + scheduled phase load
  const evalMap = new Map<string, EvaluatedConsumableStatus>();
  consumablesEvalItems.forEach((item) => evalMap.set(item.def.id, item));

  const tankLogScale = tankFilter === 'Todos' ? 1 : 0.38;

  const byConsumable: ConsumableForecastRow[] = CRITICAL_CONSUMABLES.map((def) => {
    const evalItem = evalMap.get(def.id);
    const currentStock = evalItem?.currentStock ?? def.defaultInitialStock;
    const reorderPoint = evalItem?.reorderPoint ?? def.defaultReorderPoint;

    // Historical daily rate from bitacora logs (filtered by tank if selected)
    const relevantLogs = bitacoraLogs.filter(
      (l) => l.consumableId === def.id && (tankFilter === 'Todos' || l.tank === tankFilter)
    );
    const uniqueDays = new Set(relevantLogs.map((l) => l.dateYmd));
    const logTotalQty = relevantLogs.reduce((s, l) => s + Math.max(0, l.quantity), 0);
    const historicalDailyRate =
      uniqueDays.size > 0
        ? Math.round((logTotalQty / uniqueDays.size) * 10) / 10
        : Math.round((evalItem?.avgDailyBurn ?? def.dailyBurnHint) * tankLogScale * 10) / 10;

    // Scheduled OTs in the 30-day horizon matching this consumable's phases
    const activePhaseOrders = new Set<string>();
    let activePhaseHh30d = 0;
    def.phases.forEach((ph) => {
      const set = phaseActiveOrders30d.get(ph);
      if (set) set.forEach((c) => activePhaseOrders.add(c));
      activePhaseHh30d += phaseHh30d.get(ph) ?? 0;
    });

    // Combine historical daily burn rate with scheduled 30-day phase intensity
    // Baseline reference intensity: ~420 HH/30d per active phase across campaign
    const phaseIntensityFactor =
      activePhaseOrders.size > 0
        ? Math.min(1.65, Math.max(0.45, activePhaseHh30d / 420))
        : 0.15;

    const effectiveDailyBurn =
      (historicalDailyRate > 0 ? historicalDailyRate : def.dailyBurnHint * tankLogScale) *
      phaseIntensityFactor *
      historicalFactorApplied;

    const projected30dDemand = Math.max(
      activePhaseOrders.size > 0 ? 1 : 0,
      Math.round(effectiveDailyBurn * HORIZON_DAYS)
    );
    const projectedEndStock = Math.round((currentStock - projected30dDemand) * 10) / 10;

    const daysUntilReorder =
      effectiveDailyBurn > 0
        ? currentStock <= reorderPoint
          ? 0
          : Math.round(((currentStock - reorderPoint) / effectiveDailyBurn) * 10) / 10
        : null;

    const daysUntilStockout =
      effectiveDailyBurn > 0
        ? Math.round((currentStock / effectiveDailyBurn) * 10) / 10
        : null;

    // Recommended pre-order so stock stays >= reorderPoint throughout 30 days
    const targetRequired = projected30dDemand + reorderPoint;
    const suggestedPurchaseQty = Math.max(
      0,
      Math.ceil((targetRequired - currentStock) / 5) * 5
    );

    let status: 'Crítico' | 'Requisitar' | 'Suficiente' = 'Suficiente';
    if (
      currentStock <= reorderPoint ||
      projectedEndStock < 0 ||
      (daysUntilStockout !== null && daysUntilStockout <= 7)
    ) {
      status = 'Crítico';
    } else if (projectedEndStock < reorderPoint || suggestedPurchaseQty > 0) {
      status = 'Requisitar';
    }

    return {
      def,
      currentStock,
      reorderPoint,
      historicalDailyRate: Math.round(historicalDailyRate * 10) / 10,
      activePhaseOrdersCount: activePhaseOrders.size,
      activePhaseHh30d: Math.round(activePhaseHh30d),
      projected30dDemand,
      projectedEndStock,
      daysUntilReorder,
      daysUntilStockout,
      suggestedPurchaseQty,
      status,
    };
  });

  const consumablesNeedingOrderCount = byConsumable.filter(
    (c) => c.status !== 'Suficiente'
  ).length;
  const specialtiesWithGapCount = bySpecialty.filter(
    (s) => s.status === 'Déficit'
  ).length;

  return {
    baseDateYmd,
    endDateYmd,
    tankFilter,
    historicalFactorRaw,
    historicalFactorApplied,
    sampledHistoricalOrders,
    totalPlannedHh30d,
    totalProjectedHh30d,
    peakDayHeadcount,
    peakDayDateYmd,
    activeOrdersIn30d: activeOrdersIn30dSet.size,
    dailyTimeline,
    bySpecialty,
    byConsumable,
    consumablesNeedingOrderCount,
    specialtiesWithGapCount,
  };
}
