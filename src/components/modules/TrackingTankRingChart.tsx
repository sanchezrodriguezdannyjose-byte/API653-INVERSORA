import { useMemo, useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { Activity, Clock, FilterX, Layers } from 'lucide-react';
import {
  ACTIVITY_ARCHETYPES,
  ActivityArchetype,
  INSTITUTIONAL_META,
  TANK_INFO,
  TankId,
  WorkOrder,
} from '../../data/activitiesData';
import {
  FieldStateMap,
  evaluateOrderHhDeviation,
  getOrderProgress,
  getOrderStatus,
} from '../../types/fieldState';

export type TrackingRingMetricMode = 'hh' | 'fisico';

interface TrackingTankRingChartProps {
  workOrders: WorkOrder[];
  archetypes?: ActivityArchetype[];
  fieldStateMap: FieldStateMap;
  selectedTank: 'Todos' | TankId;
  isProgramStarted?: boolean;
  onSelectTank: (tank: 'Todos' | TankId) => void;
}

interface TankRingDatum {
  tankId: TankId;
  fuelType: string;
  roofType: string;
  color: string;
  otTotal: number;
  otCompleted: number;
  otInProgress: number;
  hhTotal: number;
  hhEarned: number;
  hhExecuted: number;
  hhCompliancePct: number;
  stepsChecked: number;
  stepsTotal: number;
  physicalAdvancePct: number;
  sliceWeight: number;
}

const TANK_RING_COLORS: Record<TankId, string> = {
  'T-23-01': '#0284C7',
  'T-23-02': '#0369A1',
  'T-23-03': '#0D9488',
  'T-23-04': '#059669',
  'T-23-05': '#4F46E5',
  'T-23-06': '#7C3AED',
  'T-23-07': '#D97706',
  'T-23-08': '#E11D48',
};

export function TrackingTankRingChart({
  workOrders,
  archetypes = ACTIVITY_ARCHETYPES,
  fieldStateMap,
  selectedTank,
  isProgramStarted = true,
  onSelectTank,
}: TrackingTankRingChartProps) {
  const [metricMode, setMetricMode] = useState<TrackingRingMetricMode>('hh');
  const [hoveredTank, setHoveredTank] = useState<TankId | null>(null);

  const archetypeByCode = useMemo(() => {
    const map = new Map<string, ActivityArchetype>();
    archetypes.forEach((a) => map.set(a.code, a));
    return map;
  }, [archetypes]);

  const tankMetrics = useMemo<TankRingDatum[]>(() => {
    const now = new Date();
    return INSTITUTIONAL_META.tanques.map((tankId) => {
      const orders = workOrders.filter((w) => w.tank === tankId);
      let otCompleted = 0;
      let otInProgress = 0;
      let hhTotal = 0;
      let hhEarned = 0;
      let hhExecuted = 0;
      let stepsChecked = 0;
      let stepsTotal = 0;
      let weightedPhysicalSum = 0;

      orders.forEach((wo) => {
        const st = fieldStateMap[wo.otCode];
        const status = getOrderStatus(st);
        if (status === 'Completada') otCompleted += 1;
        else if (status === 'En Ejecución') otInProgress += 1;

        const arch = archetypeByCode.get(wo.archetypeCode);
        const prog = arch
          ? getOrderProgress(arch, st)
          : { checked: 0, total: 0, signatures: 0 };
        stepsChecked += prog.checked;
        stepsTotal += prog.total;

        const dev = evaluateOrderHhDeviation(
          wo,
          arch,
          st,
          now,
          isProgramStarted
        );

        hhTotal += wo.hh;
        hhEarned += dev.earnedHh;
        if (typeof st?.executedHh === 'number' && Number.isFinite(st.executedHh)) {
          hhExecuted += st.executedHh;
        }
        weightedPhysicalSum += dev.actualProgressPct;
      });

      const hhCompliancePct =
        hhTotal > 0 ? Math.min(100, Math.round((hhEarned / hhTotal) * 100)) : 0;

      const physicalAdvancePct =
        stepsTotal > 0
          ? Math.min(100, Math.round((stepsChecked / stepsTotal) * 100))
          : orders.length > 0
            ? Math.min(100, Math.round(weightedPhysicalSum / orders.length))
            : 0;

      const info = TANK_INFO[tankId];
      return {
        tankId,
        fuelType: info.fuelType,
        roofType: info.roofType,
        color: TANK_RING_COLORS[tankId],
        otTotal: orders.length,
        otCompleted,
        otInProgress,
        hhTotal,
        hhEarned,
        hhExecuted: Math.round(hhExecuted * 10) / 10,
        hhCompliancePct,
        stepsChecked,
        stepsTotal,
        physicalAdvancePct,
        sliceWeight: metricMode === 'hh' ? Math.max(1, hhTotal) : Math.max(1, orders.length),
      };
    });
  }, [workOrders, fieldStateMap, archetypeByCode, isProgramStarted, metricMode]);

  const plantTotals = useMemo(() => {
    const hhTotal = tankMetrics.reduce((s, t) => s + t.hhTotal, 0);
    const hhEarned = tankMetrics.reduce((s, t) => s + t.hhEarned, 0);
    const hhExecuted =
      Math.round(tankMetrics.reduce((s, t) => s + t.hhExecuted, 0) * 10) / 10;
    const stepsChecked = tankMetrics.reduce((s, t) => s + t.stepsChecked, 0);
    const stepsTotal = tankMetrics.reduce((s, t) => s + t.stepsTotal, 0);
    const otTotal = tankMetrics.reduce((s, t) => s + t.otTotal, 0);
    const otCompleted = tankMetrics.reduce((s, t) => s + t.otCompleted, 0);
    return {
      hhTotal,
      hhEarned,
      hhExecuted,
      hhCompliancePct:
        hhTotal > 0 ? Math.min(100, Math.round((hhEarned / hhTotal) * 100)) : 0,
      stepsChecked,
      stepsTotal,
      physicalAdvancePct:
        stepsTotal > 0 ? Math.min(100, Math.round((stepsChecked / stepsTotal) * 100)) : 0,
      otTotal,
      otCompleted,
    };
  }, [tankMetrics]);

  const focusTank = useMemo(() => {
    const targetId = hoveredTank ?? (selectedTank !== 'Todos' ? selectedTank : null);
    if (!targetId) return null;
    return tankMetrics.find((t) => t.tankId === targetId) ?? null;
  }, [hoveredTank, selectedTank, tankMetrics]);

  const centerPct = focusTank
    ? metricMode === 'hh'
      ? focusTank.hhCompliancePct
      : focusTank.physicalAdvancePct
    : metricMode === 'hh'
      ? plantTotals.hhCompliancePct
      : plantTotals.physicalAdvancePct;

  const innerRingData = useMemo(() => {
    const activeColor = focusTank ? focusTank.color : '#0284C7';
    const done = Math.max(0, Math.min(100, centerPct));
    const pending = Math.max(0, 100 - done);
    return [
      { name: 'Completado', value: done, fill: activeColor },
      { name: 'Pendiente', value: pending, fill: '#E2E8F0' },
    ];
  }, [centerPct, focusTank]);

  const miniSize = 54;
  const miniStroke = 5;
  const miniRadius = (miniSize - miniStroke) / 2;
  const miniCirc = 2 * Math.PI * miniRadius;

  return (
    <section
      aria-label="Gráfico de anillos interactivo por tanque"
      className="min-w-0 rounded-lg border border-slate-200 bg-white p-4 sm:p-5"
    >
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-3.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Activity className="h-4 w-4 shrink-0 text-sky-700" />
            <h4 className="text-sm font-bold text-slate-900">
              Gráfico de Anillos Interactivo — 8 Tanques (T-23-01 a T-23-08)
            </h4>
            {selectedTank !== 'Todos' && (
              <button
                key={`ring-chip-${selectedTank}`}
                type="button"
                onClick={() => onSelectTank('Todos')}
                className="animate-filter-chip-in sgm-tank-filter-btn inline-flex items-center gap-1 rounded border border-sky-300 bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-900 hover:bg-sky-100"
              >
                <FilterX className="h-3 w-3" />
                Filtro activo: {selectedTank} (Limpiar)
              </button>
            )}
          </div>
          <p className="mt-0.5 text-xs text-slate-600">
            Alterne entre <strong>Cumplimiento por HH</strong> y <strong>Avance Físico (%)</strong> y haga clic en cualquier anillo o tarjeta para filtrar las órdenes de ese tanque.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Métrica del gráfico de anillos"
            className="inline-flex rounded-md border border-slate-300 bg-slate-50 p-0.5"
          >
            <button
              type="button"
              onClick={() => setMetricMode('hh')}
              aria-pressed={metricMode === 'hh'}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
                metricMode === 'hh'
                  ? 'bg-sky-700 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              Cumplimiento por HH
            </button>
            <button
              type="button"
              onClick={() => setMetricMode('fisico')}
              aria-pressed={metricMode === 'fisico'}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
                metricMode === 'fisico'
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              Avance Físico (%)
            </button>
          </div>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 items-center gap-5 lg:grid-cols-12">
        {/* Left: Concentric Multi-Tank Interactive Ring Chart */}
        <div className="flex flex-col items-center lg:col-span-5">
          <div className="relative h-[265px] w-full max-w-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                {/* Inner progress ring */}
                <Pie
                  data={innerRingData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={56}
                  outerRadius={72}
                  startAngle={90}
                  endAngle={-270}
                  stroke="none"
                  isAnimationActive={false}
                >
                  {innerRingData.map((entry, idx) => (
                    <Cell key={`inner-${idx}`} fill={entry.fill} />
                  ))}
                </Pie>

                {/* Outer 8-tank clickable ring */}
                <Pie
                  data={tankMetrics}
                  dataKey="sliceWeight"
                  nameKey="tankId"
                  cx="50%"
                  cy="50%"
                  innerRadius={82}
                  outerRadius={114}
                  paddingAngle={2.5}
                  startAngle={90}
                  endAngle={-270}
                  onMouseEnter={(_, idx) => {
                    const item = tankMetrics[idx];
                    if (item) setHoveredTank(item.tankId);
                  }}
                  onMouseLeave={() => setHoveredTank(null)}
                  onClick={(_data, idx) => {
                    const entry = tankMetrics[idx];
                    if (!entry?.tankId) return;
                    onSelectTank(selectedTank === entry.tankId ? 'Todos' : entry.tankId);
                  }}
                  className="cursor-pointer focus:outline-none"
                >
                  {tankMetrics.map((entry) => {
                    const isSelected = selectedTank === entry.tankId;
                    const isDimmed =
                      selectedTank !== 'Todos' && !isSelected && hoveredTank !== entry.tankId;
                    return (
                      <Cell
                        key={entry.tankId}
                        fill={entry.color}
                        fillOpacity={isDimmed ? 0.35 : 1}
                        stroke={isSelected ? '#0F172A' : '#FFFFFF'}
                        strokeWidth={isSelected ? 2.5 : 1.5}
                        style={{
                          transition:
                            'fill-opacity 240ms ease, stroke 220ms ease, stroke-width 220ms ease',
                        }}
                      />
                    );
                  })}
                </Pie>

                <Tooltip
                  formatter={(_val, _name, item) => {
                    const row = item?.payload as TankRingDatum | undefined;
                    if (!row) return ['', ''];
                    if (metricMode === 'hh') {
                      return [
                        `${row.hhCompliancePct}% (${row.hhEarned.toLocaleString('es-VE')} / ${row.hhTotal.toLocaleString('es-VE')} HH)`,
                        row.tankId,
                      ];
                    }
                    return [
                      `${row.physicalAdvancePct}% (${row.stepsChecked}/${row.stepsTotal} pasos · ${row.otCompleted}/${row.otTotal} OT)`,
                      row.tankId,
                    ];
                  }}
                />
              </PieChart>
            </ResponsiveContainer>

            {/* Center KPI overlay */}
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
                {focusTank ? focusTank.tankId : '8 Tanques'}
              </span>
              <span className="mt-0.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {centerPct}%
              </span>
              <span className="mt-0.5 text-[10px] font-semibold text-slate-600">
                {metricMode === 'hh' ? 'Cumplimiento HH' : 'Avance Físico'}
              </span>
            </div>
          </div>

          <div className="mt-1 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-slate-600 tabular-nums">
            {metricMode === 'hh' ? (
              <>
                <span>
                  HH Ganadas:{' '}
                  <strong className="font-mono text-slate-900">
                    {(focusTank ? focusTank.hhEarned : plantTotals.hhEarned).toLocaleString('es-VE')}
                  </strong>{' '}
                  /{' '}
                  {(focusTank ? focusTank.hhTotal : plantTotals.hhTotal).toLocaleString('es-VE')} HH
                </span>
                <span>
                  HH Reales:{' '}
                  <strong className="font-mono text-sky-800">
                    {(focusTank ? focusTank.hhExecuted : plantTotals.hhExecuted).toLocaleString('es-VE')}
                  </strong>
                </span>
              </>
            ) : (
              <>
                <span>
                  Pasos I–V:{' '}
                  <strong className="font-mono text-slate-900">
                    {(focusTank ? focusTank.stepsChecked : plantTotals.stepsChecked).toLocaleString('es-VE')}
                  </strong>{' '}
                  /{' '}
                  {(focusTank ? focusTank.stepsTotal : plantTotals.stepsTotal).toLocaleString('es-VE')}
                </span>
                <span>
                  OT Lib.:{' '}
                  <strong className="font-mono text-emerald-700">
                    {focusTank ? focusTank.otCompleted : plantTotals.otCompleted} /{' '}
                    {focusTank ? focusTank.otTotal : plantTotals.otTotal}
                  </strong>
                </span>
              </>
            )}
          </div>
        </div>

        {/* Right: 8 Interactive Tank Ring Cards (Click to filter OT table) */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4 lg:col-span-7">
          {tankMetrics.map((t) => {
            const pct = metricMode === 'hh' ? t.hhCompliancePct : t.physicalAdvancePct;
            const isActive = selectedTank === t.tankId;
            const dashOffset = miniCirc - (pct / 100) * miniCirc;

            return (
              <button
                key={t.tankId}
                type="button"
                onClick={() => onSelectTank(isActive ? 'Todos' : t.tankId)}
                onMouseEnter={() => setHoveredTank(t.tankId)}
                onMouseLeave={() => setHoveredTank(null)}
                aria-pressed={isActive}
                className={`sgm-tank-card-interactive flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left ${
                  isActive
                    ? 'border-slate-900 bg-sky-50/75 shadow-[0_8px_18px_-8px_rgba(15,23,42,0.3)] ring-1 ring-slate-900'
                    : 'border-slate-200 bg-slate-50/50 hover:border-sky-600 hover:bg-white hover:shadow-sm'
                }`}
              >
                <div className="relative flex h-[54px] w-[54px] shrink-0 items-center justify-center">
                  <svg
                    width={miniSize}
                    height={miniSize}
                    viewBox={`0 0 ${miniSize} ${miniSize}`}
                    className="-rotate-90"
                    aria-hidden="true"
                  >
                    <circle
                      cx={miniSize / 2}
                      cy={miniSize / 2}
                      r={miniRadius}
                      fill="none"
                      stroke="#E2E8F0"
                      strokeWidth={miniStroke}
                    />
                    <circle
                      cx={miniSize / 2}
                      cy={miniSize / 2}
                      r={miniRadius}
                      fill="none"
                      stroke={t.color}
                      strokeWidth={miniStroke}
                      strokeLinecap="round"
                      strokeDasharray={miniCirc}
                      strokeDashoffset={dashOffset}
                      className="transition-[stroke-dashoffset] duration-300"
                    />
                  </svg>
                  <span className="absolute font-mono text-[11px] font-bold text-slate-900 tabular-nums">
                    {pct}%
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono text-xs font-bold text-slate-900">
                      {t.tankId}
                    </span>
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: t.color }}
                      aria-hidden="true"
                    />
                  </div>
                  <div className="truncate text-[10px] font-medium text-slate-500">
                    {t.fuelType} · {t.roofType}
                  </div>
                  <div className="mt-1 font-mono text-[10px] font-semibold text-slate-700 tabular-nums">
                    {metricMode === 'hh'
                      ? `${t.hhEarned}/${t.hhTotal} HH`
                      : `${t.stepsChecked}/${t.stepsTotal} pasos`}
                  </div>
                  <div className="font-mono text-[10px] text-slate-500 tabular-nums">
                    {t.otCompleted}/{t.otTotal} OT comp.
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
