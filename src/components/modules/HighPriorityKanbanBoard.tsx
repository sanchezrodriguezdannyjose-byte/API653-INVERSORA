import { DragEvent, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  FileCheck2,
  Flag,
  Flame,
  Kanban,
  Maximize2,
  Play,
  Search,
} from 'lucide-react';
import {
  ActivityArchetype,
  INSTITUTIONAL_META,
  TankId,
  WorkOrder,
} from '../../data/activitiesData';
import {
  FieldStateMap,
  OrderFieldState,
  OrderStatus,
  evaluateOrderExpiry48h,
  getOrderProgress,
  getOrderStatus,
} from '../../types/fieldState';

interface HighPriorityKanbanBoardProps {
  workOrders: WorkOrder[];
  archetypes: ActivityArchetype[];
  fieldStateMap: FieldStateMap;
  todayYmd: string;
  isProgramStarted: boolean;
  compact?: boolean;
  onSelectWorkOrder: (wo: WorkOrder, preferredTab?: 'procedimiento' | 'liberacion') => void;
  onToggleNeedsReview: (otCode: string) => void;
  onOpenQaReportPdf?: (otCode: string) => void;
  onOpenFullKanban?: () => void;
}

type KanbanColumnId = 'critica_inmediata' | 'en_ejecucion' | 'alta_proxima' | 'liberadas_qa';
type PriorityFilterMode = 'criticas_altas' | 'todas';

interface KanbanItem {
  wo: WorkOrder;
  arch?: ActivityArchetype;
  state?: OrderFieldState;
  status: OrderStatus;
  columnId: KanbanColumnId;
  hoursRemaining: number;
  daysUntilEnd: number;
  timeRemainingLabel: string;
  progressPct: number;
  checkedSteps: number;
  totalSteps: number;
  signatures: number;
  urgencyScore: number;
}

function diffDaysLocalYmd(fromYmd: string, toYmd: string): number {
  const [fy, fm, fd] = fromYmd.split('-').map(Number);
  const [ty, tm, td] = toYmd.split('-').map(Number);
  if (!fy || !fm || !fd || !ty || !tm || !td) return 0;
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86400000);
}

const COLUMN_META: {
  id: KanbanColumnId;
  title: string;
  subtitle: string;
  headerBg: string;
  accentText: string;
  emptyText: string;
}[] = [
  {
    id: 'critica_inmediata',
    title: 'Críticas / Vencimiento < 48h',
    subtitle: 'Vencidas, < 48h o arranque crítico inmediato',
    headerBg: 'bg-rose-50 border-rose-200',
    accentText: 'text-rose-800',
    emptyText: 'Sin órdenes vencidas ni por vencer en < 48h.',
  },
  {
    id: 'en_ejecucion',
    title: 'En Ejecución y Revisión',
    subtitle: 'Frentes activos o marcados en revisión',
    headerBg: 'bg-sky-50 border-sky-200',
    accentText: 'text-sky-800',
    emptyText: 'Sin órdenes activas en ejecución o revisión.',
  },
  {
    id: 'alta_proxima',
    title: 'Alta Prioridad · Próxima Ventana',
    subtitle: 'Pendientes Críticas/Altas ordenadas por tiempo restante',
    headerBg: 'bg-amber-50 border-amber-200',
    accentText: 'text-amber-900',
    emptyText: 'Sin pendientes críticos/altos en este filtro.',
  },
  {
    id: 'liberadas_qa',
    title: 'Completadas · QA/QC I–IV',
    subtitle: '4/4 firmas completas con reporte PDF listo',
    headerBg: 'bg-emerald-50 border-emerald-200',
    accentText: 'text-emerald-800',
    emptyText: 'Las órdenes liberadas (4/4 firmas) aparecerán aquí.',
  },
];

export function HighPriorityKanbanBoard({
  workOrders,
  archetypes,
  fieldStateMap,
  todayYmd,
  isProgramStarted,
  compact = false,
  onSelectWorkOrder,
  onToggleNeedsReview,
  onOpenQaReportPdf,
  onOpenFullKanban,
}: HighPriorityKanbanBoardProps) {
  const [tankFilter, setTankFilter] = useState<'Todos' | TankId>('Todos');
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilterMode>('criticas_altas');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [draggedOtCode, setDraggedOtCode] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<KanbanColumnId | null>(null);

  const archetypeByCode = useMemo(() => {
    const map = new Map<string, ActivityArchetype>();
    archetypes.forEach((a) => map.set(a.code, a));
    return map;
  }, [archetypes]);

  const classifiedItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const refDate = new Date();
    const items: KanbanItem[] = [];

    workOrders.forEach((wo) => {
      if (tankFilter !== 'Todos' && wo.tank !== tankFilter) return;

      const state = fieldStateMap[wo.otCode];
      const status = getOrderStatus(state);

      if (
        priorityFilter === 'criticas_altas' &&
        status !== 'Completada' &&
        wo.priority === 'Media' &&
        !state?.needsReview
      ) {
        const expCheck = evaluateOrderExpiry48h(wo, state, refDate, isProgramStarted);
        if (!expCheck.isOverdue && !expCheck.isExpiringUnder48h && status !== 'En Ejecución') {
          return;
        }
      }

      if (q) {
        const match =
          wo.otCode.toLowerCase().includes(q) ||
          wo.name.toLowerCase().includes(q) ||
          wo.tank.toLowerCase().includes(q) ||
          wo.edt.toLowerCase().includes(q) ||
          wo.norma.toLowerCase().includes(q);
        if (!match) return;
      }

      const arch = archetypeByCode.get(wo.archetypeCode);
      const prog = arch
        ? getOrderProgress(arch, state)
        : { checked: 0, total: 0, signatures: 0 };
      const progressPct =
        status === 'Completada'
          ? 100
          : prog.total > 0
            ? Math.round(((prog.checked / prog.total) * 0.85 + (prog.signatures / 4) * 0.15) * 100)
            : Math.round((prog.signatures / 4) * 100);

      const exp = evaluateOrderExpiry48h(wo, state, refDate, isProgramStarted);
      const daysUntilEnd = diffDaysLocalYmd(todayYmd, wo.endDate);
      const daysUntilStart = diffDaysLocalYmd(todayYmd, wo.startDate);

      let timeRemainingLabel = 'En plazo';
      if (status === 'Completada') {
        timeRemainingLabel = 'Liberada 4/4';
      } else if (!isProgramStarted) {
        timeRemainingLabel = `Día ${wo.startDay}–${wo.endDay} (${wo.days}d)`;
      } else if (exp.isOverdue) {
        const overDays = Math.max(1, Math.ceil(Math.abs(exp.hoursRemaining) / 24));
        timeRemainingLabel = `Vencida +${overDays}d`;
      } else if (exp.isExpiringUnder48h) {
        const hrs = Math.max(1, Math.ceil(exp.hoursRemaining));
        timeRemainingLabel = `Quedan ${hrs}h (<48h)`;
      } else if (daysUntilEnd <= 7) {
        timeRemainingLabel = `Restan ${Math.max(1, daysUntilEnd)}d`;
      } else if (daysUntilStart > 0) {
        timeRemainingLabel = `Inicia en ${daysUntilStart}d`;
      } else {
        timeRemainingLabel = `Restan ${daysUntilEnd}d`;
      }

      let columnId: KanbanColumnId;
      if (status === 'Completada') {
        columnId = 'liberadas_qa';
      } else if (
        (isProgramStarted && (exp.isOverdue || exp.isExpiringUnder48h)) ||
        (!isProgramStarted && wo.startDay <= 3 && wo.priority === 'Crítica')
      ) {
        columnId = 'critica_inmediata';
      } else if (status === 'En Ejecución' || Boolean(state?.needsReview)) {
        columnId = 'en_ejecucion';
      } else {
        columnId = 'alta_proxima';
      }

      const priorityWeight = wo.priority === 'Crítica' ? 30 : wo.priority === 'Alta' ? 15 : 0;
      const reviewWeight = state?.needsReview ? 25 : 0;
      const timeWeight = exp.isOverdue
        ? 100 + Math.abs(exp.hoursRemaining)
        : exp.isExpiringUnder48h
          ? 70 + (48 - exp.hoursRemaining)
          : Math.max(0, 30 - daysUntilEnd);

      items.push({
        wo,
        arch,
        state,
        status,
        columnId,
        hoursRemaining: exp.hoursRemaining,
        daysUntilEnd,
        timeRemainingLabel,
        progressPct,
        checkedSteps: prog.checked,
        totalSteps: prog.total,
        signatures: prog.signatures,
        urgencyScore: priorityWeight + reviewWeight + timeWeight,
      });
    });

    items.sort((a, b) => {
      if (a.columnId === 'liberadas_qa' && b.columnId === 'liberadas_qa') {
        const tA = a.state?.updatedAt ? Date.parse(a.state.updatedAt) : 0;
        const tB = b.state?.updatedAt ? Date.parse(b.state.updatedAt) : 0;
        return tB - tA || a.wo.otCode.localeCompare(b.wo.otCode);
      }
      if (a.columnId === 'critica_inmediata' && b.columnId === 'critica_inmediata') {
        return a.hoursRemaining - b.hoursRemaining || b.urgencyScore - a.urgencyScore;
      }
      return (
        a.daysUntilEnd - b.daysUntilEnd ||
        b.urgencyScore - a.urgencyScore ||
        a.wo.otCode.localeCompare(b.wo.otCode)
      );
    });

    return items;
  }, [
    workOrders,
    tankFilter,
    priorityFilter,
    searchQuery,
    fieldStateMap,
    isProgramStarted,
    archetypeByCode,
    todayYmd,
  ]);

  const itemsByColumn = useMemo(() => {
    const grouped: Record<KanbanColumnId, KanbanItem[]> = {
      critica_inmediata: [],
      en_ejecucion: [],
      alta_proxima: [],
      liberadas_qa: [],
    };
    classifiedItems.forEach((item) => {
      grouped[item.columnId].push(item);
    });
    return grouped;
  }, [classifiedItems]);

  const handleDragStart = (e: DragEvent<HTMLDivElement>, otCode: string) => {
    setDraggedOtCode(otCode);
    e.dataTransfer.setData('text/plain', otCode);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDropOnColumn = (e: DragEvent<HTMLDivElement>, targetCol: KanbanColumnId) => {
    e.preventDefault();
    const otCode = e.dataTransfer.getData('text/plain') || draggedOtCode;
    setDragOverCol(null);
    setDraggedOtCode(null);
    if (!otCode) return;

    const item = classifiedItems.find((i) => i.wo.otCode === otCode);
    if (!item || item.columnId === targetCol) return;

    if (targetCol === 'en_ejecucion') {
      if (!item.state?.needsReview && item.status !== 'En Ejecución') {
        onToggleNeedsReview(otCode);
      }
    } else if (targetCol === 'alta_proxima') {
      if (item.state?.needsReview) {
        onToggleNeedsReview(otCode);
      }
    } else if (targetCol === 'liberadas_qa') {
      // Open signature tab directly so Level I-IV QA validation & auto PDF runs authentically
      onSelectWorkOrder(item.wo, 'liberacion');
    }
  };

  const maxVisiblePerCol = compact ? 4 : 50;
  const totalCriticalPending =
    itemsByColumn.critica_inmediata.length + itemsByColumn.en_ejecucion.length;

  return (
    <section
      aria-label="Kanban de alta prioridad consolidado por tanque y tiempo restante"
      className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white"
    >
      {/* Top Kanban Header & Filters */}
      <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-3.5 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Kanban className="h-4 w-4 shrink-0 text-sky-700" />
            <h2 className="text-sm font-bold text-slate-900 sm:text-base">
              Kanban de Alta Prioridad — Consolidado T-23-01 a T-23-08 (Guatire)
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
            Agrupación por estado de OT y tiempo restante ·{' '}
            <strong className="font-mono text-rose-700">
              {itemsByColumn.critica_inmediata.length} críticas/&lt;48h
            </strong>{' '}
            ·{' '}
            <strong className="font-mono text-sky-700">
              {itemsByColumn.en_ejecucion.length} en ejecución/revisión
            </strong>{' '}
            ·{' '}
            <strong className="font-mono text-emerald-700">
              {itemsByColumn.liberadas_qa.length} liberadas QA
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-md border border-slate-300 bg-slate-50 p-0.5">
            {(['Todos', ...INSTITUTIONAL_META.tanques] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTankFilter(t)}
                className={`sgm-tank-filter-btn whitespace-nowrap rounded px-2.5 py-1 text-xs font-semibold ${
                  tankFilter === t
                    ? 'bg-sky-700 text-white shadow-sm'
                    : 'text-slate-700 hover:bg-white hover:text-slate-900'
                }`}
              >
                {t === 'Todos' ? 'Todos' : t}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              setPriorityFilter((p) => (p === 'criticas_altas' ? 'todas' : 'criticas_altas'))
            }
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
              priorityFilter === 'criticas_altas'
                ? 'border-amber-600 bg-amber-50 text-amber-950'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Flame className="h-3.5 w-3.5 text-amber-700" />
            {priorityFilter === 'criticas_altas' ? 'Solo Críticas y Altas' : 'Todas las OT'}
          </button>

          {!compact && (
            <div className="relative min-w-[180px]">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filtrar OT o actividad..."
                aria-label="Filtrar tarjetas del Kanban de alta prioridad"
                className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
              />
            </div>
          )}

          {compact && onOpenFullKanban && (
            <button
              type="button"
              onClick={onOpenFullKanban}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              Tablero Completo ({classifiedItems.length})
            </button>
          )}
        </div>
      </div>

      {/* 4-Column Kanban Grid */}
      <div
        key={`kanban-tank-${tankFilter}`}
        className="animate-tank-content-fade grid grid-cols-1 gap-3 bg-slate-50/70 p-3 sm:p-4 md:grid-cols-2 xl:grid-cols-4"
      >
        {COLUMN_META.map((col) => {
          const colItems = itemsByColumn[col.id];
          const colHh = colItems.reduce((sum, i) => sum + i.wo.hh, 0);
          const visibleItems = colItems.slice(0, maxVisiblePerCol);
          const hiddenCount = Math.max(0, colItems.length - visibleItems.length);
          const isDropActive = dragOverCol === col.id;

          return (
            <div
              key={col.id}
              onDragOver={(e) => {
                e.preventDefault();
                if (dragOverCol !== col.id) setDragOverCol(col.id);
              }}
              onDragLeave={() => {
                if (dragOverCol === col.id) setDragOverCol(null);
              }}
              onDrop={(e) => handleDropOnColumn(e, col.id)}
              className={`flex min-w-0 flex-col rounded-lg border bg-slate-100/80 transition-colors ${
                isDropActive ? 'border-sky-600 ring-2 ring-sky-200' : 'border-slate-200'
              }`}
            >
              {/* Column Header */}
              <div className={`rounded-t-lg border-b px-3 py-2.5 ${col.headerBg}`}>
                <div className="flex items-center justify-between gap-2">
                  <h3 className={`truncate text-xs font-bold ${col.accentText}`}>{col.title}</h3>
                  <span className="shrink-0 font-mono text-xs font-bold text-slate-900 tabular-nums">
                    {colItems.length}
                  </span>
                </div>
                <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-slate-600 tabular-nums">
                  <span className="truncate">{col.subtitle}</span>
                  <span className="shrink-0 font-mono font-semibold">
                    {colHh.toLocaleString('es-VE')} HH
                  </span>
                </div>
              </div>

              {/* Cards Stack */}
              <div className="flex-1 space-y-2 p-2.5">
                {visibleItems.length === 0 ? (
                  <div className="rounded-md border border-dashed border-slate-300 bg-white/70 px-3 py-6 text-center text-xs text-slate-500">
                    {col.emptyText}
                  </div>
                ) : (
                  visibleItems.map((item) => {
                    const { wo } = item;
                    const isCriticalTime =
                      col.id === 'critica_inmediata' ||
                      (isProgramStarted && item.daysUntilEnd <= 2 && item.status !== 'Completada');

                    return (
                      <div
                        key={wo.otCode}
                        draggable={item.status !== 'Completada'}
                        onDragStart={(e) => handleDragStart(e, wo.otCode)}
                        onDragEnd={() => {
                          setDraggedOtCode(null);
                          setDragOverCol(null);
                        }}
                        className="group rounded-lg border border-slate-200 bg-white p-3 transition-colors hover:border-sky-500"
                      >
                        {/* Top Unboxed Metadata Row */}
                        <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
                          <div className="flex min-w-0 items-center gap-1.5 font-mono font-bold text-slate-800">
                            <span className="truncate text-sky-800">{wo.otCode}</span>
                            <span className="text-slate-300">·</span>
                            <span className="shrink-0 text-slate-700">{wo.tank}</span>
                          </div>
                          <span
                            className={`inline-flex shrink-0 items-center gap-1 font-mono text-[11px] font-bold ${
                              item.status === 'Completada'
                                ? 'text-emerald-700'
                                : isCriticalTime
                                  ? 'text-rose-700'
                                  : 'text-amber-700'
                            }`}
                          >
                            {item.status === 'Completada' ? (
                              <CheckCircle2 className="h-3 w-3" />
                            ) : isCriticalTime ? (
                              <AlertTriangle className="h-3 w-3" />
                            ) : (
                              <Clock className="h-3 w-3" />
                            )}
                            {item.timeRemainingLabel}
                          </span>
                        </div>

                        {/* OT Name */}
                        <button
                          type="button"
                          onClick={() => onSelectWorkOrder(wo)}
                          className="mt-1.5 block w-full text-left text-xs font-bold leading-snug text-slate-900 group-hover:text-sky-800"
                        >
                          <span className="line-clamp-2">
                            {wo.edt} · {wo.name}
                          </span>
                        </button>

                        {/* Sub-metadata */}
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 tabular-nums">
                          <span
                            className={`font-semibold ${
                              wo.priority === 'Crítica'
                                ? 'text-rose-700'
                                : wo.priority === 'Alta'
                                  ? 'text-amber-700'
                                  : 'text-slate-600'
                            }`}
                          >
                            {wo.priority}
                          </span>
                          <span>·</span>
                          <span className="font-mono">{wo.hh} HH</span>
                          <span>·</span>
                          <span>
                            {item.status}
                            {item.state?.needsReview ? ' / Revisión' : ''}
                          </span>
                        </div>

                        {/* Progress Bar + Counters */}
                        <div className="mt-2">
                          <div className="flex items-center justify-between text-[10px] font-semibold text-slate-600 tabular-nums">
                            <span>
                              Pasos {item.checkedSteps}/{item.totalSteps}
                            </span>
                            <span>Firmas I–IV: {item.signatures}/4</span>
                          </div>
                          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              style={{ width: `${item.progressPct}%` }}
                              className={`h-full rounded-full transition-all duration-200 ${
                                item.status === 'Completada'
                                  ? 'bg-emerald-600'
                                  : isCriticalTime
                                    ? 'bg-rose-600'
                                    : 'bg-sky-700'
                              }`}
                            />
                          </div>
                        </div>

                        {/* Action Row */}
                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5 border-t border-slate-100 pt-2">
                          <button
                            type="button"
                            onClick={() => onSelectWorkOrder(wo)}
                            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-800 transition-colors hover:border-sky-600 hover:text-sky-700"
                          >
                            <Play className="h-3 w-3 text-sky-700" />
                            Abrir OT
                          </button>

                          <div className="flex items-center gap-1.5">
                            {item.status !== 'Completada' && (
                              <button
                                type="button"
                                onClick={() => onToggleNeedsReview(wo.otCode)}
                                className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-semibold transition-colors ${
                                  item.state?.needsReview
                                    ? 'border-amber-500 bg-amber-50 text-amber-900'
                                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                                }`}
                              >
                                <Flag className="h-3 w-3" />
                                {item.state?.needsReview ? 'En Revisión' : 'Revisar'}
                              </button>
                            )}

                            {item.status === 'Completada' && onOpenQaReportPdf && (
                              <button
                                type="button"
                                onClick={() => onOpenQaReportPdf(wo.otCode)}
                                className="inline-flex items-center gap-1 rounded bg-emerald-700 px-2 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-emerald-800"
                              >
                                <FileCheck2 className="h-3 w-3" />
                                PDF QA I–IV
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}

                {hiddenCount > 0 && onOpenFullKanban && (
                  <button
                    type="button"
                    onClick={onOpenFullKanban}
                    className="flex w-full items-center justify-center gap-1 rounded-md border border-slate-300 bg-white py-2 text-xs font-semibold text-sky-800 transition-colors hover:border-sky-600 hover:bg-sky-50"
                  >
                    <span>Ver +{hiddenCount} órdenes más</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {compact && totalCriticalPending > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-4 py-2 text-[11px] text-slate-600">
          <span>
            Arrastre una tarjeta hacia <strong>En Ejecución</strong> para marcar revisión o hacia{' '}
            <strong>Completadas · QA/QC</strong> para abrir liberación de firmas Niveles I–IV.
          </span>
          {onOpenFullKanban && (
            <button
              type="button"
              onClick={onOpenFullKanban}
              className="font-semibold text-sky-700 hover:underline"
            >
              Abrir vista ampliada del Kanban →
            </button>
          )}
        </div>
      )}
    </section>
  );
}
