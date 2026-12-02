import { useMemo, useState } from 'react';
import {
  Activity,
  CalendarClock,
  Clock,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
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
  getOrderProgress,
  getOrderStatus,
} from '../../types/fieldState';
import { PersonnelAttendanceRecord } from '../../utils/qrAttendance';

interface CampaignProjectionChartProps {
  workOrders: WorkOrder[];
  archetypes: ActivityArchetype[];
  fieldStateMap: FieldStateMap;
  programStartDate: string;
  todayYmd: string;
  isProgramStarted: boolean;
  attendanceRecords?: PersonnelAttendanceRecord[];
}

type ProjectionScope = 'Todos' | TankId;
type ProjectionPaceMode = 'actual' | 'nominal' | 'accelerated';

interface CampaignTimelinePoint {
  dayIndex: number;
  dateYmd: string;
  shortLabel: string;
  plannedCumHh: number;
  executedCumHh: number | null;
  projectedCumHh: number | null;
}

function ProjectionTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: { payload?: CampaignTimelinePoint }[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  const gapHh =
    row.executedCumHh !== null ? Math.round((row.executedCumHh - row.plannedCumHh) * 10) / 10 : null;

  return (
    <div className="max-w-xs rounded-lg border border-slate-200 bg-white p-3 text-xs shadow-lg">
      <div className="font-bold text-slate-900">
        Día {row.dayIndex} · {row.dateYmd}
      </div>
      <div className="mt-2 space-y-1 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600">HH Programadas Acum.:</span>
          <span className="font-mono font-bold text-sky-700">
            {row.plannedCumHh.toLocaleString('es-VE')} HH
          </span>
        </div>
        {row.executedCumHh !== null && (
          <div className="flex items-center justify-between gap-4">
            <span className="text-slate-600">HH Ejecutadas Acum.:</span>
            <span className="font-mono font-bold text-emerald-700">
              {row.executedCumHh.toLocaleString('es-VE')} HH
            </span>
          </div>
        )}
        {row.projectedCumHh !== null && (
          <div className="flex items-center justify-between gap-4">
            <span className="text-slate-600">Trayectoria Proyectada:</span>
            <span className="font-mono font-bold text-indigo-700">
              {row.projectedCumHh.toLocaleString('es-VE')} HH
            </span>
          </div>
        )}
        {gapHh !== null && (
          <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-1">
            <span className="text-slate-600">Desviación (Δ):</span>
            <span
              className={`font-mono font-bold ${
                gapHh >= 0 ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {gapHh > 0 ? `+${gapHh}` : gapHh.toLocaleString('es-VE')} HH
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export function CampaignProjectionChart({
  workOrders,
  archetypes,
  fieldStateMap,
  programStartDate,
  todayYmd,
  isProgramStarted,
  attendanceRecords = [],
}: CampaignProjectionChartProps) {
  const [scope, setScope] = useState<ProjectionScope>('Todos');
  const [paceMode, setPaceMode] = useState<ProjectionPaceMode>('actual');

  const archetypeByCode = useMemo(() => {
    const map = new Map<string, ActivityArchetype>();
    archetypes.forEach((a) => map.set(a.code, a));
    return map;
  }, [archetypes]);

  const projection = useMemo(() => {
    const scopedOrders =
      scope === 'Todos' ? workOrders : workOrders.filter((w) => w.tank === scope);

    if (scopedOrders.length === 0) {
      const defaultDays = INSTITUTIONAL_META.totalCampanaDias;
      return {
        series: [] as CampaignTimelinePoint[],
        totalPlannedHh: 0,
        executedHhTotal: 0,
        remainingHh: 0,
        plannedCampaignDays: defaultDays,
        elapsedDays: 0,
        nominalRateHhDay: 0,
        observedRateHhDay: 0,
        activeProjectionRateHhDay: 0,
        estimatedRemainingDays: 0,
        projectedTotalDays: defaultDays,
        projectedEndDateYmd: addDaysToYmd(programStartDate, defaultDays - 1),
        plannedEndDateYmd: addDaysToYmd(programStartDate, defaultDays - 1),
        deltaDaysVsPlan: 0,
        todayMarkerLabel: null as string | null,
        plannedEndMarkerLabel: null as string | null,
        completionPct: 0,
        plannedPctAtToday: 0,
      };
    }

    let minStartDate = scopedOrders[0].startDate;
    let maxEndDate = scopedOrders[0].endDate;
    let totalPlannedHh = 0;

    scopedOrders.forEach((wo) => {
      if (wo.startDate < minStartDate) minStartDate = wo.startDate;
      if (wo.endDate > maxEndDate) maxEndDate = wo.endDate;
      totalPlannedHh += wo.hh;
    });

    const plannedCampaignDays = Math.max(1, diffDaysYmd(minStartDate, maxEndDate) + 1);
    const nominalRateHhDay = totalPlannedHh / plannedCampaignDays;

    // Daily planned HH map
    const dailyPlannedMap = new Map<string, number>();
    const dailyExecutedMap = new Map<string, number>();

    let executedHhFromOrders = 0;

    scopedOrders.forEach((wo) => {
      const daysCount = Math.max(1, wo.days);
      const perDayPlan = wo.hh / daysCount;
      for (let i = 0; i < daysCount; i += 1) {
        const d = addDaysToYmd(wo.startDate, i);
        dailyPlannedMap.set(d, (dailyPlannedMap.get(d) ?? 0) + perDayPlan);
      }

      const st = fieldStateMap[wo.otCode];
      const status = getOrderStatus(st);
      const arch = archetypeByCode.get(wo.archetypeCode);
      const prog = arch
        ? getOrderProgress(arch, st)
        : { checked: 0, total: 0, signatures: 0 };

      let otExecHh = 0;
      if (typeof st?.executedHh === 'number' && Number.isFinite(st.executedHh) && st.executedHh >= 0) {
        otExecHh = st.executedHh;
      } else if (status === 'Completada') {
        otExecHh = wo.hh;
      } else if (status === 'En Ejecución') {
        const ratio =
          prog.total > 0
            ? (prog.checked / prog.total) * 0.85 + (prog.signatures / 4) * 0.15
            : prog.signatures / 4;
        otExecHh = wo.hh * ratio;
      }

      if (otExecHh > 0) {
        executedHhFromOrders += otExecHh;
        const clampedDay =
          todayYmd < minStartDate
            ? minStartDate
            : todayYmd > maxEndDate
              ? maxEndDate
              : todayYmd;
        const activeStart = wo.startDate <= clampedDay ? wo.startDate : minStartDate;
        const span = Math.max(1, Math.min(daysCount, diffDaysYmd(activeStart, clampedDay) + 1));
        const perDayExec = otExecHh / span;
        for (let i = 0; i < span; i += 1) {
          const d = addDaysToYmd(activeStart, i);
          dailyExecutedMap.set(d, (dailyExecutedMap.get(d) ?? 0) + perDayExec);
        }
      }
    });

    // Include closed QR attendance HH in the selected tank scope
    let qrWorkedHh = 0;
    attendanceRecords.forEach((rec) => {
      if (rec.status !== 'Completada' || rec.workedHh <= 0) return;
      if (scope !== 'Todos' && rec.tank !== scope) return;
      qrWorkedHh += rec.workedHh;
      const targetDate = rec.dateYmd >= minStartDate ? rec.dateYmd : minStartDate;
      dailyExecutedMap.set(targetDate, (dailyExecutedMap.get(targetDate) ?? 0) + rec.workedHh);
    });

    const executedHhTotal = Math.round((executedHhFromOrders + qrWorkedHh) * 10) / 10;
    const remainingHh = Math.max(0, Math.round((totalPlannedHh - executedHhTotal) * 10) / 10);

    const rawElapsed = isProgramStarted ? diffDaysYmd(minStartDate, todayYmd) + 1 : 0;
    const elapsedDays = Math.max(0, rawElapsed);
    const effectiveCutoffIndex = isProgramStarted
      ? Math.max(1, Math.min(plannedCampaignDays, elapsedDays))
      : 0;
    const cutoffDateYmd = isProgramStarted
      ? addDaysToYmd(minStartDate, effectiveCutoffIndex - 1)
      : minStartDate;

    // Observed velocity (HH/day): if program started and work executed > 0, measure over elapsed days
    const observedRateHhDay =
      isProgramStarted && elapsedDays > 0 && executedHhTotal > 0
        ? executedHhTotal / Math.max(1, elapsedDays)
        : 0;

    let activeProjectionRateHhDay = nominalRateHhDay;
    if (paceMode === 'actual') {
      if (observedRateHhDay > 0) {
        // Guard against extreme distortion on Day 1 by keeping realistic floor (at least 35% of nominal)
        activeProjectionRateHhDay = Math.max(observedRateHhDay, nominalRateHhDay * 0.35);
      } else {
        activeProjectionRateHhDay = nominalRateHhDay;
      }
    } else if (paceMode === 'accelerated') {
      const base = observedRateHhDay > 0 ? Math.max(observedRateHhDay, nominalRateHhDay) : nominalRateHhDay;
      activeProjectionRateHhDay = base * 1.25;
    } else {
      activeProjectionRateHhDay = nominalRateHhDay;
    }

    const estimatedRemainingDays =
      remainingHh <= 0
        ? 0
        : Math.max(1, Math.ceil(remainingHh / Math.max(1, activeProjectionRateHhDay)));

    const projectedTotalDays =
      remainingHh <= 0
        ? Math.max(1, elapsedDays)
        : Math.max(effectiveCutoffIndex + estimatedRemainingDays, 1);

    const projectedEndDateYmd = addDaysToYmd(minStartDate, projectedTotalDays - 1);
    const deltaDaysVsPlan = projectedTotalDays - plannedCampaignDays;

    const chartMaxDays = Math.min(
      Math.max(260, plannedCampaignDays + 90),
      Math.max(plannedCampaignDays, projectedTotalDays)
    );
    const stepDays = chartMaxDays > 110 ? 3 : 2;

    // Build daily cumulative points, then sample every `stepDays` + exact key milestones
    let cumPlanned = 0;
    let cumExecuted = 0;
    let plannedAtCutoff = 0;

    const rawPoints: CampaignTimelinePoint[] = [];

    for (let dayIdx = 1; dayIdx <= chartMaxDays; dayIdx += 1) {
      const dateYmd = addDaysToYmd(minStartDate, dayIdx - 1);
      cumPlanned += dailyPlannedMap.get(dateYmd) ?? 0;
      const clampedPlan = Math.min(totalPlannedHh, Math.round(cumPlanned));

      let execVal: number | null = null;
      if (isProgramStarted && dayIdx <= effectiveCutoffIndex) {
        cumExecuted += dailyExecutedMap.get(dateYmd) ?? 0;
        execVal = Math.round(cumExecuted * 10) / 10;
      }

      if (dayIdx === effectiveCutoffIndex) {
        plannedAtCutoff = clampedPlan;
      }

      let projVal: number | null = null;
      if (remainingHh <= 0) {
        projVal = dayIdx === effectiveCutoffIndex ? executedHhTotal : null;
      } else if (dayIdx >= effectiveCutoffIndex && dayIdx <= projectedTotalDays) {
        const daysAhead = dayIdx - effectiveCutoffIndex;
        const projHh =
          (isProgramStarted ? executedHhTotal : 0) + daysAhead * activeProjectionRateHhDay;
        projVal = Math.min(totalPlannedHh, Math.round(projHh));
      }

      rawPoints.push({
        dayIndex: dayIdx,
        dateYmd,
        shortLabel: `D${dayIdx}`,
        plannedCumHh: clampedPlan,
        executedCumHh:
          dayIdx === effectiveCutoffIndex && isProgramStarted
            ? executedHhTotal
            : execVal,
        projectedCumHh: projVal,
      });
    }

    const sampledSeries = rawPoints.filter(
      (pt) =>
        pt.dayIndex === 1 ||
        pt.dayIndex === effectiveCutoffIndex ||
        pt.dayIndex === plannedCampaignDays ||
        pt.dayIndex === projectedTotalDays ||
        pt.dayIndex === chartMaxDays ||
        pt.dayIndex % stepDays === 0
    );

    const completionPct =
      totalPlannedHh > 0 ? Math.min(100, Math.round((executedHhTotal / totalPlannedHh) * 100)) : 0;
    const plannedPctAtToday =
      totalPlannedHh > 0 && isProgramStarted
        ? Math.min(100, Math.round((plannedAtCutoff / totalPlannedHh) * 100))
        : 0;

    return {
      series: sampledSeries,
      totalPlannedHh,
      executedHhTotal,
      remainingHh,
      plannedCampaignDays,
      elapsedDays,
      nominalRateHhDay: Math.round(nominalRateHhDay * 10) / 10,
      observedRateHhDay: Math.round(observedRateHhDay * 10) / 10,
      activeProjectionRateHhDay: Math.round(activeProjectionRateHhDay * 10) / 10,
      estimatedRemainingDays,
      projectedTotalDays,
      projectedEndDateYmd,
      plannedEndDateYmd: maxEndDate,
      deltaDaysVsPlan,
      todayMarkerLabel: isProgramStarted ? `D${effectiveCutoffIndex}` : null,
      plannedEndMarkerLabel: `D${plannedCampaignDays}`,
      completionPct,
      plannedPctAtToday,
      cutoffDateYmd,
    };
  }, [
    scope,
    workOrders,
    fieldStateMap,
    archetypeByCode,
    todayYmd,
    isProgramStarted,
    attendanceRecords,
    paceMode,
    programStartDate,
  ]);

  const scheduleVerdict =
    projection.remainingHh <= 0
      ? 'Campaña completada (100% HH cubiertas)'
      : !isProgramStarted
        ? `Plan base de ${projection.plannedCampaignDays} días (${projection.nominalRateHhDay} HH/d)`
        : projection.observedRateHhDay <= 0
          ? `Sin ejecución registrada · Proyección nominal ${projection.estimatedRemainingDays}d`
          : projection.deltaDaysVsPlan > 2
            ? `+${projection.deltaDaysVsPlan}d sobre meta (${projection.plannedCampaignDays}d)`
            : projection.deltaDaysVsPlan < -2
              ? `${Math.abs(projection.deltaDaysVsPlan)}d adelantado vs. meta`
              : 'En ruta dentro de la meta de campaña';

  return (
    <section className="min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-white">
      <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-4 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 shrink-0 text-indigo-700" />
            <h3 className="text-sm font-bold text-slate-900">
              Curva S Acumulada (HH Programadas vs. Ejecutadas) y Proyección de Cierre de Campaña
            </h3>
          </div>
          <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
            Trayectoria acumulada y cálculo dinámico de días restantes hasta alcanzar{' '}
            <strong className="font-mono text-slate-900">
              {projection.totalPlannedHh.toLocaleString('es-VE')} HH
            </strong>{' '}
            ({scheduleVerdict})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value as ProjectionScope)}
            aria-label="Filtrar proyección de campaña por tanque"
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
          >
            <option value="Todos">Campaña {INSTITUTIONAL_META.tanques.length} Tanques</option>
            {INSTITUTIONAL_META.tanques.map((t) => (
              <option key={t} value={t}>
                Tanque {t}
              </option>
            ))}
          </select>

          <div className="flex flex-wrap rounded-md border border-slate-300 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => setPaceMode('actual')}
              className={`whitespace-nowrap rounded px-2.5 py-1 text-xs font-semibold transition-colors ${
                paceMode === 'actual'
                  ? 'bg-indigo-700 text-white'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              Ritmo Real
            </button>
            <button
              type="button"
              onClick={() => setPaceMode('nominal')}
              className={`whitespace-nowrap rounded px-2.5 py-1 text-xs font-semibold transition-colors ${
                paceMode === 'nominal'
                  ? 'bg-sky-700 text-white'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              Ritmo Plan 1.0x
            </button>
            <button
              type="button"
              onClick={() => setPaceMode('accelerated')}
              className={`whitespace-nowrap rounded px-2.5 py-1 text-xs font-semibold transition-colors ${
                paceMode === 'accelerated'
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              Recuperación +25%
            </button>
          </div>
        </div>
      </div>

      {/* 4-Metric Projection Strip */}
      <div className="grid grid-cols-1 divide-y divide-slate-200 border-b border-slate-200 bg-slate-50/70 sm:grid-cols-2 sm:divide-x lg:grid-cols-4 lg:divide-y-0">
        <div className="px-4 py-3">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
            <Activity className="h-3.5 w-3.5 text-emerald-700" />
            HH Ejecutadas / Programadas
          </div>
          <div className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
            {projection.executedHhTotal.toLocaleString('es-VE')} /{' '}
            {projection.totalPlannedHh.toLocaleString('es-VE')} HH
          </div>
          <div className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
            {projection.completionPct}% real vs. {projection.plannedPctAtToday}% esperado al corte
          </div>
        </div>

        <div className="px-4 py-3">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
            <TrendingUp className="h-3.5 w-3.5 text-sky-700" />
            Velocidad de Ejecución
          </div>
          <div className="mt-1 font-mono text-lg font-bold text-sky-700 tabular-nums">
            {projection.activeProjectionRateHhDay.toLocaleString('es-VE')} HH/día
          </div>
          <div className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
            Real observado: {projection.observedRateHhDay} HH/d · Meta plan:{' '}
            {projection.nominalRateHhDay} HH/d
          </div>
        </div>

        <div className="px-4 py-3">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
            <Clock className="h-3.5 w-3.5 text-indigo-700" />
            Tiempo Restante Estimado
          </div>
          <div className="mt-1 font-mono text-lg font-bold text-indigo-700 tabular-nums">
            {projection.estimatedRemainingDays} días{' '}
            <span className="text-xs font-semibold text-slate-600">
              ({Math.round((projection.estimatedRemainingDays / 7) * 10) / 10} sem.)
            </span>
          </div>
          <div className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
            Saldo pendiente: {projection.remainingHh.toLocaleString('es-VE')} HH
          </div>
        </div>

        <div className="px-4 py-3">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
            <CalendarClock className="h-3.5 w-3.5 text-amber-700" />
            Fecha Proyectada de Término
          </div>
          <div
            className={`mt-1 font-mono text-lg font-bold tabular-nums ${
              projection.deltaDaysVsPlan > 2
                ? 'text-amber-700'
                : projection.deltaDaysVsPlan < 0
                  ? 'text-emerald-700'
                  : 'text-slate-900'
            }`}
          >
            {projection.projectedEndDateYmd}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
            Plan meta: {projection.plannedEndDateYmd} ({projection.projectedTotalDays}d totales)
          </div>
        </div>
      </div>

      {/* Recharts S-Curve + Projection Chart */}
      <div className="min-w-0 px-3 py-5 sm:px-6">
        <div className="h-[320px] w-full min-w-0 sm:h-[360px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={projection.series}
              margin={{ top: 14, right: 20, left: 6, bottom: 16 }}
            >
              <defs>
                <linearGradient id="plannedHhAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#0284C7" stopOpacity={0.18} />
                  <stop offset="95%" stopColor="#0284C7" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="executedHhAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#059669" stopOpacity={0.22} />
                  <stop offset="95%" stopColor="#059669" stopOpacity={0.03} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis
                dataKey="shortLabel"
                minTickGap={22}
                tick={{ fill: '#334155', fontSize: 11, fontWeight: 600 }}
                axisLine={{ stroke: '#CBD5E1' }}
                tickLine={false}
              />
              <YAxis
                tick={{ fill: '#475569', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                width={56}
                tickFormatter={(v: number) => v.toLocaleString('es-VE')}
              />
              <Tooltip content={<ProjectionTooltip />} />
              <Legend
                verticalAlign="top"
                align="right"
                height={32}
                wrapperStyle={{ fontSize: '12px', fontWeight: 600 }}
              />
              {projection.todayMarkerLabel && (
                <ReferenceLine
                  x={projection.todayMarkerLabel}
                  stroke="#0F172A"
                  strokeDasharray="4 4"
                  label={{
                    value: 'Hoy',
                    position: 'insideTopRight',
                    fill: '#0F172A',
                    fontSize: 11,
                    fontWeight: 700,
                  }}
                />
              )}
              {projection.plannedEndMarkerLabel && (
                <ReferenceLine
                  x={projection.plannedEndMarkerLabel}
                  stroke="#D97706"
                  strokeDasharray="3 3"
                  label={{
                    value: 'Meta Plan',
                    position: 'insideTopLeft',
                    fill: '#B45309',
                    fontSize: 11,
                    fontWeight: 700,
                  }}
                />
              )}
              <Area
                type="monotone"
                dataKey="plannedCumHh"
                name="HH Programadas (Curva S)"
                stroke="#0284C7"
                strokeWidth={2.2}
                fill="url(#plannedHhAreaGrad)"
              />
              <Area
                type="monotone"
                dataKey="executedCumHh"
                name="HH Ejecutadas (Real)"
                stroke="#059669"
                strokeWidth={2.5}
                fill="url(#executedHhAreaGrad)"
                connectNulls={false}
              />
              <Line
                type="monotone"
                dataKey="projectedCumHh"
                name="Proyección Cierre Campaña"
                stroke="#4338CA"
                strokeWidth={2.2}
                strokeDasharray="6 4"
                dot={false}
                connectNulls
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>
    </section>
  );
}
