import { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  SlidersHorizontal,
} from 'lucide-react';
import {
  INSTITUTIONAL_META,
  TankId,
  WorkOrder,
  diffDaysYmd,
} from '../../data/activitiesData';
import { FieldStateMap, getOrderStatus } from '../../types/fieldState';
import { CRITICAL_CONSUMABLES } from '../../utils/consumablesInventory';
import { NormativeProcurementItem } from '../../utils/procurementNormativeEngine';

export interface ScatterProcurementPoint {
  itemId: string;
  code: string;
  title: string;
  supplierName: string;
  tankTag: string;
  nearestOtCode: string;
  nearestOtName: string;
  otDueDateYmd: string;
  xDaysToOtDue: number; // X axis: projected days until OT expiration
  yLeadTimeDays: number; // Y axis: estimated supplier lead time (days)
  gapDays: number; // Y - X (> 0 means delivery arrives AFTER OT expiration)
  estimatedCostUsd: number;
  stage: string;
  isDefaultLeadTime: boolean;
  classification: 'brecha' | 'ajustado' | 'en_plazo';
}

interface ProcurementLeadTimeScatterPanelProps {
  items: NormativeProcurementItem[];
  workOrders: WorkOrder[];
  fieldStateMap: FieldStateMap;
  todayYmd: string;
  onSelectProcurementItem: (itemId: string) => void;
}

export function resolveItemEstimatedLeadTimeDays(item: NormativeProcurementItem): {
  days: number;
  isDefault: boolean;
} {
  if (
    typeof item.estimatedLeadTimeDays === 'number' &&
    Number.isFinite(item.estimatedLeadTimeDays) &&
    item.estimatedLeadTimeDays >= 0
  ) {
    return { days: Math.round(item.estimatedLeadTimeDays), isDefault: false };
  }

  if (item.stage === 'liberada_obra') {
    return { days: 0, isDefault: true };
  }

  const linkedDef = item.linkedConsumableId
    ? CRITICAL_CONSUMABLES.find((c) => c.id === item.linkedConsumableId)
    : undefined;
  const baseConsumableLead = linkedDef?.leadTimeDays;
  const isLongLead =
    item.notes.toLowerCase().includes('long-lead') ||
    item.packageId === 'sellos_recubrimiento' ||
    item.packageId === 'aceros_mtr';

  switch (item.stage) {
    case 'almacen_preservacion':
      return { days: 2, isDefault: true };
    case 'qa_trazabilidad':
      return { days: 4, isDefault: true };
    case 'oc_emitida':
      return { days: baseConsumableLead ?? (isLongLead ? 14 : 8), isDefault: true };
    case 'cotizacion':
      return {
        days: (baseConsumableLead ?? (isLongLead ? 18 : 10)) + 5,
        isDefault: true,
      };
    case 'solped':
    default:
      return {
        days: (baseConsumableLead ?? (isLongLead ? 22 : 12)) + 7,
        isDefault: true,
      };
  }
}

function matchLinkedWorkOrders(
  item: NormativeProcurementItem,
  workOrders: WorkOrder[]
): WorkOrder[] {
  const explicitCodes = new Set(
    (item.linkedOts.match(/OT-\d{4}-P\d{2}/gi) ?? []).map((s) => s.toUpperCase())
  );

  const directMatches =
    explicitCodes.size > 0
      ? workOrders.filter((wo) => explicitCodes.has(wo.otCode.toUpperCase()))
      : [];

  if (directMatches.length > 0) return directMatches;

  return workOrders.filter((wo) => {
    const tankMatch = item.tankTag === 'Todos' || wo.tank === item.tankTag;
    return tankMatch && wo.phaseId === item.phaseId;
  });
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: ScatterProcurementPoint }>;
}

function ScatterGapTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;

  const badgeClass =
    pt.classification === 'brecha'
      ? 'bg-rose-50 text-rose-800 border-rose-200'
      : pt.classification === 'ajustado'
        ? 'bg-amber-50 text-amber-800 border-amber-200'
        : 'bg-emerald-50 text-emerald-800 border-emerald-200';

  const statusText =
    pt.classification === 'brecha'
      ? `BRECHA CRÍTICA: +${pt.gapDays} días de retraso vs OT`
      : pt.classification === 'ajustado'
        ? `MARGEN AJUSTADO: ${Math.abs(pt.gapDays)} d de holgura`
        : pt.stage === 'liberada_obra'
          ? 'LIBERADA EN OBRA (0 d entrega)'
          : `EN PLAZO: ${Math.abs(pt.gapDays)} días de holgura`;

  return (
    <div className="max-w-[300px] rounded-lg border border-slate-300 bg-white p-3 text-xs shadow-lg">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono font-bold text-sky-700">{pt.code}</span>
        <span className="font-mono text-[11px] font-semibold text-slate-500">
          {pt.tankTag}
        </span>
      </div>
      <div className="mt-1 font-bold leading-snug text-slate-900">{pt.title}</div>
      <div className={`mt-2 rounded border px-2 py-1 text-[11px] font-bold ${badgeClass}`}>
        {statusText}
      </div>

      <div className="mt-2 space-y-1 text-[11px] text-slate-700">
        <div className="flex justify-between gap-2">
          <span className="text-slate-500">Proveedor:</span>
          <span className="truncate font-semibold text-slate-900">{pt.supplierName}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-slate-500">OT Ref.:</span>
          <span className="font-mono font-semibold text-slate-900">{pt.nearestOtCode}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-slate-500">Venc. Proyectado OT:</span>
          <span className="font-mono font-semibold text-slate-900">
            {pt.otDueDateYmd} ({pt.xDaysToOtDue >= 0 ? `+${pt.xDaysToOtDue}` : pt.xDaysToOtDue} d)
          </span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-slate-500">Entrega Proveedor:</span>
          <span className="font-mono font-bold text-sky-700">
            {pt.yLeadTimeDays} días{pt.isDefaultLeadTime ? ' (est.)' : ' (editado)'}
          </span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-slate-500">Presupuesto:</span>
          <span className="font-mono font-semibold text-slate-900">
            ${pt.estimatedCostUsd.toLocaleString('en-US')}
          </span>
        </div>
      </div>
      <div className="mt-2 border-t border-slate-100 pt-1 text-[10px] font-medium text-slate-500">
        Clic en el punto para editar plazo o proveedor
      </div>
    </div>
  );
}

export function ProcurementLeadTimeScatterPanel({
  items,
  workOrders,
  fieldStateMap,
  todayYmd,
  onSelectProcurementItem,
}: ProcurementLeadTimeScatterPanelProps) {
  const [tankFilter, setTankFilter] = useState<'all' | TankId>('all');

  const points = useMemo<ScatterProcurementPoint[]>(() => {
    return items
      .filter((item) => {
        if (tankFilter === 'all') return true;
        return item.tankTag === tankFilter || item.tankTag === 'Todos';
      })
      .map((item) => {
        const matchedAll = matchLinkedWorkOrders(item, workOrders).filter((wo) =>
          tankFilter === 'all' ? true : wo.tank === tankFilter
        );
        const openOts = matchedAll.filter(
          (wo) => getOrderStatus(fieldStateMap[wo.otCode]) !== 'Completada'
        );
        const candidates = (openOts.length > 0 ? openOts : matchedAll).sort((a, b) =>
          a.endDate.localeCompare(b.endDate)
        );
        const nearestOt = candidates[0];
        const otDueDateYmd = nearestOt?.endDate || item.targetDateYmd || todayYmd;
        const xDaysToOtDue = diffDaysYmd(todayYmd, otDueDateYmd);
        const leadMeta = resolveItemEstimatedLeadTimeDays(item);
        const yLeadTimeDays = leadMeta.days;
        const gapDays = yLeadTimeDays - xDaysToOtDue;

        let classification: ScatterProcurementPoint['classification'] = 'en_plazo';
        if (item.stage !== 'liberada_obra') {
          if (gapDays > 0) {
            classification = 'brecha';
          } else if (gapDays >= -5) {
            classification = 'ajustado';
          }
        }

        return {
          itemId: item.id,
          code: item.code,
          title: item.title,
          supplierName: item.supplierName || 'Por adjudicar',
          tankTag: item.tankTag,
          nearestOtCode: nearestOt?.otCode || item.linkedOts || 'Sin OT',
          nearestOtName: nearestOt?.name || item.title,
          otDueDateYmd,
          xDaysToOtDue,
          yLeadTimeDays,
          gapDays,
          estimatedCostUsd: Math.max(100, Number(item.estimatedCostUsd) || 100),
          stage: item.stage,
          isDefaultLeadTime: leadMeta.isDefault,
          classification,
        };
      });
  }, [items, workOrders, fieldStateMap, todayYmd, tankFilter]);

  const gapPoints = useMemo(
    () =>
      points
        .filter((p) => p.classification === 'brecha')
        .sort((a, b) => b.gapDays - a.gapDays),
    [points]
  );
  const tightPoints = useMemo(
    () => points.filter((p) => p.classification === 'ajustado'),
    [points]
  );
  const safePoints = useMemo(
    () => points.filter((p) => p.classification === 'en_plazo'),
    [points]
  );

  const bounds = useMemo(() => {
    if (points.length === 0) {
      return { minX: -10, maxX: 60, maxY: 40, diagMin: 0, diagMax: 40 };
    }
    const xs = points.map((p) => p.xDaysToOtDue);
    const ys = points.map((p) => p.yLeadTimeDays);
    const minX = Math.min(-5, ...xs) - 5;
    const maxX = Math.max(35, ...xs) + 6;
    const maxY = Math.max(25, ...ys) + 5;
    const diagMax = Math.min(maxX, maxY);
    return {
      minX,
      maxX,
      maxY,
      diagMin: Math.max(0, minX),
      diagMax: Math.max(10, diagMax),
    };
  }, [points]);

  const handlePointClick = (entry: unknown) => {
    const rec = entry as { payload?: ScatterProcurementPoint } & Partial<ScatterProcurementPoint>;
    const pt = rec?.payload ?? rec;
    if (pt?.itemId) {
      onSelectProcurementItem(pt.itemId);
    }
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-sky-700" />
            <h4 className="text-sm font-bold text-slate-900">
              Dispersión de Brechas: Vencimiento Proyectado de OT vs. Tiempo de Entrega de Proveedores
            </h4>
          </div>
          <p className="mt-0.5 text-xs text-slate-600">
            Puntos por encima de la línea diagonal (Entrega &gt; Días hasta vencimiento OT) revelan riesgo de desabastecimiento antes del cierre programado de la OT.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1 text-xs">
            <SlidersHorizontal className="ml-1.5 h-3.5 w-3.5 text-slate-500" />
            {(['all', ...INSTITUTIONAL_META.tanques] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTankFilter(t)}
                className={`sgm-tank-filter-btn rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                  tankFilter === t
                    ? 'bg-sky-700 text-white shadow-sm'
                    : 'text-slate-700 hover:bg-slate-200/70'
                }`}
              >
                {t === 'all' ? 'Todos los Tanques' : t}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Summary Counts */}
      <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <div className="flex items-center justify-between rounded-lg border border-rose-200 bg-rose-50/70 px-3 py-2 text-xs">
          <span className="flex items-center gap-1.5 font-semibold text-rose-900">
            <AlertTriangle className="h-4 w-4 text-rose-600" />
            Brecha Crítica (Entrega &gt; Venc. OT)
          </span>
          <strong className="font-mono text-sm text-rose-800">{gapPoints.length}</strong>
        </div>

        <div className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs">
          <span className="flex items-center gap-1.5 font-semibold text-amber-900">
            <Clock className="h-4 w-4 text-amber-600" />
            Margen Ajustado (&lt;= 5 d holgura)
          </span>
          <strong className="font-mono text-sm text-amber-800">{tightPoints.length}</strong>
        </div>

        <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs">
          <span className="flex items-center gap-1.5 font-semibold text-emerald-900">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            En Plazo / Liberadas en Obra
          </span>
          <strong className="font-mono text-sm text-emerald-800">{safePoints.length}</strong>
        </div>
      </div>

      {points.length === 0 ? (
        <div className="mt-4 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-xs text-slate-500">
          No hay registros de procura cargados para graficar. Agregue un insumo o cargue la guía base.
        </div>
      ) : (
        <div className="mt-4">
          <div className="h-[320px] w-full sm:h-[360px]">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 18, right: 20, bottom: 26, left: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis
                  type="number"
                  dataKey="xDaysToOtDue"
                  name="Días hasta vencimiento OT"
                  domain={[bounds.minX, bounds.maxX]}
                  tickFormatter={(v) => `${Number(v) >= 0 ? `+${v}` : v} d`}
                  tick={{ fontSize: 11, fill: '#475569' }}
                  label={{
                    value: 'Días hasta Vencimiento Proyectado de OT (respecto a hoy)',
                    position: 'insideBottom',
                    offset: -14,
                    fontSize: 11,
                    fill: '#334155',
                    fontWeight: 600,
                  }}
                />
                <YAxis
                  type="number"
                  dataKey="yLeadTimeDays"
                  name="Tiempo entrega proveedor"
                  domain={[0, bounds.maxY]}
                  tickFormatter={(v) => `${v} d`}
                  tick={{ fontSize: 11, fill: '#475569' }}
                  label={{
                    value: 'Tiempo Entrega Proveedor (días)',
                    angle: -90,
                    position: 'insideLeft',
                    offset: 4,
                    style: { textAnchor: 'middle', fontSize: 11, fill: '#334155', fontWeight: 600 },
                  }}
                />
                <ZAxis
                  type="number"
                  dataKey="estimatedCostUsd"
                  range={[70, 260]}
                  name="Presupuesto USD"
                />

                <ReferenceLine
                  x={0}
                  stroke="#64748B"
                  strokeDasharray="4 4"
                  label={{
                    value: 'Hoy',
                    position: 'top',
                    fill: '#475569',
                    fontSize: 10,
                    fontWeight: 700,
                  }}
                />

                <ReferenceLine
                  segment={[
                    { x: bounds.diagMin, y: bounds.diagMin },
                    { x: bounds.diagMax, y: bounds.diagMax },
                  ]}
                  stroke="#DC2626"
                  strokeWidth={1.5}
                  strokeDasharray="6 4"
                  label={{
                    value: 'Límite Brecha (Entrega = Venc. OT)',
                    position: 'insideTopLeft',
                    fill: '#B91C1C',
                    fontSize: 10,
                    fontWeight: 700,
                  }}
                />

                <Tooltip
                  cursor={{ strokeDasharray: '3 3', stroke: '#94A3B8' }}
                  content={<ScatterGapTooltip />}
                />
                <Legend
                  verticalAlign="top"
                  height={32}
                  wrapperStyle={{ fontSize: '11px', fontWeight: 600 }}
                />

                <Scatter
                  name="Brecha Crítica (Entrega > Venc. OT)"
                  data={gapPoints}
                  fill="#DC2626"
                  fillOpacity={0.85}
                  stroke="#991B1B"
                  strokeWidth={1.5}
                  onClick={handlePointClick}
                  className="cursor-pointer"
                />
                <Scatter
                  name="Margen Ajustado (<= 5 d)"
                  data={tightPoints}
                  fill="#D97706"
                  fillOpacity={0.85}
                  stroke="#92400E"
                  strokeWidth={1.5}
                  onClick={handlePointClick}
                  className="cursor-pointer"
                />
                <Scatter
                  name="En Plazo / Liberada"
                  data={safePoints}
                  fill="#059669"
                  fillOpacity={0.82}
                  stroke="#065F46"
                  strokeWidth={1.5}
                  onClick={handlePointClick}
                  className="cursor-pointer"
                />
              </ScatterChart>
            </ResponsiveContainer>
          </div>

          {gapPoints.length > 0 && (
            <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50/60 p-3">
              <div className="text-xs font-bold text-rose-950">
                Brechas de Abastecimiento Prioritarias ({gapPoints.length} ítems superan el vencimiento proyectado de su OT):
              </div>
              <div className="mt-2 grid grid-cols-1 gap-2 md:grid-cols-2 lg:grid-cols-3">
                {gapPoints.slice(0, 6).map((gp) => (
                  <button
                    key={gp.itemId}
                    type="button"
                    onClick={() => onSelectProcurementItem(gp.itemId)}
                    className="flex items-center justify-between gap-2 rounded-md border border-rose-200 bg-white px-2.5 py-2 text-left text-xs transition-colors hover:border-rose-400"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-slate-900">
                        <span className="font-mono text-rose-700">{gp.code}</span> · {gp.title}
                      </div>
                      <div className="truncate font-mono text-[10px] text-slate-500">
                        {gp.nearestOtCode} (vence {gp.otDueDateYmd}) · Entrega {gp.yLeadTimeDays} d · {gp.supplierName}
                      </div>
                    </div>
                    <span className="shrink-0 rounded bg-rose-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-rose-800">
                      +{gp.gapDays}d
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
