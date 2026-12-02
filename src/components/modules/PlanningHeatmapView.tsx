import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Flame,
  GitBranch,
  Layers,
  ShieldAlert,
  Target,
  Users,
} from 'lucide-react';
import {
  ActivityArchetype,
  INSTITUTIONAL_META,
  TankId,
  WorkOrder,
  addDaysToYmd,
  diffDaysYmd,
} from '../../data/activitiesData';
import {
  FieldStateMap,
  evaluateOrderExpiry48h,
  getOrderStatus,
} from '../../types/fieldState';
import {
  MM001_SYSTEM_LABELS,
  MmSystemCode,
  resolveMm001Binding,
} from '../../data/mmMantApi001Catalog';

interface PlanningHeatmapViewProps {
  archetypes: ActivityArchetype[];
  workOrders: WorkOrder[];
  fieldStateMap: FieldStateMap;
  programStartDate: string;
  todayYmd: string;
  isProgramStarted?: boolean;
  onSelectWorkOrder: (wo: WorkOrder) => void;
}

type HeatmapMetricMode = 'bottleneck' | 'critical' | 'dependencies' | 'resources';
type BottleneckTier = 'none' | 'low' | 'moderate' | 'high' | 'critical';

interface DayWorkOrderItem {
  wo: WorkOrder;
  arch: ActivityArchetype | undefined;
  predecessorList: string[];
  hasDependencies: boolean;
  startsToday: boolean;
  endsToday: boolean;
  dailyHh: number;
  status: ReturnType<typeof getOrderStatus>;
  isExpiringOrOverdue: boolean;
}

interface DayHeatSummary {
  dateYmd: string;
  items: DayWorkOrderItem[];
  activeCount: number;
  criticalCount: number;
  highCount: number;
  dependentOtCount: number;
  dependencyLinksCount: number;
  startsWithDepsCount: number;
  endsTodayCount: number;
  expiring48hCount: number;
  activeTanks: TankId[];
  tankConcurrency: number;
  dailyHeadcount: number;
  dailyHhRate: number;
  bottleneckScore: number;
}

const WEEKDAY_HEADERS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'] as const;

const SPANISH_MONTHS = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
] as const;

const SPANISH_WEEKDAYS_FULL = [
  'Domingo',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
] as const;

function parsePredecessorsList(raw?: string): string[] {
  if (!raw) return [];
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '—' || trimmed === '-') return [];
  return trimmed
    .split(/[,;]+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && part !== '—' && part !== '-');
}

function formatMonthTitle(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!y || !m || m < 1 || m > 12) return monthKey;
  return `${SPANISH_MONTHS[m - 1]} ${y}`;
}

function formatFullSpanishDate(dateYmd: string): string {
  const [y, m, d] = dateYmd.split('-').map(Number);
  if (!y || !m || !d) return dateYmd;
  const utcDate = new Date(Date.UTC(y, m - 1, d));
  const weekday = SPANISH_WEEKDAYS_FULL[utcDate.getUTCDay()];
  const monthName = SPANISH_MONTHS[m - 1] ?? String(m);
  return `${weekday}, ${d} de ${monthName} ${y}`;
}

function formatCompactDate(dateYmd: string): string {
  const [y, m, d] = dateYmd.split('-').map(Number);
  if (!y || !m || !d) return dateYmd;
  const monthShort = (SPANISH_MONTHS[m - 1] ?? '').slice(0, 3);
  return `${String(d).padStart(2, '0')} ${monthShort} ${y}`;
}

function buildMonthCalendarCells(monthKey: string): Array<string | null> {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return [];
  const firstDayUtc = new Date(Date.UTC(y, m - 1, 1));
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const jsWeekday = firstDayUtc.getUTCDay();
  const mondayOffset = (jsWeekday + 6) % 7;

  const cells: Array<string | null> = [];
  for (let i = 0; i < mondayOffset; i += 1) {
    cells.push(null);
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(
      `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    );
  }
  while (cells.length % 7 !== 0) {
    cells.push(null);
  }
  return cells;
}

function getMetricValue(day: DayHeatSummary | undefined, mode: HeatmapMetricMode): number {
  if (!day || day.activeCount === 0) return 0;
  if (mode === 'bottleneck') return day.bottleneckScore;
  if (mode === 'critical') return day.criticalCount;
  if (mode === 'dependencies') return day.dependencyLinksCount;
  return day.dailyHeadcount;
}

function getBottleneckTier(
  day: DayHeatSummary | undefined,
  mode: HeatmapMetricMode
): BottleneckTier {
  if (!day || day.activeCount === 0) return 'none';

  if (mode === 'bottleneck') {
    const score = day.bottleneckScore;
    if (score >= 42) return 'critical';
    if (score >= 28) return 'high';
    if (score >= 14) return 'moderate';
    return 'low';
  }

  if (mode === 'critical') {
    if (day.criticalCount >= 5) return 'critical';
    if (day.criticalCount >= 3) return 'high';
    if (day.criticalCount >= 1) return 'moderate';
    return 'low';
  }

  if (mode === 'dependencies') {
    if (day.dependencyLinksCount >= 14) return 'critical';
    if (day.dependencyLinksCount >= 9) return 'high';
    if (day.dependencyLinksCount >= 4) return 'moderate';
    return 'low';
  }

  if (day.dailyHeadcount >= 32) return 'critical';
  if (day.dailyHeadcount >= 20) return 'high';
  if (day.dailyHeadcount >= 10) return 'moderate';
  return 'low';
}

const TIER_STYLES: Record<
  BottleneckTier,
  {
    cellClass: string;
    label: string;
    shortLabel: string;
    badgeTextClass: string;
    inspectorBannerClass: string;
  }
> = {
  none: {
    cellClass: 'border-slate-200 bg-slate-50/70 text-slate-500 hover:border-slate-300',
    label: 'Sin carga activa',
    shortLabel: 'Libre',
    badgeTextClass: 'text-slate-400',
    inspectorBannerClass: 'border-slate-200 bg-slate-50 text-slate-700',
  },
  low: {
    cellClass: 'border-sky-200 bg-sky-50/80 text-sky-950 hover:border-sky-500',
    label: 'Carga Baja',
    shortLabel: 'Bajo',
    badgeTextClass: 'text-sky-700',
    inspectorBannerClass: 'border-sky-200 bg-sky-50 text-sky-900',
  },
  moderate: {
    cellClass: 'border-amber-300 bg-amber-50 text-amber-950 hover:border-amber-600',
    label: 'Concentración Moderada',
    shortLabel: 'Mod.',
    badgeTextClass: 'text-amber-800',
    inspectorBannerClass: 'border-amber-300 bg-amber-50 text-amber-950',
  },
  high: {
    cellClass: 'border-orange-400 bg-orange-100/90 text-orange-950 hover:border-orange-700',
    label: 'Alta Presión de Cronograma',
    shortLabel: 'Alto',
    badgeTextClass: 'text-orange-900',
    inspectorBannerClass: 'border-orange-400 bg-orange-100 text-orange-950',
  },
  critical: {
    cellClass: 'border-rose-500 bg-rose-100 text-rose-950 hover:border-rose-800',
    label: 'Cuello de Botella Crítico',
    shortLabel: 'Crítico',
    badgeTextClass: 'text-rose-900',
    inspectorBannerClass: 'border-rose-500 bg-rose-100 text-rose-950',
  },
};

function getLegendThresholds(mode: HeatmapMetricMode): Array<{ tier: BottleneckTier; range: string }> {
  if (mode === 'bottleneck') {
    return [
      { tier: 'low', range: '1–13 pts' },
      { tier: 'moderate', range: '14–27 pts' },
      { tier: 'high', range: '28–41 pts' },
      { tier: 'critical', range: '≥ 42 pts' },
    ];
  }
  if (mode === 'critical') {
    return [
      { tier: 'low', range: '0 Crít.' },
      { tier: 'moderate', range: '1–2 Crít.' },
      { tier: 'high', range: '3–4 Crít.' },
      { tier: 'critical', range: '≥ 5 Crít.' },
    ];
  }
  if (mode === 'dependencies') {
    return [
      { tier: 'low', range: '0–3 Dep.' },
      { tier: 'moderate', range: '4–8 Dep.' },
      { tier: 'high', range: '9–13 Dep.' },
      { tier: 'critical', range: '≥ 14 Dep.' },
    ];
  }
  return [
    { tier: 'low', range: '1–9 pers.' },
    { tier: 'moderate', range: '10–19 pers.' },
    { tier: 'high', range: '20–31 pers.' },
    { tier: 'critical', range: '≥ 32 pers.' },
  ];
}

export function PlanningHeatmapView({
  archetypes,
  workOrders,
  fieldStateMap,
  programStartDate,
  todayYmd,
  isProgramStarted = true,
  onSelectWorkOrder,
}: PlanningHeatmapViewProps) {
  const [metricMode, setMetricMode] = useState<HeatmapMetricMode>('bottleneck');
  const [tankFilter, setTankFilter] = useState<'Todos' | TankId>('Todos');
  const [systemFilter, setSystemFilter] = useState<'Todos' | MmSystemCode>('Todos');
  const [hideCompleted, setHideCompleted] = useState<boolean>(false);

  const archetypeByCode = useMemo(() => {
    const map = new Map<string, ActivityArchetype>();
    archetypes.forEach((a) => map.set(a.code, a));
    return map;
  }, [archetypes]);

  const filteredOrders = useMemo(() => {
    return workOrders.filter((wo) => {
      if (tankFilter !== 'Todos' && wo.tank !== tankFilter) return false;
      if (systemFilter !== 'Todos') {
        const mm = resolveMm001Binding(wo.archetypeCode, {
          phaseId: wo.phaseId,
          modality: wo.modality,
          name: wo.name,
          mmSystemGroup: wo.mmSystemGroup,
          mmProgramCodes: wo.mmProgramCodes,
          mmFrequencyCode: wo.mmFrequencyCode,
        });
        if (mm.mmSystemGroup !== systemFilter) return false;
      }
      if (hideCompleted && getOrderStatus(fieldStateMap[wo.otCode]) === 'Completada') {
        return false;
      }
      return true;
    });
  }, [workOrders, tankFilter, systemFilter, hideCompleted, fieldStateMap]);

  const { dayMap, campaignMonths, allDaysSorted } = useMemo(() => {
    const map = new Map<string, DayHeatSummary>();
    if (workOrders.length === 0) {
      return {
        dayMap: map,
        campaignMonths: [programStartDate.slice(0, 7)],
        allDaysSorted: [] as DayHeatSummary[],
      };
    }

    let minDate = programStartDate;
    let maxDate = programStartDate;
    workOrders.forEach((wo) => {
      if (wo.startDate < minDate) minDate = wo.startDate;
      if (wo.endDate > maxDate) maxDate = wo.endDate;
    });

    const monthSet = new Set<string>();
    const totalSpanDays = Math.max(0, diffDaysYmd(minDate, maxDate));
    for (let offset = 0; offset <= totalSpanDays; offset += 1) {
      const ymd = addDaysToYmd(minDate, offset);
      monthSet.add(ymd.slice(0, 7));
    }

    const tempBuckets = new Map<string, DayWorkOrderItem[]>();
    filteredOrders.forEach((wo) => {
      const arch = archetypeByCode.get(wo.archetypeCode);
      const predecessorList = parsePredecessorsList(arch?.predecessors);
      const hasDependencies = predecessorList.length > 0;
      const dailyHh = Math.max(1, Math.round(wo.hh / Math.max(1, wo.days)));
      const st = fieldStateMap[wo.otCode];
      const status = getOrderStatus(st);
      const exp = evaluateOrderExpiry48h(wo, st, new Date(), isProgramStarted);
      const isExpiringOrOverdue = exp.isExpiringUnder48h || exp.isOverdue;

      const span = Math.max(0, diffDaysYmd(wo.startDate, wo.endDate));
      for (let d = 0; d <= span; d += 1) {
        const ymd = addDaysToYmd(wo.startDate, d);
        let bucket = tempBuckets.get(ymd);
        if (!bucket) {
          bucket = [];
          tempBuckets.set(ymd, bucket);
        }
        bucket.push({
          wo,
          arch,
          predecessorList,
          hasDependencies,
          startsToday: ymd === wo.startDate,
          endsToday: ymd === wo.endDate,
          dailyHh,
          status,
          isExpiringOrOverdue,
        });
      }
    });

    const priorityRank = (p: WorkOrder['priority']): number => {
      if (p === 'Crítica') return 3;
      if (p === 'Alta') return 2;
      return 1;
    };

    const sortedDays: DayHeatSummary[] = [];

    tempBuckets.forEach((items, dateYmd) => {
      items.sort((a, b) => {
        const pDiff = priorityRank(b.wo.priority) - priorityRank(a.wo.priority);
        if (pDiff !== 0) return pDiff;
        const dDiff = b.predecessorList.length - a.predecessorList.length;
        if (dDiff !== 0) return dDiff;
        return a.wo.otCode.localeCompare(b.wo.otCode);
      });

      let criticalCount = 0;
      let highCount = 0;
      let dependentOtCount = 0;
      let dependencyLinksCount = 0;
      let startsWithDepsCount = 0;
      let endsTodayCount = 0;
      let expiring48hCount = 0;
      let dailyHeadcount = 0;
      let dailyHhRate = 0;
      const tankSet = new Set<TankId>();

      items.forEach((item) => {
        if (item.wo.priority === 'Crítica') criticalCount += 1;
        else if (item.wo.priority === 'Alta') highCount += 1;

        if (item.hasDependencies) {
          dependentOtCount += 1;
          dependencyLinksCount += item.predecessorList.length;
          if (item.startsToday) startsWithDepsCount += 1;
        }
        if (item.endsToday) endsTodayCount += 1;
        if (item.isExpiringOrOverdue) expiring48hCount += 1;

        tankSet.add(item.wo.tank);
        dailyHeadcount += item.wo.headcount;
        dailyHhRate += item.dailyHh;
      });

      const activeTanks = INSTITUTIONAL_META.tanques.filter((t) =>
        tankSet.has(t)
      );
      const tankConcurrency = activeTanks.length;

      const rawScore =
        criticalCount * 4 +
        highCount * 2 +
        dependentOtCount * 1.5 +
        startsWithDepsCount * 2 +
        items.length +
        (tankConcurrency >= 3 ? 4 : tankConcurrency === 2 ? 1.5 : 0) +
        (dailyHeadcount >= 24 ? 4 : dailyHeadcount >= 16 ? 2 : 0) +
        expiring48hCount * 2;

      const summary: DayHeatSummary = {
        dateYmd,
        items,
        activeCount: items.length,
        criticalCount,
        highCount,
        dependentOtCount,
        dependencyLinksCount,
        startsWithDepsCount,
        endsTodayCount,
        expiring48hCount,
        activeTanks,
        tankConcurrency,
        dailyHeadcount,
        dailyHhRate,
        bottleneckScore: Math.round(rawScore),
      };

      map.set(dateYmd, summary);
      sortedDays.push(summary);
    });

    sortedDays.sort((a, b) => a.dateYmd.localeCompare(b.dateYmd));

    return {
      dayMap: map,
      campaignMonths: Array.from(monthSet).sort(),
      allDaysSorted: sortedDays,
    };
  }, [workOrders, filteredOrders, archetypeByCode, fieldStateMap, programStartDate, isProgramStarted]);

  const topBottlenecks = useMemo(() => {
    return [...allDaysSorted]
      .sort((a, b) => {
        const diff = getMetricValue(b, metricMode) - getMetricValue(a, metricMode);
        if (diff !== 0) return diff;
        if (b.criticalCount !== a.criticalCount) return b.criticalCount - a.criticalCount;
        return b.dependencyLinksCount - a.dependencyLinksCount;
      })
      .slice(0, 5);
  }, [allDaysSorted, metricMode]);

  const campaignStats = useMemo(() => {
    let criticalDays = 0;
    let highDays = 0;
    let maxHeadcount = 0;
    let maxDailyHh = 0;
    let peakDay: DayHeatSummary | null = null;

    for (const d of allDaysSorted) {
      const tier = getBottleneckTier(d, metricMode);
      if (tier === 'critical') criticalDays += 1;
      else if (tier === 'high') highDays += 1;

      if (d.dailyHeadcount > maxHeadcount) maxHeadcount = d.dailyHeadcount;
      if (d.dailyHhRate > maxDailyHh) maxDailyHh = d.dailyHhRate;
      if (!peakDay || getMetricValue(d, metricMode) > getMetricValue(peakDay, metricMode)) {
        peakDay = d;
      }
    }

    return {
      criticalDays,
      highDays,
      maxHeadcount,
      maxDailyHh,
      peakDay,
    };
  }, [allDaysSorted, metricMode]);

  const defaultMonth = useMemo(() => {
    if (campaignStats.peakDay) {
      return campaignStats.peakDay.dateYmd.slice(0, 7);
    }
    const todayMonth = todayYmd.slice(0, 7);
    if (campaignMonths.includes(todayMonth)) return todayMonth;
    return campaignMonths[0] ?? programStartDate.slice(0, 7);
  }, [campaignStats.peakDay, todayYmd, campaignMonths, programStartDate]);

  const [activeMonthKey, setActiveMonthKey] = useState<string>(defaultMonth);
  const [selectedDateYmd, setSelectedDateYmd] = useState<string>(() => {
    if (campaignStats.peakDay) return campaignStats.peakDay.dateYmd;
    return programStartDate;
  });

  useEffect(() => {
    if (!campaignMonths.includes(activeMonthKey) && campaignMonths.length > 0) {
      setActiveMonthKey(campaignMonths[0]);
    }
  }, [campaignMonths, activeMonthKey]);

  const monthIndex = campaignMonths.indexOf(activeMonthKey);
  const calendarCells = useMemo(
    () => buildMonthCalendarCells(activeMonthKey),
    [activeMonthKey]
  );

  const monthSummary = useMemo(() => {
    let critical = 0;
    let high = 0;
    let totalDepLinks = 0;
    let maxActive = 0;

    allDaysSorted.forEach((d) => {
      if (!d.dateYmd.startsWith(activeMonthKey)) return;
      const tier = getBottleneckTier(d, metricMode);
      if (tier === 'critical') critical += 1;
      else if (tier === 'high') high += 1;
      totalDepLinks += d.dependencyLinksCount;
      if (d.activeCount > maxActive) maxActive = d.activeCount;
    });

    return { critical, high, totalDepLinks, maxActive };
  }, [allDaysSorted, activeMonthKey, metricMode]);

  const handleJumpToDay = (dateYmd: string) => {
    const monthKey = dateYmd.slice(0, 7);
    if (campaignMonths.includes(monthKey)) {
      setActiveMonthKey(monthKey);
    }
    setSelectedDateYmd(dateYmd);
  };

  const handleStepMonth = (delta: number) => {
    if (monthIndex < 0) return;
    const nextIdx = monthIndex + delta;
    if (nextIdx >= 0 && nextIdx < campaignMonths.length) {
      const nextMonth = campaignMonths[nextIdx];
      setActiveMonthKey(nextMonth);
      const peakInMonth = allDaysSorted
        .filter((d) => d.dateYmd.startsWith(nextMonth))
        .sort((a, b) => getMetricValue(b, metricMode) - getMetricValue(a, metricMode))[0];
      if (peakInMonth) {
        setSelectedDateYmd(peakInMonth.dateYmd);
      } else {
        setSelectedDateYmd(`${nextMonth}-01`);
      }
    }
  };

  const selectedDayData = dayMap.get(selectedDateYmd);
  const selectedDayTier = getBottleneckTier(selectedDayData, metricMode);
  const selectedTierStyle = TIER_STYLES[selectedDayTier];
  const legendItems = getLegendThresholds(metricMode);

  const bottleneckDrivers = useMemo(() => {
    if (!selectedDayData || selectedDayData.activeCount === 0) return [];
    const reasons: string[] = [];
    if (selectedDayData.criticalCount >= 3) {
      reasons.push(
        `${selectedDayData.criticalCount} actividades de prioridad Crítica simultáneas`
      );
    }
    if (selectedDayData.tankConcurrency >= 2) {
      reasons.push(
        `Solapamiento Fast-Tracking en ${selectedDayData.tankConcurrency} tanques (${selectedDayData.activeTanks.join(', ')})`
      );
    }
    if (selectedDayData.dependentOtCount > 0) {
      reasons.push(
        `${selectedDayData.dependentOtCount} OT con ${selectedDayData.dependencyLinksCount} enlaces predecesores EDT`
      );
    }
    if (selectedDayData.startsWithDepsCount > 0) {
      reasons.push(
        `${selectedDayData.startsWithDepsCount} OT inician hoy condicionadas por liberación previa`
      );
    }
    if (selectedDayData.dailyHeadcount >= 16) {
      reasons.push(
        `Demanda pico de cuadrillas: ${selectedDayData.dailyHeadcount} personas (~${selectedDayData.dailyHhRate} HH/día)`
      );
    }
    if (selectedDayData.expiring48hCount > 0) {
      reasons.push(
        `${selectedDayData.expiring48hCount} OT con vencimiento <48h o plazo excedido`
      );
    }
    return reasons;
  }, [selectedDayData]);

  return (
    <div className="min-w-0 space-y-4">
      {/* Top KPI Summary Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
          <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wide text-slate-500">
            <span>Pico Máximo Detectado</span>
            <Flame className="h-3.5 w-3.5 text-rose-600" />
          </div>
          {campaignStats.peakDay ? (
            <button
              type="button"
              onClick={() => handleJumpToDay(campaignStats.peakDay!.dateYmd)}
              className="mt-1 flex w-full items-baseline justify-between gap-2 text-left hover:text-sky-700"
            >
              <span className="font-mono text-base font-bold text-slate-900 tabular-nums">
                {formatCompactDate(campaignStats.peakDay.dateYmd)}
              </span>
              <span className="font-mono text-xs font-bold text-rose-700 tabular-nums">
                {campaignStats.peakDay.bottleneckScore} pts · {campaignStats.peakDay.activeCount} OT
              </span>
            </button>
          ) : (
            <div className="mt-1 text-sm font-semibold text-slate-500">Sin registros</div>
          )}
          <div className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
            {campaignStats.peakDay
              ? `${campaignStats.peakDay.criticalCount} críticas · ${campaignStats.peakDay.tankConcurrency} tanques`
              : '—'}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
          <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wide text-slate-500">
            <span>Días de Cuello de Botella</span>
            <ShieldAlert className="h-3.5 w-3.5 text-orange-600" />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-lg font-bold text-rose-700 tabular-nums">
              {campaignStats.criticalDays}
            </span>
            <span className="text-xs font-semibold text-slate-700">días críticos</span>
            <span className="text-slate-300">·</span>
            <span className="font-mono text-sm font-bold text-orange-700 tabular-nums">
              {campaignStats.highDays} altos
            </span>
          </div>
          <div className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
            En {activeMonthKey}: {monthSummary.critical} críticos / {monthSummary.high} altos
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
          <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wide text-slate-500">
            <span>Demanda Máx. Simultánea</span>
            <Users className="h-3.5 w-3.5 text-sky-700" />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-lg font-bold text-slate-900 tabular-nums">
              {campaignStats.maxHeadcount}
            </span>
            <span className="text-xs font-semibold text-slate-700">pers./día</span>
            <span className="text-slate-300">·</span>
            <span className="font-mono text-xs font-bold text-sky-700 tabular-nums">
              {campaignStats.maxDailyHh} HH/d
            </span>
          </div>
          <div className="mt-0.5 text-[11px] text-slate-600">
            Capacidad crítica combinada de cuadrillas
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
          <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wide text-slate-500">
            <span>Presión EDT del Mes</span>
            <GitBranch className="h-3.5 w-3.5 text-amber-700" />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-lg font-bold text-slate-900 tabular-nums">
              {monthSummary.maxActive}
            </span>
            <span className="text-xs font-semibold text-slate-700">OT máx./día</span>
            <span className="text-slate-300">·</span>
            <span className="font-mono text-xs font-bold text-amber-800 tabular-nums">
              {monthSummary.totalDepLinks} enlaces·día
            </span>
          </div>
          <div className="mt-0.5 text-[11px] text-slate-600">
            Dependencias predecesoras activas en {formatMonthTitle(activeMonthKey)}
          </div>
        </div>
      </div>

      {/* Top 5 Scheduling Bottlenecks Quick-Jump Bar */}
      {topBottlenecks.length > 0 && (
        <section className="rounded-lg border border-slate-200 bg-white px-4 py-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Target className="h-4 w-4 text-rose-700" />
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                Top 5 Jornadas de Mayor Concentración / Cuello de Botella
              </h4>
            </div>
            <span className="text-[11px] text-slate-500">
              Haga clic en una jornada para enfocar el calendario e inspeccionar sus dependencias
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
            {topBottlenecks.map((day, idx) => {
              const tier = getBottleneckTier(day, metricMode);
              const style = TIER_STYLES[tier];
              const isSelected = selectedDateYmd === day.dateYmd;
              return (
                <button
                  key={day.dateYmd}
                  type="button"
                  onClick={() => handleJumpToDay(day.dateYmd)}
                  className={`flex min-w-0 flex-col justify-between rounded-md border px-3 py-2 text-left transition-all ${
                    style.cellClass
                  } ${isSelected ? 'ring-2 ring-sky-700 ring-offset-1' : ''}`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="font-mono text-[11px] font-bold tabular-nums">
                      #{idx + 1} · {day.dateYmd}
                    </span>
                    <span className={`text-[10px] font-bold uppercase ${style.badgeTextClass}`}>
                      {style.shortLabel}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 text-[11px] font-semibold tabular-nums">
                    <span>{day.activeCount} OT</span>
                    <span>·</span>
                    <span>{day.criticalCount} Crít.</span>
                    <span>·</span>
                    <span>{day.dependencyLinksCount} Dep.</span>
                  </div>
                  <div className="mt-0.5 truncate font-mono text-[10px] opacity-85 tabular-nums">
                    {day.activeTanks.join(' + ')} · {day.dailyHeadcount} pers.
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Controls, Metric Selector & Legend */}
      <section className="rounded-lg border border-slate-200 bg-white px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Month Stepper */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleStepMonth(-1)}
              disabled={monthIndex <= 0}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-700 transition-colors hover:border-sky-600 hover:text-sky-700 disabled:opacity-40"
              aria-label="Mes anterior"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <div className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1">
              <Calendar className="h-3.5 w-3.5 text-sky-700" />
              <select
                aria-label="Seleccionar mes de campaña"
                value={activeMonthKey}
                onChange={(e) => setActiveMonthKey(e.target.value)}
                className="bg-transparent text-xs font-bold text-slate-900 focus:outline-none"
              >
                {campaignMonths.map((mk) => (
                  <option key={mk} value={mk}>
                    {formatMonthTitle(mk)}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => handleStepMonth(1)}
              disabled={monthIndex < 0 || monthIndex >= campaignMonths.length - 1}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-700 transition-colors hover:border-sky-600 hover:text-sky-700 disabled:opacity-40"
              aria-label="Mes siguiente"
            >
              <ChevronRight className="h-4 w-4" />
            </button>

            {campaignStats.peakDay && (
              <button
                type="button"
                onClick={() => handleJumpToDay(campaignStats.peakDay!.dateYmd)}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold text-rose-900 transition-colors hover:bg-rose-100"
              >
                <Flame className="h-3 w-3" />
                Ir al Pico
              </button>
            )}
          </div>

          {/* Metric Mode Selector */}
          <div className="flex flex-wrap rounded-md border border-slate-300 bg-slate-50 p-0.5">
            {(
              [
                { id: 'bottleneck', label: 'Índice Bottleneck' },
                { id: 'critical', label: 'Actividades Críticas' },
                { id: 'dependencies', label: 'Dependencias EDT' },
                { id: 'resources', label: 'Personal / HH' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMetricMode(opt.id)}
                className={`whitespace-nowrap rounded px-2.5 py-1 text-xs font-semibold transition-colors ${
                  metricMode === opt.id
                    ? 'bg-sky-700 text-white'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Tank Filter & Hide Completed */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filtrar por tanque"
              value={tankFilter}
              onChange={(e) => setTankFilter(e.target.value as 'Todos' | TankId)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-sky-600 focus:outline-none"
            >
              <option value="Todos">Todos los Tanques ({INSTITUTIONAL_META.tanques.length})</option>
              {INSTITUTIONAL_META.tanques.map((tId) => (
                <option key={tId} value={tId}>
                  Tanque {tId}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrar por sistema MM-001"
              value={systemFilter}
              onChange={(e) => setSystemFilter(e.target.value as 'Todos' | MmSystemCode)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-sky-600 focus:outline-none"
            >
              <option value="Todos">Todos Sistemas MM-001</option>
              {(Object.keys(MM001_SYSTEM_LABELS) as MmSystemCode[]).map((sys) => (
                <option key={sys} value={sys}>
                  {sys}
                </option>
              ))}
            </select>

            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-slate-400">
              <input
                type="checkbox"
                checked={hideCompleted}
                onChange={(e) => setHideCompleted(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-sky-700 focus:ring-sky-600"
              />
              <span className="whitespace-nowrap">Ocultar Completadas</span>
            </label>
          </div>
        </div>

        {/* Thermal Scale Legend */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold uppercase tracking-wide text-slate-600">
              Escala Térmica:
            </span>
            <span className="inline-flex items-center gap-1.5 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium text-slate-600">
              <span className="h-2.5 w-2.5 rounded-sm border border-slate-300 bg-slate-100" />
              Sin carga
            </span>
            {legendItems.map((item) => {
              const style = TIER_STYLES[item.tier];
              return (
                <span
                  key={item.tier}
                  className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 font-semibold tabular-nums ${style.cellClass}`}
                >
                  <span>{style.shortLabel}</span>
                  <span className="font-mono text-[10px] opacity-80">({item.range})</span>
                </span>
              );
            })}
          </div>
          <span className="text-slate-500 tabular-nums">
            Mostrando {filteredOrders.length} OT evaluadas
          </span>
        </div>
      </section>

      {/* Main Split: Calendar Grid (Left/Top) + Day Bottleneck Inspector (Right/Bottom) */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Monthly Calendar Heatmap Grid */}
        <section className="min-w-0 rounded-lg border border-slate-200 bg-white p-3 sm:p-4 xl:col-span-7">
          <div className="mb-2 grid grid-cols-7 gap-1.5 text-center">
            {WEEKDAY_HEADERS.map((wd) => (
              <div
                key={wd}
                className="py-1 text-[11px] font-bold uppercase tracking-wider text-slate-500"
              >
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {calendarCells.map((dateYmd, idx) => {
              if (!dateYmd) {
                return (
                  <div
                    key={`empty-${idx}`}
                    aria-hidden="true"
                    className="min-h-[82px] rounded-md border border-dashed border-slate-100 bg-slate-50/40 sm:min-h-[92px]"
                  />
                );
              }

              const dayNum = Number(dateYmd.slice(8, 10));
              const dayData = dayMap.get(dateYmd);
              const tier = getBottleneckTier(dayData, metricMode);
              const style = TIER_STYLES[tier];
              const isSelected = selectedDateYmd === dateYmd;
              const isToday = dateYmd === todayYmd;

              return (
                <button
                  key={dateYmd}
                  type="button"
                  onClick={() => setSelectedDateYmd(dateYmd)}
                  aria-label={`Inspeccionar ${dateYmd}: ${style.label}`}
                  className={`group flex min-h-[82px] min-w-0 flex-col justify-between rounded-md border p-1.5 text-left transition-all sm:min-h-[92px] sm:p-2 ${
                    style.cellClass
                  } ${isSelected ? 'ring-2 ring-sky-700 ring-offset-1' : ''}`}
                >
                  {/* Day Number & Tier Tag */}
                  <div className="flex w-full items-center justify-between gap-1">
                    <span
                      className={`font-mono text-xs font-bold tabular-nums ${
                        isToday ? 'underline decoration-sky-700 decoration-2' : ''
                      }`}
                    >
                      {dayNum}
                    </span>
                    {isToday ? (
                      <span className="rounded bg-sky-700 px-1 py-0.2 font-mono text-[9px] font-bold uppercase text-white">
                        Hoy
                      </span>
                    ) : dayData && dayData.activeCount > 0 ? (
                      <span
                        className={`truncate text-[9px] font-bold uppercase tracking-tight ${style.badgeTextClass}`}
                      >
                        {style.shortLabel}
                      </span>
                    ) : null}
                  </div>

                  {/* Primary Metric & Counts */}
                  {dayData && dayData.activeCount > 0 ? (
                    <div className="mt-1 space-y-0.5">
                      <div className="truncate font-mono text-[11px] font-bold leading-tight tabular-nums">
                        {metricMode === 'bottleneck' && `${dayData.activeCount} OT · ${dayData.bottleneckScore}p`}
                        {metricMode === 'critical' && `${dayData.criticalCount} Crít. / ${dayData.activeCount}`}
                        {metricMode === 'dependencies' && `${dayData.dependencyLinksCount} Dep.`}
                        {metricMode === 'resources' && `${dayData.dailyHeadcount} pers.`}
                      </div>
                      <div className="hidden truncate font-mono text-[10px] opacity-85 tabular-nums sm:block">
                        {metricMode === 'dependencies'
                          ? `${dayData.dependentOtCount} OT encadenadas`
                          : `${dayData.criticalCount}C · ${dayData.dependencyLinksCount}D · ${dayData.dailyHeadcount}p`}
                      </div>
                      <div className="flex flex-wrap items-center gap-1 pt-0.5">
                        {dayData.activeTanks.map((tank) => (
                          <span
                            key={tank}
                            className="font-mono text-[9px] font-semibold opacity-90"
                          >
                            {tank.replace('T-', '')}
                          </span>
                        ))}
                        {dayData.startsWithDepsCount > 0 && (
                          <span
                            title={`${dayData.startsWithDepsCount} OT con predecesora inician hoy`}
                            className="font-mono text-[9px] font-bold text-amber-900"
                          >
                            ·+{dayData.startsWithDepsCount}I
                          </span>
                        )}
                        {dayData.expiring48hCount > 0 && (
                          <span
                            title={`${dayData.expiring48hCount} OT vencen en <48h`}
                            className="font-mono text-[9px] font-bold text-rose-800"
                          >
                            ·!
                          </span>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="mt-2 font-mono text-[10px] text-slate-400">—</div>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* Day Bottleneck Inspector */}
        <section className="flex min-w-0 flex-col rounded-lg border border-slate-200 bg-white xl:col-span-5">
          <div className="border-b border-slate-200 px-4 py-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-bold uppercase tracking-wider text-sky-700">
                  Inspector de Jornada
                </div>
                <h4 className="mt-0.5 text-sm font-bold text-slate-900">
                  {formatFullSpanishDate(selectedDateYmd)}
                </h4>
                <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                  Fecha ISO: {selectedDateYmd}
                </div>
              </div>

              <div
                className={`rounded-md border px-2.5 py-1 text-xs font-bold tabular-nums ${selectedTierStyle.inspectorBannerClass}`}
              >
                {selectedTierStyle.label}
                {selectedDayData && selectedDayData.activeCount > 0
                  ? ` · ${selectedDayData.bottleneckScore} pts`
                  : ''}
              </div>
            </div>

            {/* Day Stats Bar */}
            <div className="mt-3 grid grid-cols-4 gap-2 rounded-md border border-slate-200 bg-slate-50 p-2 text-center">
              <div>
                <div className="text-[10px] font-semibold uppercase text-slate-500">OT Activas</div>
                <div className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                  {selectedDayData?.activeCount ?? 0}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase text-slate-500">Críticas</div>
                <div className="font-mono text-sm font-bold text-rose-700 tabular-nums">
                  {selectedDayData?.criticalCount ?? 0}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase text-slate-500">Enlac. EDT</div>
                <div className="font-mono text-sm font-bold text-amber-800 tabular-nums">
                  {selectedDayData?.dependencyLinksCount ?? 0}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase text-slate-500">Personal</div>
                <div className="font-mono text-sm font-bold text-sky-800 tabular-nums">
                  {selectedDayData?.dailyHeadcount ?? 0}p
                </div>
              </div>
            </div>

            {/* Bottleneck Drivers Diagnosis */}
            {bottleneckDrivers.length > 0 && (
              <div className="mt-3 rounded-md border border-slate-200 bg-slate-50/70 px-3 py-2">
                <div className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-700">
                  <Layers className="h-3.5 w-3.5 text-sky-700" />
                  Factores de Concentración y Riesgo
                </div>
                <ul className="space-y-0.5 text-xs text-slate-700">
                  {bottleneckDrivers.map((reason) => (
                    <li key={reason} className="flex items-start gap-1.5">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" />
                      <span>{reason}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Active Work Orders on Selected Day */}
          <div className="max-h-[540px] flex-1 space-y-2 overflow-y-auto p-3 sm:p-4">
            {!selectedDayData || selectedDayData.items.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-slate-200 bg-slate-50/50 px-4 py-10 text-center">
                <Calendar className="h-6 w-6 text-slate-400" />
                <p className="mt-2 text-xs font-semibold text-slate-700">
                  Sin órdenes de trabajo activas para esta fecha
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Seleccione otra jornada en el calendario o ajuste los filtros de tanque/estado.
                </p>
              </div>
            ) : (
              selectedDayData.items.map((item) => {
                const { wo } = item;
                const priorityColor =
                  wo.priority === 'Crítica'
                    ? 'text-rose-800'
                    : wo.priority === 'Alta'
                      ? 'text-amber-800'
                      : 'text-slate-600';

                return (
                  <button
                    key={wo.otCode}
                    type="button"
                    onClick={() => onSelectWorkOrder(wo)}
                    className="group w-full rounded-md border border-slate-200 bg-white p-3 text-left transition-colors hover:border-sky-600 hover:bg-sky-50/30"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono text-xs tabular-nums">
                        <span className="font-bold text-sky-800">{wo.otCode}</span>
                        <span className="text-slate-300">·</span>
                        <span className="font-bold text-slate-900">{wo.tank}</span>
                        <span className="text-slate-300">·</span>
                        <span className="font-semibold text-slate-600">EDT {wo.edt}</span>
                        <span className="text-slate-300">·</span>
                        <span className={`font-sans text-[11px] font-bold ${priorityColor}`}>
                          {wo.priority}
                        </span>
                      </div>

                      <span className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-semibold text-sky-700 group-hover:underline">
                        Ficha
                        <ArrowUpRight className="h-3 w-3" />
                      </span>
                    </div>

                    <div className="mt-1 text-xs font-bold leading-snug text-slate-900">
                      {wo.name}
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 tabular-nums">
                      <span>
                        <strong className="text-slate-800">{wo.modality}</strong> · {item.status}
                      </span>
                      <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-indigo-800">
                        {resolveMm001Binding(wo.archetypeCode, {
                          phaseId: wo.phaseId,
                          modality: wo.modality,
                          name: wo.name,
                          mmSystemGroup: wo.mmSystemGroup,
                          mmProgramCodes: wo.mmProgramCodes,
                          mmFrequencyCode: wo.mmFrequencyCode,
                        }).mmProgramCodes.join('/')}
                      </span>
                      <span className="font-mono">
                        {wo.headcount} pers. (~{item.dailyHh} HH/d)
                      </span>
                      <span>Permiso: {wo.permitType}</span>
                    </div>

                    {(item.hasDependencies ||
                      item.startsToday ||
                      item.endsToday ||
                      item.isExpiringOrOverdue) && (
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-100 pt-1.5 text-[11px] tabular-nums">
                        {item.hasDependencies && (
                          <span className="inline-flex items-center gap-1 font-mono font-semibold text-amber-900">
                            <GitBranch className="h-3 w-3 text-amber-700" />
                            Predecesoras EDT: {item.predecessorList.join(', ')}
                          </span>
                        )}
                        {item.startsToday && (
                          <span className="font-semibold text-sky-800">· Inicia hoy</span>
                        )}
                        {item.endsToday && (
                          <span className="font-semibold text-indigo-800">· Cierra hoy</span>
                        )}
                        {item.isExpiringOrOverdue && (
                          <span className="inline-flex items-center gap-1 font-semibold text-rose-700">
                            <AlertTriangle className="h-3 w-3" />
                            Vence &lt;48h / Vencida
                          </span>
                        )}
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
