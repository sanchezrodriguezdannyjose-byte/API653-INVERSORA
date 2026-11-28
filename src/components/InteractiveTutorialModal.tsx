import { CSSProperties, useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Compass,
  HelpCircle,
  Layers,
  Maximize2,
  MessageSquare,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { DesignerCredit } from './DesignerCredit';

interface TutorialStep {
  id: string;
  targetTourId: string | null;
  phaseLabel: string;
  title: string;
  summary: string;
  checklist: string[];
  actionLabel?: string;
  actionModuleId?:
    | 'planificacion'
    | 'ordenes_trabajo'
    | 'siaho'
    | 'ordenes_compra'
    | 'indicadores';
  icon: typeof Compass;
}

const WORKFLOW_STAGES = [
  '1. Inicio y Usuario',
  '2. Planificar y Ruta',
  '3. Ejecutar OT (I–V)',
  '4. SIAHO y Procura',
  '5. KPIs y Reportes PDF',
];

const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'welcome',
    targetTourId: null,
    phaseLabel: 'Introducción al Flujo SGM API 653',
    title: 'Bienvenido al Sistema de Gestión de Mantenimiento Mayor',
    summary:
      'Este entorno coordina las 96 Órdenes de Trabajo de los tanques T-2303, T-2208 y T-2209 bajo la norma API 653 y el Manual Maestro MM-MANT-API-001 en ciclos escalonados Fast-Tracking (+14 días).',
    checklist: [
      'Seleccione su perfil de usuario en la barra superior para recibir notificaciones personalizadas.',
      'Cada módulo guarda automáticamente su avance en el navegador y opera incluso sin conexión.',
      'Use "Siguiente" o las flechas del teclado (← / →) para recorrer los tooltips interactivos sobre la pantalla.',
    ],
    icon: Compass,
  },
  {
    id: 'command_bar',
    targetTourId: 'tour-command-bar',
    phaseLabel: 'Paso 1 · Arranque y Control de Campaña',
    title: 'Usuario Activo, Respaldo Offline e Inicio de Programa',
    summary:
      'En esta barra superior usted selecciona quién está operando, verifica el respaldo local y fija la fecha real de arranque de la campaña para recalcular automáticamente todo el cronograma.',
    checklist: [
      'Seleccione su nombre en el selector de Usuario para recibir avisos sobre sus órdenes asignadas.',
      'Pulse "Iniciar Programa" para ajustar las fechas reales de las 96 OT automáticamente.',
      'Abra "Respaldo y Push" para precargar los PDFs oficiales en caché antes de ir a campo.',
    ],
    icon: Sparkles,
  },
  {
    id: 'global_search',
    targetTourId: 'tour-global-search',
    phaseLabel: 'Paso 2 · Búsqueda Instantánea',
    title: 'Buscador Global de Órdenes, Normas y Sistemas MM-001',
    summary:
      'Localice cualquier Orden de Trabajo al instante escribiendo su código, tanque, norma API/ASME, permiso SIAHO o sistema del Manual Maestro (ej. Sistema 100, SCI-01 o LOTO).',
    checklist: [
      'Escriba cualquier palabra clave para ver coincidencias en tiempo real.',
      'Haga clic en un resultado para abrir directamente su ficha técnica y lista de chequeo.',
    ],
    icon: Search,
  },
  {
    id: 'tank_progress',
    targetTourId: 'tour-tank-progress',
    phaseLabel: 'Paso 3 · Estado de Tanques y Alertas < 48h',
    title: 'Anillos de Avance por Tanque y Alertas Críticas',
    summary:
      'Estos indicadores circulares muestran el porcentaje real de cumplimiento de T-2303, T-2208 y T-2209. Si alguna orden vence en menos de 48 horas, se mostrará una alerta roja encima de los anillos.',
    checklist: [
      'Haga clic sobre cualquier anillo para abrir el detalle de activos y ventanas Fast-Tracking.',
      'Priorice siempre las órdenes marcadas en rojo (< 48h) para proteger la ruta crítica.',
    ],
    icon: BarChart3,
  },
  {
    id: 'operativos',
    targetTourId: 'tour-operativos',
    phaseLabel: 'Paso 4 · Planificación, Ruta, Ejecución y Procura',
    title: 'Módulos Operativos: Planificar, Ejecutar OT y Controlar Stock',
    summary:
      'El flujo diario inicia en Planificación (EDT, Mapa de Calor y Optimización de Ruta de Trabajo), continúa en Órdenes de Trabajo (pasos Niveles I–V y 4 firmas) y se respalda con Procura.',
    checklist: [
      'En Planificación, pulse "Optimización de Ruta de Trabajo" para ordenar tareas pendientes por proximidad y criticidad.',
      'En Órdenes de Trabajo marque pasos Niveles I–V, registre HH reales, consumo en bitácora y recabe firmas digitales.',
      'En Órdenes de Compra vigile las alertas rojas de electrodos, discos y químicos bajo punto de pedido.',
    ],
    actionLabel: 'Ir a Planificación',
    actionModuleId: 'planificacion',
    icon: Layers,
  },
  {
    id: 'siaho_seguridad',
    targetTourId: 'tour-ingenieria',
    phaseLabel: 'Paso 5 · Seguridad SIAHO, SCADA y Normativa',
    title: 'Seguridad y Salud (SIAHO), SCADA y Manual Digital',
    summary:
      'Antes de liberar cualquier trabajo, el módulo Seguridad y Salud (SIAHO) consolida el cumplimiento de EPP por tanque en gráficos de pastel, el reporte de actos inseguros, incidentes y límites API 2015.',
    checklist: [
      'Registre inspecciones de EPP por turno para actualizar los gráficos circulares de T-2303, T-2208 y T-2209.',
      'Reporte actos inseguros o cuasi-incidentes vinculados a su OT y cierre las acciones correctivas.',
      'Consulte el Manual Técnico Digital y el simulador SCADA para verificar enclavamientos y alarmas históricas.',
    ],
    actionLabel: 'Abrir Seguridad SIAHO',
    actionModuleId: 'siaho',
    icon: ShieldCheck,
  },
  {
    id: 'kpis_forecast',
    targetTourId: 'tour-ingenieria',
    phaseLabel: 'Paso 6 · Indicadores, Proyección 30 Días y Reportes PDF',
    title: 'Indicadores de Gestión, Proyección 30 Días y Exportación PDF',
    summary:
      'En Indicadores de Gestión audite el Valor Ganado (EV), las HH por especialidad, la Proyección a 30 Días de personal y consumibles, y genere reportes ejecutivos semanales o mensuales en PDF.',
    checklist: [
      'Abra "Proyección 30 Días" en Indicadores de Gestión para anticipar necesidades de cuadrillas y compras.',
      'Use "PDF Semanal", "Exportar / Imprimir" y "Documentos PDF" en la cabecera para entregar reportes oficiales.',
    ],
    actionLabel: 'Ver Indicadores y Proyección 30d',
    actionModuleId: 'indicadores',
    icon: ClipboardList,
  },
];

interface InteractiveTutorialModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenModule: (
    moduleId: 'planificacion' | 'ordenes_trabajo' | 'siaho' | 'ordenes_compra' | 'indicadores'
  ) => void;
}

interface TooltipPlacement {
  style: CSSProperties;
  arrowPosition: 'top' | 'bottom' | 'none';
  arrowLeftPx: number;
}

export function InteractiveTutorialModal({
  isOpen,
  onClose,
  onOpenModule,
}: InteractiveTutorialModalProps) {
  const [stepIndex, setStepIndex] = useState<number>(0);
  const [viewMode, setViewMode] = useState<'tooltip' | 'modal'>('tooltip');
  const [tooltipPlacement, setTooltipPlacement] = useState<TooltipPlacement>({
    style: {},
    arrowPosition: 'none',
    arrowLeftPx: 32,
  });

  const currentStep = TUTORIAL_STEPS[stepIndex] ?? TUTORIAL_STEPS[0];

  // Reset step to 0 whenever opened
  useEffect(() => {
    if (isOpen) {
      setStepIndex(0);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight') {
        setStepIndex((prev) => Math.min(TUTORIAL_STEPS.length - 1, prev + 1));
      } else if (e.key === 'ArrowLeft') {
        setStepIndex((prev) => Math.max(0, prev - 1));
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const computeTooltipPosition = useCallback((el: HTMLElement | null) => {
    if (!el || typeof window === 'undefined' || window.innerWidth < 768) {
      setTooltipPlacement({
        style: {},
        arrowPosition: 'none',
        arrowLeftPx: 32,
      });
      return;
    }

    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cardWidth = Math.min(580, vw - 32);
    const estCardHeight = 410;
    const margin = 16;

    const targetCenterX = rect.left + rect.width / 2;
    const left = Math.max(
      margin,
      Math.min(vw - cardWidth - margin, targetCenterX - cardWidth / 2)
    );
    const arrowLeftPx = Math.max(24, Math.min(cardWidth - 36, targetCenterX - left));

    const spaceBelow = vh - rect.bottom;
    const spaceAbove = rect.top;

    let top: number;
    let arrowPosition: 'top' | 'bottom' | 'none' = 'top';

    if (spaceBelow >= estCardHeight + 16 || spaceBelow >= spaceAbove) {
      top = Math.min(vh - estCardHeight - margin, rect.bottom + 14);
      arrowPosition = top >= rect.bottom ? 'top' : 'none';
    } else {
      top = Math.max(margin, rect.top - estCardHeight - 14);
      arrowPosition = top + estCardHeight <= rect.top ? 'bottom' : 'none';
    }

    top = Math.max(margin, Math.min(vh - 340, top));

    setTooltipPlacement({
      style: {
        position: 'fixed',
        top: `${Math.round(top)}px`,
        left: `${Math.round(left)}px`,
        width: `${Math.round(cardWidth)}px`,
      },
      arrowPosition,
      arrowLeftPx: Math.round(arrowLeftPx),
    });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const targetId = currentStep.targetTourId;
    if (!targetId) {
      setTooltipPlacement({ style: {}, arrowPosition: 'none', arrowLeftPx: 32 });
      return;
    }

    const el = document.querySelector(`[data-tour-id="${targetId}"]`) as HTMLElement | null;
    if (!el) {
      setTooltipPlacement({ style: {}, arrowPosition: 'none', arrowLeftPx: 32 });
      return;
    }

    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.add(
      'ring-4',
      'ring-sky-500',
      'ring-offset-4',
      'ring-offset-slate-50',
      'relative',
      'z-40'
    );

    const update = () => computeTooltipPosition(el);
    const timer = window.setTimeout(update, 220);
    update();

    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
      el.classList.remove(
        'ring-4',
        'ring-sky-500',
        'ring-offset-4',
        'ring-offset-slate-50',
        'relative',
        'z-40'
      );
    };
  }, [isOpen, currentStep.targetTourId, viewMode, computeTooltipPosition]);

  if (!isOpen) return null;

  const Icon = currentStep.icon;
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TUTORIAL_STEPS.length - 1;
  const progressPct = Math.round(((stepIndex + 1) / TUTORIAL_STEPS.length) * 100);
  const useAnchoredTooltip =
    viewMode === 'tooltip' &&
    Boolean(currentStep.targetTourId) &&
    Boolean(tooltipPlacement.style.position);

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 p-3 sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Tutorial interactivo del flujo de trabajo SGM API 653"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={useAnchoredTooltip ? tooltipPlacement.style : undefined}
        className={`relative flex flex-col overflow-visible rounded-xl border border-slate-200 bg-white shadow-2xl transition-all duration-200 ${
          useAnchoredTooltip ? 'max-h-[82vh]' : 'max-h-[90vh] w-full max-w-2xl'
        }`}
      >
        {/* Directional Tooltip Caret when anchored */}
        {useAnchoredTooltip && tooltipPlacement.arrowPosition === 'top' && (
          <div
            aria-hidden="true"
            style={{ left: `${tooltipPlacement.arrowLeftPx}px` }}
            className="absolute -top-2 h-4 w-4 -translate-x-1/2 rotate-45 border-l border-t border-slate-700 bg-slate-900"
          />
        )}
        {useAnchoredTooltip && tooltipPlacement.arrowPosition === 'bottom' && (
          <div
            aria-hidden="true"
            style={{ left: `${tooltipPlacement.arrowLeftPx}px` }}
            className="absolute -bottom-2 h-4 w-4 -translate-x-1/2 rotate-45 border-b border-r border-slate-200 bg-slate-50"
          />
        )}

        {/* Header */}
        <div className="flex items-start justify-between gap-3 rounded-t-xl border-b border-slate-200 bg-slate-900 px-5 py-3.5 text-white">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-600 text-white">
              <Icon className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-300">
                <HelpCircle className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  Guía Interactiva · {currentStep.phaseLabel}
                </span>
              </div>
              <h2 className="mt-0.5 text-sm font-bold leading-snug text-white sm:text-base">
                {currentStep.title}
              </h2>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {currentStep.targetTourId && (
              <button
                type="button"
                onClick={() =>
                  setViewMode((prev) => (prev === 'tooltip' ? 'modal' : 'tooltip'))
                }
                title={
                  viewMode === 'tooltip'
                    ? 'Cambiar a vista centrada en ventana modal'
                    : 'Anclar como tooltip sobre la sección'
                }
                className="hidden items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700 md:inline-flex"
              >
                {viewMode === 'tooltip' ? (
                  <>
                    <Maximize2 className="h-3 w-3" />
                    <span>Modal</span>
                  </>
                ) : (
                  <>
                    <MessageSquare className="h-3 w-3" />
                    <span>Tooltip</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar tutorial"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-700 bg-slate-800 text-slate-300 transition-colors hover:bg-slate-700 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="h-1.5 w-full bg-slate-100">
          <div
            style={{ width: `${progressPct}%` }}
            className="h-full bg-sky-600 transition-all duration-200"
          />
        </div>

        {/* Step Indicator Controls */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 bg-slate-50 px-5 py-2">
          {TUTORIAL_STEPS.map((st, idx) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setStepIndex(idx)}
              className={`rounded-md px-2 py-1 font-mono text-[11px] font-bold transition-colors tabular-nums ${
                idx === stepIndex
                  ? 'bg-sky-700 text-white'
                  : idx < stepIndex
                    ? 'bg-emerald-100 text-emerald-900 hover:bg-emerald-200'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
              }`}
            >
              {idx === 0 ? 'Inicio' : `Paso ${idx}`}
            </button>
          ))}
        </div>

        {/* Scrollable Body */}
        <div className="min-w-0 flex-1 space-y-3.5 overflow-y-auto px-5 py-4 sm:px-6">
          {isFirst && (
            <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50/70 px-3 py-2 text-[11px] font-semibold text-sky-950">
              {WORKFLOW_STAGES.map((stage, i) => (
                <span key={stage} className="inline-flex items-center gap-1.5">
                  <span>{stage}</span>
                  {i < WORKFLOW_STAGES.length - 1 && (
                    <span aria-hidden="true" className="text-sky-400">
                      →
                    </span>
                  )}
                </span>
              ))}
            </div>
          )}

          <p className="text-xs leading-relaxed text-slate-700 sm:text-sm">
            {currentStep.summary}
          </p>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
              Acciones clave para el personal
            </div>
            <ul className="mt-2 space-y-1.5">
              {currentStep.checklist.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2 text-xs text-slate-800">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  <span className="leading-relaxed">{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Footer Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
            >
              Cerrar Guía
            </button>
            {currentStep.actionModuleId && currentStep.actionLabel && (
              <button
                type="button"
                onClick={() => {
                  const mod = currentStep.actionModuleId!;
                  onClose();
                  onOpenModule(mod);
                }}
                className="inline-flex items-center gap-1 rounded-md border border-sky-600 bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-900 hover:bg-sky-100"
              >
                {currentStep.actionLabel}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isFirst}
              onClick={() => setStepIndex((p) => Math.max(0, p - 1))}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Anterior
            </button>

            {isLast ? (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-4 py-1.5 text-xs font-bold text-white transition-colors hover:bg-emerald-800"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Finalizar Tutorial
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  setStepIndex((p) => Math.min(TUTORIAL_STEPS.length - 1, p + 1))
                }
                className="inline-flex items-center gap-1.5 rounded-md bg-sky-700 px-4 py-1.5 text-xs font-bold text-white transition-colors hover:bg-sky-800"
              >
                Siguiente
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="overflow-hidden rounded-b-xl">
          <DesignerCredit />
        </div>
      </div>
    </div>
  );
}
