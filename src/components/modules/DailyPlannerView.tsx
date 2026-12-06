import { DragEvent, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CalendarCheck,
  CalendarClock,
  CheckCircle2,
  Flag,
  GripVertical,
  Plus,
  RotateCcw,
  Route,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  ActivityArchetype,
  INSTITUTIONAL_META,
  TankId,
  WorkOrder,
} from '../../data/activitiesData';
import {
  FieldStateMap,
  evaluateOrderExpiry48h,
  getDailyPlannedOrders,
  getOrderProgress,
  getOrderStatus,
} from '../../types/fieldState';
import {
  MM001_SYSTEM_LABELS,
  MmSystemCode,
  resolveMm001Binding,
} from '../../data/mmMantApi001Catalog';
import { optimizeWorkRoute } from '../../utils/workRouteOptimizer';

interface DailyPlannerViewProps {
  archetypes: ActivityArchetype[];
  workOrders: WorkOrder[];
  fieldStateMap: FieldStateMap;
  todayYmd: string;
  selectedDate?: string;
  isProgramStarted?: boolean;
  onChangeSelectedDate?: (dateYmd: string) => void;
  onSelectWorkOrder: (wo: WorkOrder) => void;
  onAssignToDailyPlan: (otCode: string, dateYmd: string, targetIndex?: number) => void;
  onRemoveFromDailyPlan: (otCode: string) => void;
  onReorderDailyPlan: (dateYmd: string, orderedOtCodes: string[]) => void;
  onAutoPopulateDailyPlan: (dateYmd: string) => void;
  onClearDailyPlanForDate: (dateYmd: string) => void;
  onOpenRouteOptimizer?: () => void;
  onApplyOptimizedDailyRoute?: (dateYmd: string, orderedPendingOtCodes: string[]) => void;
}

type BankFilterScope = 'en_ventana' | 'urgentes' | 'pendientes' | 'todas';

export function DailyPlannerView({
  archetypes,
  workOrders,
  fieldStateMap,
  todayYmd,
  selectedDate: controlledSelectedDate,
  isProgramStarted = true,
  onChangeSelectedDate,
  onSelectWorkOrder,
  onAssignToDailyPlan,
  onRemoveFromDailyPlan,
  onReorderDailyPlan,
  onAutoPopulateDailyPlan,
  onClearDailyPlanForDate,
  onOpenRouteOptimizer,
  onApplyOptimizedDailyRoute,
}: DailyPlannerViewProps) {
  const [internalSelectedDate, setInternalSelectedDate] = useState<string>(todayYmd);
  const selectedDate = controlledSelectedDate ?? internalSelectedDate;
  const setSelectedDate = (nextDate: string) => {
    if (onChangeSelectedDate) {
      onChangeSelectedDate(nextDate);
    } else {
      setInternalSelectedDate(nextDate);
    }
  };
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [tankFilter, setTankFilter] = useState<'Todos' | TankId>('Todos');
  const [systemFilter, setSystemFilter] = useState<'Todos' | MmSystemCode>('Todos');
  const [bankScope, setBankScope] = useState<BankFilterScope>('todas');

  const [draggedOtCode, setDraggedOtCode] = useState<string | null>(null);
  const [dragSourceZone, setDragSourceZone] = useState<'bank' | 'queue' | null>(null);
  const [isOverQueueDropZone, setIsOverQueueDropZone] = useState<boolean>(false);
  const [isOverBankDropZone, setIsOverBankDropZone] = useState<boolean>(false);
  const [dropTargetIndex, setDropTargetIndex] = useState<number | null>(null);

  const archetypeByCode = useMemo(() => {
    const map = new Map<string, ActivityArchetype>();
    archetypes.forEach((a) => map.set(a.code, a));
    return map;
  }, [archetypes]);

  const dailyQueue = useMemo(
    () => getDailyPlannedOrders(workOrders, fieldStateMap, selectedDate),
    [workOrders, fieldStateMap, selectedDate]
  );

  const inlineRouteSuggestion = useMemo(() => {
    const scope = dailyQueue.length > 0 ? 'cola_diaria' : 'ventana_dia';
    return optimizeWorkRoute({
      workOrders,
      archetypes,
      fieldStateMap,
      targetDate: selectedDate,
      mode: 'balanceado',
      scope,
      isProgramStarted,
    });
  }, [
    dailyQueue.length,
    workOrders,
    archetypes,
    fieldStateMap,
    selectedDate,
    isProgramStarted,
  ]);

  const handleApplyInlineOptimizedRoute = () => {
    const orderedCodes = inlineRouteSuggestion.steps.map((s) => s.wo.otCode);
    if (orderedCodes.length === 0) return;
    if (onApplyOptimizedDailyRoute) {
      onApplyOptimizedDailyRoute(selectedDate, orderedCodes);
    } else {
      onReorderDailyPlan(selectedDate, orderedCodes);
    }
  };

  const assignedOtSet = useMemo(
    () => new Set(dailyQueue.map((entry) => entry.wo.otCode)),
    [dailyQueue]
  );

  const queueMetrics = useMemo(() => {
    let totalHh = 0;
    let completed = 0;
    let inProgress = 0;
    let scheduled = 0;
    let critical48h = 0;

    dailyQueue.forEach(({ wo }) => {
      totalHh += wo.hh;
      const st = fieldStateMap[wo.otCode];
      const status = getOrderStatus(st);
      if (status === 'Completada') completed += 1;
      else if (status === 'En Ejecución') inProgress += 1;
      else scheduled += 1;

      const exp = evaluateOrderExpiry48h(wo, st, new Date(), isProgramStarted);
      if (exp.isExpiringUnder48h || exp.isOverdue) critical48h += 1;
    });

    return { totalHh, completed, inProgress, scheduled, critical48h };
  }, [dailyQueue, fieldStateMap, isProgramStarted]);

  const availableOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return workOrders
      .filter((wo) => {
        if (assignedOtSet.has(wo.otCode)) return false;
        if (tankFilter !== 'Todos' && wo.tank !== tankFilter) return false;

        const mm = resolveMm001Binding(wo.archetypeCode, {
          phaseId: wo.phaseId,
          modality: wo.modality,
          name: wo.name,
          mmSystemGroup: wo.mmSystemGroup,
          mmProgramCodes: wo.mmProgramCodes,
          mmFrequencyCode: wo.mmFrequencyCode,
        });
        if (systemFilter !== 'Todos' && mm.mmSystemGroup !== systemFilter) return false;

        const st = fieldStateMap[wo.otCode];
        const status = getOrderStatus(st);
        const exp = evaluateOrderExpiry48h(wo, st, new Date(), isProgramStarted);
        const isInWindow = wo.startDate <= selectedDate && selectedDate <= wo.endDate;

        if (bankScope === 'en_ventana' && !isInWindow) return false;
        if (
          bankScope === 'urgentes' &&
          !exp.isExpiringUnder48h &&
          !exp.isOverdue &&
          !st?.needsReview
        ) {
          return false;
        }
        if (bankScope === 'pendientes' && status === 'Completada') return false;

        if (!q) return true;
        return (
          wo.otCode.toLowerCase().includes(q) ||
          wo.name.toLowerCase().includes(q) ||
          wo.edt.toLowerCase().includes(q) ||
          wo.phaseLabel.toLowerCase().includes(q) ||
          mm.mmProgramCodes.some((c) => c.toLowerCase().includes(q)) ||
          mm.mmSystemGroup.toLowerCase().includes(q) ||
          mm.mmSopSection.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const stA = fieldStateMap[a.otCode];
        const stB = fieldStateMap[b.otCode];
        const expA = evaluateOrderExpiry48h(a, stA, new Date(), isProgramStarted);
        const expB = evaluateOrderExpiry48h(b, stB, new Date(), isProgramStarted);
        const scoreA =
          (expA.isExpiringUnder48h || expA.isOverdue ? 4 : 0) +
          (stA?.needsReview ? 2 : 0) +
          (a.startDate <= selectedDate && selectedDate <= a.endDate ? 1 : 0);
        const scoreB =
          (expB.isExpiringUnder48h || expB.isOverdue ? 4 : 0) +
          (stB?.needsReview ? 2 : 0) +
          (b.startDate <= selectedDate && selectedDate <= b.endDate ? 1 : 0);
        if (scoreB !== scoreA) return scoreB - scoreA;
        return a.startDay - b.startDay || a.otCode.localeCompare(b.otCode);
      });
  }, [workOrders, assignedOtSet, tankFilter, systemFilter, bankScope, searchQuery, fieldStateMap, selectedDate, isProgramStarted]);

  const inWindowAvailableCount = useMemo(
    () =>
      workOrders.filter(
        (wo) =>
          !assignedOtSet.has(wo.otCode) &&
          wo.startDate <= selectedDate &&
          selectedDate <= wo.endDate
      ).length,
    [workOrders, assignedOtSet, selectedDate]
  );

  const urgentAvailableCount = useMemo(
    () =>
      workOrders.filter((wo) => {
        if (assignedOtSet.has(wo.otCode)) return false;
        const st = fieldStateMap[wo.otCode];
        const exp = evaluateOrderExpiry48h(wo, st, new Date(), isProgramStarted);
        return exp.isExpiringUnder48h || exp.isOverdue || Boolean(st?.needsReview);
      }).length,
    [workOrders, assignedOtSet, fieldStateMap, isProgramStarted]
  );

  const resetDragState = () => {
    setDraggedOtCode(null);
    setDragSourceZone(null);
    setIsOverQueueDropZone(false);
    setIsOverBankDropZone(false);
    setDropTargetIndex(null);
  };

  const handleDragStartBank = (e: DragEvent<HTMLElement>, otCode: string) => {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', otCode);
    setDraggedOtCode(otCode);
    setDragSourceZone('bank');
  };

  const handleDragStartQueue = (e: DragEvent<HTMLElement>, otCode: string) => {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', otCode);
    setDraggedOtCode(otCode);
    setDragSourceZone('queue');
  };

  const handleQueueContainerDragOver = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (!isOverQueueDropZone) setIsOverQueueDropZone(true);
  };

  const handleQueueContainerDrop = (e: DragEvent<HTMLElement>, insertAtIndex?: number) => {
    e.preventDefault();
    e.stopPropagation();
    const otFromTransfer = e.dataTransfer.getData('text/plain');
    const otCode = otFromTransfer || draggedOtCode;
    if (!otCode) {
      resetDragState();
      return;
    }

    const currentCodes = dailyQueue.map((entry) => entry.wo.otCode);
    const existingIdx = currentCodes.indexOf(otCode);

    if (existingIdx !== -1) {
      // Reordering inside today's queue
      const nextCodes = currentCodes.filter((c) => c !== otCode);
      const targetIdx =
        typeof insertAtIndex === 'number'
          ? Math.max(0, Math.min(nextCodes.length, insertAtIndex > existingIdx ? insertAtIndex - 1 : insertAtIndex))
          : nextCodes.length;
      nextCodes.splice(targetIdx, 0, otCode);
      onReorderDailyPlan(selectedDate, nextCodes);
    } else {
      // Assigning from bank into queue
      onAssignToDailyPlan(otCode, selectedDate, insertAtIndex);
    }

    resetDragState();
  };

  const handleBankContainerDragOver = (e: DragEvent<HTMLElement>) => {
    if (dragSourceZone !== 'queue') return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (!isOverBankDropZone) setIsOverBankDropZone(true);
  };

  const handleBankContainerDrop = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    const otFromTransfer = e.dataTransfer.getData('text/plain');
    const otCode = otFromTransfer || draggedOtCode;
    if (otCode && assignedOtSet.has(otCode)) {
      onRemoveFromDailyPlan(otCode);
    }
    resetDragState();
  };

  const handleMoveQueueItem = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= dailyQueue.length) return;
    const codes = dailyQueue.map((entry) => entry.wo.otCode);
    const [item] = codes.splice(index, 1);
    codes.splice(nextIdx, 0, item);
    onReorderDailyPlan(selectedDate, codes);
  };

  const isViewingToday = selectedDate === todayYmd;

  return (
    <div className="min-w-0 space-y-4">
      {/* Top Planner Control Bar */}
      <section className="rounded-lg border border-slate-200 bg-white px-4 py-3.5 sm:px-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <CalendarCheck className="h-4 w-4 shrink-0 text-sky-700" />
              <h3 className="text-sm font-bold text-slate-900">
                Planificador Diario de Actividades (Asignación y Prioridad en Campo)
              </h3>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Planificador:{' '}
              <strong className="text-slate-900">{INSTITUTIONAL_META.planificador}</strong> ·{' '}
              Arrastre órdenes hacia la lista del día o use <strong className="text-slate-800">+ Asignar</strong>.
              El orden definido para hoy (<span className="font-mono font-semibold text-sky-800">{todayYmd}</span>)
              prioriza automáticamente la vista de <strong className="text-slate-800">Seguimiento y Progreso</strong>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <span>Fecha:</span>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => {
                  if (e.target.value) setSelectedDate(e.target.value);
                }}
                aria-label="Fecha del planificador diario"
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-900 focus:border-sky-600 focus:outline-none"
              />
            </label>

            {!isViewingToday && (
              <button
                type="button"
                onClick={() => setSelectedDate(todayYmd)}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-sky-600 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-900 hover:bg-sky-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Volver a Hoy ({todayYmd})
              </button>
            )}

            <button
              type="button"
              onClick={() => onAutoPopulateDailyPlan(selectedDate)}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-sky-800"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Cargar Programadas del Día
            </button>

            <button
              type="button"
              onClick={() => {
                if (onOpenRouteOptimizer) {
                  onOpenRouteOptimizer();
                } else {
                  handleApplyInlineOptimizedRoute();
                }
              }}
              title="Optimizar orden de OT según proximidad geográfica de tanques T-23-01 a T-23-08 y expiración < 48h"
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-indigo-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-800"
            >
              <Route className="h-3.5 w-3.5" />
              Optimización de Ruta
            </button>

            {dailyQueue.length > 0 && (
              <button
                type="button"
                onClick={() => onClearDailyPlanForDate(selectedDate)}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-rose-600 hover:text-rose-700"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Vaciar Día
              </button>
            )}
          </div>
        </div>

        {/* Summary Metrics Strip (Tabular Numerals, Zero Pills) */}
        <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 text-xs sm:grid-cols-4 tabular-nums">
          <div>
            <div className="text-[11px] font-medium text-slate-500">
              {isViewingToday ? 'Priorizadas Hoy' : `Asignadas (${selectedDate})`}
            </div>
            <div className="mt-0.5 font-mono text-base font-bold text-slate-900">
              {dailyQueue.length} OT
            </div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500">Carga Comprometida</div>
            <div className="mt-0.5 font-mono text-base font-bold text-sky-700">
              {queueMetrics.totalHh.toLocaleString('es-VE')} HH
            </div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500">Avance del Plan Diario</div>
            <div className="mt-0.5 font-mono text-base font-bold text-emerald-700">
              {queueMetrics.completed} Comp. · {queueMetrics.inProgress} Ejec.
            </div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500">Vencimiento Crítico (&lt;48h)</div>
            <div
              className={`mt-0.5 font-mono text-base font-bold ${
                queueMetrics.critical48h > 0 ? 'text-rose-700' : 'text-slate-700'
              }`}
            >
              {queueMetrics.critical48h} OT
            </div>
          </div>
        </div>

        {/* Inline Geographic Proximity & <48h Route Suggestion Strip */}
        {inlineRouteSuggestion.steps.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-xs">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-semibold text-indigo-950">
                <Route className="h-3.5 w-3.5 shrink-0 text-indigo-700" />
                <span>
                  Ruta Sugerida ({inlineRouteSuggestion.scopeUsed === 'cola_diaria' ? 'Cola del Día' : 'Ventana Activa'}):
                </span>
                <span className="font-mono text-[11px] font-bold text-indigo-800">
                  {inlineRouteSuggestion.optimizedMetrics.tankOrderSequence.join(' → ')}
                </span>
              </div>
              <div className="mt-0.5 text-[11px] text-indigo-900/90 tabular-nums">
                {inlineRouteSuggestion.steps.length} OT · Recorrido:{' '}
                <strong className="font-mono">
                  {inlineRouteSuggestion.optimizedMetrics.totalDistanceMeters} m
                </strong>{' '}
                ({inlineRouteSuggestion.optimizedMetrics.totalTransitMinutes} min tránsito) ·{' '}
                {inlineRouteSuggestion.steps.filter((s) => s.criticality.isOverdueOr48h).length}{' '}
                urgentes (&lt;48h / vencidas) priorizadas
                {inlineRouteSuggestion.distanceSavedMeters > 0
                  ? ` · Ahorro de ${inlineRouteSuggestion.distanceSavedMeters} m`
                  : ''}
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
              {onOpenRouteOptimizer && (
                <button
                  type="button"
                  onClick={onOpenRouteOptimizer}
                  className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-indigo-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-indigo-900 hover:bg-indigo-100"
                >
                  Mapa T-23-01..08
                </button>
              )}
              <button
                type="button"
                onClick={handleApplyInlineOptimizedRoute}
                className="inline-flex items-center gap-1 whitespace-nowrap rounded bg-indigo-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-indigo-800"
              >
                Aplicar Orden Óptimo
              </button>
            </div>
          </div>
        )}
      </section>

      {!isViewingToday && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-950">
          <span>
            Está editando la planificación del <strong className="font-mono">{selectedDate}</strong>.
            El módulo <strong>Seguimiento y Progreso</strong> prioriza automáticamente las tareas asignadas al día en curso (<strong className="font-mono">{todayYmd}</strong>).
          </span>
          <button
            type="button"
            onClick={() => setSelectedDate(todayYmd)}
            className="shrink-0 whitespace-nowrap font-bold text-amber-900 underline hover:text-amber-950"
          >
            Cambiar a Hoy ({todayYmd})
          </button>
        </div>
      )}

      {/* Main 2-Column Drag & Drop Workspace */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        {/* LEFT COLUMN: Available Work Orders Bank */}
        <section
          aria-label="Banco de órdenes de trabajo disponibles"
          onDragOver={handleBankContainerDragOver}
          onDragLeave={() => setIsOverBankDropZone(false)}
          onDrop={handleBankContainerDrop}
          className={`min-w-0 rounded-lg border bg-white transition-colors lg:col-span-6 ${
            isOverBankDropZone
              ? 'border-sky-600 ring-2 ring-sky-200'
              : 'border-slate-200'
          }`}
        >
          <div className="border-b border-slate-200 px-4 py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Órdenes Disponibles ({availableOrders.length})
              </h4>
              <span className="text-[11px] text-slate-500 tabular-nums">
                Arrastre hacia la derecha o pulse Asignar
              </span>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <div className="relative min-w-[180px] flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar OT, EDT o actividad..."
                  className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
                />
              </div>

              <select
                value={tankFilter}
                onChange={(e) => setTankFilter(e.target.value as 'Todos' | TankId)}
                aria-label="Filtrar órdenes disponibles por tanque"
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
              >
                <option value="Todos">Todos Tanques</option>
                {INSTITUTIONAL_META.tanques.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>

              <select
                value={systemFilter}
                onChange={(e) => setSystemFilter(e.target.value as 'Todos' | MmSystemCode)}
                aria-label="Filtrar órdenes disponibles por sistema MM-001"
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
              >
                <option value="Todos">Todos Sistemas</option>
                {(Object.keys(MM001_SYSTEM_LABELS) as MmSystemCode[]).map((sys) => (
                  <option key={sys} value={sys}>
                    {sys}
                  </option>
                ))}
              </select>
            </div>

            <div className="mt-2.5 flex flex-wrap gap-1 rounded-md border border-slate-200 bg-slate-50 p-1">
              {(
                [
                  { id: 'todas', label: 'Todas' },
                  { id: 'en_ventana', label: `En Ventana (${inWindowAvailableCount})` },
                  { id: 'urgentes', label: `Urgentes / Rev. (${urgentAvailableCount})` },
                  { id: 'pendientes', label: 'Sin Completar' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setBankScope(tab.id)}
                  className={`whitespace-nowrap rounded px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    bankScope === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-[560px] divide-y divide-slate-200 overflow-y-auto">
            {availableOrders.length === 0 ? (
              <div className="px-4 py-10 text-center text-xs text-slate-500">
                No hay órdenes disponibles para los filtros actuales o ya fueron asignadas al plan del día.
              </div>
            ) : (
              availableOrders.map((wo) => {
                const arch = archetypeByCode.get(wo.archetypeCode);
                const state = fieldStateMap[wo.otCode];
                const status = getOrderStatus(state);
                const exp = evaluateOrderExpiry48h(wo, state, new Date(), isProgramStarted);
                const isInWindow = wo.startDate <= selectedDate && selectedDate <= wo.endDate;
                const isDragging = draggedOtCode === wo.otCode;

                return (
                  <div
                    key={wo.otCode}
                    draggable
                    onDragStart={(e) => handleDragStartBank(e, wo.otCode)}
                    onDragEnd={resetDragState}
                    className={`flex items-start justify-between gap-3 px-4 py-3 transition-colors hover:bg-slate-50 ${
                      isDragging ? 'bg-sky-50 opacity-50' : ''
                    } cursor-grab active:cursor-grabbing`}
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-2.5">
                      <GripVertical
                        aria-hidden="true"
                        className="mt-0.5 h-4 w-4 shrink-0 text-slate-400"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs tabular-nums">
                          <button
                            type="button"
                            onClick={() => onSelectWorkOrder(wo)}
                            className="font-mono font-bold text-sky-700 hover:underline"
                          >
                            {wo.otCode}
                          </button>
                          <span className="text-slate-300">·</span>
                          <span className="font-mono font-semibold text-slate-700">{wo.tank}</span>
                          <span className="text-slate-300">·</span>
                          <span className="font-mono text-slate-600">EDT {wo.edt}</span>
                          <span className="text-slate-300">·</span>
                          <span className="font-mono font-semibold text-slate-800">{wo.hh} HH</span>
                          <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-indigo-800">
                            {resolveMm001Binding(wo.archetypeCode, {
                              phaseId: wo.phaseId,
                              modality: wo.modality,
                              name: wo.name,
                              mmSystemGroup: wo.mmSystemGroup,
                              mmProgramCodes: wo.mmProgramCodes,
                              mmFrequencyCode: wo.mmFrequencyCode,
                            }).mmProgramCodes[0]}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => onSelectWorkOrder(wo)}
                          className="mt-0.5 block w-full truncate text-left text-xs font-semibold text-slate-900 hover:text-sky-800"
                        >
                          {arch?.shortName ?? wo.name}
                        </button>

                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 tabular-nums">
                          <span>
                            {wo.startDate} → {wo.endDate}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span
                            className={
                              status === 'Completada'
                                ? 'font-semibold text-emerald-700'
                                : status === 'En Ejecución'
                                  ? 'font-semibold text-sky-700'
                                  : 'text-slate-600'
                            }
                          >
                            {status}
                          </span>
                          {isInWindow && (
                            <>
                              <span className="text-slate-300">·</span>
                              <span className="font-semibold text-emerald-700">
                                Programada hoy
                              </span>
                            </>
                          )}
                          {(exp.isExpiringUnder48h || exp.isOverdue) && (
                            <>
                              <span className="text-slate-300">·</span>
                              <span className="inline-flex items-center gap-1 font-bold text-rose-700">
                                <AlertTriangle className="h-3 w-3" />
                                {exp.urgencyLabel}
                              </span>
                            </>
                          )}
                          {state?.needsReview && (
                            <>
                              <span className="text-slate-300">·</span>
                              <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                                <Flag className="h-3 w-3" />
                                En Revisión
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onAssignToDailyPlan(wo.otCode, selectedDate)}
                      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-sky-600 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-sky-800 transition-colors hover:bg-sky-700 hover:text-white"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Asignar
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* RIGHT COLUMN: Daily Prioritized Drop Zone */}
        <section
          aria-label="Agenda priorizada del día"
          onDragOver={handleQueueContainerDragOver}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) {
              setIsOverQueueDropZone(false);
              setDropTargetIndex(null);
            }
          }}
          onDrop={(e) => handleQueueContainerDrop(e)}
          className={`min-w-0 rounded-lg border bg-white transition-colors lg:col-span-6 ${
            isOverQueueDropZone
              ? 'border-sky-600 bg-sky-50/30 ring-2 ring-sky-200'
              : 'border-slate-200'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3.5">
            <div className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 shrink-0 text-sky-700" />
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                {isViewingToday
                  ? `Cola Priorizada de Hoy · ${selectedDate}`
                  : `Cola Priorizada · ${selectedDate}`}
              </h4>
            </div>
            <span className="font-mono text-[11px] font-semibold text-sky-800 tabular-nums">
              {dailyQueue.length} OT · {queueMetrics.totalHh.toLocaleString('es-VE')} HH
            </span>
          </div>

          {dailyQueue.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 text-sky-700">
                <CalendarCheck className="h-5 w-5" />
              </div>
              <h5 className="mt-3 text-sm font-bold text-slate-900">
                Sin actividades asignadas para {isViewingToday ? 'hoy' : selectedDate}
              </h5>
              <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-600">
                Arrastre órdenes desde la columna izquierda hasta aquí o cargue automáticamente
                las órdenes vigentes en el cronograma de hoy.
              </p>
              <button
                type="button"
                onClick={() => onAutoPopulateDailyPlan(selectedDate)}
                className="mt-4 inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-sky-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-800"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Cargar Actividades Programadas
              </button>
            </div>
          ) : (
            <div className="max-h-[600px] divide-y divide-slate-200 overflow-y-auto">
              {dailyQueue.map(({ wo, priorityRank }, idx) => {
                const arch = archetypeByCode.get(wo.archetypeCode);
                const state = fieldStateMap[wo.otCode];
                const status = getOrderStatus(state);
                const prog = arch
                  ? getOrderProgress(arch, state)
                  : { checked: 0, total: 0, signatures: 0 };
                const pct = prog.total > 0 ? Math.round((prog.checked / prog.total) * 100) : 0;
                const exp = evaluateOrderExpiry48h(wo, state, new Date(), isProgramStarted);
                const isDragging = draggedOtCode === wo.otCode;
                const isDropHere = dropTargetIndex === idx;

                return (
                  <div
                    key={wo.otCode}
                    draggable
                    onDragStart={(e) => handleDragStartQueue(e, wo.otCode)}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      e.dataTransfer.dropEffect = 'move';
                      setIsOverQueueDropZone(true);
                      if (dropTargetIndex !== idx) setDropTargetIndex(idx);
                    }}
                    onDrop={(e) => handleQueueContainerDrop(e, idx)}
                    onDragEnd={resetDragState}
                    className={`flex items-start justify-between gap-3 px-4 py-3 transition-colors ${
                      isDropHere
                        ? 'border-t-2 border-t-sky-600 bg-sky-50/70'
                        : isDragging
                          ? 'bg-slate-100 opacity-50'
                          : 'hover:bg-slate-50/80'
                    } cursor-grab active:cursor-grabbing`}
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-2.5">
                      <div className="flex shrink-0 flex-col items-center pt-0.5">
                        <GripVertical aria-hidden="true" className="h-4 w-4 text-slate-400" />
                        <span className="mt-1 font-mono text-[11px] font-bold text-sky-800 tabular-nums">
                          #{priorityRank}
                        </span>
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs tabular-nums">
                          <button
                            type="button"
                            onClick={() => onSelectWorkOrder(wo)}
                            className="font-mono font-bold text-sky-700 hover:underline"
                          >
                            {wo.otCode}
                          </button>
                          <span className="text-slate-300">·</span>
                          <span className="font-mono font-semibold text-slate-800">{wo.tank}</span>
                          <span className="text-slate-300">·</span>
                          <span className="font-mono text-slate-600">{wo.hh} HH</span>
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
                          <span className="text-slate-300">·</span>
                          <span
                            className={`inline-flex items-center gap-1 font-semibold ${
                              status === 'Completada'
                                ? 'text-emerald-700'
                                : status === 'En Ejecución'
                                  ? 'text-sky-700'
                                  : 'text-slate-600'
                            }`}
                          >
                            {status === 'Completada' && <CheckCircle2 className="h-3 w-3" />}
                            {status}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => onSelectWorkOrder(wo)}
                          className="mt-0.5 block w-full truncate text-left text-xs font-bold text-slate-900 hover:text-sky-800"
                        >
                          {arch?.shortName ?? wo.name}
                        </button>

                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 tabular-nums">
                          <span>
                            Pasos: <strong className="text-slate-800">{prog.checked}/{prog.total}</strong> ({pct}%)
                          </span>
                          <span className="text-slate-300">·</span>
                          <span>
                            Firmas: <strong className="text-slate-800">{prog.signatures}/4</strong>
                          </span>
                          {(exp.isExpiringUnder48h || exp.isOverdue) && (
                            <>
                              <span className="text-slate-300">·</span>
                              <span className="font-bold text-rose-700">{exp.urgencyLabel}</span>
                            </>
                          )}
                          {state?.needsReview && (
                            <>
                              <span className="text-slate-300">·</span>
                              <span className="font-semibold text-amber-700">En Revisión</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveQueueItem(idx, -1)}
                        title="Subir prioridad"
                        aria-label={`Subir prioridad de ${wo.otCode}`}
                        className="rounded border border-slate-200 bg-white p-1.5 text-slate-600 transition-colors hover:border-sky-600 hover:text-sky-700 disabled:opacity-35"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === dailyQueue.length - 1}
                        onClick={() => handleMoveQueueItem(idx, 1)}
                        title="Bajar prioridad"
                        aria-label={`Bajar prioridad de ${wo.otCode}`}
                        className="rounded border border-slate-200 bg-white p-1.5 text-slate-600 transition-colors hover:border-sky-600 hover:text-sky-700 disabled:opacity-35"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveFromDailyPlan(wo.otCode)}
                        title="Quitar del plan diario"
                        aria-label={`Quitar ${wo.otCode} del plan diario`}
                        className="rounded border border-slate-200 bg-white p-1.5 text-slate-500 transition-colors hover:border-rose-600 hover:text-rose-700"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}

              {isOverQueueDropZone && draggedOtCode && !assignedOtSet.has(draggedOtCode) && (
                <div className="border-t border-dashed border-sky-400 bg-sky-50/70 px-4 py-3 text-center text-xs font-semibold text-sky-800">
                  Suelte aquí para añadir <span className="font-mono">{draggedOtCode}</span> al plan del día
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
