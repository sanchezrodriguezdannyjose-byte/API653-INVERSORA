import { useMemo, useState } from 'react';
import {
  ACTIVITY_ARCHETYPES,
  ActivityArchetype,
  INSTITUTIONAL_META,
  TankId,
  WorkOrder,
  addDaysToYmd,
  diffDaysYmd,
  getCampaignEndDate,
  getTankWindowsForStart,
} from '../data/activitiesData';
import {
  FieldStateMap,
  SignatureRole,
  evaluateOrderExpiry48h,
  evaluateOrderHhDeviation,
  getOrderStatus,
} from '../types/fieldState';
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  FileSignature,
  Gauge,
  PackageCheck,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { OfficialLogo } from './OfficialLogo';

export type ExecutiveModuleId =
  | 'tanques'
  | 'programa'
  | 'planificacion'
  | 'ordenes_trabajo'
  | 'personal'
  | 'indicadores'
  | 'seguimiento'
  | 'formatos'
  | 'manual_integral'
  | 'pareto_analisis'
  | 'automatizacion_scada'
  | 'siaho'
  | 'charlas_siho'
  | 'kanban_critico'
  | 'gestion_procura'
  | 'historial_correctivo'
  | 'testigos_valuacion'
  | 'calculo_limpieza'
  | 'avance_fibra'
  | 'tornilleria_torque'
  | 'cierre_t2307'
  | 'inicio_api653'
  | 'enciclopedia_api653'
  | 'suite_api651_653'
  | 'wps_pqr_api653'
  | 'auditoria_tpm'
  | 'brochure_corporativo';

export interface QuickNavModuleItem {
  id: ExecutiveModuleId;
  title: string;
  metric: string;
  alertCount?: number;
}

export type RhythmTrafficLight = 'verde' | 'ambar' | 'rojo';

export interface ExecutionRhythmDayPoint {
  dayNum: number;
  dateYmd: string;
  globalPlannedPct: number;
  globalActualPct: number | null;
  criticalPlannedPct: number;
  criticalActualPct: number | null;
}

export interface ExecutionRhythmTelemetry {
  totalCampaignDays: number;
  currentDayIndex: number; // 1-based if started, 0 if not started
  points: ExecutionRhythmDayPoint[];
  globalPlannedPctNow: number;
  globalActualPctNow: number;
  globalDeviationPct: number;
  criticalPlannedPctNow: number;
  criticalActualPctNow: number;
  criticalDeviationPct: number;
  criticalOrdersCount: number;
  criticalCompletedCount: number;
  overdueCriticalOrders: WorkOrder[];
  expiringCriticalOrders: WorkOrder[];
  trafficLight: RhythmTrafficLight;
  headline: string;
  detail: string;
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

export interface DeviationPredictionTankForecast {
  tankId: TankId;
  plannedEndDate: string;
  projectedEndDate: string;
  plannedPctToDate: number;
  actualPctToDate: number;
  delayDays: number;
  accumulatedDelayPct: number;
  meetsDeadline: boolean;
  isPreventiveAlert: boolean;
}

export interface DeviationPredictionTelemetry {
  totalCampaignDays: number;
  currentDayIndex: number;
  remainingOriginalDays: number;
  originalEndDate: string;
  projectedEndDate: string;
  projectedTotalDays: number;
  projectedDelayDays: number;
  plannedPctToDate: number;
  actualPctToDate: number;
  scheduleGapPct: number;
  projectedSlippagePct: number;
  accumulatedDelayPct: number;
  spi: number;
  dailyVelocityPct: number;
  requiredDailyVelocityPct: number;
  meetsOriginalDeadline: boolean;
  isPreventiveAlertActive: boolean;
  alertSeverity: 'control' | 'preventiva' | 'critica';
  headline: string;
  recommendation: string;
  perTank: DeviationPredictionTankForecast[];
}

function computeScheduledRatioAtDate(wo: WorkOrder, dateYmd: string): number {
  if (dateYmd < wo.startDate) return 0;
  if (dateYmd >= wo.endDate) return 1;
  const elapsed = Math.max(1, diffDaysYmd(wo.startDate, dateYmd) + 1);
  return Math.min(1, elapsed / Math.max(1, wo.days));
}

export function computeExecutionRhythmTelemetry(params: {
  workOrders: WorkOrder[];
  archetypes?: ActivityArchetype[];
  fieldStateMap: FieldStateMap;
  programStartDate: string;
  todayYmd: string;
  isProgramStarted: boolean;
}): ExecutionRhythmTelemetry {
  const {
    workOrders,
    archetypes = ACTIVITY_ARCHETYPES,
    fieldStateMap,
    programStartDate,
    todayYmd,
    isProgramStarted,
  } = params;

  const archMap = new Map<string, ActivityArchetype>();
  archetypes.forEach((a) => archMap.set(a.code, a));

  const totalCampaignDays = INSTITUTIONAL_META.totalCampanaDias;
  const rawDay = diffDaysYmd(programStartDate, todayYmd) + 1;
  const currentDayIndex = isProgramStarted
    ? Math.max(1, Math.min(totalCampaignDays, rawDay))
    : 0;
  const effectiveTodayYmd =
    currentDayIndex > 0
      ? addDaysToYmd(programStartDate, currentDayIndex - 1)
      : programStartDate;

  const criticalOrders = workOrders.filter((w) => w.priority === 'Crítica');
  const activeCriticalPool = criticalOrders.length > 0 ? criticalOrders : workOrders;

  const refDateParts = effectiveTodayYmd.split('-').map(Number);
  const refDate =
    refDateParts.length === 3
      ? new Date(refDateParts[0], refDateParts[1] - 1, refDateParts[2], 12, 0, 0)
      : new Date();

  const orderInfos = workOrders.map((wo) => {
    const st = fieldStateMap[wo.otCode];
    const arch = archMap.get(wo.archetypeCode);
    const status = getOrderStatus(st);
    const dev = evaluateOrderHhDeviation(wo, arch, st, refDate, isProgramStarted);
    const actualRatio =
      status === 'Completada' ? 1 : Math.min(1, Math.max(0, dev.actualProgressPct / 100));
    const rawStampYmd =
      (st?.statusChangedAt && st.statusChangedAt.slice(0, 10)) ||
      (st?.updatedAt && st.updatedAt.slice(0, 10)) ||
      effectiveTodayYmd;
    const clampedEndYmd =
      rawStampYmd < programStartDate
        ? programStartDate
        : rawStampYmd > effectiveTodayYmd
          ? effectiveTodayYmd
          : rawStampYmd;
    const startRampYmd =
      wo.startDate < programStartDate
        ? programStartDate
        : wo.startDate > clampedEndYmd
          ? clampedEndYmd
          : wo.startDate;
    const rampSpanDays = Math.max(1, diffDaysYmd(startRampYmd, clampedEndYmd) + 1);

    return {
      wo,
      isCritical: wo.priority === 'Crítica',
      weight: Math.max(1, wo.hh),
      status,
      actualRatio,
      startRampYmd,
      clampedEndYmd,
      rampSpanDays,
    };
  });

  const totalWeight = orderInfos.reduce((s, o) => s + o.weight, 0) || 1;
  const criticalWeight =
    orderInfos.filter((o) => o.isCritical).reduce((s, o) => s + o.weight, 0) || totalWeight;

  const points: ExecutionRhythmDayPoint[] = [];

  for (let dayNum = 1; dayNum <= totalCampaignDays; dayNum += 1) {
    const dateYmd = addDaysToYmd(programStartDate, dayNum - 1);
    let globalPlanSum = 0;
    let criticalPlanSum = 0;
    let globalActSum = 0;
    let criticalActSum = 0;

    const withinActualHorizon =
      isProgramStarted ? dayNum <= currentDayIndex : dayNum === 1;

    orderInfos.forEach((info) => {
      const schedRatio = computeScheduledRatioAtDate(info.wo, dateYmd);
      globalPlanSum += schedRatio * info.weight;
      if (info.isCritical) {
        criticalPlanSum += schedRatio * info.weight;
      }

      if (withinActualHorizon && info.actualRatio > 0) {
        let dayActualRatio = 0;
        if (!isProgramStarted) {
          dayActualRatio = info.actualRatio;
        } else if (dateYmd >= info.clampedEndYmd) {
          dayActualRatio = info.actualRatio;
        } else if (dateYmd >= info.startRampYmd) {
          const elapsed = Math.max(1, diffDaysYmd(info.startRampYmd, dateYmd) + 1);
          dayActualRatio =
            info.actualRatio * Math.min(1, elapsed / info.rampSpanDays);
        }
        globalActSum += dayActualRatio * info.weight;
        if (info.isCritical) {
          criticalActSum += dayActualRatio * info.weight;
        }
      }
    });

    points.push({
      dayNum,
      dateYmd,
      globalPlannedPct: round1((globalPlanSum / totalWeight) * 100),
      globalActualPct: withinActualHorizon
        ? round1((globalActSum / totalWeight) * 100)
        : null,
      criticalPlannedPct: round1((criticalPlanSum / criticalWeight) * 100),
      criticalActualPct: withinActualHorizon
        ? round1((criticalActSum / criticalWeight) * 100)
        : null,
    });
  }

  const refPoint =
    currentDayIndex > 0 ? points[currentDayIndex - 1] : points[0];

  const globalPlannedPctNow = isProgramStarted ? refPoint?.globalPlannedPct ?? 0 : 0;
  const globalActualPctNow = refPoint?.globalActualPct ?? 0;
  const globalDeviationPct = round1(globalActualPctNow - globalPlannedPctNow);

  const criticalPlannedPctNow = isProgramStarted ? refPoint?.criticalPlannedPct ?? 0 : 0;
  const criticalActualPctNow = refPoint?.criticalActualPct ?? 0;
  const criticalDeviationPct = round1(criticalActualPctNow - criticalPlannedPctNow);

  const overdueCriticalOrders = activeCriticalPool.filter((wo) => {
    if (!isProgramStarted) return false;
    return (
      effectiveTodayYmd > wo.endDate &&
      getOrderStatus(fieldStateMap[wo.otCode]) !== 'Completada'
    );
  });

  const expiringCriticalOrders = activeCriticalPool.filter((wo) => {
    if (!isProgramStarted) return false;
    return evaluateOrderExpiry48h(wo, fieldStateMap[wo.otCode], refDate, isProgramStarted)
      .isExpiringUnder48h;
  });

  const criticalCompletedCount = activeCriticalPool.filter(
    (wo) => getOrderStatus(fieldStateMap[wo.otCode]) === 'Completada'
  ).length;

  let trafficLight: RhythmTrafficLight = 'verde';
  let headline = 'RUTA CRÍTICA EN CONTROL (VERDE)';
  let detail =
    'El ritmo de ejecución diario acompaña o supera la curva del cronograma maestro.';

  if (!isProgramStarted) {
    trafficLight = 'verde';
    headline = 'CRONOGRAMA EN ESPERA DE ARRANQUE (VERDE)';
    detail =
      'Curva base del cronograma maestro cargada al 0%. Inicie el programa para comparar el ritmo real diario.';
  } else if (overdueCriticalOrders.length > 0 || criticalDeviationPct <= -12) {
    trafficLight = 'rojo';
    headline = 'DESVIACIÓN CRÍTICA EN RUTA CRÍTICA (ROJO)';
    detail =
      overdueCriticalOrders.length > 0
        ? `${overdueCriticalOrders.length} OT crítica(s) vencida(s) y brecha de ${criticalDeviationPct}% frente al cronograma maestro.`
        : `El avance en ruta crítica (${criticalActualPctNow}%) presenta un atraso de ${Math.abs(criticalDeviationPct)}% respecto al maestro (${criticalPlannedPctNow}%).`;
  } else if (criticalDeviationPct <= -4 || expiringCriticalOrders.length > 0) {
    trafficLight = 'ambar';
    headline = 'PRECAUCIÓN: DESVIACIÓN MODERADA EN RUTA CRÍTICA (ÁMBAR)';
    detail =
      expiringCriticalOrders.length > 0
        ? `${expiringCriticalOrders.length} OT crítica(s) vencen en <48h · Brecha actual: ${criticalDeviationPct}%.`
        : `Ligero rezago de ${Math.abs(criticalDeviationPct)}% en ruta crítica frente al cronograma maestro.`;
  } else if (criticalDeviationPct >= 2) {
    trafficLight = 'verde';
    headline = 'RITMO ADELANTADO EN RUTA CRÍTICA (VERDE)';
    detail = `La ruta crítica supera en +${criticalDeviationPct}% la línea base del cronograma maestro.`;
  }

  return {
    totalCampaignDays,
    currentDayIndex,
    points,
    globalPlannedPctNow,
    globalActualPctNow,
    globalDeviationPct,
    criticalPlannedPctNow,
    criticalActualPctNow,
    criticalDeviationPct,
    criticalOrdersCount: activeCriticalPool.length,
    criticalCompletedCount,
    overdueCriticalOrders,
    expiringCriticalOrders,
    trafficLight,
    headline,
    detail,
  };
}

export function computeDeviationPredictionTelemetry(params: {
  workOrders: WorkOrder[];
  archetypes?: ActivityArchetype[];
  fieldStateMap: FieldStateMap;
  programStartDate: string;
  todayYmd: string;
  isProgramStarted: boolean;
  rhythm?: ExecutionRhythmTelemetry;
}): DeviationPredictionTelemetry {
  const {
    workOrders,
    archetypes = ACTIVITY_ARCHETYPES,
    fieldStateMap,
    programStartDate,
    todayYmd,
    isProgramStarted,
  } = params;

  const rhythm =
    params.rhythm ??
    computeExecutionRhythmTelemetry({
      workOrders,
      archetypes,
      fieldStateMap,
      programStartDate,
      todayYmd,
      isProgramStarted,
    });

  const totalCampaignDays = rhythm.totalCampaignDays;
  const currentDayIndex = rhythm.currentDayIndex;
  const originalEndDate = getCampaignEndDate(programStartDate);
  const remainingOriginalDays = isProgramStarted
    ? Math.max(0, totalCampaignDays - currentDayIndex)
    : totalCampaignDays;

  const plannedPctToDate = rhythm.globalPlannedPctNow;
  const actualPctToDate = rhythm.globalActualPctNow;
  const scheduleGapPct = round1(Math.max(0, plannedPctToDate - actualPctToDate));
  const spi = plannedPctToDate > 0 ? round2(actualPctToDate / plannedPctToDate) : 1;

  const nominalDailyVelocityPct = round2(100 / totalCampaignDays);
  const dailyVelocityPct =
    isProgramStarted && currentDayIndex > 0
      ? round2(actualPctToDate / currentDayIndex)
      : nominalDailyVelocityPct;

  const requiredDailyVelocityPct =
    remainingOriginalDays > 0
      ? round2(Math.max(0, 100 - actualPctToDate) / remainingOriginalDays)
      : round2(Math.max(0, 100 - actualPctToDate));

  let projectedTotalDays = totalCampaignDays;
  if (actualPctToDate >= 99.9) {
    projectedTotalDays = Math.max(1, currentDayIndex || 1);
  } else if (!isProgramStarted) {
    projectedTotalDays = totalCampaignDays;
  } else if (actualPctToDate <= 0 && plannedPctToDate > 0) {
    const idleSlippageDays = Math.max(
      currentDayIndex,
      Math.round(totalCampaignDays * (plannedPctToDate / 100))
    );
    projectedTotalDays = totalCampaignDays + idleSlippageDays;
  } else {
    const effectiveDailyRate = Math.max(0.15, dailyVelocityPct);
    const remainingProjectedDays = Math.ceil((100 - actualPctToDate) / effectiveDailyRate);
    projectedTotalDays = currentDayIndex + remainingProjectedDays;
  }

  const projectedEndDate = addDaysToYmd(programStartDate, projectedTotalDays - 1);
  const projectedDelayDays = diffDaysYmd(originalEndDate, projectedEndDate);
  const projectedSlippagePct = round1(
    Math.max(0, (projectedDelayDays / totalCampaignDays) * 100)
  );
  const accumulatedDelayPct = round1(Math.max(scheduleGapPct, projectedSlippagePct));

  const meetsOriginalDeadline = !isProgramStarted || projectedDelayDays <= 0;
  const isPreventiveAlertActive =
    isProgramStarted &&
    (accumulatedDelayPct > 10 || (plannedPctToDate >= 5 && spi < 0.9));

  const alertSeverity: DeviationPredictionTelemetry['alertSeverity'] =
    !isProgramStarted || !isPreventiveAlertActive
      ? 'control'
      : accumulatedDelayPct >= 20 || projectedDelayDays >= 14
        ? 'critica'
        : 'preventiva';

  const tankWindows = getTankWindowsForStart(programStartDate);
  const effectiveTodayYmd =
    currentDayIndex > 0
      ? addDaysToYmd(programStartDate, currentDayIndex - 1)
      : programStartDate;
  const refParts = effectiveTodayYmd.split('-').map(Number);
  const refDate =
    refParts.length === 3
      ? new Date(refParts[0], refParts[1] - 1, refParts[2], 12, 0, 0)
      : new Date();
  const archMap = new Map<string, ActivityArchetype>();
  archetypes.forEach((a) => archMap.set(a.code, a));

  const perTank: DeviationPredictionTankForecast[] = INSTITUTIONAL_META.tanques.map((tankId) => {
    const win = tankWindows[tankId];
    const tankOrders = workOrders.filter((w) => w.tank === tankId);
    const tankSpanDays = Math.max(1, diffDaysYmd(win.ventanaInicio, win.ventanaFin) + 1);

    let weightSum = 0;
    let planSum = 0;
    let actSum = 0;

    tankOrders.forEach((wo) => {
      const w = Math.max(1, wo.hh);
      weightSum += w;
      if (isProgramStarted) {
        planSum += computeScheduledRatioAtDate(wo, effectiveTodayYmd) * w;
      }
      const st = fieldStateMap[wo.otCode];
      const status = getOrderStatus(st);
      const dev = evaluateOrderHhDeviation(wo, archMap.get(wo.archetypeCode), st, refDate, isProgramStarted);
      const actRatio =
        status === 'Completada' ? 1 : Math.min(1, Math.max(0, dev.actualProgressPct / 100));
      actSum += actRatio * w;
    });

    const totalW = weightSum || 1;
    const tPlanned = isProgramStarted ? round1((planSum / totalW) * 100) : 0;
    const tActual = round1((actSum / totalW) * 100);
    const tGap = round1(Math.max(0, tPlanned - tActual));

    const tankElapsedDays =
      isProgramStarted && effectiveTodayYmd >= win.ventanaInicio
        ? Math.max(1, diffDaysYmd(win.ventanaInicio, effectiveTodayYmd) + 1)
        : 0;

    let tProjectedTotalDays = tankSpanDays;
    if (tActual >= 99.9) {
      tProjectedTotalDays = Math.max(1, tankElapsedDays || 1);
    } else if (isProgramStarted && tankElapsedDays > 0) {
      if (tActual <= 0 && tPlanned > 0) {
        tProjectedTotalDays =
          tankSpanDays + Math.max(tankElapsedDays, Math.round(tankSpanDays * (tPlanned / 100)));
      } else {
        const tankDailyVel = Math.max(0.15, tActual / tankElapsedDays);
        tProjectedTotalDays = tankElapsedDays + Math.ceil((100 - tActual) / tankDailyVel);
      }
    }

    const tProjectedEnd = addDaysToYmd(win.ventanaInicio, tProjectedTotalDays - 1);
    const tDelayDays = isProgramStarted ? diffDaysYmd(win.ventanaFin, tProjectedEnd) : 0;
    const tSlippagePct = round1(Math.max(0, (tDelayDays / tankSpanDays) * 100));
    const tAccumDelay = round1(Math.max(tGap, tSlippagePct));

    return {
      tankId,
      plannedEndDate: win.ventanaFin,
      projectedEndDate: tProjectedEnd,
      plannedPctToDate: tPlanned,
      actualPctToDate: tActual,
      delayDays: tDelayDays,
      accumulatedDelayPct: tAccumDelay,
      meetsDeadline: !isProgramStarted || tDelayDays <= 0,
      isPreventiveAlert: isProgramStarted && tAccumDelay > 10,
    };
  });

  let headline = 'PROYECCIÓN DE CIERRE EN FECHA ORIGINAL';
  let recommendation =
    `El ritmo de avance actual sostiene el cierre dentro de los ${totalCampaignDays} días programados de campaña.`;

  if (!isProgramStarted) {
    headline = `LÍNEA BASE DE CIERRE CONFIGURADA (${totalCampaignDays} DÍAS)`;
    recommendation = `Fecha meta original: ${originalEndDate}. Inicie el programa para activar la proyección dinámica de ritmo y alertas >10%.`;
  } else if (actualPctToDate >= 99.9) {
    headline = 'CAMPAÑA COMPLETADA DENTRO DEL HORIZONTE DE CONTROL';
    recommendation = 'El 100% de las HH ponderadas han sido ejecutadas.';
  } else if (isPreventiveAlertActive) {
    headline =
      alertSeverity === 'critica'
        ? `ALERTA CRÍTICA DE DESVIACIÓN (+${Math.max(0, projectedDelayDays)} DÍAS · ${accumulatedDelayPct}% RETRASO)`
        : `ALERTA PREVENTIVA: RETRASO ACUMULADO >10% (${accumulatedDelayPct}%)`;
    recommendation = `El ritmo actual (${dailyVelocityPct}%/día) proyecta cierre el ${projectedEndDate} (${
      projectedDelayDays > 0 ? `+${projectedDelayDays} días sobre ${originalEndDate}` : `cerca de ${originalEndDate}`
    }). Acelere a ${requiredDailyVelocityPct}%/día mediante doble turno o redistribución de cuadrillas.`;
  } else if (projectedDelayDays > 0) {
    headline = `DESVÍO LEVE PROYECTADO (+${projectedDelayDays} DÍAS · ${accumulatedDelayPct}%)`;
    recommendation = `Brecha controlada debajo del umbral del 10%. Incrementar ritmo de ${dailyVelocityPct}%/día a ${requiredDailyVelocityPct}%/día recupera la fecha original (${originalEndDate}).`;
  } else {
    headline =
      projectedDelayDays < 0
        ? `CIERRE PROYECTADO CON HOLGURA (${Math.abs(projectedDelayDays)} DÍAS ANTES)`
        : 'PROYECCIÓN DE CIERRE CUMPLIENDO FECHA ORIGINAL';
    recommendation = `Velocidad real (${dailyVelocityPct}%/día) supera o iguala la requerida (${requiredDailyVelocityPct}%/día) para cerrar el ${originalEndDate}.`;
  }

  return {
    totalCampaignDays,
    currentDayIndex,
    remainingOriginalDays,
    originalEndDate,
    projectedEndDate,
    projectedTotalDays,
    projectedDelayDays,
    plannedPctToDate,
    actualPctToDate,
    scheduleGapPct,
    projectedSlippagePct,
    accumulatedDelayPct,
    spi,
    dailyVelocityPct,
    requiredDailyVelocityPct,
    meetsOriginalDeadline,
    isPreventiveAlertActive,
    alertSeverity,
    headline,
    recommendation,
    perTank,
  };
}

interface ExecutiveSystemHealthDashboardProps {
  workOrders: WorkOrder[];
  archetypes?: ActivityArchetype[];
  fieldStateMap: FieldStateMap;
  programStartDate: string;
  isProgramStarted: boolean;
  todayYmd: string;
  expiring48hCount: number;
  belowReorderCount: number;
  siahoOpenAlertCount: number;
  globalEppCompliancePct: number;
  qaReportsCount: number;
  personnelCount: number;
  activeQrShiftsCount: number;
  quickNavModules: QuickNavModuleItem[];
  onOpenModule: (moduleId: ExecutiveModuleId) => void;
  onOpenProgramStart: () => void;
}

type HealthStatusLevel = 'Óptima' | 'Atención' | 'Crítica' | 'En Espera (0%)';

function statusTextColor(level: HealthStatusLevel): string {
  switch (level) {
    case 'Óptima':
      return 'text-emerald-700';
    case 'Atención':
      return 'text-amber-700';
    case 'Crítica':
      return 'text-rose-700';
    default:
      return 'text-slate-600';
  }
}

export function ExecutiveSystemHealthDashboard({
  workOrders,
  archetypes = ACTIVITY_ARCHETYPES,
  fieldStateMap,
  programStartDate,
  isProgramStarted,
  todayYmd,
  expiring48hCount,
  belowReorderCount,
  siahoOpenAlertCount,
  globalEppCompliancePct,
  qaReportsCount,
  personnelCount,
  activeQrShiftsCount,
  quickNavModules,
  onOpenModule,
  onOpenProgramStart,
}: ExecutiveSystemHealthDashboardProps) {
  const [rhythmSeriesMode, setRhythmSeriesMode] = useState<'critica' | 'global'>('critica');
  const [hoveredDayNum, setHoveredDayNum] = useState<number | null>(null);
  const [sigWidgetExpanded, setSigWidgetExpanded] = useState<boolean>(true);

  const rhythm = useMemo(
    () =>
      computeExecutionRhythmTelemetry({
        workOrders,
        archetypes,
        fieldStateMap,
        programStartDate,
        todayYmd,
        isProgramStarted,
      }),
    [workOrders, archetypes, fieldStateMap, programStartDate, todayYmd, isProgramStarted]
  );

  const deviationPrediction = useMemo(
    () =>
      computeDeviationPredictionTelemetry({
        workOrders,
        archetypes,
        fieldStateMap,
        programStartDate,
        todayYmd,
        isProgramStarted,
        rhythm,
      }),
    [workOrders, archetypes, fieldStateMap, programStartDate, todayYmd, isProgramStarted, rhythm]
  );
  const summary = useMemo(() => {
    const totalOt = workOrders.length;
    let completedOt = 0;
    let inProgressOt = 0;
    let pendingOt = 0;
    let totalHhPlanned = 0;
    let totalHhExecuted = 0;
    let prevCompleted = 0;
    let prevTotal = 0;
    let predCompleted = 0;
    let predTotal = 0;
    let signedSlots = 0;
    let signedTodayCount = 0;
    const signaturesByLevel: Record<SignatureRole, number> = {
      residente: 0,
      siaho: 0,
      qaqc: 0,
      frente: 0,
    };
    const signaturesTodayByLevel: Record<SignatureRole, number> = {
      residente: 0,
      siaho: 0,
      qaqc: 0,
      frente: 0,
    };
    const sigRoles: SignatureRole[] = ['residente', 'siaho', 'qaqc', 'frente'];

    const tankWindows = getTankWindowsForStart(programStartDate);
    const perTank = INSTITUTIONAL_META.tanques.map((tankId) => {
      const tankOrders = workOrders.filter((w) => w.tank === tankId);
      let done = 0;
      let running = 0;
      let hhPlan = 0;
      let hhExec = 0;

      tankOrders.forEach((wo) => {
        const st = fieldStateMap[wo.otCode];
        const status = getOrderStatus(st);
        hhPlan += wo.hh;
        if (status === 'Completada') {
          done += 1;
          hhExec +=
            typeof st?.executedHh === 'number' && Number.isFinite(st.executedHh)
              ? st.executedHh
              : wo.hh;
        } else if (status === 'En Ejecución') {
          running += 1;
          hhExec +=
            typeof st?.executedHh === 'number' && Number.isFinite(st.executedHh)
              ? st.executedHh
              : 0;
        }
      });

      const pct = tankOrders.length > 0 ? Math.round((done / tankOrders.length) * 100) : 0;
      return {
        tankId,
        total: tankOrders.length,
        completed: done,
        inProgress: running,
        pending: Math.max(0, tankOrders.length - done - running),
        pct,
        hhPlan,
        hhExec: Math.round(hhExec * 10) / 10,
        window: tankWindows[tankId],
      };
    });

    workOrders.forEach((wo) => {
      const st = fieldStateMap[wo.otCode];
      const status = getOrderStatus(st);
      totalHhPlanned += wo.hh;

      if (wo.modality === 'Preventivo') prevTotal += 1;
      else if (wo.modality === 'Predictivo') predTotal += 1;

      if (st?.signatures) {
        sigRoles.forEach((role) => {
          if (st.signatures[role]) {
            signedSlots += 1;
            signaturesByLevel[role] += 1;
            const stampedAt = st.signatureDetails?.[role]?.signedAt;
            if (stampedAt && stampedAt.slice(0, 10) === todayYmd) {
              signedTodayCount += 1;
              signaturesTodayByLevel[role] += 1;
            }
          }
        });
      }

      if (status === 'Completada') {
        completedOt += 1;
        totalHhExecuted +=
          typeof st?.executedHh === 'number' && Number.isFinite(st.executedHh)
            ? st.executedHh
            : wo.hh;
        if (wo.modality === 'Preventivo') prevCompleted += 1;
        else if (wo.modality === 'Predictivo') predCompleted += 1;
      } else if (status === 'En Ejecución') {
        inProgressOt += 1;
        totalHhExecuted +=
          typeof st?.executedHh === 'number' && Number.isFinite(st.executedHh)
            ? st.executedHh
            : 0;
      } else {
        pendingOt += 1;
      }
    });

    const totalSignSlots = totalOt * 4;
    const signaturesPct =
      totalSignSlots > 0 ? Math.round((signedSlots / totalSignSlots) * 100) : 0;

    const overallPct = totalOt > 0 ? Math.round((completedOt / totalOt) * 100) : 0;
    const inProgressWidthPct =
      totalOt > 0 ? Math.round((inProgressOt / totalOt) * 100) : 0;
    const hhPct =
      totalHhPlanned > 0 ? Math.min(100, Math.round((totalHhExecuted / totalHhPlanned) * 100)) : 0;

    const campaignEnd = getCampaignEndDate(programStartDate);
    const totalCampaignDays = INSTITUTIONAL_META.totalCampanaDias;
    const rawDay = diffDaysYmd(programStartDate, todayYmd) + 1;
    const currentDay = isProgramStarted
      ? Math.max(1, Math.min(totalCampaignDays, rawDay))
      : 0;

    const kpiHealth: HealthStatusLevel = !isProgramStarted && completedOt === 0 && inProgressOt === 0
      ? 'En Espera (0%)'
      : expiring48hCount > 3
        ? 'Crítica'
        : expiring48hCount > 0
          ? 'Atención'
          : 'Óptima';

    const tanksHealth: HealthStatusLevel = !isProgramStarted && completedOt === 0 && inProgressOt === 0
      ? 'En Espera (0%)'
      : perTank.some((t) => t.completed < t.total && expiring48hCount > 0)
        ? 'Atención'
        : 'Óptima';

    const opsHealth: HealthStatusLevel = !isProgramStarted && belowReorderCount === 0 && activeQrShiftsCount === 0
      ? 'En Espera (0%)'
      : belowReorderCount >= 3
        ? 'Crítica'
        : belowReorderCount > 0
          ? 'Atención'
          : 'Óptima';

    const siahoHealth: HealthStatusLevel = !isProgramStarted && siahoOpenAlertCount === 0 && qaReportsCount === 0
      ? 'En Espera (0%)'
      : siahoOpenAlertCount >= 3
        ? 'Crítica'
        : siahoOpenAlertCount > 0
          ? 'Atención'
          : 'Óptima';

    const globalHealth: HealthStatusLevel =
      kpiHealth === 'Crítica' || opsHealth === 'Crítica' || siahoHealth === 'Crítica'
        ? 'Crítica'
        : kpiHealth === 'Atención' ||
            tanksHealth === 'Atención' ||
            opsHealth === 'Atención' ||
            siahoHealth === 'Atención'
          ? 'Atención'
          : !isProgramStarted && completedOt === 0 && inProgressOt === 0
            ? 'En Espera (0%)'
            : 'Óptima';

    return {
      totalOt,
      completedOt,
      inProgressOt,
      pendingOt,
      overallPct,
      inProgressWidthPct,
      totalHhPlanned,
      totalHhExecuted: Math.round(totalHhExecuted * 10) / 10,
      hhPct,
      prevCompleted,
      prevTotal,
      predCompleted,
      predTotal,
      signedSlots,
      totalSignSlots,
      signaturesPct,
      signedTodayCount,
      signaturesByLevel,
      signaturesTodayByLevel,
      signaturesPctByLevel: {
        residente: totalOt > 0 ? round1((signaturesByLevel.residente / totalOt) * 100) : 0,
        siaho: totalOt > 0 ? round1((signaturesByLevel.siaho / totalOt) * 100) : 0,
        qaqc: totalOt > 0 ? round1((signaturesByLevel.qaqc / totalOt) * 100) : 0,
        frente: totalOt > 0 ? round1((signaturesByLevel.frente / totalOt) * 100) : 0,
      } as Record<SignatureRole, number>,
      perTank,
      campaignEnd,
      currentDay,
      totalCampaignDays,
      kpiHealth,
      tanksHealth,
      opsHealth,
      siahoHealth,
      globalHealth,
    };
  }, [
    workOrders,
    fieldStateMap,
    programStartDate,
    todayYmd,
    isProgramStarted,
    expiring48hCount,
    belowReorderCount,
    siahoOpenAlertCount,
    qaReportsCount,
    activeQrShiftsCount,
  ]);

  const tankAccentBar = (tankId: TankId, pct: number) => {
    if (pct === 100) return 'bg-emerald-600';
    if (tankId === 'T-23-01' || tankId === 'T-23-02') return 'bg-amber-600';
    if (tankId === 'T-23-08') return 'bg-teal-600';
    const idx = INSTITUTIONAL_META.tanques.indexOf(tankId);
    return idx % 2 === 0 ? 'bg-sky-700' : 'bg-indigo-600';
  };

  return (
    <section
      aria-label="Dashboard ejecutivo y salud del sistema API 653"
      className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white"
    >
      {/* Top Executive Campaign Compliance Strip */}
      <div className="border-b border-slate-200 bg-slate-50/70 px-4 py-4 sm:px-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-start gap-3 sm:items-center">
            <OfficialLogo
              className="h-9 w-auto sm:h-11"
              frameClassName="hidden px-1.5 py-0.5 sm:inline-flex"
            />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                  <Activity className="h-3.5 w-3.5 text-sky-700" />
                  Dashboard Ejecutivo · Salud del Sistema
                </span>
                <span aria-hidden="true">·</span>
                <span>Campaña Mayor API 653</span>
                <span aria-hidden="true">·</span>
                <span className={`font-semibold ${statusTextColor(summary.globalHealth)}`}>
                  Estado General: {summary.globalHealth}
                </span>
              </div>

              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <div className="font-mono text-2xl font-bold tracking-tight text-slate-900 tabular-nums sm:text-3xl">
                  {summary.overallPct}%{' '}
                  <span className="font-sans text-sm font-semibold text-slate-600">
                    Cumplimiento Total API 653
                  </span>
                </div>
                <div className="font-mono text-xs text-slate-600 tabular-nums">
                  {summary.completedOt}/{summary.totalOt} OT completadas ·{' '}
                  {summary.inProgressOt} en ejecución ·{' '}
                  {summary.totalHhExecuted.toLocaleString('es-VE')}/
                  {summary.totalHhPlanned.toLocaleString('es-VE')} HH ({summary.hhPct}%)
                </div>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSigWidgetExpanded((v) => !v)}
              title={`Mostrar u ocultar indicador flotante de firmas I–IV · I Residente: ${summary.signaturesByLevel.residente}/${summary.totalOt} · II SIAHO: ${summary.signaturesByLevel.siaho}/${summary.totalOt} · III QA/QC: ${summary.signaturesByLevel.qaqc}/${summary.totalOt} · IV Frente: ${summary.signaturesByLevel.frente}/${summary.totalOt}`}
              className={`inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-left transition-colors tabular-nums ${
                summary.signaturesPct === 100
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:border-emerald-500'
                  : summary.signedSlots > 0
                    ? 'border-sky-300 bg-sky-50 text-sky-950 hover:border-sky-500'
                    : 'border-slate-300 bg-white text-slate-800 hover:border-sky-600'
              }`}
            >
              <FileSignature
                className={`h-3.5 w-3.5 shrink-0 ${
                  summary.signaturesPct === 100
                    ? 'text-emerald-700'
                    : summary.signedSlots > 0
                      ? 'text-sky-700'
                      : 'text-slate-500'
                }`}
              />
              <span className="flex flex-wrap items-baseline gap-x-1.5 leading-none">
                <span className="text-[11px] font-semibold">Firmas I–IV</span>
                <span className="font-mono text-xs font-bold">
                  {summary.signedSlots}/{summary.totalSignSlots}
                </span>
                <span className="font-mono text-[10px] opacity-75">
                  ({summary.signaturesPct}%)
                </span>
                {summary.signedTodayCount > 0 && (
                  <span className="font-mono text-[10px] font-bold text-emerald-700">
                    +{summary.signedTodayCount} hoy
                  </span>
                )}
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenProgramStart}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs font-semibold text-slate-700 transition-colors hover:border-sky-600 hover:text-sky-700 tabular-nums"
            >
              {isProgramStarted
                ? `Día ${summary.currentDay}/${summary.totalCampaignDays} · Fin ${summary.campaignEnd}`
                : `Base 0% · Inicio ${programStartDate}`}
            </button>

            <button
              type="button"
              onClick={() => onOpenModule('indicadores')}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-sky-700"
            >
              <span>Ver KPIs Completos</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Segmented Overall Campaign Bar */}
        <div className="mt-3.5">
          <div className="flex h-2.5 w-full overflow-hidden rounded-sm bg-slate-200">
            <div
              className="h-full bg-emerald-600 transition-all duration-300"
              style={{ width: `${summary.overallPct}%` }}
              title={`Completadas: ${summary.completedOt} OT (${summary.overallPct}%)`}
            />
            <div
              className="h-full bg-sky-600 transition-all duration-300"
              style={{ width: `${summary.inProgressWidthPct}%` }}
              title={`En Ejecución: ${summary.inProgressOt} OT`}
            />
          </div>
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 tabular-nums">
            <span>
              Preventivo: <strong className="font-mono text-slate-900">{summary.prevCompleted}/{summary.prevTotal}</strong>{' '}
              · Predictivo: <strong className="font-mono text-slate-900">{summary.predCompleted}/{summary.predTotal}</strong>{' '}
              · Firmas I–IV: <strong className="font-mono text-slate-900">I {summary.signaturesByLevel.residente} · II {summary.signaturesByLevel.siaho} · III {summary.signaturesByLevel.qaqc} · IV {summary.signaturesByLevel.frente}</strong>
              {summary.signedTodayCount > 0 ? (
                <strong className="font-mono text-emerald-700"> ({summary.signedTodayCount} hoy)</strong>
              ) : null}
            </span>
            <span className="font-mono">
              Pendientes: {summary.pendingOt} OT · Vigencia API 653 ({INSTITUTIONAL_META.totalCampanaDias} días)
            </span>
          </div>
        </div>
      </div>

      {/* Ritmo de Ejecución Widget (Cumplimiento Diario Real vs Cronograma Maestro + Ruta Crítica) */}
      {(() => {
        const lightStyles =
          rhythm.trafficLight === 'rojo'
            ? {
                wrap: 'border-rose-300 bg-rose-50/70',
                badge: 'bg-rose-600 text-white',
                badgeLabel: 'ALERTA ROJA · RUTA CRÍTICA',
                stroke: '#e11d48',
                fill: 'rgba(225, 29, 72, 0.14)',
                text: 'text-rose-900',
              }
            : rhythm.trafficLight === 'ambar'
              ? {
                  wrap: 'border-amber-300 bg-amber-50/70',
                  badge: 'bg-amber-600 text-white',
                  badgeLabel: 'PRECAUCIÓN ÁMBAR · RUTA CRÍTICA',
                  stroke: '#d97706',
                  fill: 'rgba(217, 119, 6, 0.14)',
                  text: 'text-amber-950',
                }
              : {
                  wrap: 'border-emerald-300 bg-emerald-50/60',
                  badge: 'bg-emerald-600 text-white',
                  badgeLabel: 'EN RUTA ÓPTIMA · VERDE',
                  stroke: '#059669',
                  fill: 'rgba(5, 150, 105, 0.14)',
                  text: 'text-emerald-950',
                };

        const chartW = 760;
        const chartH = 190;
        const padL = 38;
        const padR = 16;
        const padT = 16;
        const padB = 26;
        const plotW = chartW - padL - padR;
        const plotH = chartH - padT - padB;
        const totalPts = Math.max(1, rhythm.points.length - 1);

        const toX = (idx: number) => padL + (idx / totalPts) * plotW;
        const toY = (pct: number) =>
          padT + plotH - (Math.min(100, Math.max(0, pct)) / 100) * plotH;

        const plannedCoords = rhythm.points.map((pt, idx) => ({
          x: toX(idx),
          y: toY(rhythmSeriesMode === 'critica' ? pt.criticalPlannedPct : pt.globalPlannedPct),
        }));
        const plannedPath = plannedCoords
          .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
          .join(' ');

        const actualPts = rhythm.points
          .map((pt, idx) => ({
            pt,
            idx,
            val: rhythmSeriesMode === 'critica' ? pt.criticalActualPct : pt.globalActualPct,
          }))
          .filter((entry): entry is { pt: ExecutionRhythmDayPoint; idx: number; val: number } =>
            entry.val !== null
          );

        const actualCoords = actualPts.map((entry) => ({
          x: toX(entry.idx),
          y: toY(entry.val),
        }));
        const actualPath = actualCoords
          .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
          .join(' ');
        const actualAreaPath =
          actualCoords.length > 0
            ? `${actualPath} L ${actualCoords[actualCoords.length - 1].x.toFixed(1)} ${(
                padT + plotH
              ).toFixed(1)} L ${actualCoords[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
            : '';

        const activeDayIdx =
          hoveredDayNum !== null
            ? Math.max(0, Math.min(rhythm.points.length - 1, hoveredDayNum - 1))
            : Math.max(0, (rhythm.currentDayIndex > 0 ? rhythm.currentDayIndex : 1) - 1);
        const activePt = rhythm.points[activeDayIdx];
        const activePlanned = activePt
          ? rhythmSeriesMode === 'critica'
            ? activePt.criticalPlannedPct
            : activePt.globalPlannedPct
          : 0;
        const activeActual = activePt
          ? rhythmSeriesMode === 'critica'
            ? activePt.criticalActualPct
            : activePt.globalActualPct
          : null;
        const activeGap =
          activeActual !== null ? Math.round((activeActual - activePlanned) * 10) / 10 : null;
        const markerX = toX(activeDayIdx);

        return (
          <section
            aria-label="Ritmo de ejecución diario frente al cronograma maestro"
            className="border-b border-slate-200 bg-white px-4 py-4 sm:px-6"
          >
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <TrendingUp className="h-4 w-4 shrink-0 text-sky-700" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 sm:text-sm">
                    Ritmo de Ejecución Diario vs. Cronograma Maestro
                  </h3>
                  <span
                    className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[10px] font-bold ${lightStyles.badge}`}
                  >
                    {rhythm.trafficLight === 'rojo' ? (
                      <AlertOctagon className="h-3 w-3" />
                    ) : rhythm.trafficLight === 'ambar' ? (
                      <AlertTriangle className="h-3 w-3" />
                    ) : (
                      <CheckCircle2 className="h-3 w-3" />
                    )}
                    {lightStyles.badgeLabel}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-600">
                  Comparación porcentual diaria ponderada por HH entre el avance real en campo y la
                  línea base del cronograma maestro ({rhythm.criticalOrdersCount} OT en ruta crítica).
                </p>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <div className="inline-flex rounded-md border border-slate-300 bg-slate-50 p-0.5">
                  <button
                    type="button"
                    onClick={() => setRhythmSeriesMode('critica')}
                    className={`rounded px-2.5 py-1 text-[11px] font-bold transition-colors ${
                      rhythmSeriesMode === 'critica'
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-700 hover:text-slate-900'
                    }`}
                  >
                    Ruta Crítica ({rhythm.criticalOrdersCount} OT)
                  </button>
                  <button
                    type="button"
                    onClick={() => setRhythmSeriesMode('global')}
                    className={`rounded px-2.5 py-1 text-[11px] font-bold transition-colors ${
                      rhythmSeriesMode === 'global'
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-700 hover:text-slate-900'
                    }`}
                  >
                    Campaña Global ({workOrders.length} OT)
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenModule('kanban_critico')}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-800 hover:border-sky-600 hover:text-sky-700"
                >
                  Kanban Ruta Crítica
                  <ArrowUpRight className="h-3 w-3" />
                </button>
              </div>
            </div>

            {/* Proactive Critical Path Deviation Alert Strip */}
            <div
              className={`mt-3 flex flex-col gap-2.5 rounded-lg border px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between ${lightStyles.wrap}`}
            >
              <div className="min-w-0">
                <div className={`text-xs font-bold ${lightStyles.text}`}>{rhythm.headline}</div>
                <div className={`mt-0.5 text-[11px] ${lightStyles.text}`}>{rhythm.detail}</div>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-3 font-mono text-xs tabular-nums">
                <div className="rounded border border-slate-200 bg-white px-2.5 py-1 text-center">
                  <div className="text-[9.5px] font-semibold uppercase text-slate-500">
                    Maestro Hoy
                  </div>
                  <div className="font-bold text-slate-800">
                    {rhythmSeriesMode === 'critica'
                      ? rhythm.criticalPlannedPctNow
                      : rhythm.globalPlannedPctNow}
                    %
                  </div>
                </div>
                <div className="rounded border border-slate-200 bg-white px-2.5 py-1 text-center">
                  <div className="text-[9.5px] font-semibold uppercase text-slate-500">
                    Real Diario
                  </div>
                  <div className="font-bold text-slate-900">
                    {rhythmSeriesMode === 'critica'
                      ? rhythm.criticalActualPctNow
                      : rhythm.globalActualPctNow}
                    %
                  </div>
                </div>
                <div className="rounded border border-slate-200 bg-white px-2.5 py-1 text-center">
                  <div className="text-[9.5px] font-semibold uppercase text-slate-500">
                    Desviación
                  </div>
                  {(() => {
                    const devVal =
                      rhythmSeriesMode === 'critica'
                        ? rhythm.criticalDeviationPct
                        : rhythm.globalDeviationPct;
                    return (
                      <div
                        className={`font-bold ${
                          devVal < -10
                            ? 'text-rose-700'
                            : devVal < -3
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                        }`}
                      >
                        {devVal > 0 ? `+${devVal}` : devVal}%
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>

            {/* Interactive SVG Comparison Chart */}
            <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50/40 p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 tabular-nums">
                <div className="flex flex-wrap items-center gap-4">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                    <span className="inline-block h-0.5 w-4 border-t-2 border-dashed border-slate-600" />
                    Cronograma Maestro (%)
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                    <span
                      className="inline-block h-1 w-4 rounded"
                      style={{ backgroundColor: lightStyles.stroke }}
                    />
                    Cumplimiento Real Diario (%)
                  </span>
                </div>
                {activePt && (
                  <div className="font-mono text-[11px] font-semibold text-slate-800">
                    Día {activePt.dayNum} ({activePt.dateYmd}) · Maestro:{' '}
                    <span className="text-slate-700">{activePlanned}%</span>
                    {activeActual !== null && (
                      <>
                        {' '}
                        · Real: <span className="text-slate-950">{activeActual}%</span> (
                        <span
                          className={
                            (activeGap ?? 0) < -10
                              ? 'text-rose-700'
                              : (activeGap ?? 0) < -3
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                          }
                        >
                          {(activeGap ?? 0) > 0 ? `+${activeGap}` : activeGap}%
                        </span>
                        )
                      </>
                    )}
                  </div>
                )}
              </div>

              <div className="w-full overflow-x-auto">
                <svg
                  viewBox={`0 0 ${chartW} ${chartH}`}
                  className="h-44 w-full min-w-[520px] select-none"
                  role="img"
                  aria-label="Gráfico comparativo de ritmo diario real frente al cronograma maestro"
                  onMouseLeave={() => setHoveredDayNum(null)}
                >
                  {/* Y Grid lines */}
                  {[0, 25, 50, 75, 100].map((pct) => {
                    const y = toY(pct);
                    return (
                      <g key={pct}>
                        <line
                          x1={padL}
                          y1={y}
                          x2={chartW - padR}
                          y2={y}
                          stroke={pct === 0 ? '#94a3b8' : '#e2e8f0'}
                          strokeWidth="1"
                        />
                        <text
                          x={padL - 6}
                          y={y + 3.5}
                          textAnchor="end"
                          className="fill-slate-500 font-mono text-[9.5px]"
                        >
                          {pct}%
                        </text>
                      </g>
                    );
                  })}

                  {/* X Labels */}
                  {[1, 28, 55, 85, 115, 144, INSTITUTIONAL_META.totalCampanaDias].map((dNum) => {
                    const x = toX(dNum - 1);
                    return (
                      <text
                        key={dNum}
                        x={x}
                        y={chartH - 6}
                        textAnchor={
                          dNum === 1
                            ? 'start'
                            : dNum === INSTITUTIONAL_META.totalCampanaDias
                              ? 'end'
                              : 'middle'
                        }
                        className="fill-slate-500 font-mono text-[9.5px]"
                      >
                        D{dNum}
                      </text>
                    );
                  })}

                  {/* Actual Execution Area Fill */}
                  {actualAreaPath && <path d={actualAreaPath} fill={lightStyles.fill} />}

                  {/* Master Schedule Dashed Curve */}
                  <path
                    d={plannedPath}
                    fill="none"
                    stroke="#475569"
                    strokeWidth="2"
                    strokeDasharray="5 4"
                  />

                  {/* Actual Execution Solid Line */}
                  {actualPath && (
                    <path
                      d={actualPath}
                      fill="none"
                      stroke={lightStyles.stroke}
                      strokeWidth="2.75"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}

                  {/* Active / Hover Day Vertical Marker */}
                  <line
                    x1={markerX}
                    y1={padT}
                    x2={markerX}
                    y2={padT + plotH}
                    stroke="#0284c7"
                    strokeWidth="1.25"
                    strokeDasharray="3 3"
                  />
                  {activePt && (
                    <circle
                      cx={markerX}
                      cy={toY(activePlanned)}
                      r="3.8"
                      fill="#ffffff"
                      stroke="#475569"
                      strokeWidth="2"
                    />
                  )}
                  {activePt && activeActual !== null && (
                    <circle
                      cx={markerX}
                      cy={toY(activeActual)}
                      r="4.2"
                      fill={lightStyles.stroke}
                      stroke="#ffffff"
                      strokeWidth="1.5"
                    />
                  )}

                  {/* Invisible Interactive Day Hit Strips */}
                  {rhythm.points.map((pt, idx) => {
                    const stripW = plotW / rhythm.points.length;
                    const x = toX(idx) - stripW / 2;
                    return (
                      <rect
                        key={pt.dayNum}
                        x={Math.max(padL, x)}
                        y={padT}
                        width={stripW + 1}
                        height={plotH}
                        fill="transparent"
                        className="cursor-crosshair"
                        onMouseEnter={() => setHoveredDayNum(pt.dayNum)}
                        onClick={() => setHoveredDayNum(pt.dayNum)}
                      />
                    );
                  })}
                </svg>
              </div>

              {/* Critical Path Footer Telemetry */}
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2 text-[11px] text-slate-600 tabular-nums">
                <span>
                  Ruta Crítica Completada:{' '}
                  <strong className="font-mono text-slate-900">
                    {rhythm.criticalCompletedCount}/{rhythm.criticalOrdersCount} OT
                  </strong>{' '}
                  · Global Hoy:{' '}
                  <strong className="font-mono text-slate-900">
                    {rhythm.globalActualPctNow}%
                  </strong>{' '}
                  vs Maestro{' '}
                  <strong className="font-mono text-slate-700">
                    {rhythm.globalPlannedPctNow}%
                  </strong>
                </span>
                <div className="flex flex-wrap items-center gap-3 font-mono">
                  <span
                    className={
                      rhythm.overdueCriticalOrders.length > 0
                        ? 'font-bold text-rose-700'
                        : 'font-semibold text-emerald-700'
                    }
                  >
                    Vencidas Ruta Crítica: {rhythm.overdueCriticalOrders.length}
                  </span>
                  <span
                    className={
                      rhythm.expiringCriticalOrders.length > 0
                        ? 'font-bold text-amber-700'
                        : 'font-semibold text-slate-600'
                    }
                  >
                    Por vencer &lt;48h: {rhythm.expiringCriticalOrders.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenModule('planificacion')}
                    className="font-sans font-bold text-sky-700 hover:underline"
                  >
                    Ajustar Cronograma →
                  </button>
                </div>
              </div>
            </div>
          </section>
        );
      })()}

      {/* Predicción de Desviaciones y Proyección de Fecha de Cierre */}
      <section
        aria-label="Predicción de desviaciones y fecha proyectada de cierre"
        className="border-b border-slate-200 bg-white px-4 py-4 sm:px-6"
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <CalendarClock className="h-4 w-4 shrink-0 text-sky-700" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 sm:text-sm">
                Predicción de Desviaciones y Cumplimiento de Cierre
              </h3>
              <span
                className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                  deviationPrediction.alertSeverity === 'critica'
                    ? 'bg-rose-700 text-white'
                    : deviationPrediction.alertSeverity === 'preventiva'
                      ? 'bg-amber-600 text-white'
                      : 'bg-emerald-700 text-white'
                }`}
              >
                {deviationPrediction.isPreventiveAlertActive ? (
                  <AlertTriangle className="h-3 w-3" />
                ) : (
                  <CheckCircle2 className="h-3 w-3" />
                )}
                {deviationPrediction.isPreventiveAlertActive
                  ? `ALERTA >10% (${deviationPrediction.accumulatedDelayPct}%)`
                  : deviationPrediction.meetsOriginalDeadline
                    ? 'CUMPLE CIERRE ORIGINAL'
                    : `DESVÍO LEVE (${deviationPrediction.accumulatedDelayPct}%)`}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              Proyección lineal sobre velocidad real de ejecución ponderada por HH vs. horizonte
              maestro de {deviationPrediction.totalCampaignDays} días (umbral de alerta preventiva:{' '}
              <span className="font-mono font-semibold text-slate-800">&gt;10%</span> de retraso acumulado).
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenModule('indicadores')}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-800 hover:border-sky-600 hover:text-sky-700"
            >
              Ver Productividad 30 Días
              <ArrowUpRight className="h-3 w-3" />
            </button>
          </div>
        </div>

        {/* Preventive Alert Banner (>10% Delay or Deadline Slippage) */}
        <div
          className={`mt-3 flex flex-col gap-2.5 rounded-lg border px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between ${
            deviationPrediction.alertSeverity === 'critica'
              ? 'border-rose-300 bg-rose-50 text-rose-950'
              : deviationPrediction.alertSeverity === 'preventiva'
                ? 'border-amber-300 bg-amber-50 text-amber-950'
                : 'border-emerald-300 bg-emerald-50/70 text-emerald-950'
          }`}
        >
          <div className="min-w-0">
            <div className="text-xs font-bold">{deviationPrediction.headline}</div>
            <div className="mt-0.5 text-[11px] leading-relaxed">
              {deviationPrediction.recommendation}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 font-mono text-xs tabular-nums">
            <div className="rounded border border-slate-200 bg-white px-2.5 py-1 text-center">
              <div className="text-[9.5px] font-semibold uppercase text-slate-500">
                Índice SPI
              </div>
              <div
                className={`font-bold ${
                  deviationPrediction.spi < 0.9
                    ? 'text-rose-700'
                    : deviationPrediction.spi < 0.97
                      ? 'text-amber-700'
                      : 'text-emerald-700'
                }`}
              >
                {deviationPrediction.spi.toFixed(2)}
              </div>
            </div>
            <div className="rounded border border-slate-200 bg-white px-2.5 py-1 text-center">
              <div className="text-[9.5px] font-semibold uppercase text-slate-500">
                Retraso Acum.
              </div>
              <div
                className={`font-bold ${
                  deviationPrediction.accumulatedDelayPct > 10
                    ? 'text-rose-700'
                    : deviationPrediction.accumulatedDelayPct > 3
                      ? 'text-amber-700'
                      : 'text-emerald-700'
                }`}
              >
                {deviationPrediction.accumulatedDelayPct}%
              </div>
            </div>
          </div>
        </div>

        {/* Forecast Metric Strip */}
        <div className="mt-3 grid grid-cols-1 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-slate-50/40 sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
          <div className="px-3.5 py-2.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Cierre Original (93d)
            </div>
            <div className="mt-1 font-mono text-base font-bold text-slate-900 tabular-nums">
              {deviationPrediction.originalEndDate}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
              Día {deviationPrediction.currentDayIndex} de {deviationPrediction.totalCampaignDays} ·{' '}
              Restan {deviationPrediction.remainingOriginalDays}d
            </div>
          </div>

          <div className="border-t border-slate-200 px-3.5 py-2.5 sm:border-t-0">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Cierre Proyectado Actual
            </div>
            <div
              className={`mt-1 font-mono text-base font-bold tabular-nums ${
                deviationPrediction.projectedDelayDays > 9
                  ? 'text-rose-700'
                  : deviationPrediction.projectedDelayDays > 0
                    ? 'text-amber-700'
                    : 'text-emerald-700'
              }`}
            >
              {deviationPrediction.projectedEndDate}
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-slate-600 tabular-nums">
              {deviationPrediction.projectedDelayDays > 0
                ? `+${deviationPrediction.projectedDelayDays} días (${deviationPrediction.projectedSlippagePct}% desvío)`
                : deviationPrediction.projectedDelayDays < 0
                  ? `${deviationPrediction.projectedDelayDays} días (adelanto)`
                  : '0 días de desfase'}
            </div>
          </div>

          <div className="border-t border-slate-200 px-3.5 py-2.5 lg:border-t-0">
            <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              <Gauge className="h-3 w-3 text-sky-700" />
              Ritmo Real vs Requerido
            </div>
            <div className="mt-1 font-mono text-base font-bold text-slate-900 tabular-nums">
              {deviationPrediction.dailyVelocityPct.toFixed(2)}% / día
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-slate-600 tabular-nums">
              Requerido para meta: {deviationPrediction.requiredDailyVelocityPct.toFixed(2)}% / día
            </div>
          </div>

          <div className="border-t border-slate-200 px-3.5 py-2.5 lg:border-t-0">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Brecha vs Cronograma Maestro
            </div>
            <div
              className={`mt-1 font-mono text-base font-bold tabular-nums ${
                deviationPrediction.scheduleGapPct > 10
                  ? 'text-rose-700'
                  : deviationPrediction.scheduleGapPct > 3
                    ? 'text-amber-700'
                    : 'text-emerald-700'
              }`}
            >
              {deviationPrediction.scheduleGapPct > 0
                ? `-${deviationPrediction.scheduleGapPct}%`
                : '0.0%'}
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-slate-600 tabular-nums">
              Real {deviationPrediction.actualPctToDate}% vs Plan {deviationPrediction.plannedPctToDate}%
            </div>
          </div>
        </div>

        {/* Per-Tank Forecast Strip */}
        <div className="mt-2.5 grid grid-cols-1 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white md:grid-cols-3 md:divide-x md:divide-y-0">
          {deviationPrediction.perTank.map((tf) => (
            <div key={tf.tankId} className="flex items-center justify-between gap-2 px-3.5 py-2 text-xs tabular-nums">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-mono font-bold text-slate-900">{tf.tankId}</span>
                  <span
                    className={`font-mono text-[10px] font-bold ${
                      tf.isPreventiveAlert
                        ? 'text-rose-700'
                        : tf.delayDays > 0
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                    }`}
                  >
                    {tf.isPreventiveAlert
                      ? `Alerta ${tf.accumulatedDelayPct}%`
                      : tf.delayDays > 0
                        ? `+${tf.delayDays}d`
                        : 'En Meta'}
                  </span>
                </div>
                <div className="font-mono text-[10.5px] text-slate-500">
                  Meta: {tf.plannedEndDate} → Proy.: {tf.projectedEndDate}
                </div>
              </div>
              <div className="shrink-0 text-right font-mono text-[11px]">
                <div className="font-bold text-slate-900">{tf.actualPctToDate}%</div>
                <div className="text-slate-500">Plan {tf.plannedPctToDate}%</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 4 System Health Cards Grid */}
      <div className="grid grid-cols-1 divide-y divide-slate-200 md:grid-cols-2 md:divide-x md:divide-y-0 xl:grid-cols-4">
        {/* Card 1: Indicadores de Gestión */}
        <article className="flex min-w-0 flex-col justify-between gap-4 p-4 sm:p-5">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                  <BarChart3 className="h-3.5 w-3.5 text-sky-700" />
                  <span>Salud de Gestión KPI</span>
                </div>
                <div className={`mt-1 text-base font-bold ${statusTextColor(summary.kpiHealth)}`}>
                  {summary.kpiHealth}
                </div>
              </div>
              <span className="font-mono text-xl font-bold text-slate-900 tabular-nums">
                {summary.hhPct}%
              </span>
            </div>

            <div className="space-y-1.5 border-t border-slate-100 pt-2.5 text-xs text-slate-600 tabular-nums">
              <div className="flex items-center justify-between gap-2">
                <span>HH Ejecutadas / Prog.</span>
                <span className="font-mono font-semibold text-slate-900">
                  {summary.totalHhExecuted.toLocaleString('es-VE')} /{' '}
                  {summary.totalHhPlanned.toLocaleString('es-VE')}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>Alertas Cronograma &lt;48h</span>
                <span
                  className={`font-mono font-semibold ${
                    expiring48hCount > 0 ? 'text-rose-700' : 'text-emerald-700'
                  }`}
                >
                  {expiring48hCount} OT
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>OT en Ejecución Activa</span>
                <span className="font-mono font-semibold text-sky-700">
                  {summary.inProgressOt} OT
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-100 pt-2.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => onOpenModule('indicadores')}
              className="inline-flex items-center gap-1 text-sky-700 hover:underline"
            >
              Indicadores <ArrowUpRight className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => onOpenModule('seguimiento')}
              className="inline-flex items-center gap-1 text-slate-700 hover:text-sky-700 hover:underline"
            >
              Seguimiento <ArrowUpRight className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => onOpenModule('programa')}
              className="inline-flex items-center gap-1 text-slate-700 hover:text-sky-700 hover:underline"
            >
              Programa <ArrowUpRight className="h-3 w-3" />
            </button>
          </div>
        </article>

        {/* Card 2: Estado de los Tanques */}
        <article className="flex min-w-0 flex-col justify-between gap-4 p-4 sm:p-5">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                  <Database className="h-3.5 w-3.5 text-indigo-700" />
                  <span>Estado de Tanques</span>
                </div>
                <div className={`mt-1 text-base font-bold ${statusTextColor(summary.tanksHealth)}`}>
                  {summary.tanksHealth}
                </div>
              </div>
              <span className="font-mono text-xs font-semibold text-slate-600 tabular-nums">
                {INSTITUTIONAL_META.tanques.length} Frentes
              </span>
            </div>

            <div className="space-y-2 border-t border-slate-100 pt-2.5">
              {summary.perTank.map((t) => (
                <div key={t.tankId} className="space-y-1">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="font-mono font-bold text-slate-900">
                      {t.tankId}{' '}
                      <span className="font-sans font-normal text-slate-500">
                        ({t.window.desfaseDias === 0 ? 'Base' : `+${t.window.desfaseDias}d`})
                      </span>
                    </span>
                    <span className="font-mono font-semibold text-slate-800">
                      {t.completed}/{t.total} · {t.pct}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-sm bg-slate-200">
                    <div
                      className={`h-full transition-all duration-300 ${tankAccentBar(t.tankId, t.pct)}`}
                      style={{ width: `${t.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-100 pt-2.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => onOpenModule('tanques')}
              className="inline-flex items-center gap-1 text-sky-700 hover:underline"
            >
              Tanques <ArrowUpRight className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => onOpenModule('ordenes_trabajo')}
              className="inline-flex items-center gap-1 text-slate-700 hover:text-sky-700 hover:underline"
            >
              Gantt OT <ArrowUpRight className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => onOpenModule('planificacion')}
              className="inline-flex items-center gap-1 text-slate-700 hover:text-sky-700 hover:underline"
            >
              EDT <ArrowUpRight className="h-3 w-3" />
            </button>
          </div>
        </article>

        {/* Card 3: Procura, Recursos y Presupuesto */}
        <article className="flex min-w-0 flex-col justify-between gap-4 border-t border-slate-200 p-4 sm:p-5 xl:border-t-0">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                  <PackageCheck className="h-3.5 w-3.5 text-teal-700" />
                  <span>Recursos, Procura y Costos</span>
                </div>
                <div className={`mt-1 text-base font-bold ${statusTextColor(summary.opsHealth)}`}>
                  {summary.opsHealth}
                </div>
              </div>
              <span className="font-mono text-xl font-bold text-slate-900 tabular-nums">
                {personnelCount}
              </span>
            </div>

            <div className="space-y-1.5 border-t border-slate-100 pt-2.5 text-xs text-slate-600 tabular-nums">
              <div className="flex items-center justify-between gap-2">
                <span>Consumibles Bajo Reorden</span>
                <span
                  className={`font-mono font-semibold ${
                    belowReorderCount > 0 ? 'text-rose-700' : 'text-emerald-700'
                  }`}
                >
                  {belowReorderCount} alertas
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>Jornadas QR Activas</span>
                <span className="font-mono font-semibold text-slate-900">
                  {activeQrShiftsCount} en turno
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>Valor Ganado (Avance HH)</span>
                <span className="font-mono font-semibold text-sky-700">
                  {summary.hhPct}% ejecutado
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-100 pt-2.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => onOpenModule('gestion_procura')}
              className="inline-flex items-center gap-1 text-sky-700 hover:underline"
            >
              Procura <ArrowUpRight className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => onOpenModule('personal')}
              className="inline-flex items-center gap-1 text-slate-700 hover:text-sky-700 hover:underline"
            >
              Organigrama y Personal <ArrowUpRight className="h-3 w-3" />
            </button>
          </div>
        </article>

        {/* Card 4: SIAHO, QA/QC e Ingeniería */}
        <article className="flex min-w-0 flex-col justify-between gap-4 border-t border-slate-200 p-4 sm:p-5 xl:border-t-0">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
                  <span>Salud SIAHO y Calidad QA/QC</span>
                </div>
                <div className={`mt-1 text-base font-bold ${statusTextColor(summary.siahoHealth)}`}>
                  {summary.siahoHealth}
                </div>
              </div>
              <span className="font-mono text-xl font-bold text-slate-900 tabular-nums">
                {globalEppCompliancePct}%
              </span>
            </div>

            <div className="space-y-1.5 border-t border-slate-100 pt-2.5 text-xs text-slate-600 tabular-nums">
              <div className="flex items-center justify-between gap-2">
                <span>Cumplimiento EPP SIAHO</span>
                <span className="font-mono font-semibold text-slate-900">
                  {globalEppCompliancePct}%
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>Eventos SIAHO Abiertos</span>
                <span
                  className={`font-mono font-semibold ${
                    siahoOpenAlertCount > 0 ? 'text-amber-700' : 'text-emerald-700'
                  }`}
                >
                  {siahoOpenAlertCount} abiertos
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>Reportes QA/QC PDF (I–IV)</span>
                <span className="font-mono font-semibold text-emerald-700">
                  {qaReportsCount} emitidos
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-100 pt-2.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => onOpenModule('siaho')}
              className="inline-flex items-center gap-1 text-sky-700 hover:underline"
            >
              SIAHO <ArrowUpRight className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => onOpenModule('kanban_critico')}
              className="inline-flex items-center gap-1 text-slate-700 hover:text-sky-700 hover:underline"
            >
              Kanban <ArrowUpRight className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => onOpenModule('automatizacion_scada')}
              className="inline-flex items-center gap-1 text-slate-700 hover:text-sky-700 hover:underline"
            >
              SCADA <ArrowUpRight className="h-3 w-3" />
            </button>
          </div>
        </article>
      </div>

      {/* Quick Navigation Matrix to Every Module */}
      <div className="border-t border-slate-200 bg-slate-50/50 px-4 py-3.5 sm:px-6">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
            Navegación Rápida Directa a Cada Módulo ({quickNavModules.length})
          </span>
          <span className="text-[11px] text-slate-500">
            Acceso inmediato sincronizado con los indicadores en vivo
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-8">
          {quickNavModules.map((mod) => (
            <button
              key={mod.id}
              type="button"
              onClick={() => onOpenModule(mod.id)}
              className="group flex min-w-0 flex-col justify-between gap-0.5 rounded-md border border-slate-200 bg-white px-2.5 py-2 text-left transition-colors hover:border-sky-600 hover:bg-sky-50/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="truncate text-[11px] font-bold text-slate-900 group-hover:text-sky-800">
                  {mod.title}
                </span>
                <ArrowUpRight className="h-3 w-3 shrink-0 text-slate-400 group-hover:text-sky-700" />
              </div>
              <div className="flex items-center justify-between gap-1 font-mono text-[10px] tabular-nums">
                <span className="truncate text-slate-500">{mod.metric}</span>
                {typeof mod.alertCount === 'number' && mod.alertCount > 0 && (
                  <span className="font-bold text-rose-700">({mod.alertCount})</span>
                )}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Floating Digital Signatures Breakdown Indicator by Role */}
      <aside
        aria-label="Indicador flotante de firmas digitales validadas por rol"
        className="no-print fixed bottom-4 right-4 z-30 w-[calc(100vw-2rem)] max-w-[332px] overflow-hidden rounded-xl border border-slate-300 bg-white shadow-xl"
      >
        <button
          type="button"
          onClick={() => setSigWidgetExpanded((v) => !v)}
          className="flex w-full items-center justify-between gap-2 bg-slate-900 px-3.5 py-2.5 text-left text-white transition-colors hover:bg-slate-800"
        >
          <div className="flex min-w-0 items-center gap-2">
            <FileSignature className="h-4 w-4 shrink-0 text-sky-400" />
            <div className="min-w-0">
              <div className="truncate text-[11px] font-bold uppercase tracking-wider">
                Firmas Digitales por Rol
              </div>
              <div className="font-mono text-[10px] text-slate-300 tabular-nums">
                {summary.signedSlots}/{summary.totalSignSlots} validadas · {summary.signaturesPct}%
                {summary.signedTodayCount > 0 ? ` (+${summary.signedTodayCount} hoy)` : ''}
              </div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <span
              className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                summary.signaturesPct === 100
                  ? 'bg-emerald-600 text-white'
                  : summary.signaturesPct > 0
                    ? 'bg-sky-600 text-white'
                    : 'bg-slate-700 text-slate-200'
              }`}
            >
              {summary.signaturesPct}%
            </span>
            {sigWidgetExpanded ? (
              <ChevronDown className="h-4 w-4 text-slate-300" />
            ) : (
              <ChevronUp className="h-4 w-4 text-slate-300" />
            )}
          </div>
        </button>

        {!sigWidgetExpanded && (
          <div className="grid grid-cols-4 gap-1 bg-slate-50 px-2.5 py-1.5">
            {(
              [
                { role: 'residente', short: 'I RES', bar: 'bg-indigo-600' },
                { role: 'siaho', short: 'II SIA', bar: 'bg-emerald-600' },
                { role: 'qaqc', short: 'III QA', bar: 'bg-sky-600' },
                { role: 'frente', short: 'IV FRE', bar: 'bg-amber-600' },
              ] as const
            ).map((item) => {
              const pct = summary.signaturesPctByLevel[item.role];
              return (
                <div key={item.role} className="space-y-0.5">
                  <div className="flex items-center justify-between font-mono text-[9.5px] font-bold text-slate-700 tabular-nums">
                    <span>{item.short}</span>
                    <span>{Math.round(pct)}%</span>
                  </div>
                  <div className="h-1 w-full overflow-hidden rounded-full bg-slate-200">
                    <div className={`h-full ${item.bar}`} style={{ width: `${Math.min(100, pct)}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {sigWidgetExpanded && (
          <div className="space-y-2.5 p-3">
            {(
              [
                {
                  role: 'residente',
                  roman: 'I',
                  title: 'Ing. Residente',
                  subtitle: 'Dirección API 653',
                  bar: 'bg-indigo-600',
                  accent: 'text-indigo-700',
                },
                {
                  role: 'siaho',
                  roman: 'II',
                  title: 'Supervisor SIAHO',
                  subtitle: 'Seguridad y Permisos',
                  bar: 'bg-emerald-600',
                  accent: 'text-emerald-700',
                },
                {
                  role: 'qaqc',
                  roman: 'III',
                  title: 'Inspector QA/QC',
                  subtitle: 'Calidad · NDT API 653',
                  bar: 'bg-sky-600',
                  accent: 'text-sky-700',
                },
                {
                  role: 'frente',
                  roman: 'IV',
                  title: 'Supv. Frente / Mecánico',
                  subtitle: 'Ejecución en Campo',
                  bar: 'bg-amber-600',
                  accent: 'text-amber-700',
                },
              ] as const
            ).map((item) => {
              const count = summary.signaturesByLevel[item.role];
              const pct = summary.signaturesPctByLevel[item.role];
              const todayCount = summary.signaturesTodayByLevel[item.role];
              const pending = Math.max(0, summary.totalOt - count);
              return (
                <div key={item.role} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <span className={`font-mono text-[10.5px] font-bold ${item.accent}`}>
                        Nivel {item.roman}
                      </span>{' '}
                      <span className="font-semibold text-slate-900">{item.title}</span>
                      <span className="block truncate text-[10px] text-slate-500">
                        {item.subtitle}
                        {todayCount > 0 ? ` · +${todayCount} hoy` : ''}
                      </span>
                    </div>
                    <div className="shrink-0 text-right font-mono tabular-nums">
                      <div className={`text-xs font-bold ${item.accent}`}>
                        {pct.toFixed(1)}%
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {count}/{summary.totalOt} ({pending} pend.)
                      </div>
                    </div>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className={`h-full transition-all duration-300 ${item.bar}`}
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}

            <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-2">
              <button
                type="button"
                onClick={() => onOpenModule('indicadores')}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 hover:underline"
              >
                Ver KPIs <ArrowUpRight className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => onOpenModule('seguimiento')}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 hover:text-sky-700 hover:underline"
              >
                Auditar OT <ArrowUpRight className="h-3 w-3" />
              </button>
            </div>
          </div>
        )}
      </aside>
    </section>
  );
}
