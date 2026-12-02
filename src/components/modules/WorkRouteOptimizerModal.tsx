import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Compass,
  Clock,
  Layers,
  MapPin,
  Route,
  ShieldAlert,
  Sparkles,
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
  getOrderStatus,
} from '../../types/fieldState';
import {
  RouteOptimizationMode,
  RouteTaskScope,
  YARD_DISTANCE_METERS,
  YARD_NODES,
  YardLocationId,
  getPendingCandidatesForScope,
  optimizeWorkRoute,
} from '../../utils/workRouteOptimizer';
import { resolveMm001Binding } from '../../data/mmMantApi001Catalog';

interface WorkRouteOptimizerModalProps {
  isOpen: boolean;
  initialDate: string;
  todayYmd: string;
  workOrders: WorkOrder[];
  archetypes: ActivityArchetype[];
  fieldStateMap: FieldStateMap;
  suppressPopupEscape?: boolean;
  onSelectWorkOrder: (wo: WorkOrder) => void;
  onApplyRoute: (dateYmd: string, orderedPendingOtCodes: string[]) => void;
  onClose: () => void;
}

function getTankNodeColors(
  count: number,
  peakCriticality: number
): { fill: string; stroke: string; badgeBg: string; text: string } {
  if (count === 0) {
    return {
      fill: '#f8fafc',
      stroke: '#cbd5e1',
      badgeBg: '#94a3b8',
      text: '#64748b',
    };
  }
  if (peakCriticality >= 62) {
    return {
      fill: '#fff1f2',
      stroke: '#e11d48',
      badgeBg: '#be123c',
      text: '#881337',
    };
  }
  if (peakCriticality >= 40) {
    return {
      fill: '#fffbeb',
      stroke: '#d97706',
      badgeBg: '#b45309',
      text: '#78350f',
    };
  }
  return {
    fill: '#f0f9ff',
    stroke: '#0284c7',
    badgeBg: '#0369a1',
    text: '#0c4a6e',
  };
}

function getCriticalityStyle(level: 'Extrema' | 'Alta' | 'Media' | 'Normal') {
  switch (level) {
    case 'Extrema':
      return 'border-rose-300 bg-rose-50 text-rose-900';
    case 'Alta':
      return 'border-amber-300 bg-amber-50 text-amber-900';
    case 'Media':
      return 'border-sky-300 bg-sky-50 text-sky-900';
    default:
      return 'border-slate-200 bg-slate-50 text-slate-700';
  }
}

export function WorkRouteOptimizerModal({
  isOpen,
  initialDate,
  todayYmd,
  workOrders,
  archetypes,
  fieldStateMap,
  suppressPopupEscape = false,
  onSelectWorkOrder,
  onApplyRoute,
  onClose,
}: WorkRouteOptimizerModalProps) {
  const [targetDate, setTargetDate] = useState<string>(initialDate);
  const [mode, setMode] = useState<RouteOptimizationMode>('balanceado');
  const [scope, setScope] = useState<RouteTaskScope>(() => {
    const { dailyPending } = getPendingCandidatesForScope(
      workOrders,
      fieldStateMap,
      initialDate,
      'cola_diaria'
    );
    return dailyPending.length > 0 ? 'cola_diaria' : 'ventana_dia';
  });

  // Sync initialDate when modal opens
  useEffect(() => {
    if (!isOpen) return;
    setTargetDate(initialDate);
    const { dailyPending } = getPendingCandidatesForScope(
      workOrders,
      fieldStateMap,
      initialDate,
      'cola_diaria'
    );
    setScope(dailyPending.length > 0 ? 'cola_diaria' : 'ventana_dia');
  }, [isOpen, initialDate, workOrders, fieldStateMap]);

  // Escape handler respecting parent/child modal hierarchy
  useEffect(() => {
    if (!isOpen || suppressPopupEscape) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, suppressPopupEscape, onClose]);

  const result = useMemo(
    () =>
      optimizeWorkRoute({
        workOrders,
        archetypes,
        fieldStateMap,
        targetDate,
        mode,
        scope,
      }),
    [workOrders, archetypes, fieldStateMap, targetDate, mode, scope]
  );

  // Nearest active date with pending orders for quick navigation when a date has 0 tasks
  const nearestActiveDate = useMemo(() => {
    if (result.steps.length > 0) return null;
    const activeDates = workOrders
      .filter((wo) => getOrderStatus(fieldStateMap[wo.otCode]) !== 'Completada')
      .map((wo) => wo.startDate)
      .sort();
    if (activeDates.length === 0) return null;
    const futureOrToday = activeDates.find((d) => d >= targetDate);
    return futureOrToday ?? activeDates[0];
  }, [result.steps.length, workOrders, fieldStateMap, targetDate]);

  // Build unique tank-to-tank transition legs for SVG path rendering
  const transitionLegs = useMemo(() => {
    const legs: Array<{
      from: YardLocationId;
      to: YardLocationId;
      legNumber: number;
      distanceMeters: number;
    }> = [];
    let current: YardLocationId = 'BASE';
    result.steps.forEach((step) => {
      if (current !== step.wo.tank) {
        legs.push({
          from: current,
          to: step.wo.tank,
          legNumber: legs.length + 1,
          distanceMeters: step.distanceFromPrevMeters,
        });
        current = step.wo.tank;
      }
    });
    return legs;
  }, [result.steps]);

  if (!isOpen) return null;

  const tankIds: TankId[] = INSTITUTIONAL_META.tanques;

  return (
    <div
      className="sgm-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="route-optimizer-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sgm-modal-panel max-w-6xl bg-slate-50">
        {/* Modal Header */}
        <header className="sgm-modal-header-light">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-700 text-white">
              <Route className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="route-optimizer-title"
                className="text-sm font-bold text-slate-900 sm:text-base"
              >
                Optimización de Ruta de Trabajo en Patio — Planta Guatire
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                Secuenciación lógica según proximidad física entre cubetos (T-23-01 a T-23-08),
                precedencias EDT y criticidad operativa API 653.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar optimizador de ruta"
            className="sgm-close-btn"
          >
            <X className="h-5 w-5 sm:h-4 sm:w-4" />
          </button>
        </header>

        {/* Controls Bar */}
        <div className="border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Date & Source */}
            <div className="flex flex-wrap items-center gap-2.5">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <Calendar className="h-3.5 w-3.5 text-indigo-700" />
                <span>Día:</span>
                <input
                  type="date"
                  value={targetDate}
                  onChange={(e) => {
                    if (e.target.value) setTargetDate(e.target.value);
                  }}
                  aria-label="Fecha a optimizar"
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs font-semibold text-slate-900 focus:border-indigo-600 focus:outline-none"
                />
              </label>

              {targetDate !== todayYmd && (
                <button
                  type="button"
                  onClick={() => setTargetDate(todayYmd)}
                  className="rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
                >
                  Hoy ({todayYmd})
                </button>
              )}

              <div className="flex rounded-md border border-slate-300 bg-slate-50 p-0.5">
                <button
                  type="button"
                  onClick={() => setScope('cola_diaria')}
                  className={`whitespace-nowrap rounded px-2.5 py-1 text-xs font-semibold transition-colors tabular-nums ${
                    scope === 'cola_diaria'
                      ? 'bg-indigo-700 text-white'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  Plan Diario ({result.dailyQueuePendingCount})
                </button>
                <button
                  type="button"
                  onClick={() => setScope('ventana_dia')}
                  className={`whitespace-nowrap rounded px-2.5 py-1 text-xs font-semibold transition-colors tabular-nums ${
                    scope === 'ventana_dia'
                      ? 'bg-indigo-700 text-white'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  Ventana del Día ({result.windowPendingCount})
                </button>
              </div>
            </div>

            {/* Optimization Criterion */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Criterio:
              </span>
              <div className="flex flex-wrap rounded-md border border-slate-300 bg-slate-50 p-0.5">
                {(
                  [
                    { id: 'balanceado', label: 'Balanceado (Proximidad + Criticidad)' },
                    { id: 'criticidad', label: 'Criticidad Máxima' },
                    { id: 'proximidad', label: 'Menor Distancia' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setMode(opt.id)}
                    className={`whitespace-nowrap rounded px-2.5 py-1 text-xs font-semibold transition-colors ${
                      mode === opt.id
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-700 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="sgm-modal-body">
          {result.steps.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-slate-100 text-indigo-700">
                <Compass className="h-6 w-6" />
              </div>
              <h3 className="mt-3 text-sm font-bold text-slate-900">
                No hay tareas pendientes en{' '}
                {scope === 'cola_diaria' ? 'el Plan Diario' : 'la ventana del cronograma'} para{' '}
                <span className="font-mono">{targetDate}</span>
              </h3>
              <p className="mt-1 max-w-md text-xs text-slate-600">
                {scope === 'cola_diaria' && result.windowPendingCount > 0
                  ? `Existen ${result.windowPendingCount} órdenes pendientes programadas para este día en el cronograma general.`
                  : 'Seleccione otro origen de tareas o navegue a una fecha dentro de la campaña de mantenimiento.'}
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                {scope === 'cola_diaria' && result.windowPendingCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setScope('ventana_dia')}
                    className="inline-flex items-center gap-1.5 rounded-md bg-indigo-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-800"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Optimizar Ventana del Día ({result.windowPendingCount} OT)
                  </button>
                )}
                {nearestActiveDate && (
                  <button
                    type="button"
                    onClick={() => {
                      setTargetDate(nearestActiveDate);
                      setScope('ventana_dia');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:border-indigo-600 hover:text-indigo-700"
                  >
                    <Calendar className="h-3.5 w-3.5 text-indigo-700" />
                    Ir al día activo más cercano ({nearestActiveDate})
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Comparative Metrics KPI Strip */}
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 tabular-nums">
                <div className="rounded-lg border border-slate-200 bg-white p-3.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                    <span>Recorrido Estimado</span>
                    <MapPin className="h-3.5 w-3.5 text-indigo-600" />
                  </div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="font-mono text-lg font-bold text-slate-900">
                      {result.optimizedMetrics.totalDistanceMeters} m
                    </span>
                    {result.distanceSavedMeters > 0 ? (
                      <span className="font-mono text-xs font-bold text-emerald-700">
                        -{result.distanceSavedMeters} m (-{result.distanceSavedPct}%)
                      </span>
                    ) : (
                      <span className="text-[11px] font-semibold text-emerald-700">
                        Trayecto mínimo
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    Orden previo: {result.baselineMetrics.totalDistanceMeters} m
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-3.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                    <span>Cambios de Tanque</span>
                    <Layers className="h-3.5 w-3.5 text-sky-600" />
                  </div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="font-mono text-lg font-bold text-slate-900">
                      {result.optimizedMetrics.tankSwitches}
                    </span>
                    {result.switchesSaved > 0 && (
                      <span className="font-mono text-xs font-bold text-emerald-700">
                        -{result.switchesSaved} mov.
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    Sin ruta: {result.baselineMetrics.tankSwitches} movilizaciones
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-3.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                    <span>Tiempo de Traslado</span>
                    <Clock className="h-3.5 w-3.5 text-amber-600" />
                  </div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="font-mono text-lg font-bold text-slate-900">
                      {result.optimizedMetrics.totalTransitMinutes} min
                    </span>
                    {result.minutesSaved > 0 && (
                      <span className="font-mono text-xs font-bold text-emerald-700">
                        -{result.minutesSaved} min
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    ~24 m/min con equipos y herramientas
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-3.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                    <span>Carga y Criticidad</span>
                    <ShieldAlert className="h-3.5 w-3.5 text-rose-600" />
                  </div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="font-mono text-lg font-bold text-slate-900">
                      {result.optimizedMetrics.totalTasks} OT
                    </span>
                    <span className="font-mono text-xs font-bold text-sky-700">
                      {result.optimizedMetrics.totalHh.toLocaleString('es-VE')} HH
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    {result.optimizedMetrics.criticalEarlySharePct}% críticas en primer bloque
                  </div>
                </div>
              </div>

              {/* 2-Column Workspace: Left Tank Yard Schematic + Right Ordered Steps */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                {/* LEFT: Interactive Tank Yard Proximity Topology */}
                <section className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 lg:col-span-5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                        Mapa Esquemático de Proximidad del Patio
                      </h3>
                      <span className="font-mono text-[11px] font-semibold text-indigo-700">
                        3 Áreas · 8 Tanques
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Agrupa frentes cercanos por cubeto (<strong className="text-slate-700">Diésel T-23-01/02</strong>,{' '}
                      <strong className="text-slate-700">Gasolina T-23-03..07</strong> y{' '}
                      <strong className="text-slate-700">Recuperación T-23-08</strong>).
                    </p>

                    <div className="mt-3 overflow-hidden rounded-lg border border-slate-200 bg-slate-50/70 p-2">
                      <svg
                        viewBox="0 0 555 278"
                        className="h-auto w-full select-none"
                        role="img"
                        aria-label="Diagrama esquemático de distancias y secuencia optimizada entre los 8 tanques de Planta Guatire"
                      >
                        <defs>
                          <marker
                            id="route-arrow-head"
                            viewBox="0 0 10 10"
                            refX="8"
                            refY="5"
                            markerWidth="6"
                            markerHeight="6"
                            orient="auto-start-reverse"
                          >
                            <path d="M 0 1 L 10 5 L 0 9 z" fill="#4338ca" />
                          </marker>
                        </defs>

                        {/* Containment Berm / Sector Labels */}
                        <rect
                          x="18"
                          y="20"
                          width="116"
                          height="242"
                          rx="10"
                          fill="#f1f5f9"
                          stroke="#cbd5e1"
                          strokeDasharray="4 3"
                        />
                        <text
                          x="76"
                          y="38"
                          textAnchor="middle"
                          fontSize="9"
                          fontWeight="700"
                          fill="#475569"
                        >
                          PAÑOL Y SIAHO
                        </text>

                        <rect
                          x="150"
                          y="20"
                          width="230"
                          height="82"
                          rx="10"
                          fill="#fffbeb"
                          stroke="#fcd34d"
                          strokeDasharray="4 3"
                        />
                        <text
                          x="265"
                          y="34"
                          textAnchor="middle"
                          fontSize="8.5"
                          fontWeight="700"
                          fill="#92400e"
                        >
                          CUBETO DIÉSEL (CÓNICO · T-23-01 / T-23-02)
                        </text>

                        <rect
                          x="150"
                          y="108"
                          width="390"
                          height="154"
                          rx="10"
                          fill="#f8fafc"
                          stroke="#cbd5e1"
                          strokeDasharray="4 3"
                        />
                        <text
                          x="426"
                          y="250"
                          textAnchor="middle"
                          fontSize="8.5"
                          fontWeight="700"
                          fill="#334155"
                        >
                          CUBETO GASOLINA (T-23-03..07) &amp; RECUP. (T-23-08)
                        </text>

                        {/* Physical Distance Reference Edges */}
                        {(
                          [
                            ['BASE', 'T-23-01'],
                            ['BASE', 'T-23-04'],
                            ['BASE', 'T-23-08'],
                            ['T-23-01', 'T-23-02'],
                            ['T-23-02', 'T-23-03'],
                            ['T-23-03', 'T-23-06'],
                            ['T-23-04', 'T-23-05'],
                            ['T-23-05', 'T-23-06'],
                            ['T-23-05', 'T-23-07'],
                            ['T-23-08', 'T-23-07'],
                          ] as Array<[YardLocationId, YardLocationId]>
                        ).map(([a, b]) => {
                          const na = YARD_NODES[a];
                          const nb = YARD_NODES[b];
                          const mx = (na.x + nb.x) / 2;
                          const my = (na.y + nb.y) / 2;
                          const dist = YARD_DISTANCE_METERS[a][b];
                          return (
                            <g key={`${a}-${b}`}>
                              <line
                                x1={na.x}
                                y1={na.y}
                                x2={nb.x}
                                y2={nb.y}
                                stroke="#cbd5e1"
                                strokeWidth="1.4"
                                strokeDasharray="3 3"
                              />
                              <rect
                                x={mx - 15}
                                y={my - 7}
                                width="30"
                                height="13"
                                rx="3"
                                fill="#ffffff"
                                stroke="#e2e8f0"
                              />
                              <text
                                x={mx}
                                y={my + 2.5}
                                textAnchor="middle"
                                fontSize="8"
                                fontWeight="600"
                                fill="#64748b"
                              >
                                {dist}m
                              </text>
                            </g>
                          );
                        })}

                        {/* Active Optimized Route Legs */}
                        {transitionLegs.map((leg) => {
                          const fromNode = YARD_NODES[leg.from];
                          const toNode = YARD_NODES[leg.to];
                          const dx = toNode.x - fromNode.x;
                          const dy = toNode.y - fromNode.y;
                          const len = Math.hypot(dx, dy) || 1;
                          // Offset endpoints so arrows sit cleanly outside circle rims
                          const startPad = leg.from === 'BASE' ? 22 : 24;
                          const endPad = 26;
                          const x1 = fromNode.x + (dx / len) * startPad;
                          const y1 = fromNode.y + (dy / len) * startPad;
                          const x2 = toNode.x - (dx / len) * endPad;
                          const y2 = toNode.y - (dy / len) * endPad;
                          // Slight normal curve offset to prevent overlap with reference labels
                          const nx = (-dy / len) * 12;
                          const ny = (dx / len) * 12;
                          const cx = (x1 + x2) / 2 + nx;
                          const cy = (y1 + y2) / 2 + ny;

                          return (
                            <g key={`leg-${leg.legNumber}-${leg.from}-${leg.to}`}>
                              <path
                                d={`M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`}
                                fill="none"
                                stroke="#4338ca"
                                strokeWidth="2.6"
                                markerEnd="url(#route-arrow-head)"
                              />
                              <circle
                                cx={cx}
                                cy={cy}
                                r="9"
                                fill="#4338ca"
                                stroke="#ffffff"
                                strokeWidth="1.5"
                              />
                              <text
                                x={cx}
                                y={cy + 3}
                                textAnchor="middle"
                                fontSize="9"
                                fontWeight="700"
                                fill="#ffffff"
                              >
                                {leg.legNumber}
                              </text>
                            </g>
                          );
                        })}

                        {/* BASE Node */}
                        <g>
                          <circle
                            cx={YARD_NODES.BASE.x}
                            cy={YARD_NODES.BASE.y}
                            r="22"
                            fill="#0f172a"
                            stroke="#38bdf8"
                            strokeWidth="2"
                          />
                          <text
                            x={YARD_NODES.BASE.x}
                            y={YARD_NODES.BASE.y - 2}
                            textAnchor="middle"
                            fontSize="9"
                            fontWeight="700"
                            fill="#ffffff"
                          >
                            BASE
                          </text>
                          <text
                            x={YARD_NODES.BASE.x}
                            y={YARD_NODES.BASE.y + 9}
                            textAnchor="middle"
                            fontSize="7.5"
                            fontWeight="600"
                            fill="#bae6fd"
                          >
                            INICIO
                          </text>
                        </g>

                        {/* 8 Guatire Tank Nodes */}
                        {tankIds.map((tankId) => {
                          const node = YARD_NODES[tankId];
                          const info = result.tankTaskBreakdown[tankId];
                          const colors = getTankNodeColors(info.count, info.peakCriticality);
                          return (
                            <g key={tankId}>
                              <circle
                                cx={node.x}
                                cy={node.y}
                                r="22"
                                fill={colors.fill}
                                stroke={colors.stroke}
                                strokeWidth="2.2"
                              />
                              <text
                                x={node.x}
                                y={node.y - 2}
                                textAnchor="middle"
                                fontSize="9.5"
                                fontWeight="800"
                                fill={colors.text}
                              >
                                {tankId}
                              </text>
                              <text
                                x={node.x}
                                y={node.y + 9.5}
                                textAnchor="middle"
                                fontSize="8"
                                fontWeight="700"
                                fill={colors.text}
                              >
                                {info.count} OT
                              </text>
                            </g>
                          );
                        })}
                      </svg>
                    </div>
                  </div>

                  {/* Tank Sequence Summary & Breakdown */}
                  <div className="mt-3 space-y-2.5">
                    <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-2">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-800">
                        Secuencia Óptima de Frentes
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs font-bold text-indigo-950">
                        <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-white">
                          Base
                        </span>
                        {result.optimizedMetrics.tankOrderSequence.map((tId, i) => (
                          <span key={`${tId}-${i}`} className="inline-flex items-center gap-1.5">
                            <ArrowRight className="h-3 w-3 text-indigo-600" />
                            <span className="rounded border border-indigo-300 bg-white px-2 py-0.5 font-mono text-[11px] text-indigo-900">
                              {tId} ({result.tankTaskBreakdown[tId].count})
                            </span>
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
                      {tankIds.map((tId) => {
                        const info = result.tankTaskBreakdown[tId];
                        return (
                          <div
                            key={tId}
                            className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5"
                          >
                            <div className="font-mono text-[11px] font-bold text-slate-900">
                              {tId}
                            </div>
                            <div className="text-[10px] text-slate-600">
                              {info.count} OT · {info.hh} HH
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </section>

                {/* RIGHT: Logical Step-by-Step Execution Queue */}
                <section className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-7">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                      Orden Lógico Sugerido de Ejecución ({result.steps.length} Pendientes)
                    </h3>
                    <span className="text-[11px] text-slate-500">
                      Respetando precedencias EDT y proximidad física
                    </span>
                  </div>

                  <div className="max-h-[430px] divide-y divide-slate-200 overflow-y-auto">
                    {result.steps.map((step) => (
                      <div
                        key={step.wo.otCode}
                        className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-slate-50"
                      >
                        {/* Step Badge */}
                        <div className="flex shrink-0 flex-col items-center">
                          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-indigo-700 font-mono text-xs font-bold text-white tabular-nums">
                            #{step.stepNumber}
                          </span>
                          <span className="mt-1 font-mono text-[10px] font-bold text-slate-600">
                            {step.wo.tank}
                          </span>
                        </div>

                        {/* Content */}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs tabular-nums">
                              <button
                                type="button"
                                onClick={() => onSelectWorkOrder(step.wo)}
                                className="font-mono font-bold text-sky-700 hover:underline"
                              >
                                {step.wo.otCode}
                              </button>
                              <span className="text-slate-300">·</span>
                              <span className="font-mono text-slate-600">
                                EDT {step.wo.edt}
                              </span>
                              <span className="text-slate-300">·</span>
                              <span className="font-mono font-semibold text-slate-800">
                                {step.wo.hh} HH
                              </span>
                              <span className="text-slate-300">·</span>
                              <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-indigo-800">
                                {resolveMm001Binding(step.wo.archetypeCode, {
                                  phaseId: step.wo.phaseId,
                                  modality: step.wo.modality,
                                  name: step.wo.name,
                                  mmSystemGroup: step.wo.mmSystemGroup,
                                  mmProgramCodes: step.wo.mmProgramCodes,
                                  mmFrequencyCode: step.wo.mmFrequencyCode,
                                }).mmProgramCodes.join('/')}
                              </span>
                              <span className="text-slate-300">·</span>
                              <span className="text-[11px] text-slate-600">
                                {step.wo.permitType}
                              </span>
                            </div>

                            <span
                              className={`inline-flex shrink-0 items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${getCriticalityStyle(
                                step.criticality.level
                              )}`}
                            >
                              {step.criticality.isOverdueOr48h && (
                                <AlertTriangle className="h-3 w-3" />
                              )}
                              {step.criticality.level} ({step.criticality.score}/100)
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => onSelectWorkOrder(step.wo)}
                            className="mt-0.5 block w-full truncate text-left text-xs font-bold text-slate-900 hover:text-sky-800"
                          >
                            {step.arch?.shortName ?? step.wo.name}
                          </button>

                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
                            <span
                              className={`inline-flex items-center gap-1 font-mono font-semibold ${
                                step.distanceFromPrevMeters === 0
                                  ? 'text-emerald-700'
                                  : step.distanceFromPrevMeters <= 50
                                    ? 'text-sky-700'
                                    : 'text-amber-800'
                              }`}
                            >
                              <MapPin className="h-3 w-3" />
                              {step.distanceFromPrevMeters === 0
                                ? '0 m (mismo tanque)'
                                : `${step.distanceFromPrevMeters} m (${step.transitMinutesFromPrev} min)`}
                            </span>
                            <span className="text-slate-300">·</span>
                            <span className="text-slate-600">{step.rationale}</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <footer className="sgm-modal-footer justify-between bg-white">
          <p className="text-xs text-slate-600">
            Al aplicar, esta secuencia quedará guardada en el{' '}
            <strong className="text-slate-900">Planificador Diario</strong> del{' '}
            <span className="font-mono font-semibold text-indigo-800">{targetDate}</span>.
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={result.steps.length === 0}
              onClick={() => {
                onApplyRoute(
                  targetDate,
                  result.steps.map((s) => s.wo.otCode)
                );
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-indigo-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              Aplicar Ruta al Plan Diario ({result.steps.length} OT)
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
