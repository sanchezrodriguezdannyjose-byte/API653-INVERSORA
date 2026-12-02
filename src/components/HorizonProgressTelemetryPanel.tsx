import { useMemo, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  ListChecks,
} from 'lucide-react';
import {
  ActivityArchetype,
  INSTITUTIONAL_META,
  TankId,
  WorkOrder,
} from '../data/activitiesData';
import {
  FieldStateMap,
  OrderStatus,
  getOrderProgress,
  getOrderStatus,
} from '../types/fieldState';

export type ProgressHorizonId =
  | 'diario'
  | 'semanal'
  | 'mensual'
  | 'trimestral'
  | 'anual';

interface HorizonOrderItem {
  wo: WorkOrder;
  status: OrderStatus;
  pct: number;
  hhEarned: number;
}

interface HorizonMetrics {
  id: ProgressHorizonId;
  label: string;
  sublabel: string;
  startYmd: string;
  endYmd: string;
  totalActivities: number;
  completedActivities: number;
  inProgressActivities: number;
  pendingActivities: number;
  progressPct: number;
  hhPlanned: number;
  hhEarned: number;
  accentStroke: string;
  accentText: string;
  items: HorizonOrderItem[];
}

interface HorizonProgressTelemetryPanelProps {
  workOrders: WorkOrder[];
  archetypes: ActivityArchetype[];
  fieldStateMap: FieldStateMap;
  todayYmd: string;
  isProgramStarted: boolean;
  onSelectWorkOrder: (wo: WorkOrder) => void;
  onOpenGuidedForOrder?: (otCode: string) => void;
}

const MONTH_NAMES_ES = [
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
];

function parseYmdUtc(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return new Date();
  return new Date(Date.UTC(y, m - 1, d));
}

function formatUtcDateYmd(dt: Date): string {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getWeekBoundsMonSun(ymd: string): { startYmd: string; endYmd: string } {
  const dt = parseYmdUtc(ymd);
  const dow = dt.getUTCDay(); // 0=Sun..6=Sat
  const diffToMon = dow === 0 ? -6 : 1 - dow;
  const mon = new Date(dt.getTime() + diffToMon * 86400000);
  const sun = new Date(mon.getTime() + 6 * 86400000);
  return {
    startYmd: formatUtcDateYmd(mon),
    endYmd: formatUtcDateYmd(sun),
  };
}

function getMonthBounds(ymd: string): {
  startYmd: string;
  endYmd: string;
  label: string;
} {
  const [y, m] = ymd.split('-').map(Number);
  const year = y || new Date().getFullYear();
  const month = m || new Date().getMonth() + 1;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const mm = String(month).padStart(2, '0');
  return {
    startYmd: `${year}-${mm}-01`,
    endYmd: `${year}-${mm}-${String(lastDay).padStart(2, '0')}`,
    label: `${MONTH_NAMES_ES[month - 1]} ${year}`,
  };
}

function getQuarterBounds(ymd: string): {
  startYmd: string;
  endYmd: string;
  label: string;
} {
  const [y, m] = ymd.split('-').map(Number);
  const year = y || new Date().getFullYear();
  const month = m || new Date().getMonth() + 1;
  const qIndex = Math.floor((month - 1) / 3); // 0..3
  const startMonth = qIndex * 3 + 1;
  const endMonth = startMonth + 2;
  const lastDay = new Date(Date.UTC(year, endMonth, 0)).getUTCDate();
  const qLabels = ['Ene–Mar', 'Abr–Jun', 'Jul–Sep', 'Oct–Dic'];
  return {
    startYmd: `${year}-${String(startMonth).padStart(2, '0')}-01`,
    endYmd: `${year}-${String(endMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`,
    label: `Q${qIndex + 1} ${year} · ${qLabels[qIndex]}`,
  };
}

function getYearBounds(ymd: string): {
  startYmd: string;
  endYmd: string;
  year: number;
} {
  const [y] = ymd.split('-').map(Number);
  const year = y || new Date().getFullYear();
  return {
    startYmd: `${year}-01-01`,
    endYmd: `${year}-12-31`,
    year,
  };
}

export function HorizonProgressTelemetryPanel({
  workOrders,
  archetypes,
  fieldStateMap,
  todayYmd,
  isProgramStarted,
  onSelectWorkOrder,
  onOpenGuidedForOrder,
}: HorizonProgressTelemetryPanelProps) {
  const [tankScope, setTankScope] = useState<'Todos' | TankId>('Todos');
  const [selectedHorizon, setSelectedHorizon] = useState<ProgressHorizonId | null>(null);

  const archetypeByCode = useMemo(() => {
    const map = new Map<string, ActivityArchetype>();
    archetypes.forEach((a) => map.set(a.code, a));
    return map;
  }, [archetypes]);

  const scopedOrders = useMemo(
    () =>
      workOrders.filter((wo) => tankScope === 'Todos' || wo.tank === tankScope),
    [workOrders, tankScope]
  );

  const horizonList: HorizonMetrics[] = useMemo(() => {
    const week = getWeekBoundsMonSun(todayYmd);
    const month = getMonthBounds(todayYmd);
    const quarter = getQuarterBounds(todayYmd);
    const year = getYearBounds(todayYmd);

    const evaluateBucket = (
      id: ProgressHorizonId,
      label: string,
      sublabel: string,
      startYmd: string,
      endYmd: string,
      accentStroke: string,
      accentText: string,
      matcher: (wo: WorkOrder) => boolean
    ): HorizonMetrics => {
      const matched = scopedOrders.filter(matcher);
      let completedActivities = 0;
      let inProgressActivities = 0;
      let pctSum = 0;
      let hhPlanned = 0;
      let hhEarned = 0;

      const items: HorizonOrderItem[] = matched.map((wo) => {
        const st = fieldStateMap[wo.otCode];
        const status = getOrderStatus(st);
        const arch = archetypeByCode.get(wo.archetypeCode);
        const prog = arch
          ? getOrderProgress(arch, st)
          : { checked: 0, total: 0, signatures: 0 };

        let pct = 0;
        if (status === 'Completada') {
          pct = 100;
          completedActivities += 1;
        } else if (status === 'En Ejecución') {
          inProgressActivities += 1;
          const stepRatio = prog.total > 0 ? prog.checked / prog.total : 0;
          const sigRatio = prog.signatures / 4;
          pct = Math.min(95, Math.round((stepRatio * 0.75 + sigRatio * 0.25) * 100));
        }

        const earned =
          status === 'Completada'
            ? wo.hh
            : typeof st?.executedHh === 'number' && Number.isFinite(st.executedHh)
              ? Math.min(wo.hh, st.executedHh)
              : Math.round((wo.hh * pct) / 100);

        pctSum += pct;
        hhPlanned += wo.hh;
        hhEarned += earned;

        return {
          wo,
          status,
          pct,
          hhEarned: earned,
        };
      });

      const totalActivities = matched.length;
      const progressPct =
        totalActivities > 0 ? Math.round(pctSum / totalActivities) : 0;

      return {
        id,
        label,
        sublabel,
        startYmd,
        endYmd,
        totalActivities,
        completedActivities,
        inProgressActivities,
        pendingActivities: Math.max(
          0,
          totalActivities - completedActivities - inProgressActivities
        ),
        progressPct,
        hhPlanned,
        hhEarned: Math.round(hhEarned * 10) / 10,
        accentStroke,
        accentText,
        items: items.sort((a, b) => {
          const rank = (s: OrderStatus) =>
            s === 'En Ejecución' ? 0 : s === 'Programada' ? 1 : 2;
          return rank(a.status) - rank(b.status) || a.wo.startDay - b.wo.startDay;
        }),
      };
    };

    const overlapsOrUpdatedInRange = (
      wo: WorkOrder,
      rangeStart: string,
      rangeEnd: string
    ) => {
      const inSchedule = wo.startDate <= rangeEnd && wo.endDate >= rangeStart;
      const st = fieldStateMap[wo.otCode];
      const updatedYmd = st?.updatedAt ? st.updatedAt.slice(0, 10) : null;
      const workedInRange =
        Boolean(updatedYmd) &&
        updatedYmd! >= rangeStart &&
        updatedYmd! <= rangeEnd &&
        getOrderStatus(st) !== 'Programada';
      const plannedInRange =
        Boolean(st?.dailyPlanDate) &&
        st!.dailyPlanDate! >= rangeStart &&
        st!.dailyPlanDate! <= rangeEnd;
      return inSchedule || workedInRange || plannedInRange;
    };

    return [
      evaluateBucket(
        'diario',
        'Diario',
        todayYmd,
        todayYmd,
        todayYmd,
        '#0284C7',
        'text-sky-700',
        (wo) => overlapsOrUpdatedInRange(wo, todayYmd, todayYmd)
      ),
      evaluateBucket(
        'semanal',
        'Semanal',
        `${week.startYmd.slice(5)} → ${week.endYmd.slice(5)}`,
        week.startYmd,
        week.endYmd,
        '#4F46E5',
        'text-indigo-700',
        (wo) => overlapsOrUpdatedInRange(wo, week.startYmd, week.endYmd)
      ),
      evaluateBucket(
        'mensual',
        'Mensual',
        month.label,
        month.startYmd,
        month.endYmd,
        '#0D9488',
        'text-teal-700',
        (wo) => overlapsOrUpdatedInRange(wo, month.startYmd, month.endYmd)
      ),
      evaluateBucket(
        'trimestral',
        'Trimestral',
        quarter.label,
        quarter.startYmd,
        quarter.endYmd,
        '#D97706',
        'text-amber-700',
        (wo) => overlapsOrUpdatedInRange(wo, quarter.startYmd, quarter.endYmd)
      ),
      evaluateBucket(
        'anual',
        'Anual',
        `Año ${year.year} · Campaña`,
        year.startYmd,
        year.endYmd,
        '#059669',
        'text-emerald-700',
        (wo) => overlapsOrUpdatedInRange(wo, year.startYmd, year.endYmd)
      ),
    ];
  }, [scopedOrders, fieldStateMap, archetypeByCode, todayYmd]);

  const activeHorizonDetail = useMemo(
    () => horizonList.find((h) => h.id === selectedHorizon) ?? null,
    [horizonList, selectedHorizon]
  );

  const globalCampaignDone = useMemo(
    () =>
      scopedOrders.filter(
        (wo) => getOrderStatus(fieldStateMap[wo.otCode]) === 'Completada'
      ).length,
    [scopedOrders, fieldStateMap]
  );

  return (
    <section
      aria-label="Telemetría de avance por horizonte temporal"
      className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white"
    >
      {/* Sleek Dark Engineering Header */}
      <div className="flex flex-col gap-3 bg-slate-900 px-4 py-3.5 text-white sm:px-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 shrink-0 text-sky-400" />
            <h2 className="text-sm font-bold tracking-tight text-white">
              Telemetría Multi-Horizonte de Avance y Actividades
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-300 tabular-nums">
            Sincronización automática en tiempo real · Campaña:{' '}
            <strong className="font-mono text-white">
              {globalCampaignDone}/{scopedOrders.length} OT completadas
            </strong>{' '}
            · {!isProgramStarted ? 'Modo Base (0% inicial)' : `Corte ${todayYmd}`}
          </p>
        </div>

        {/* Interactive Tank Scope Segmented Switcher */}
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-800 p-1">
          {(['Todos', ...INSTITUTIONAL_META.tanques] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTankScope(t)}
              className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                tankScope === t
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {t === 'Todos' ? `${INSTITUTIONAL_META.tanques.length} Tanques` : t}
            </button>
          ))}
        </div>
      </div>

      {/* 5 Modern Telemetry Horizon Cards */}
      <div className="grid grid-cols-1 divide-y divide-slate-200 sm:grid-cols-2 sm:divide-y-0 sm:gap-px sm:bg-slate-200 lg:grid-cols-5">
        {horizonList.map((h) => {
          const isSelected = selectedHorizon === h.id;
          const radius = 24;
          const circumference = 2 * Math.PI * radius;
          const dashOffset =
            circumference - (Math.min(100, Math.max(0, h.progressPct)) / 100) * circumference;

          return (
            <button
              key={h.id}
              type="button"
              onClick={() =>
                setSelectedHorizon((prev) => (prev === h.id ? null : h.id))
              }
              aria-expanded={isSelected}
              className={`group flex min-w-0 flex-col justify-between gap-3 p-4 text-left transition-colors ${
                isSelected
                  ? 'bg-sky-50/80 ring-1 ring-inset ring-sky-500'
                  : 'bg-white hover:bg-slate-50/90'
              }`}
            >
              <div className="flex w-full items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                    <span>{h.label}</span>
                  </div>
                  <div className="mt-0.5 truncate font-mono text-[11px] text-slate-500 tabular-nums">
                    {h.sublabel}
                  </div>
                </div>

                {/* SVG Radial Telemetry Gauge */}
                <div className="relative flex h-14 w-14 shrink-0 items-center justify-center">
                  <svg className="h-14 w-14 -rotate-90" viewBox="0 0 60 60">
                    <circle
                      cx="30"
                      cy="30"
                      r={radius}
                      fill="none"
                      stroke="#E2E8F0"
                      strokeWidth="5"
                    />
                    <circle
                      cx="30"
                      cy="30"
                      r={radius}
                      fill="none"
                      stroke={h.accentStroke}
                      strokeWidth="5"
                      strokeLinecap="round"
                      strokeDasharray={circumference}
                      strokeDashoffset={dashOffset}
                      className="transition-all duration-500"
                    />
                  </svg>
                  <span
                    className={`absolute font-mono text-xs font-extrabold tabular-nums ${h.accentText}`}
                  >
                    {h.progressPct}%
                  </span>
                </div>
              </div>

              {/* Activity Counter & Linear Micro-Telemetry */}
              <div className="w-full space-y-1.5 border-t border-slate-100 pt-2.5">
                <div className="flex items-baseline justify-between gap-2 tabular-nums">
                  <span className="text-[11px] font-medium text-slate-500">
                    Actividades
                  </span>
                  <span className="font-mono text-sm font-bold text-slate-900">
                    {h.completedActivities} / {h.totalActivities}
                  </span>
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                  <span>
                    {h.inProgressActivities} ejec. · {h.pendingActivities} pend.
                  </span>
                  <span className="font-mono font-semibold text-slate-700">
                    {h.hhEarned}/{h.hhPlanned} HH
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Expandable Horizon Drill-Down Panel */}
      {activeHorizonDetail && (
        <div className="border-t border-slate-200 bg-slate-50/70 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
            <div>
              <h3 className="text-xs font-bold text-slate-900 sm:text-sm">
                Desglose Horizonte {activeHorizonDetail.label} ({activeHorizonDetail.sublabel})
              </h3>
              <p className="text-xs text-slate-600 tabular-nums">
                {activeHorizonDetail.totalActivities} actividades en ventana ·{' '}
                {activeHorizonDetail.completedActivities} completadas ·{' '}
                {activeHorizonDetail.inProgressActivities} en ejecución ·{' '}
                {activeHorizonDetail.hhEarned.toLocaleString('es-VE')} de{' '}
                {activeHorizonDetail.hhPlanned.toLocaleString('es-VE')} HH
              </p>
            </div>

            <button
              type="button"
              onClick={() => setSelectedHorizon(null)}
              className="rounded-md border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Ocultar detalle
            </button>
          </div>

          {activeHorizonDetail.items.length === 0 ? (
            <div className="rounded-lg border border-slate-200 bg-white px-4 py-6 text-center text-xs text-slate-500">
              No hay actividades programadas ni ejecutadas dentro de esta ventana ({activeHorizonDetail.startYmd} → {activeHorizonDetail.endYmd}).
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
              {activeHorizonDetail.items.slice(0, 12).map(({ wo, status, pct }) => (
                <div
                  key={wo.otCode}
                  className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => onSelectWorkOrder(wo)}
                    className="min-w-0 flex-1 text-left hover:text-sky-700"
                  >
                    <div className="flex items-center gap-1.5 tabular-nums">
                      <span className="font-mono font-bold text-sky-800">
                        {wo.otCode}
                      </span>
                      <span className="text-slate-300">·</span>
                      <span className="font-mono text-slate-600">{wo.tank}</span>
                      <span className="text-slate-300">·</span>
                      <span
                        className={`font-semibold ${
                          status === 'Completada'
                            ? 'text-emerald-700'
                            : status === 'En Ejecución'
                              ? 'text-sky-700'
                              : 'text-slate-500'
                        }`}
                      >
                        {pct}%
                      </span>
                    </div>
                    <div className="mt-0.5 truncate font-medium text-slate-900">
                      {wo.name}
                    </div>
                  </button>

                  {onOpenGuidedForOrder && status !== 'Completada' ? (
                    <button
                      type="button"
                      onClick={() => onOpenGuidedForOrder(wo.otCode)}
                      title="Ejecutar paso a paso en Modo Guiado"
                      className="inline-flex shrink-0 items-center gap-1 rounded border border-sky-300 bg-sky-50 px-2 py-1 text-[11px] font-bold text-sky-800 hover:bg-sky-700 hover:text-white"
                    >
                      <ListChecks className="h-3 w-3" />
                      <span>Guiar</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSelectWorkOrder(wo)}
                      aria-label={`Abrir ${wo.otCode}`}
                      className="shrink-0 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-sky-700"
                    >
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {activeHorizonDetail.items.length > 12 && (
            <div className="mt-2 text-right text-[11px] font-medium text-slate-500 tabular-nums">
              Mostrando 12 de {activeHorizonDetail.items.length} actividades en esta ventana.
            </div>
          )}
        </div>
      )}
    </section>
  );
}
