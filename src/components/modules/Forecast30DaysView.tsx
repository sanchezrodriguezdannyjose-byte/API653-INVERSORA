import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarRange,
  CheckCircle2,
  Download,
  Package,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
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
} from '../../data/activitiesData';
import { FieldStateMap } from '../../types/fieldState';
import { PersonnelMember } from '../../types/personnel';
import {
  DailyConsumptionLogEntry,
  EvaluatedConsumableStatus,
} from '../../utils/consumablesInventory';
import {
  ForecastDayRow,
  build30DayResourceForecast,
} from '../../utils/resourceForecast';

interface Forecast30DaysViewProps {
  workOrders: WorkOrder[];
  archetypes: ActivityArchetype[];
  fieldStateMap: FieldStateMap;
  personnelRoster: PersonnelMember[];
  consumablesEvalItems: EvaluatedConsumableStatus[];
  bitacoraLogs: DailyConsumptionLogEntry[];
  programStartDate: string;
  todayYmd: string;
  onOpenProcurement?: () => void;
  onOpenPersonnel?: () => void;
}

function ForecastTimelineTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: { payload?: ForecastDayRow }[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs shadow-lg">
      <div className="font-bold text-slate-900">
        Día +{row.dayIndex} · {row.dateYmd}
      </div>
      <div className="mt-1.5 space-y-1 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600">OT activas proyectadas:</span>
          <span className="font-mono font-bold text-slate-900">{row.activeOtCount} OT</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600">HH Plan Base:</span>
          <span className="font-mono font-bold text-sky-700">{row.plannedHh} HH</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600">HH Proyectadas (Hist.):</span>
          <span className="font-mono font-bold text-indigo-700">{row.projectedHh} HH</span>
        </div>
        <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-1">
          <span className="text-slate-600">Personal requerido est.:</span>
          <span className="font-mono font-bold text-emerald-700">
            {row.projectedHeadcount} pers.
          </span>
        </div>
      </div>
    </div>
  );
}

export function Forecast30DaysView({
  workOrders,
  archetypes,
  fieldStateMap,
  personnelRoster,
  consumablesEvalItems,
  bitacoraLogs,
  programStartDate,
  todayYmd,
  onOpenProcurement,
  onOpenPersonnel,
}: Forecast30DaysViewProps) {
  const defaultBaseDate = todayYmd >= programStartDate ? todayYmd : programStartDate;
  const [baseDateYmd, setBaseDateYmd] = useState<string>(defaultBaseDate);
  const [tankFilter, setTankFilter] = useState<'Todos' | TankId>('Todos');
  const [applyHistoricalFactor, setApplyHistoricalFactor] = useState<boolean>(true);

  const forecast = useMemo(
    () =>
      build30DayResourceForecast({
        workOrders,
        archetypes,
        fieldStateMap,
        personnelRoster,
        consumablesEvalItems,
        bitacoraLogs,
        baseDateYmd,
        tankFilter,
        applyHistoricalFactor,
      }),
    [
      workOrders,
      archetypes,
      fieldStateMap,
      personnelRoster,
      consumablesEvalItems,
      bitacoraLogs,
      baseDateYmd,
      tankFilter,
      applyHistoricalFactor,
    ]
  );

  const consumablesChartData = useMemo(
    () =>
      forecast.byConsumable.map((c) => ({
        code: c.def.code.replace('MAT-', ''),
        name: c.def.name,
        stockActual: c.currentStock,
        demanda30d: c.projected30dDemand,
        puntoPedido: c.reorderPoint,
        unit: c.def.unit,
      })),
    [forecast.byConsumable]
  );

  const handleExportForecastCsv = () => {
    const lines: string[] = [];
    lines.push(
      `PROYECCION 30 DIAS PERSONAL Y CONSUMIBLES,${forecast.baseDateYmd} a ${forecast.endDateYmd},Tanque,${forecast.tankFilter},Factor Historico,${forecast.historicalFactorApplied}x`
    );
    lines.push('');
    lines.push(
      'ESPECIALIDAD,OT ACTIVAS 30D,HH PLANIFICADAS,HH PROYECTADAS,PICO DIARIO PERSONAS,NOMINA DISPONIBLE,BRECHA,ESTADO,RECOMENDACION'
    );
    forecast.bySpecialty.forEach((s) => {
      lines.push(
        `"${s.especialidad}",${s.activeOtCount},${s.plannedHh30d},${s.projectedHh30d},${s.peakHeadcount},${s.availableRosterCount},${s.gapCount},${s.status},"${s.recommendation}"`
      );
    });
    lines.push('');
    lines.push(
      'CODIGO,CONSUMIBLE,CATEGORIA,UNIDAD,STOCK ACTUAL,PUNTO PEDIDO,CONSUMO DIARIO HIST,DEMANDA PROYECTADA 30D,SALDO DIA 30,COMPRA SUGERIDA,ESTADO'
    );
    forecast.byConsumable.forEach((c) => {
      lines.push(
        `${c.def.code},"${c.def.name}",${c.def.category},${c.def.unit},${c.currentStock},${c.reorderPoint},${c.historicalDailyRate},${c.projected30dDemand},${c.projectedEndStock},${c.suggestedPurchaseQty},${c.status}`
      );
    });

    const blob = new Blob([`\uFEFF${lines.join('\n')}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SGM-API653-Proyeccion-30D-${forecast.baseDateYmd}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-w-0 space-y-5">
      {/* Control Toolbar */}
      <section className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3.5 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 shrink-0 text-indigo-700" />
            <h3 className="text-sm font-bold text-slate-900">
              Proyección Anticipada a 30 Días — Personal y Consumibles Críticos
            </h3>
          </div>
          <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
            Horizonte: <strong className="font-mono text-slate-900">{forecast.baseDateYmd}</strong> →{' '}
            <strong className="font-mono text-slate-900">{forecast.endDateYmd}</strong> · Basado en{' '}
            {forecast.activeOrdersIn30d} OT activas en ventana y tasa histórica de{' '}
            {forecast.sampledHistoricalOrders} OT cerradas/ejecutadas
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700">
            <span>Inicio:</span>
            <input
              type="date"
              value={baseDateYmd}
              onChange={(e) => {
                if (e.target.value) setBaseDateYmd(e.target.value);
              }}
              aria-label="Fecha base de proyección de 30 días"
              className="bg-transparent font-mono text-xs font-bold text-slate-900 focus:outline-none"
            />
          </label>

          <select
            value={tankFilter}
            onChange={(e) => setTankFilter(e.target.value as 'Todos' | TankId)}
            aria-label="Filtrar proyección de 30 días por tanque"
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
          >
            <option value="Todos">Todos los Tanques</option>
            {INSTITUTIONAL_META.tanques.map((t) => (
              <option key={t} value={t}>
                Tanque {t}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setApplyHistoricalFactor((p) => !p)}
            aria-pressed={applyHistoricalFactor}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors tabular-nums ${
              applyHistoricalFactor
                ? 'border-indigo-700 bg-indigo-50 text-indigo-950'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <span>
              Factor Hist. OT: {forecast.historicalFactorApplied.toFixed(2)}x
            </span>
          </button>

          <button
            type="button"
            onClick={handleExportForecastCsv}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-sky-800"
          >
            <Download className="h-3.5 w-3.5" />
            Exportar CSV
          </button>
        </div>
      </section>

      {/* 4-Card Forecast Summary Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="min-w-0 rounded-lg border border-slate-200 bg-white px-4 py-3.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Demanda HH Próximos 30 Días
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-indigo-700 tabular-nums">
            {forecast.totalProjectedHh30d.toLocaleString('es-VE')} HH
          </div>
          <div className="mt-0.5 text-xs text-slate-600 tabular-nums">
            Plan base: {forecast.totalPlannedHh30d.toLocaleString('es-VE')} HH · {forecast.activeOrdersIn30d} OT activas
          </div>
        </div>

        <div className="min-w-0 rounded-lg border border-slate-200 bg-white px-4 py-3.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Pico Máximo de Personal
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {forecast.peakDayHeadcount} pers./día
          </div>
          <div className="mt-0.5 text-xs text-slate-600 tabular-nums">
            Fecha pico: <span className="font-mono font-semibold">{forecast.peakDayDateYmd}</span> ·{' '}
            {forecast.specialtiesWithGapCount} esp. con déficit
          </div>
        </div>

        <div className="min-w-0 rounded-lg border border-slate-200 bg-white px-4 py-3.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Consumibles por Requisitar (30d)
          </div>
          <div
            className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
              forecast.consumablesNeedingOrderCount > 0 ? 'text-rose-700' : 'text-emerald-700'
            }`}
          >
            {forecast.consumablesNeedingOrderCount} / {forecast.byConsumable.length} ítems
          </div>
          <div className="mt-0.5 text-xs text-slate-600">
            Electrodos, discos y químicos según ritmo de bitácora
          </div>
        </div>

        <div className="min-w-0 rounded-lg border border-slate-200 bg-white px-4 py-3.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Factor Histórico Desempeño OT
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-sky-700 tabular-nums">
            {forecast.historicalFactorRaw.toFixed(2)}x
          </div>
          <div className="mt-0.5 text-xs text-slate-600 tabular-nums">
            Calibrado sobre {forecast.sampledHistoricalOrders} OT con registro de campo
          </div>
        </div>
      </div>

      {/* 30-Day Daily HH Workload Chart */}
      <section className="min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <CalendarRange className="h-4 w-4 shrink-0 text-sky-700" />
              <h3 className="text-sm font-bold text-slate-900">
                Curva Diaria Proyectada de Esfuerzo (HH/Día · Próximos 30 Días)
              </h3>
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              Comparación entre carga nominal de cronograma EDT/Rutinas y carga ajustada por histórico real de ejecución
            </p>
          </div>
        </div>

        <div className="px-3 py-4 sm:px-5">
          <div className="h-[290px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={forecast.dailyTimeline}
                margin={{ top: 10, right: 14, left: 0, bottom: 20 }}
                barGap={2}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="shortLabel"
                  interval={2}
                  tick={{ fill: '#334155', fontSize: 10, fontWeight: 600 }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#475569', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={44}
                />
                <Tooltip content={<ForecastTimelineTooltip />} cursor={{ fill: '#F1F5F9', opacity: 0.7 }} />
                <Legend verticalAlign="top" align="right" height={30} wrapperStyle={{ fontSize: '12px', fontWeight: 600 }} />
                <Bar
                  dataKey="plannedHh"
                  name="HH Planificadas"
                  fill="#0284C7"
                  radius={[3, 3, 0, 0]}
                  maxBarSize={14}
                />
                <Bar
                  dataKey="projectedHh"
                  name="HH Proyectadas (Hist.)"
                  fill="#4338CA"
                  radius={[3, 3, 0, 0]}
                  maxBarSize={14}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Personnel Staffing Forecast Table */}
      <section className="min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 shrink-0 text-sky-700" />
              <h3 className="text-sm font-bold text-slate-900">
                Necesidades Proyectadas de Personal por Especialidad (30 Días)
              </h3>
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              Cruce de demanda pico de cuadrillas vs. personal apto disponible en nómina actual ({personnelRoster.length} registrados)
            </p>
          </div>
          {onOpenPersonnel && (
            <button
              type="button"
              onClick={onOpenPersonnel}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-sky-600 hover:text-sky-700"
            >
              Gestionar Nómina
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                <th className="px-4 py-2.5">Especialidad</th>
                <th className="px-3 py-2.5 text-right">OT (30d)</th>
                <th className="px-3 py-2.5 text-right">HH Proy.</th>
                <th className="px-3 py-2.5 text-right">Pico Req.</th>
                <th className="px-3 py-2.5 text-right">Nómina Apta</th>
                <th className="px-3 py-2.5 text-right">Brecha</th>
                <th className="px-3 py-2.5">Estado</th>
                <th className="px-4 py-2.5">Planificación Anticipada</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {forecast.bySpecialty.map((row) => (
                <tr key={row.especialidad} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-semibold text-slate-900">
                    {row.especialidad}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-slate-700 tabular-nums">
                    {row.activeOtCount}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono font-bold text-indigo-700 tabular-nums">
                    {row.projectedHh30d.toLocaleString('es-VE')} HH
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono font-bold text-slate-900 tabular-nums">
                    {row.peakHeadcount} pers.
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-slate-700 tabular-nums">
                    {row.availableRosterCount} pers.
                  </td>
                  <td
                    className={`whitespace-nowrap px-3 py-2.5 text-right font-mono font-bold tabular-nums ${
                      row.gapCount > 0 ? 'text-rose-700' : 'text-emerald-700'
                    }`}
                  >
                    {row.gapCount > 0 ? `-${row.gapCount}` : '0'}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5">
                    <span
                      className={`inline-flex items-center gap-1 font-semibold ${
                        row.status === 'Déficit'
                          ? 'text-rose-700'
                          : row.status === 'Ajustado'
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                      }`}
                    >
                      {row.status === 'Déficit' ? (
                        <AlertTriangle className="h-3.5 w-3.5" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      )}
                      {row.status}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-slate-700">{row.recommendation}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Consumables 30-Day Forecast Chart + Table */}
      <section className="min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Package className="h-4 w-4 shrink-0 text-amber-700" />
              <h3 className="text-sm font-bold text-slate-900">
                Proyección de Consumibles Críticos a 30 Días (Electrodos, Discos y Químicos)
              </h3>
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              Demanda calculada combinando tasa real de bitácora diaria con carga de OT activas por fase en los próximos 30 días
            </p>
          </div>
          {onOpenProcurement && (
            <button
              type="button"
              onClick={onOpenProcurement}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800"
            >
              Ir a Órdenes de Compra
            </button>
          )}
        </div>

        <div className="border-b border-slate-200 px-3 py-4 sm:px-5">
          <div className="h-[240px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={consumablesChartData}
                margin={{ top: 8, right: 16, left: 0, bottom: 12 }}
                barGap={4}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="code"
                  tick={{ fill: '#334155', fontSize: 11, fontWeight: 600 }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#475569', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={44}
                />
                <Tooltip />
                <Legend verticalAlign="top" align="right" height={30} wrapperStyle={{ fontSize: '12px', fontWeight: 600 }} />
                <Bar
                  dataKey="stockActual"
                  name="Stock Actual"
                  fill="#059669"
                  radius={[3, 3, 0, 0]}
                  maxBarSize={24}
                />
                <Bar
                  dataKey="demanda30d"
                  name="Demanda Proy. 30d"
                  fill="#D97706"
                  radius={[3, 3, 0, 0]}
                  maxBarSize={24}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                <th className="px-4 py-2.5">Consumible</th>
                <th className="px-3 py-2.5 text-right">Stock Actual</th>
                <th className="px-3 py-2.5 text-right">Consumo / Día</th>
                <th className="px-3 py-2.5 text-right">Demanda 30d</th>
                <th className="px-3 py-2.5 text-right">Saldo Día 30</th>
                <th className="px-3 py-2.5 text-right">Días Agotam.</th>
                <th className="px-3 py-2.5 text-right">Compra Sugerida</th>
                <th className="px-4 py-2.5">Situación</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {forecast.byConsumable.map((row) => (
                <tr key={row.def.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5">
                    <div className="font-semibold text-slate-900">{row.def.name}</div>
                    <div className="font-mono text-[11px] text-slate-500">
                      {row.def.code} · {row.def.category} · {row.activePhaseOrdersCount} OT en fase
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                    {row.currentStock} {row.def.unit}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-slate-700 tabular-nums">
                    {row.historicalDailyRate} {row.def.unit}/d
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono font-bold text-amber-700 tabular-nums">
                    {row.projected30dDemand} {row.def.unit}
                  </td>
                  <td
                    className={`whitespace-nowrap px-3 py-2.5 text-right font-mono font-bold tabular-nums ${
                      row.projectedEndStock < row.reorderPoint
                        ? 'text-rose-700'
                        : 'text-emerald-700'
                    }`}
                  >
                    {row.projectedEndStock} {row.def.unit}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-slate-700 tabular-nums">
                    {row.daysUntilStockout !== null ? `${row.daysUntilStockout} d` : '—'}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono font-bold text-indigo-700 tabular-nums">
                    {row.suggestedPurchaseQty > 0
                      ? `+${row.suggestedPurchaseQty} ${row.def.unit}`
                      : '0'}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5">
                    <span
                      className={`inline-flex items-center gap-1 font-semibold ${
                        row.status === 'Crítico'
                          ? 'text-rose-700'
                          : row.status === 'Requisitar'
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                      }`}
                    >
                      {row.status === 'Suficiente' ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <AlertTriangle className="h-3.5 w-3.5" />
                      )}
                      {row.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
