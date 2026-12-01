import { useMemo, useState } from 'react';
import { AlertTriangle, Clock, TrendingUp } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ActivityArchetype, WorkOrder } from '../data/activitiesData';
import {
  FieldStateMap,
  OrderExpiryAlert,
  evaluateOrderExpiry48h,
  getOrderProgress,
  getOrderStatus,
} from '../types/fieldState';

export interface ExpiringOrderAlertItem {
  wo: WorkOrder;
  alert: OrderExpiryAlert;
  status: string;
}

interface ExpiringOrdersAlertsPanelProps {
  expiring48hAlerts: ExpiringOrderAlertItem[];
  allWorkOrders: WorkOrder[];
  archetypeByCode: Map<string, ActivityArchetype>;
  fieldStateMap: FieldStateMap;
  refNowMs: number;
  isProgramStarted: boolean;
  showAllExpiring48h: boolean;
  onToggleShowAll: () => void;
  onSelectWorkOrder: (wo: WorkOrder) => void;
}

type HorizonMode = '48h' | '7d';

interface WorkloadTrendPoint {
  key: string;
  label: string;
  windowRange: string;
  pendingHh: number;
  plannedHh: number;
  cumulativeHh: number;
  orderCount: number;
  sampleCodes: string[];
}

function computeRemainingHh(
  wo: WorkOrder,
  archetypeByCode: Map<string, ActivityArchetype>,
  fieldStateMap: FieldStateMap
): number {
  const state = fieldStateMap[wo.otCode];
  const status = getOrderStatus(state);
  if (status === 'Completada') return 0;

  const arch = archetypeByCode.get(wo.archetypeCode);
  let completionRatio = 0;

  if (arch) {
    const prog = getOrderProgress(arch, state);
    if (prog.total > 0) {
      completionRatio = (prog.checked / prog.total) * 0.85 + (prog.signatures / 4) * 0.15;
    } else {
      completionRatio = prog.signatures / 4;
    }
  } else if (typeof state?.executedHh === 'number' && state.executedHh > 0 && wo.hh > 0) {
    completionRatio = Math.min(0.95, state.executedHh / wo.hh);
  }

  const bounded = Math.max(0, Math.min(1, completionRatio));
  return Math.max(0, Math.round(wo.hh * (1 - bounded) * 10) / 10);
}

function WorkloadTrendTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: { payload?: WorkloadTrendPoint }[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div className="max-w-[260px] rounded-lg border border-slate-200 bg-white p-2.5 text-xs shadow-md">
      <div className="font-bold text-slate-900">
        {point.label} · {point.windowRange}
      </div>
      <div className="mt-1.5 space-y-1 tabular-nums">
        <div className="flex items-center justify-between gap-3">
          <span className="text-slate-600">Órdenes por vencer:</span>
          <span className="font-mono font-bold text-slate-900">{point.orderCount} OT</span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-slate-600">Carga pendiente:</span>
          <span className="font-mono font-bold text-red-700">
            {point.pendingHh.toLocaleString('es-VE')} HH
          </span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-slate-600">HH programadas:</span>
          <span className="font-mono font-semibold text-slate-700">
            {point.plannedHh.toLocaleString('es-VE')} HH
          </span>
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-1">
          <span className="text-slate-600">Acumulado ventana:</span>
          <span className="font-mono font-bold text-amber-700">
            {point.cumulativeHh.toLocaleString('es-VE')} HH
          </span>
        </div>
      </div>
      {point.sampleCodes.length > 0 && (
        <div className="mt-1.5 border-t border-slate-100 pt-1 font-mono text-[10px] text-slate-500">
          OT: {point.sampleCodes.join(', ')}
          {point.orderCount > point.sampleCodes.length ? ` (+${point.orderCount - point.sampleCodes.length})` : ''}
        </div>
      )}
    </div>
  );
}

export function ExpiringOrdersAlertsPanel({
  expiring48hAlerts,
  allWorkOrders,
  archetypeByCode,
  fieldStateMap,
  refNowMs,
  isProgramStarted,
  showAllExpiring48h,
  onToggleShowAll,
  onSelectWorkOrder,
}: ExpiringOrdersAlertsPanelProps) {
  const hasCritical48h = expiring48hAlerts.length > 0;
  const [selectedHorizon, setSelectedHorizon] = useState<HorizonMode | null>(null);

  const upcoming7dAlerts = useMemo<ExpiringOrderAlertItem[]>(() => {
    if (!isProgramStarted) return [];
    const refNow = new Date(refNowMs);
    const items: ExpiringOrderAlertItem[] = [];
    allWorkOrders.forEach((wo) => {
      const st = fieldStateMap[wo.otCode];
      const alert = evaluateOrderExpiry48h(wo, st, refNow, true);
      if (!alert.isOverdue && alert.hoursRemaining > 0 && alert.hoursRemaining <= 168) {
        const roundedDays = Math.ceil(alert.hoursRemaining / 24);
        const enrichedAlert: OrderExpiryAlert = alert.isExpiringUnder48h
          ? alert
          : {
              ...alert,
              urgencyLabel: `Vence en ${roundedDays}d`,
            };
        items.push({
          wo,
          alert: enrichedAlert,
          status: getOrderStatus(st),
        });
      }
    });
    return items.sort((a, b) => a.alert.hoursRemaining - b.alert.hoursRemaining);
  }, [allWorkOrders, fieldStateMap, refNowMs, isProgramStarted]);

  const activeHorizon: HorizonMode =
    selectedHorizon ?? (hasCritical48h ? '48h' : '7d');

  const chartSeries = useMemo<WorkloadTrendPoint[]>(() => {
    if (activeHorizon === '48h') {
      const buckets: {
        key: string;
        label: string;
        windowRange: string;
        minHours: number;
        maxHours: number;
      }[] = [
        { key: '0-12', label: '0–12h', windowRange: 'Próximas 12 horas', minHours: 0, maxHours: 12 },
        { key: '12-24', label: '12–24h', windowRange: 'De 12 a 24 horas', minHours: 12, maxHours: 24 },
        { key: '24-36', label: '24–36h', windowRange: 'De 24 a 36 horas', minHours: 24, maxHours: 36 },
        { key: '36-48', label: '36–48h', windowRange: 'De 36 a 48 horas', minHours: 36, maxHours: 48 },
      ];

      let runningCum = 0;
      return buckets.map((b) => {
        const matched = expiring48hAlerts.filter(
          ({ alert }) =>
            alert.hoursRemaining > b.minHours && alert.hoursRemaining <= b.maxHours
        );
        const pendingHh =
          Math.round(
            matched.reduce(
              (acc, item) =>
                acc + computeRemainingHh(item.wo, archetypeByCode, fieldStateMap),
              0
            ) * 10
          ) / 10;
        const plannedHh =
          Math.round(matched.reduce((acc, item) => acc + item.wo.hh, 0) * 10) / 10;
        runningCum = Math.round((runningCum + pendingHh) * 10) / 10;
        return {
          key: b.key,
          label: b.label,
          windowRange: b.windowRange,
          pendingHh,
          plannedHh,
          cumulativeHh: runningCum,
          orderCount: matched.length,
          sampleCodes: matched.slice(0, 3).map((m) => m.wo.otCode),
        };
      });
    }

    const baseDate = new Date(refNowMs);
    const dayBuckets = Array.from({ length: 7 }, (_, dayOffset) => {
      const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + dayOffset);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const ymd = `${y}-${m}-${day}`;
      return {
        key: ymd,
        label: dayOffset === 0 ? `Hoy (${day}/${m})` : `+${dayOffset}d (${day}/${m})`,
        windowRange: ymd,
        minHours: dayOffset * 24,
        maxHours: (dayOffset + 1) * 24,
      };
    });

    let runningCum = 0;
    return dayBuckets.map((b) => {
      const matched = upcoming7dAlerts.filter(
        ({ wo, alert }) =>
          wo.endDate === b.key ||
          (alert.hoursRemaining > b.minHours && alert.hoursRemaining <= b.maxHours)
      );
      const uniqueByOt = new Map<string, ExpiringOrderAlertItem>();
      matched.forEach((item) => uniqueByOt.set(item.wo.otCode, item));
      const items = Array.from(uniqueByOt.values());

      const pendingHh =
        Math.round(
          items.reduce(
            (acc, item) =>
              acc + computeRemainingHh(item.wo, archetypeByCode, fieldStateMap),
            0
          ) * 10
        ) / 10;
      const plannedHh =
        Math.round(items.reduce((acc, item) => acc + item.wo.hh, 0) * 10) / 10;
      runningCum = Math.round((runningCum + pendingHh) * 10) / 10;
      return {
        key: b.key,
        label: b.label,
        windowRange: b.windowRange,
        pendingHh,
        plannedHh,
        cumulativeHh: runningCum,
        orderCount: items.length,
        sampleCodes: items.slice(0, 3).map((m) => m.wo.otCode),
      };
    });
  }, [
    activeHorizon,
    expiring48hAlerts,
    upcoming7dAlerts,
    archetypeByCode,
    fieldStateMap,
    refNowMs,
  ]);

  const activeItems = hasCritical48h ? expiring48hAlerts : upcoming7dAlerts;
  if (!isProgramStarted || activeItems.length === 0) {
    return null;
  }

  const trendSummary = chartSeries.reduce(
    (acc, p) => ({
      totalPendingHh: Math.round((acc.totalPendingHh + p.pendingHh) * 10) / 10,
      peakHh: Math.max(acc.peakHh, p.pendingHh),
      totalOrders: acc.totalOrders + p.orderCount,
    }),
    { totalPendingHh: 0, peakHh: 0, totalOrders: 0 }
  );

  const visibleCards = showAllExpiring48h ? activeItems : activeItems.slice(0, 6);

  return (
    <section
      aria-label={
        hasCritical48h
          ? 'Alertas visuales de vencimiento menor a 48 horas'
          : 'Alertas preventivas de vencimiento próximo'
      }
      className={`min-w-0 overflow-hidden rounded-xl border-2 shadow-sm ${
        hasCritical48h
          ? 'border-red-600 bg-red-50'
          : 'border-amber-500 bg-amber-50/70'
      }`}
    >
      {/* Header Banner */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-white sm:px-5 ${
          hasCritical48h ? 'bg-red-700' : 'bg-amber-700'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <AlertTriangle
            className={`h-4 w-4 shrink-0 ${
              hasCritical48h ? 'text-red-100' : 'text-amber-100'
            }`}
          />
          <h2 className="text-xs font-bold uppercase tracking-wide sm:text-sm">
            {hasCritical48h ? (
              <>
                Alerta Crítica de Cronograma: {expiring48hAlerts.length}{' '}
                {expiring48hAlerts.length === 1
                  ? 'Orden de Trabajo vence'
                  : 'Órdenes de Trabajo vencen'}{' '}
                en menos de 48 horas
              </>
            ) : (
              <>
                Alerta Preventiva de Cronograma: {upcoming7dAlerts.length}{' '}
                {upcoming7dAlerts.length === 1
                  ? 'Orden de Trabajo vence'
                  : 'Órdenes de Trabajo vencen'}{' '}
                en los próximos 7 días
              </>
            )}
          </h2>
        </div>

        {activeItems.length > 6 && (
          <button
            type="button"
            onClick={onToggleShowAll}
            className={`rounded border px-2.5 py-1 text-[11px] font-semibold text-white transition-colors ${
              hasCritical48h
                ? 'border-red-300 bg-red-800/80 hover:bg-red-900'
                : 'border-amber-300 bg-amber-800/80 hover:bg-amber-900'
            }`}
          >
            {showAllExpiring48h
              ? 'Ver menos'
              : `Ver todas (${activeItems.length})`}
          </button>
        )}
      </div>

      {/* Recharts Workload Trend Strip */}
      <div
        className={`border-b bg-white px-3.5 py-3 sm:px-4 ${
          hasCritical48h ? 'border-red-200' : 'border-amber-200'
        }`}
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-bold text-slate-900">
              <TrendingUp
                className={`h-3.5 w-3.5 shrink-0 ${
                  hasCritical48h ? 'text-red-600' : 'text-amber-600'
                }`}
              />
              <span>Tendencia de Carga de Trabajo por Vencimiento (HH)</span>
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-600 tabular-nums">
              <span>
                OT en ventana:{' '}
                <strong className="font-mono text-slate-900">
                  {trendSummary.totalOrders}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Carga pendiente:{' '}
                <strong className="font-mono text-red-700">
                  {trendSummary.totalPendingHh.toLocaleString('es-VE')} HH
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Pico tramo:{' '}
                <strong className="font-mono text-amber-700">
                  {trendSummary.peakHh.toLocaleString('es-VE')} HH
                </strong>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Inline Chart Legend */}
            <div className="hidden items-center gap-3 text-[11px] text-slate-600 md:flex">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-0.5 w-4 bg-red-600" />
                Pendiente (HH)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-0.5 w-4 border-t-2 border-dashed border-amber-600" />
                Acumulado (HH)
              </span>
            </div>

            {/* Horizon Segmented Control */}
            <div
              role="group"
              aria-label="Horizonte de tendencia de carga"
              className="inline-flex shrink-0 overflow-hidden rounded-md border border-slate-300 bg-slate-50 text-[11px] font-semibold"
            >
              <button
                type="button"
                onClick={() => setSelectedHorizon('48h')}
                disabled={!hasCritical48h}
                className={`inline-flex items-center gap-1 px-2.5 py-1 transition-colors ${
                  activeHorizon === '48h'
                    ? 'bg-red-700 text-white'
                    : hasCritical48h
                      ? 'text-slate-700 hover:bg-slate-100'
                      : 'cursor-not-allowed text-slate-400'
                }`}
              >
                <Clock className="h-3 w-3" />
                Tramos 48h
              </button>
              <button
                type="button"
                onClick={() => setSelectedHorizon('7d')}
                className={`border-l border-slate-300 px-2.5 py-1 transition-colors ${
                  activeHorizon === '7d'
                    ? hasCritical48h
                      ? 'bg-red-700 text-white'
                      : 'bg-amber-700 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                Próx. 7 días
              </button>
            </div>
          </div>
        </div>

        <div className="mt-2.5 h-[170px] w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={chartSeries}
              margin={{ top: 8, right: 12, left: 0, bottom: 2 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke={hasCritical48h ? '#fecaca' : '#fde68a'}
                vertical={false}
              />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: '#475569' }}
                axisLine={{ stroke: '#cbd5e1' }}
                tickLine={false}
              />
              <YAxis
                width={42}
                tick={{ fontSize: 11, fill: '#475569' }}
                axisLine={false}
                tickLine={false}
                allowDecimals={false}
              />
              <Tooltip content={<WorkloadTrendTooltip />} />
              <Line
                type="monotone"
                dataKey="pendingHh"
                name="Carga pendiente (HH)"
                stroke="#dc2626"
                strokeWidth={2.2}
                dot={{ r: 3.5, fill: '#dc2626', stroke: '#ffffff', strokeWidth: 1.5 }}
                activeDot={{ r: 5 }}
              />
              <Line
                type="monotone"
                dataKey="cumulativeHh"
                name="Acumulado ventana (HH)"
                stroke="#d97706"
                strokeWidth={1.8}
                strokeDasharray="4 3"
                dot={{ r: 2.5, fill: '#d97706' }}
                activeDot={{ r: 4 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Expiring Work Orders Grid */}
      <div className="grid grid-cols-1 gap-2.5 p-3.5 sm:grid-cols-2 sm:p-4 lg:grid-cols-3">
        {visibleCards.map(({ wo, alert, status }) => (
          <button
            key={wo.otCode}
            type="button"
            onClick={() => onSelectWorkOrder(wo)}
            className={`flex min-w-0 flex-col justify-between gap-1.5 rounded-lg border p-3 text-left transition-colors ${
              hasCritical48h
                ? 'border-red-400 bg-red-100/80 hover:border-red-700 hover:bg-red-200/70'
                : 'border-amber-400 bg-amber-100/70 hover:border-amber-700 hover:bg-amber-200/60'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <span
                  className={`truncate font-mono text-xs font-bold ${
                    hasCritical48h ? 'text-red-900' : 'text-amber-950'
                  }`}
                >
                  {wo.otCode}
                </span>
                <span
                  className={`font-mono text-[11px] font-semibold ${
                    hasCritical48h ? 'text-red-800' : 'text-amber-800'
                  }`}
                >
                  · {wo.tank}
                </span>
              </div>
              <span
                className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold text-white tabular-nums ${
                  alert.isExpiringUnder48h ? 'bg-red-700' : 'bg-amber-700'
                }`}
              >
                {alert.urgencyLabel}
              </span>
            </div>

            <div
              className={`truncate text-xs font-semibold ${
                hasCritical48h ? 'text-red-950' : 'text-slate-900'
              }`}
            >
              {wo.name}
            </div>

            <div
              className={`flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums ${
                hasCritical48h ? 'text-red-900' : 'text-amber-950'
              }`}
            >
              <span className="font-mono">
                Vence: <strong>{wo.endDate}</strong> ({wo.hh} HH)
              </span>
              <span
                className={`font-semibold underline ${
                  hasCritical48h ? 'decoration-red-400' : 'decoration-amber-500'
                }`}
              >
                {status} · Abrir →
              </span>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}
