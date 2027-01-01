import { useEffect, useMemo, useState } from 'react';
import { emitLocalStoreChanged } from '../../utils/cloudSyncBus';
import {
  AlertTriangle,
  ArrowUpRight,
  Award,
  BarChart2,
  BarChart3,
  BellRing,
  BookMarked,
  BookOpenCheck,
  Calculator,
  CalendarCheck,
  CalendarRange,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Droplets,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Flag,
  Flame,
  Play,
  Plus,
  Printer,
  RotateCcw,
  Route,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ACTIVITY_ARCHETYPES,
  ActivityArchetype,
  INSTITUTIONAL_META,
  Modality,
  PHASE_GROUPS,
  TankId,
  WORK_ORDERS,
  WorkOrder,
} from '../../data/activitiesData';
import {
  GTEC_CHAPTER_PROFILES,
  buildGtecPartidaFormatPacketPdfBlob,
  getGtecChaptersForFmtSgm,
} from '../../data/gtecCorrectiveIntegration';
import type { GtecFormatLaunchTarget } from '../../context/SgmWorkspaceContext';
import { createDefaultPackage, loadOperationalPackages } from '../../utils/operationalFormatsData';
import { subscribeCloudStoreUpdated } from '../../utils/cloudSyncBus';
import { OperationalFormatsSuite } from './OperationalFormatsSuite';
import {
  FieldStateMap,
  OrderHhDeviation,
  OrderStatus,
  evaluateOrderExpiry48h,
  evaluateOrderHhDeviation,
  getDailyPlannedOrders,
  getOrderProgress,
  getOrderStatus,
  isOrderRecentOrNeedsReview,
  isOrderUpdatedLast24h,
} from '../../types/fieldState';
import {
  ChartTankScope,
  RealHhOverrideMap,
  SpecialtyHhChartRow,
  buildSpecialtyHhComparison,
  loadRealHhOverrides,
  saveRealHhOverrides,
} from '../../types/personnel';
import { TankCircularProgress } from '../TankCircularProgress';
import { EdtView } from '../EdtView';
import { SiahoView } from '../SiahoView';
import { Api653NormModuleView } from './Api653NormModuleView';
import { DailyPlannerView } from './DailyPlannerView';
import { PlanningHeatmapView } from './PlanningHeatmapView';
import { WorkRouteOptimizerModal } from './WorkRouteOptimizerModal';
import { TrackingTankRingChart } from './TrackingTankRingChart';
import { Forecast30DaysView } from './Forecast30DaysView';
import { CampaignProjectionChart } from './CampaignProjectionChart';
import { HorizonProgressTelemetryPanel } from '../HorizonProgressTelemetryPanel';
import { QaQualityReportRecord } from '../../utils/qaReportPdf';
import {
  buildMonthlyKpiReportSummary,
  getAvailableCampaignMonths,
} from '../../utils/mobilePrint';
import { PersonnelMember, DEFAULT_PERSONNEL_ROSTER } from '../../types/personnel';
import { PersonnelAttendanceRecord } from '../../utils/qrAttendance';
import {
  DailyConsumptionLogEntry,
  EvaluatedConsumableStatus,
} from '../../utils/consumablesInventory';
import {
  MM001_SYSTEM_LABELS,
  MmSystemCode,
  resolveMm001Binding,
} from '../../data/mmMantApi001Catalog';
import {
  Api653CalculatorContextTarget,
  TankApi653EvaluationsMap,
  deriveRecommendedActionsFromEvaluations,
  resolveApi653LinkForFormat,
  summarizeTankApi653Status,
} from '../../utils/api653SystemIntegration';
import { useComputosAlignment } from '../../utils/computosAlignmentEngine';
import { ComputosScopeAlignmentPanel } from './ComputosScopeAlignmentPanel';

/* ============================================================================
 * 1. PLANNING MODULE VIEW (PLANIFICACIÓN DEL MANTENIMIENTO: EDT + GANTT + SPECS)
 * ============================================================================ */
interface PlanningModuleViewProps {
  archetypes?: ActivityArchetype[];
  workOrders?: WorkOrder[];
  fieldStateMap: FieldStateMap;
  programStartDate?: string;
  todayYmd?: string;
  initialSubTab?: 'edt' | 'diario' | 'heatmap';
  isProgramStarted?: boolean;
  tankApi653Evaluations?: TankApi653EvaluationsMap;
  onOpenProgramStart?: () => void;
  onSelectArchetype: (arch: ActivityArchetype, tank?: TankId) => void;
  onSelectWorkOrder: (wo: WorkOrder) => void;
  onOpenAddActivity?: () => void;
  onOpenWorkOrders?: () => void;
  onOpenWeeklyReport?: () => void;
  onOpenStatusReport?: () => void;
  onOpenConsolidatedHistoryReport?: () => void;
  onOpenApi653Calculator?: (target?: Api653CalculatorContextTarget) => void;
  onAssignToDailyPlan?: (otCode: string, dateYmd: string, targetIndex?: number) => void;
  onRemoveFromDailyPlan?: (otCode: string) => void;
  onReorderDailyPlan?: (dateYmd: string, orderedOtCodes: string[]) => void;
  onAutoPopulateDailyPlan?: (dateYmd: string) => void;
  onClearDailyPlanForDate?: (dateYmd: string) => void;
  onApplyOptimizedDailyRoute?: (dateYmd: string, orderedPendingOtCodes: string[]) => void;
  onPopupOpenChange?: (isOpen: boolean) => void;
  suppressPopupEscape?: boolean;
  onOpenComputosModule?: () => void;
}

export function PlanningModuleView({
  archetypes = ACTIVITY_ARCHETYPES,
  workOrders = WORK_ORDERS,
  fieldStateMap,
  programStartDate = INSTITUTIONAL_META.inicioCampana,
  todayYmd = formatYmdLocal(new Date()),
  initialSubTab = 'edt',
  isProgramStarted = false,
  tankApi653Evaluations,
  onOpenProgramStart,
  onSelectArchetype,
  onSelectWorkOrder,
  onOpenAddActivity,
  onOpenWorkOrders,
  onOpenWeeklyReport,
  onOpenStatusReport,
  onOpenConsolidatedHistoryReport,
  onOpenApi653Calculator,
  onAssignToDailyPlan,
  onRemoveFromDailyPlan,
  onReorderDailyPlan,
  onAutoPopulateDailyPlan,
  onClearDailyPlanForDate,
  onApplyOptimizedDailyRoute,
  onPopupOpenChange,
  suppressPopupEscape = false,
  onOpenComputosModule,
}: PlanningModuleViewProps) {
  const [subTab, setSubTab] = useState<'edt' | 'diario' | 'heatmap' | 'computos'>(initialSubTab);
  const [edtChapterFilter, setEdtChapterFilter] = useState<string>('Todos');
  const [plannerDate, setPlannerDate] = useState<string>(todayYmd);
  const [isRouteOptimizerOpen, setIsRouteOptimizerOpen] = useState<boolean>(false);
  const computosAlignment = useComputosAlignment(archetypes, workOrders, fieldStateMap);

  const api653TankSummaries = useMemo(
    () =>
      tankApi653Evaluations
        ? INSTITUTIONAL_META.tanques.map((t) => summarizeTankApi653Status(tankApi653Evaluations[t]))
        : [],
    [tankApi653Evaluations]
  );

  const api653PlanningRecs = useMemo(
    () =>
      tankApi653Evaluations
        ? deriveRecommendedActionsFromEvaluations(tankApi653Evaluations, workOrders)
        : [],
    [tankApi653Evaluations, workOrders]
  );

  useEffect(() => {
    onPopupOpenChange?.(isRouteOptimizerOpen);
  }, [isRouteOptimizerOpen, onPopupOpenChange]);

  useEffect(() => {
    return () => onPopupOpenChange?.(false);
  }, [onPopupOpenChange]);

  const todayPlannedCount = useMemo(
    () => getDailyPlannedOrders(workOrders, fieldStateMap, todayYmd).length,
    [workOrders, fieldStateMap, todayYmd]
  );

  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-slate-900">
            Planificación del Mantenimiento Mayor (Fast-Tracking +14 Días)
          </h3>
          <p className="text-xs text-slate-600 tabular-nums">
            Planificadora Principal (Responsable):{' '}
            <strong className="font-semibold text-slate-900">
              {INSTITUTIONAL_META.planificador}
            </strong>{' '}
            · Inicio {isProgramStarted ? 'Activo' : 'Base'}:{' '}
            <strong className="font-mono text-slate-900">{programStartDate}</strong> · Ruta
            Crítica: {INSTITUTIONAL_META.rutaCriticaBaseDias} días/tanque · {archetypes.length}{' '}
            Actividades · {workOrders.length} OT Programadas ·{' '}
            <strong className="font-semibold text-sky-800">
              {computosAlignment.totalChapters} cap. / {computosAlignment.totalPartidas} partidas
            </strong>
          </p>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 lg:w-auto">
          {onOpenProgramStart && (
            <button
              type="button"
              onClick={onOpenProgramStart}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                isProgramStarted
                  ? 'border border-emerald-600 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                  : 'bg-emerald-700 text-white hover:bg-emerald-800'
              }`}
            >
              <Play className="h-3.5 w-3.5" />
              {isProgramStarted ? 'Cambiar Inicio' : 'Iniciar Programa'}
            </button>
          )}

          {onOpenAddActivity && (
            <button
              type="button"
              onClick={onOpenAddActivity}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-sky-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Agregar Actividad
            </button>
          )}

          {onOpenWorkOrders && (
            <button
              type="button"
              onClick={onOpenWorkOrders}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-sky-600 hover:text-sky-700"
            >
              <ClipboardList className="h-3.5 w-3.5 text-sky-700" />
              Cronograma Gantt ({workOrders.length} OT)
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsRouteOptimizerOpen(true)}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-indigo-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-800"
          >
            <Route className="h-3.5 w-3.5" />
            Optimización de Ruta de Trabajo
          </button>

          <div className="flex flex-wrap rounded-md border border-slate-300 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => setSubTab('edt')}
              className={`whitespace-nowrap rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
                subTab === 'edt'
                  ? 'bg-sky-700 text-white'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              Estructura EDT y Especificaciones
            </button>
            <button
              type="button"
              onClick={() => setSubTab('diario')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded px-3 py-1.5 text-xs font-semibold transition-colors tabular-nums ${
                subTab === 'diario'
                  ? 'bg-sky-700 text-white'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <CalendarCheck className="h-3.5 w-3.5" />
              Planificador Diario ({todayPlannedCount})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('heatmap')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
                subTab === 'heatmap'
                  ? 'bg-sky-700 text-white'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <Flame className="h-3.5 w-3.5" />
              Mapa de Calor
            </button>
            <button
              type="button"
              onClick={() => setSubTab('computos')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded px-3 py-1.5 text-xs font-semibold transition-colors tabular-nums ${
                subTab === 'computos'
                  ? 'bg-sky-700 text-white'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <ClipboardCheck className="h-3.5 w-3.5" />
              Alcance Cómputos ({computosAlignment.totalPartidas})
            </button>
          </div>
        </div>
      </div>

      {(onOpenWeeklyReport || onOpenStatusReport || onOpenConsolidatedHistoryReport) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-slate-700">
            <FileText className="h-3.5 w-3.5 text-sky-700" />
            <span className="font-bold text-slate-900">Informes de Gestión y Planificación</span>
            <span className="text-[11px] text-slate-600">
              · Responsable: <strong className="text-slate-900">{INSTITUTIONAL_META.planificador}</strong> (Planificadora Principal)
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onOpenWeeklyReport && (
              <button
                type="button"
                onClick={onOpenWeeklyReport}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:border-sky-600 hover:text-sky-700"
              >
                <Printer className="h-3 w-3 text-sky-700" />
                <span>Informe Semanal (PDF)</span>
              </button>
            )}
            {onOpenStatusReport && (
              <button
                type="button"
                onClick={onOpenStatusReport}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:border-sky-600 hover:text-sky-700"
              >
                <FileText className="h-3 w-3 text-sky-700" />
                <span>Reporte General de Estado</span>
              </button>
            )}
            {onOpenConsolidatedHistoryReport && (
              <button
                type="button"
                onClick={onOpenConsolidatedHistoryReport}
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800"
              >
                <FileSpreadsheet className="h-3 w-3" />
                <span>Consolidado Histórico (PDF / Excel)</span>
              </button>
            )}
          </div>
        </div>
      )}

      {api653TankSummaries.length > 0 && (
        <section className="rounded-lg border border-sky-200 bg-sky-50/50 px-4 py-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-slate-900">
              <Calculator className="h-4 w-4 text-sky-700" />
              <span>Planificación de Intervalos e Integridad API 653 (Sección 6)</span>
            </div>
            {onOpenApi653Calculator && (
              <button
                type="button"
                onClick={() =>
                  onOpenApi653Calculator({
                    tankId: INSTITUTIONAL_META.tanques[0],
                    initialStep: 5,
                    sourceLabel: 'Planificación EDT (Secc. 6)',
                  })
                }
                className="inline-flex items-center gap-1 rounded bg-sky-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-sky-800"
              >
                <Calculator className="h-3 w-3" />
                <span>Calculadora API 653</span>
              </button>
            )}
          </div>
          <div className="mt-2 grid grid-cols-1 gap-2 md:grid-cols-3">
            {api653TankSummaries.map((sum) => (
              <button
                key={sum.tankId}
                type="button"
                onClick={() =>
                  onOpenApi653Calculator?.({
                    tankId: sum.tankId,
                    initialStep: 5,
                    sourceLabel: `Planificación (${sum.tankId})`,
                  })
                }
                className="flex flex-col items-start rounded border border-slate-200 bg-white px-3 py-2 text-left transition-colors hover:border-sky-600"
              >
                <div className="flex w-full items-center justify-between gap-2 font-mono font-bold">
                  <span className="text-slate-900">{sum.tankId}</span>
                  <span
                    className={
                      sum.status === 'PENDIENTE'
                        ? 'text-slate-500'
                        : sum.status === 'CUMPLE'
                          ? 'text-emerald-700'
                          : sum.status === 'ADVERTENCIA'
                            ? 'text-amber-700'
                            : 'text-rose-700'
                    }
                  >
                    {sum.status}
                  </span>
                </div>
                <div className="mt-0.5 font-mono text-[10px] text-slate-600 tabular-nums">
                  {sum.intervalsLabel}
                </div>
              </button>
            ))}
          </div>
          {api653PlanningRecs.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-amber-950">
              {api653PlanningRecs.slice(0, 3).map((rec) => (
                <span key={rec.id} className="rounded border border-amber-300 bg-amber-50 px-2 py-0.5 font-semibold">
                  {rec.title}
                </span>
              ))}
            </div>
          )}
        </section>
      )}

      {subTab === 'edt' ? (
        <EdtView
          archetypes={archetypes}
          chapterFilter={edtChapterFilter}
          onChangeChapterFilter={setEdtChapterFilter}
          onSelectArchetype={onSelectArchetype}
          onOpenApi653Calculator={onOpenApi653Calculator}
        />
      ) : subTab === 'computos' ? (
        <ComputosScopeAlignmentPanel
          context="planificacion"
          chapterRows={computosAlignment.chapterRows}
          totalPartidas={computosAlignment.totalPartidas}
          basePartidasCount={computosAlignment.basePartidasCount}
          newPartidasCount={computosAlignment.newPartidasCount}
          totalArchetypes={archetypes.length}
          coveredArchetypesCount={computosAlignment.coveredArchetypesCount}
          totalWorkOrders={workOrders.length}
          totalHh={workOrders.reduce((acc, w) => acc + w.hh, 0)}
          activeChapterFilter={edtChapterFilter}
          onApplyChapterFilter={(chap) => {
            setEdtChapterFilter(chap);
            if (chap !== 'Todos') setSubTab('edt');
          }}
          onSelectArchetype={onSelectArchetype}
          onOpenComputosModule={onOpenComputosModule}
        />
      ) : subTab === 'heatmap' ? (
        <PlanningHeatmapView
          archetypes={archetypes}
          workOrders={workOrders}
          fieldStateMap={fieldStateMap}
          programStartDate={programStartDate}
          todayYmd={todayYmd}
          isProgramStarted={isProgramStarted}
          onSelectWorkOrder={onSelectWorkOrder}
        />
      ) : (
        <DailyPlannerView
          archetypes={archetypes}
          workOrders={workOrders}
          fieldStateMap={fieldStateMap}
          todayYmd={todayYmd}
          selectedDate={plannerDate}
          isProgramStarted={isProgramStarted}
          onChangeSelectedDate={setPlannerDate}
          onSelectWorkOrder={onSelectWorkOrder}
          onAssignToDailyPlan={onAssignToDailyPlan ?? (() => {})}
          onRemoveFromDailyPlan={onRemoveFromDailyPlan ?? (() => {})}
          onReorderDailyPlan={onReorderDailyPlan ?? (() => {})}
          onAutoPopulateDailyPlan={onAutoPopulateDailyPlan ?? (() => {})}
          onClearDailyPlanForDate={onClearDailyPlanForDate ?? (() => {})}
          onOpenRouteOptimizer={() => setIsRouteOptimizerOpen(true)}
          onApplyOptimizedDailyRoute={(dateYmd, orderedPendingOtCodes) => {
            if (onApplyOptimizedDailyRoute) {
              onApplyOptimizedDailyRoute(dateYmd, orderedPendingOtCodes);
            } else {
              onReorderDailyPlan?.(dateYmd, orderedPendingOtCodes);
            }
          }}
        />
      )}

      <WorkRouteOptimizerModal
        isOpen={isRouteOptimizerOpen}
        initialDate={plannerDate}
        todayYmd={todayYmd}
        workOrders={workOrders}
        archetypes={archetypes}
        fieldStateMap={fieldStateMap}
        suppressPopupEscape={suppressPopupEscape}
        onSelectWorkOrder={onSelectWorkOrder}
        onApplyRoute={(dateYmd, orderedPendingOtCodes) => {
          if (onApplyOptimizedDailyRoute) {
            onApplyOptimizedDailyRoute(dateYmd, orderedPendingOtCodes);
          } else {
            onReorderDailyPlan?.(dateYmd, orderedPendingOtCodes);
          }
          setPlannerDate(dateYmd);
          setSubTab('diario');
        }}
        onClose={() => setIsRouteOptimizerOpen(false)}
      />
    </div>
  );
}

/* ============================================================================
 * 2. COMPLETE MANAGEMENT KPI MODULE VIEW (INDICADORES DE GESTIÓN COMPLETO)
 * ============================================================================ */
interface KpiModuleViewProps {
  archetypes?: ActivityArchetype[];
  workOrders?: WorkOrder[];
  fieldStateMap: FieldStateMap;
  programStartDate?: string;
  todayYmd?: string;
  programEpoch?: number;
  isProgramStarted?: boolean;
  personnelRoster?: PersonnelMember[];
  attendanceRecords?: PersonnelAttendanceRecord[];
  consumablesEvalItems?: EvaluatedConsumableStatus[];
  bitacoraLogs?: DailyConsumptionLogEntry[];
  onOpenPareto?: () => void;
  onOpenProcurement?: () => void;
  onOpenPersonnel?: () => void;
  onOpenMonthlyPdfExport?: (monthKey: string, realHhOverrides: RealHhOverrideMap) => void;
  onSelectWorkOrder?: (wo: WorkOrder) => void;
  onOpenGuidedForOrder?: (otCode: string) => void;
}

interface CustomTooltipPayloadItem {
  name?: string;
  value?: number;
  color?: string;
  payload?: SpecialtyHhChartRow;
}

function SpecialtyHhTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: CustomTooltipPayloadItem[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="max-w-xs rounded-lg border border-slate-200 bg-white p-3 text-xs shadow-lg">
      <div className="font-bold text-slate-900">{row.especialidad}</div>
      <div className="mt-2 space-y-1 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600">HH Planificadas:</span>
          <span className="font-mono font-bold text-sky-700">
            {row.planificadas.toLocaleString('es-VE')} HH
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600">
            HH Reales {row.isManualOverride ? '(Campo)' : '(Avance OT)'}:
          </span>
          <span className="font-mono font-bold text-emerald-700">
            {row.reales.toLocaleString('es-VE')} HH
          </span>
        </div>
        <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-1">
          <span className="text-slate-600">Diferencia (Δ):</span>
          <span
            className={`font-mono font-bold ${
              row.variacion >= 0 ? 'text-emerald-700' : 'text-amber-700'
            }`}
          >
            {row.variacion > 0 ? `+${row.variacion}` : row.variacion.toLocaleString('es-VE')} HH
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600">Cumplimiento / Eficiencia:</span>
          <span className="font-mono font-bold text-slate-900">{row.eficienciaPct}%</span>
        </div>
      </div>
    </div>
  );
}

interface DailyHhChartRow {
  dateYmd: string;
  shortDay: string;
  planificadas: number;
  ejecutadasDerivadas: number;
  ejecutadas: number;
  isManualOverride: boolean;
  activeOrdersCount: number;
  cumplimientoPct: number;
}

const DAILY_HH_STORAGE_KEY = 'sgm_api653_daily_hh_overrides_v1';
type DailyHhScope = 'Todos' | TankId;
export type DailyHhOverrideMap = Record<string, number>;

export function loadDailyHhOverrides(): DailyHhOverrideMap {
  try {
    const raw = window.localStorage.getItem(DAILY_HH_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as DailyHhOverrideMap;
    }
    return {};
  } catch {
    return {};
  }
}

export function saveDailyHhOverrides(map: DailyHhOverrideMap): void {
  try {
    window.localStorage.setItem(DAILY_HH_STORAGE_KEY, JSON.stringify(map));
    emitLocalStoreChanged('daily_hh_overrides');
  } catch {
    // Ignore storage quota errors
  }
}

export function resetDailyHhOverridesToZero(): void {
  saveDailyHhOverrides({});
}

function formatYmdLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDaysYmd(ymd: string, offset: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const utc = Date.UTC(y, m - 1, d) + offset * 86400000;
  const dt = new Date(utc);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    dt.getUTCDate()
  ).padStart(2, '0')}`;
}

const SHORT_WEEKDAYS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

function buildLast7DaysHhComparison(
  workOrders: WorkOrder[],
  archetypeByCode: Map<string, ActivityArchetype>,
  fieldStateMap: FieldStateMap,
  scope: DailyHhScope,
  overrides: DailyHhOverrideMap,
  referenceDate: Date = new Date(),
  attendanceRecords: PersonnelAttendanceRecord[] = []
): DailyHhChartRow[] {
  const todayYmd = formatYmdLocal(referenceDate);
  const days: string[] = [];
  for (let offset = -6; offset <= 0; offset += 1) {
    const dt = new Date(
      referenceDate.getFullYear(),
      referenceDate.getMonth(),
      referenceDate.getDate() + offset
    );
    days.push(formatYmdLocal(dt));
  }

  const daySet = new Set(days);
  const plannedByDay: Record<string, number> = {};
  const executedByDay: Record<string, number> = {};
  const activeCountByDay: Record<string, number> = {};
  days.forEach((d) => {
    plannedByDay[d] = 0;
    executedByDay[d] = 0;
    activeCountByDay[d] = 0;
  });

  const scopedOrders =
    scope === 'Todos' ? workOrders : workOrders.filter((w) => w.tank === scope);

  scopedOrders.forEach((wo) => {
    const totalDays = Math.max(1, wo.days);
    const dailyPlan = wo.hh / totalDays;

    days.forEach((dayYmd) => {
      if (wo.startDate <= dayYmd && dayYmd <= wo.endDate) {
        plannedByDay[dayYmd] += dailyPlan;
        activeCountByDay[dayYmd] += 1;
      }
    });

    const state = fieldStateMap[wo.otCode];
    const status = getOrderStatus(state);
    const arch = archetypeByCode.get(wo.archetypeCode);
    const prog = arch
      ? getOrderProgress(arch, state)
      : { checked: 0, total: 0, signatures: 0 };

    let otExecutedHh = 0;
    if (typeof state?.executedHh === 'number' && state.executedHh >= 0) {
      otExecutedHh = state.executedHh;
    } else if (status === 'Completada') {
      otExecutedHh = wo.hh;
    } else if (status === 'En Ejecución') {
      const ratio =
        prog.total > 0
          ? (prog.checked / prog.total) * 0.85 + (prog.signatures / 4) * 0.15
          : prog.signatures / 4;
      otExecutedHh = wo.hh * ratio;
    }

    if (otExecutedHh <= 0) return;

    const elapsedScheduledDays: string[] = [];
    for (let i = 0; i < totalDays; i += 1) {
      const d = addDaysYmd(wo.startDate, i);
      if (d <= todayYmd && d <= wo.endDate) {
        elapsedScheduledDays.push(d);
      }
    }

    if (elapsedScheduledDays.length > 0) {
      const perDayExec = otExecutedHh / elapsedScheduledDays.length;
      elapsedScheduledDays.forEach((d) => {
        if (daySet.has(d)) {
          executedByDay[d] += perDayExec;
        }
      });
    } else {
      const stampYmd =
        state?.updatedAt && !Number.isNaN(Date.parse(state.updatedAt))
          ? formatYmdLocal(new Date(state.updatedAt))
          : todayYmd;
      if (daySet.has(stampYmd)) {
        executedByDay[stampYmd] += otExecutedHh;
      }
    }
  });

  // Add completed QR attendance HH for matching date & tank scope
  attendanceRecords.forEach((rec) => {
    if (rec.status !== 'Completada' || rec.workedHh <= 0) return;
    if (scope !== 'Todos' && rec.tank !== scope) return;
    if (daySet.has(rec.dateYmd)) {
      executedByDay[rec.dateYmd] += rec.workedHh;
    }
  });

  return days.map((dateYmd) => {
    const [y, m, d] = dateYmd.split('-').map(Number);
    const weekday = SHORT_WEEKDAYS[new Date(y, m - 1, d).getDay()];
    const shortDay = `${weekday} ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`;
    const planificadas = Math.round(plannedByDay[dateYmd]);
    const ejecutadasDerivadas = Math.round(executedByDay[dateYmd] * 10) / 10;
    const overrideKey = `${scope}::${dateYmd}`;
    const hasOverride = typeof overrides[overrideKey] === 'number';
    const ejecutadas = hasOverride
      ? Math.round(overrides[overrideKey] * 10) / 10
      : ejecutadasDerivadas;
    const cumplimientoPct =
      planificadas > 0
        ? Math.round((ejecutadas / planificadas) * 100)
        : ejecutadas > 0
          ? 100
          : 0;

    return {
      dateYmd,
      shortDay,
      planificadas,
      ejecutadasDerivadas,
      ejecutadas,
      isManualOverride: hasOverride,
      activeOrdersCount: activeCountByDay[dateYmd],
      cumplimientoPct,
    };
  });
}

function DailyHhTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: { payload?: DailyHhChartRow }[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;
  const diff = row.ejecutadas - row.planificadas;

  return (
    <div className="max-w-xs rounded-lg border border-slate-200 bg-white p-3 text-xs shadow-lg">
      <div className="font-bold text-slate-900">
        {row.shortDay} ({row.dateYmd})
      </div>
      <div className="mt-0.5 text-[11px] text-slate-500">
        OT activas en ventana: {row.activeOrdersCount}
      </div>
      <div className="mt-2 space-y-1 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600">HH Planificadas:</span>
          <span className="font-mono font-bold text-sky-700">
            {row.planificadas.toLocaleString('es-VE')} HH
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600">
            HH Ejecutadas {row.isManualOverride ? '(Parte Diario)' : '(Avance OT)'}:
          </span>
          <span className="font-mono font-bold text-emerald-700">
            {row.ejecutadas.toLocaleString('es-VE')} HH
          </span>
        </div>
        <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-1">
          <span className="text-slate-600">Diferencia (Δ):</span>
          <span
            className={`font-mono font-bold ${
              diff >= 0 ? 'text-emerald-700' : 'text-amber-700'
            }`}
          >
            {diff > 0 ? `+${diff}` : diff.toLocaleString('es-VE')} HH
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600">Cumplimiento del día:</span>
          <span className="font-mono font-bold text-slate-900">{row.cumplimientoPct}%</span>
        </div>
      </div>
    </div>
  );
}

export interface Productivity30dPoint {
  dateYmd: string;
  axisLabel: string;
  fullLabel: string;
  planificadas: number;
  ejecutadas: number;
  eficienciaPct: number;
  deltaHh: number;
  activeOrdersCount: number;
}

export interface Productivity30dWindow {
  startDateYmd: string;
  endDateYmd: string;
  startAxisLabel: string;
  endAxisLabel: string;
  totalPlanificadas: number;
  totalEjecutadas: number;
  efficiencyPct: number;
}

export interface Productivity30dSummary {
  points: Productivity30dPoint[];
  totalPlanificadas30: number;
  totalEjecutadas30: number;
  avgEfficiencyPct: number;
  daysOnTarget: number;
  activeDaysCount: number;
  bestSingleDay: Productivity30dPoint | null;
  bestWindow5Days: Productivity30dWindow | null;
}

function parseYmdLocalSafe(ymd?: string): Date {
  if (ymd && /^\d{4}-\d{2}-\d{2}$/.test(ymd)) {
    const [y, m, d] = ymd.split('-').map(Number);
    return new Date(y, m - 1, d, 12, 0, 0);
  }
  return new Date();
}

export function buildLast30DaysProductivitySeries(
  workOrders: WorkOrder[],
  archetypeByCode: Map<string, ActivityArchetype>,
  fieldStateMap: FieldStateMap,
  scope: DailyHhScope,
  overrides: DailyHhOverrideMap,
  referenceDate: Date = new Date(),
  attendanceRecords: PersonnelAttendanceRecord[] = []
): Productivity30dSummary {
  const refYmd = formatYmdLocal(referenceDate);
  const days: string[] = [];
  for (let offset = -29; offset <= 0; offset += 1) {
    days.push(addDaysYmd(refYmd, offset));
  }

  const daySet = new Set(days);
  const plannedByDay: Record<string, number> = {};
  const executedByDay: Record<string, number> = {};
  const activeCountByDay: Record<string, number> = {};
  days.forEach((d) => {
    plannedByDay[d] = 0;
    executedByDay[d] = 0;
    activeCountByDay[d] = 0;
  });

  const scopedOrders =
    scope === 'Todos' ? workOrders : workOrders.filter((w) => w.tank === scope);

  scopedOrders.forEach((wo) => {
    const totalDays = Math.max(1, wo.days);
    const dailyPlan = wo.hh / totalDays;

    days.forEach((dayYmd) => {
      if (wo.startDate <= dayYmd && dayYmd <= wo.endDate) {
        plannedByDay[dayYmd] += dailyPlan;
        activeCountByDay[dayYmd] += 1;
      }
    });

    const state = fieldStateMap[wo.otCode];
    const status = getOrderStatus(state);
    const arch = archetypeByCode.get(wo.archetypeCode);
    const prog = arch
      ? getOrderProgress(arch, state)
      : { checked: 0, total: 0, signatures: 0 };

    let otExecutedHh = 0;
    if (typeof state?.executedHh === 'number' && state.executedHh >= 0) {
      otExecutedHh = state.executedHh;
    } else if (status === 'Completada') {
      otExecutedHh = wo.hh;
    } else if (status === 'En Ejecución') {
      const ratio =
        prog.total > 0
          ? (prog.checked / prog.total) * 0.85 + (prog.signatures / 4) * 0.15
          : prog.signatures / 4;
      otExecutedHh = wo.hh * ratio;
    }

    if (otExecutedHh <= 0) return;

    const elapsedScheduledDays: string[] = [];
    for (let i = 0; i < totalDays; i += 1) {
      const d = addDaysYmd(wo.startDate, i);
      if (d <= refYmd && d <= wo.endDate) {
        elapsedScheduledDays.push(d);
      }
    }

    if (elapsedScheduledDays.length > 0) {
      const perDayExec = otExecutedHh / elapsedScheduledDays.length;
      elapsedScheduledDays.forEach((d) => {
        if (daySet.has(d)) {
          executedByDay[d] += perDayExec;
        }
      });
    } else {
      const stampYmd =
        state?.updatedAt && !Number.isNaN(Date.parse(state.updatedAt))
          ? formatYmdLocal(new Date(state.updatedAt))
          : refYmd;
      if (daySet.has(stampYmd)) {
        executedByDay[stampYmd] += otExecutedHh;
      }
    }
  });

  attendanceRecords.forEach((rec) => {
    if (rec.status !== 'Completada' || rec.workedHh <= 0) return;
    if (scope !== 'Todos' && rec.tank !== scope) return;
    if (daySet.has(rec.dateYmd)) {
      executedByDay[rec.dateYmd] += rec.workedHh;
    }
  });

  const points: Productivity30dPoint[] = days.map((dateYmd) => {
    const [y, m, d] = dateYmd.split('-').map(Number);
    const weekday = SHORT_WEEKDAYS[new Date(y, m - 1, d).getDay()];
    const ddMm = `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`;
    const planificadas = Math.round(plannedByDay[dateYmd] * 10) / 10;
    const derivedExec = Math.round(executedByDay[dateYmd] * 10) / 10;
    const overrideKey = `${scope}::${dateYmd}`;
    const hasOverride = typeof overrides[overrideKey] === 'number';
    const ejecutadas = hasOverride
      ? Math.round(overrides[overrideKey] * 10) / 10
      : derivedExec;
    const eficienciaPct =
      planificadas > 0
        ? Math.round((ejecutadas / planificadas) * 100)
        : ejecutadas > 0
          ? 100
          : 0;
    const deltaHh = Math.round((ejecutadas - planificadas) * 10) / 10;

    return {
      dateYmd,
      axisLabel: ddMm,
      fullLabel: `${weekday} ${ddMm}`,
      planificadas,
      ejecutadas,
      eficienciaPct,
      deltaHh,
      activeOrdersCount: activeCountByDay[dateYmd],
    };
  });

  const totalPlanificadas30 =
    Math.round(points.reduce((s, p) => s + p.planificadas, 0) * 10) / 10;
  const totalEjecutadas30 =
    Math.round(points.reduce((s, p) => s + p.ejecutadas, 0) * 10) / 10;
  const avgEfficiencyPct =
    totalPlanificadas30 > 0
      ? Math.round((totalEjecutadas30 / totalPlanificadas30) * 100)
      : totalEjecutadas30 > 0
        ? 100
        : 0;

  const activePoints = points.filter((p) => p.planificadas > 0 || p.ejecutadas > 0);
  const daysOnTarget = activePoints.filter(
    (p) => p.ejecutadas > 0 && p.eficienciaPct >= 95
  ).length;

  let bestSingleDay: Productivity30dPoint | null = null;
  points.forEach((p) => {
    if (p.ejecutadas <= 0) return;
    if (
      !bestSingleDay ||
      p.eficienciaPct > bestSingleDay.eficienciaPct ||
      (p.eficienciaPct === bestSingleDay.eficienciaPct && p.ejecutadas > bestSingleDay.ejecutadas)
    ) {
      bestSingleDay = p;
    }
  });

  let bestWindow5Days: Productivity30dWindow | null = null;
  for (let i = 0; i <= points.length - 5; i += 1) {
    const slice = points.slice(i, i + 5);
    const sumPlan = Math.round(slice.reduce((s, p) => s + p.planificadas, 0) * 10) / 10;
    const sumExec = Math.round(slice.reduce((s, p) => s + p.ejecutadas, 0) * 10) / 10;
    if (sumExec <= 0) continue;
    const eff = sumPlan > 0 ? Math.round((sumExec / sumPlan) * 100) : 100;
    if (
      !bestWindow5Days ||
      eff > bestWindow5Days.efficiencyPct ||
      (eff === bestWindow5Days.efficiencyPct && sumExec > bestWindow5Days.totalEjecutadas)
    ) {
      bestWindow5Days = {
        startDateYmd: slice[0].dateYmd,
        endDateYmd: slice[slice.length - 1].dateYmd,
        startAxisLabel: slice[0].axisLabel,
        endAxisLabel: slice[slice.length - 1].axisLabel,
        totalPlanificadas: sumPlan,
        totalEjecutadas: sumExec,
        efficiencyPct: eff,
      };
    }
  }

  return {
    points,
    totalPlanificadas30,
    totalEjecutadas30,
    avgEfficiencyPct,
    daysOnTarget,
    activeDaysCount: activePoints.length,
    bestSingleDay,
    bestWindow5Days,
  };
}

function Productivity30dTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: { payload?: Productivity30dPoint }[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;

  return (
    <div className="max-w-xs rounded-lg border border-slate-200 bg-white p-3 text-xs shadow-lg">
      <div className="font-bold text-slate-900">
        {pt.fullLabel} ({pt.dateYmd})
      </div>
      <div className="mt-0.5 text-[11px] text-slate-500">
        OT programadas en ventana: {pt.activeOrdersCount}
      </div>
      <div className="mt-2 space-y-1 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600">HH Planificadas:</span>
          <span className="font-mono font-bold text-sky-700">
            {pt.planificadas.toLocaleString('es-VE')} HH
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600">HH Ejecutadas:</span>
          <span className="font-mono font-bold text-emerald-700">
            {pt.ejecutadas.toLocaleString('es-VE')} HH
          </span>
        </div>
        <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-1">
          <span className="text-slate-600">Diferencia (Δ):</span>
          <span
            className={`font-mono font-bold ${
              pt.deltaHh >= 0 ? 'text-emerald-700' : 'text-amber-700'
            }`}
          >
            {pt.deltaHh > 0 ? `+${pt.deltaHh}` : pt.deltaHh.toLocaleString('es-VE')} HH
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600">Eficiencia Diaria:</span>
          <span
            className={`font-mono font-bold ${
              pt.eficienciaPct >= 95
                ? 'text-emerald-700'
                : pt.eficienciaPct >= 75
                  ? 'text-amber-700'
                  : 'text-slate-900'
            }`}
          >
            {pt.eficienciaPct}%
          </span>
        </div>
      </div>
    </div>
  );
}

export function KpiModuleView({
  archetypes = ACTIVITY_ARCHETYPES,
  workOrders = WORK_ORDERS,
  fieldStateMap,
  programStartDate = INSTITUTIONAL_META.inicioCampana,
  todayYmd = formatYmdLocal(new Date()),
  programEpoch = 0,
  isProgramStarted = true,
  personnelRoster = DEFAULT_PERSONNEL_ROSTER,
  attendanceRecords = [],
  consumablesEvalItems = [],
  bitacoraLogs = [],
  onOpenPareto,
  onOpenProcurement,
  onOpenPersonnel,
  onOpenMonthlyPdfExport,
  onSelectWorkOrder,
  onOpenGuidedForOrder,
}: KpiModuleViewProps) {
  const [kpiSubTab, setKpiSubTab] = useState<'tablero' | 'proyeccion_30d'>('tablero');
  const [chartScope, setChartScope] = useState<ChartTankScope>('Campana8Tanques');
  const [realHhOverrides, setRealHhOverrides] =
    useState<RealHhOverrideMap>(loadRealHhOverrides);
  const [isEditingRealHh, setIsEditingRealHh] = useState<boolean>(false);

  const [dailyScope, setDailyScope] = useState<DailyHhScope>('Todos');
  const [prod30Scope, setProd30Scope] = useState<DailyHhScope>('Todos');
  const [dailyOverrides, setDailyOverrides] =
    useState<DailyHhOverrideMap>(loadDailyHhOverrides);
  const [isEditingDailyHh, setIsEditingDailyHh] = useState<boolean>(false);

  useEffect(() => {
    if (programEpoch > 0) {
      setRealHhOverrides(loadRealHhOverrides());
      setDailyOverrides(loadDailyHhOverrides());
    }
  }, [programEpoch]);

  useEffect(() => {
    return subscribeCloudStoreUpdated((keys) => {
      if (
        keys.includes('real_hh_overrides') ||
        keys.includes('daily_hh_overrides') ||
        keys.includes('workspace_config')
      ) {
        setRealHhOverrides(loadRealHhOverrides());
        setDailyOverrides(loadDailyHhOverrides());
      }
    });
  }, []);

  const availableMonths = useMemo(
    () => getAvailableCampaignMonths(workOrders),
    [workOrders]
  );
  const [selectedReportMonth, setSelectedReportMonth] = useState<string>(() =>
    formatYmdLocal(new Date()).slice(0, 7)
  );

  const effectiveReportMonth = useMemo(() => {
    if (availableMonths.some((m) => m.key === selectedReportMonth)) {
      return selectedReportMonth;
    }
    return availableMonths[0]?.key ?? selectedReportMonth;
  }, [availableMonths, selectedReportMonth]);

  useEffect(() => {
    if (effectiveReportMonth !== selectedReportMonth) {
      setSelectedReportMonth(effectiveReportMonth);
    }
  }, [effectiveReportMonth, selectedReportMonth]);

  const monthlyReportPreview = useMemo(
    () =>
      buildMonthlyKpiReportSummary({
        workOrders,
        archetypes,
        fieldStateMap,
        programStartDate,
        monthKey: effectiveReportMonth,
        realHhOverrides,
        isProgramStarted,
      }),
    [
      workOrders,
      archetypes,
      fieldStateMap,
      programStartDate,
      effectiveReportMonth,
      realHhOverrides,
      isProgramStarted,
    ]
  );

  const archetypeByCode = useMemo(() => {
    const map = new Map<string, ActivityArchetype>();
    archetypes.forEach((a) => map.set(a.code, a));
    return map;
  }, [archetypes]);

  const kpis = useMemo(() => {
    let completed = 0;
    let inProgress = 0;
    let scheduled = 0;
    let earnedHh = 0;
    let totalSteps = 0;
    let checkedSteps = 0;
    let signedSlots = 0;
    const totalSignSlots = workOrders.length * 4;
    const totalPlannedHh = workOrders.reduce((sum, w) => sum + w.hh, 0);

    const byModality: Record<
      Modality,
      { total: number; completed: number; hhTotal: number; hhEarned: number }
    > = {
      Preventivo: { total: 0, completed: 0, hhTotal: 0, hhEarned: 0 },
      Predictivo: { total: 0, completed: 0, hhTotal: 0, hhEarned: 0 },
    };

    const bySystem: Record<
      MmSystemCode,
      { total: number; completed: number; hhTotal: number }
    > = {
      'Sistema 100': { total: 0, completed: 0, hhTotal: 0 },
      'Sistema 200': { total: 0, completed: 0, hhTotal: 0 },
      'Sistema 300': { total: 0, completed: 0, hhTotal: 0 },
    };

    workOrders.forEach((wo) => {
      const state = fieldStateMap[wo.otCode];
      const st = getOrderStatus(state);
      const arch = archetypeByCode.get(wo.archetypeCode);
      const prog = arch
        ? getOrderProgress(arch, state)
        : { checked: 0, total: 0, signatures: 0 };

      const mm = resolveMm001Binding(wo.archetypeCode, {
        phaseId: wo.phaseId,
        modality: wo.modality,
        name: wo.name,
        mmSystemGroup: wo.mmSystemGroup,
        mmProgramCodes: wo.mmProgramCodes,
        mmFrequencyCode: wo.mmFrequencyCode,
      });

      totalSteps += prog.total;
      checkedSteps += prog.checked;
      signedSlots += prog.signatures;

      byModality[wo.modality].total += 1;
      byModality[wo.modality].hhTotal += wo.hh;
      bySystem[mm.mmSystemGroup].total += 1;
      bySystem[mm.mmSystemGroup].hhTotal += wo.hh;

      if (st === 'Completada') {
        completed += 1;
        earnedHh += wo.hh;
        byModality[wo.modality].completed += 1;
        byModality[wo.modality].hhEarned += wo.hh;
        bySystem[mm.mmSystemGroup].completed += 1;
      } else if (st === 'En Ejecución') {
        inProgress += 1;
        const partialRatio = prog.total > 0 ? prog.checked / prog.total : 0;
        const earned = Math.round(wo.hh * partialRatio);
        earnedHh += earned;
        byModality[wo.modality].hhEarned += earned;
      } else {
        scheduled += 1;
      }
    });

    const pctComplete = workOrders.length > 0 ? Math.round((completed / workOrders.length) * 100) : 0;
    const pctSteps = totalSteps > 0 ? Math.round((checkedSteps / totalSteps) * 100) : 0;
    const pctSignatures = totalSignSlots > 0 ? Math.round((signedSlots / totalSignSlots) * 100) : 0;
    const pctHhEarned = totalPlannedHh > 0 ? Math.round((earnedHh / totalPlannedHh) * 100) : 0;

    return {
      completed,
      inProgress,
      scheduled,
      earnedHh,
      totalPlannedHh,
      totalSteps,
      checkedSteps,
      signedSlots,
      totalSignSlots,
      pctComplete,
      pctSteps,
      pctSignatures,
      pctHhEarned,
      byModality,
      bySystem,
    };
  }, [workOrders, fieldStateMap, archetypeByCode]);

  const specialtyComparison = useMemo(
    () =>
      buildSpecialtyHhComparison(
        workOrders,
        archetypeByCode,
        fieldStateMap,
        chartScope,
        realHhOverrides,
        attendanceRecords
      ),
    [workOrders, archetypeByCode, fieldStateMap, chartScope, realHhOverrides, attendanceRecords]
  );

  const specialtyTotals = useMemo(() => {
    const plan = specialtyComparison.reduce((s, r) => s + r.planificadas, 0);
    const real = Math.round(specialtyComparison.reduce((s, r) => s + r.reales, 0) * 10) / 10;
    const pct = plan > 0 ? Math.round((real / plan) * 100) : 0;
    return { plan, real, diff: Math.round((real - plan) * 10) / 10, pct };
  }, [specialtyComparison]);

  const handleRealHhChange = (especialidad: string, rawValue: string) => {
    const key = `${chartScope}::${especialidad}`;
    setRealHhOverrides((prev) => {
      const next = { ...prev };
      if (rawValue.trim() === '') {
        delete next[key];
      } else {
        next[key] = Math.max(0, Number(rawValue) || 0);
      }
      saveRealHhOverrides(next);
      return next;
    });
  };

  const handleResetScopeOverrides = () => {
    setRealHhOverrides((prev) => {
      const next: RealHhOverrideMap = {};
      const prefix = `${chartScope}::`;
      Object.entries(prev).forEach(([k, v]) => {
        if (!k.startsWith(prefix)) next[k] = v;
      });
      saveRealHhOverrides(next);
      return next;
    });
  };

  const daily7DaysData = useMemo(
    () =>
      buildLast7DaysHhComparison(
        workOrders,
        archetypeByCode,
        fieldStateMap,
        dailyScope,
        dailyOverrides,
        new Date(),
        attendanceRecords
      ),
    [workOrders, archetypeByCode, fieldStateMap, dailyScope, dailyOverrides, attendanceRecords]
  );

  const daily7DaysTotals = useMemo(() => {
    const plan = daily7DaysData.reduce((s, r) => s + r.planificadas, 0);
    const exec = daily7DaysData.reduce((s, r) => s + r.ejecutadas, 0);
    const pct = plan > 0 ? Math.round((exec / plan) * 100) : exec > 0 ? 100 : 0;
    return { plan, exec, pct };
  }, [daily7DaysData]);

  const productivity30d = useMemo(
    () =>
      buildLast30DaysProductivitySeries(
        workOrders,
        archetypeByCode,
        fieldStateMap,
        prod30Scope,
        dailyOverrides,
        parseYmdLocalSafe(todayYmd),
        attendanceRecords
      ),
    [
      workOrders,
      archetypeByCode,
      fieldStateMap,
      prod30Scope,
      dailyOverrides,
      todayYmd,
      attendanceRecords,
    ]
  );

  const handleDailyHhChange = (dateYmd: string, rawValue: string) => {
    const key = `${dailyScope}::${dateYmd}`;
    setDailyOverrides((prev) => {
      const next = { ...prev };
      if (rawValue.trim() === '') {
        delete next[key];
      } else {
        next[key] = Math.max(0, Number(rawValue) || 0);
      }
      saveDailyHhOverrides(next);
      return next;
    });
  };

  const handleResetDailyOverrides = () => {
    setDailyOverrides((prev) => {
      const next: DailyHhOverrideMap = {};
      const prefix = `${dailyScope}::`;
      Object.entries(prev).forEach(([k, v]) => {
        if (!k.startsWith(prefix)) next[k] = v;
      });
      saveDailyHhOverrides(next);
      return next;
    });
  };

  const phaseBreakdown = useMemo(() => {
    return PHASE_GROUPS.map((phase) => {
      const orders = workOrders.filter((w) => w.phaseId === phase.id);
      const totalHh = orders.reduce((s, w) => s + w.hh, 0);
      const completed = orders.filter(
        (w) => getOrderStatus(fieldStateMap[w.otCode]) === 'Completada'
      ).length;
      const inProg = orders.filter(
        (w) => getOrderStatus(fieldStateMap[w.otCode]) === 'En Ejecución'
      ).length;
      const pct = orders.length > 0 ? Math.round((completed / orders.length) * 100) : 0;
      return { phase, total: orders.length, completed, inProg, totalHh, pct };
    });
  }, [workOrders, fieldStateMap]);

  return (
    <div className="min-w-0 space-y-5">
      {/* Sub-view Switcher: KPI Dashboard vs 30-Day Personnel & Consumables Forecast */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-slate-900">
            Indicadores de Gestión y Planeación Anticipada
          </h3>
          <p className="text-xs text-slate-600">
            Tablero de Valor Ganado (EV), desempeño por especialidad y proyección de personal y consumibles a 30 días
          </p>
        </div>

        <div className="flex flex-wrap rounded-md border border-slate-300 bg-slate-50 p-0.5">
          <button
            type="button"
            onClick={() => setKpiSubTab('tablero')}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
              kpiSubTab === 'tablero'
                ? 'bg-sky-700 text-white'
                : 'text-slate-700 hover:text-slate-900'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Tablero KPI y Avance
          </button>
          <button
            type="button"
            onClick={() => setKpiSubTab('proyeccion_30d')}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
              kpiSubTab === 'proyeccion_30d'
                ? 'bg-indigo-700 text-white'
                : 'text-slate-700 hover:text-slate-900'
            }`}
          >
            <TrendingUp className="h-3.5 w-3.5" />
            Proyección 30 Días (Personal y Consumibles)
          </button>
        </div>
      </div>

      {kpiSubTab === 'proyeccion_30d' ? (
        <Forecast30DaysView
          workOrders={workOrders}
          archetypes={archetypes}
          fieldStateMap={fieldStateMap}
          personnelRoster={personnelRoster}
          consumablesEvalItems={consumablesEvalItems}
          bitacoraLogs={bitacoraLogs}
          programStartDate={programStartDate}
          todayYmd={todayYmd}
          onOpenProcurement={onOpenProcurement}
          onOpenPersonnel={onOpenPersonnel}
        />
      ) : (
        <>
          {onOpenMonthlyPdfExport && (
            <section className="space-y-3.5 rounded-lg border border-slate-200 bg-white px-4 py-4 sm:px-5">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 shrink-0 text-sky-700" />
                    <h3 className="text-sm font-bold text-slate-900">
                      Informe Mensual Consolidado de Indicadores de Gestión (PDF)
                    </h3>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Consolidado de {monthlyReportPreview.monthLabel}: estadísticas comparativas
                    (Preventivo / Predictivo), desglose de HH por tanque (T-23-01 a
                    T-23-08) y cumplimiento de objetivos de mantenimiento.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={effectiveReportMonth}
                    onChange={(e) => setSelectedReportMonth(e.target.value)}
                    aria-label="Seleccionar mes del reporte consolidado de KPIs"
                    className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-sky-600 focus:outline-none"
                  >
                    {availableMonths.map((m) => (
                      <option key={m.key} value={m.key}>
                        {m.label}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => onOpenMonthlyPdfExport(effectiveReportMonth, realHhOverrides)}
                    className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-sky-700 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-sky-800"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Generar Informe PDF ({monthlyReportPreview.monthLabel})
                  </button>
                </div>
              </div>

              {/* Vista previa en vivo del mes seleccionado antes de exportar */}
              <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 lg:grid-cols-3">
                {/* 1. Comparativa Preventivo / Predictivo */}
                <div className="rounded-md border border-slate-200 bg-slate-50/70 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-slate-700">
                      Comparativa por Modalidad
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-slate-500 tabular-nums">
                      {monthlyReportPreview.monthStats.totalMonthOt} OT en período
                    </span>
                  </div>
                  <div className="mt-2 space-y-1.5">
                    {monthlyReportPreview.modalityIndicators.map((mod) => (
                      <div
                        key={mod.modality}
                        className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-900">{mod.modality}</span>
                          <span className="font-mono text-[11px] font-semibold text-sky-800 tabular-nums">
                            {mod.monthCompletedMod}/{mod.monthOt} OT mes · {mod.compliancePct}% camp.
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center justify-between text-[11px] text-slate-600 tabular-nums">
                          <span>
                            Mes: {mod.monthRealModHh.toLocaleString('es-VE')} /{' '}
                            {mod.monthPlannedModHh.toLocaleString('es-VE')} HH
                          </span>
                          <span className="font-medium text-slate-700">{mod.indicatorStatus}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 2. Desglose HH por Tanque */}
                <div className="rounded-md border border-slate-200 bg-slate-50/70 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-slate-700">
                      Desglose HH por Tanque
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-slate-500 tabular-nums">
                      {monthlyReportPreview.monthStats.monthRealHh.toLocaleString('es-VE')} /{' '}
                      {monthlyReportPreview.monthStats.monthPlannedHh.toLocaleString('es-VE')} HH mes
                    </span>
                  </div>
                  <div className="mt-2 space-y-1.5">
                    {monthlyReportPreview.perTank.map((t) => (
                      <div
                        key={t.tank}
                        className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold text-slate-900">{t.tank}</span>
                          <span className="font-mono text-[11px] font-semibold text-emerald-800 tabular-nums">
                            {t.monthCompliancePct}% mes · {t.compliancePct}% total
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center justify-between text-[11px] text-slate-600 tabular-nums">
                          <span>
                            Mes: {t.monthRealTankHh.toLocaleString('es-VE')} real /{' '}
                            {t.monthPlannedTankHh.toLocaleString('es-VE')} plan HH
                          </span>
                          <span>
                            Acum: {t.realHhTotal.toLocaleString('es-VE')}/
                            {t.plannedHhTotal.toLocaleString('es-VE')} HH
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 3. Cumplimiento de Objetivos de Mantenimiento */}
                <div className="rounded-md border border-slate-200 bg-slate-50/70 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-slate-700">
                      Objetivos de Mantenimiento
                    </span>
                    <span className="rounded bg-slate-200 px-1.5 py-0.5 font-mono text-[11px] font-bold text-slate-800 tabular-nums">
                      {monthlyReportPreview.objectivesSummary.metCount}/
                      {monthlyReportPreview.objectivesSummary.totalCount} en meta
                    </span>
                  </div>
                  <div className="mt-1.5 rounded border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-800">
                    {monthlyReportPreview.objectivesSummary.overallVerdict}
                  </div>
                  <div className="mt-1.5 space-y-1">
                    {monthlyReportPreview.maintenanceObjectives.slice(0, 4).map((obj) => {
                      const statusClass =
                        obj.status === 'Cumplido'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : obj.status === 'Atención'
                            ? 'bg-rose-50 text-rose-800 border-rose-200'
                            : obj.status === 'En Progreso'
                              ? 'bg-sky-50 text-sky-800 border-sky-200'
                              : 'bg-slate-100 text-slate-700 border-slate-200';
                      return (
                        <div
                          key={obj.id}
                          className="flex items-center justify-between gap-2 rounded border border-slate-200 bg-white px-2 py-1 text-[11px]"
                        >
                          <span className="truncate font-medium text-slate-800">
                            {obj.category}
                          </span>
                          <span
                            className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-bold ${statusClass}`}
                          >
                            {obj.status}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>
          )}

      {onOpenPareto && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300/80 bg-gradient-to-r from-slate-900 to-slate-800 px-4 py-3 text-white shadow-sm sm:px-5">
          <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
              Análisis Estadístico de Confiabilidad (80/20)
            </div>
            <div className="mt-0.5 text-xs text-slate-200 sm:text-sm">
              Visualice el Diagrama de Pareto completo, la interpretación ABC y las soluciones de
              ingeniería propuestas.
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenPareto}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-400"
          >
            <BarChart2 className="h-4 w-4" />
            Abrir Diagrama de Pareto
          </button>
        </div>
      )}

      {/* Circular Progress per Tank */}
      <TankCircularProgress
        fieldStateMap={fieldStateMap}
        selectedTank="Todos"
        workOrders={workOrders}
        programStartDate={programStartDate}
      />

      {/* Multi-Horizon Progress Telemetry (Diario · Semanal · Mensual · Trimestral · Anual) */}
      <HorizonProgressTelemetryPanel
        workOrders={workOrders}
        archetypes={archetypes}
        fieldStateMap={fieldStateMap}
        todayYmd={todayYmd}
        isProgramStarted={isProgramStarted}
        onSelectWorkOrder={onSelectWorkOrder ?? (() => {})}
        onOpenGuidedForOrder={onOpenGuidedForOrder}
      />

      {/* Executive KPI Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="min-w-0 rounded-lg border border-slate-200 bg-white px-4 py-3.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Cumplimiento Campaña (OT)
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {kpis.pctComplete}%
          </div>
          <div className="mt-0.5 text-xs text-slate-600 tabular-nums">
            {kpis.completed} / {workOrders.length} OT completadas · {kpis.inProgress} en ejecución
          </div>
        </div>

        <div className="min-w-0 rounded-lg border border-slate-200 bg-white px-4 py-3.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Horas-Hombre Ganadas (EV)
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-sky-700 tabular-nums">
            {kpis.earnedHh.toLocaleString('es-VE')} HH
          </div>
          <div className="mt-0.5 text-xs text-slate-600 tabular-nums">
            {kpis.pctHhEarned}% de {kpis.totalPlannedHh.toLocaleString('es-VE')} HH programadas
          </div>
        </div>

        <div className="min-w-0 rounded-lg border border-slate-200 bg-white px-4 py-3.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Verificación Pasos Niveles I–V
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {kpis.pctSteps}%
          </div>
          <div className="mt-0.5 text-xs text-slate-600 tabular-nums">
            {kpis.checkedSteps.toLocaleString('es-VE')} /{' '}
            {kpis.totalSteps.toLocaleString('es-VE')} pasos chequeados
          </div>
        </div>

        <div className="min-w-0 rounded-lg border border-slate-200 bg-white px-4 py-3.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Liberaciones QA/QC y SIAHO
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
            {kpis.pctSignatures}%
          </div>
          <div className="mt-0.5 text-xs text-slate-600 tabular-nums">
            {kpis.signedSlots} / {kpis.totalSignSlots} firmas registradas
          </div>
        </div>
      </div>

      {/* Cobertura por Sistema Taxonómico MM-MANT-API-001 (Sistemas 100 / 200 / 300) */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {(Object.keys(MM001_SYSTEM_LABELS) as MmSystemCode[]).map((sys) => {
          const stat = kpis.bySystem[sys];
          const pct = stat.total > 0 ? Math.round((stat.completed / stat.total) * 100) : 0;
          return (
            <div
              key={sys}
              className="min-w-0 rounded-lg border border-indigo-200/80 bg-indigo-50/40 px-4 py-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-bold uppercase text-indigo-900">
                  {sys}
                </span>
                <span className="font-mono text-xs font-bold text-indigo-700 tabular-nums">
                  {pct}% ({stat.completed}/{stat.total} OT)
                </span>
              </div>
              <div className="mt-1 truncate text-xs font-medium text-slate-700">
                {MM001_SYSTEM_LABELS[sys].replace(`${sys} · `, '')}
              </div>
              <div className="mt-1 font-mono text-[11px] text-slate-500 tabular-nums">
                Carga: {stat.hhTotal.toLocaleString('es-VE')} HH programadas
              </div>
            </div>
          );
        })}
      </div>

      {/* RECHARTS CUMULATIVE HH COMPARISON & CAMPAIGN COMPLETION PROJECTION */}
      <CampaignProjectionChart
        workOrders={workOrders}
        archetypes={archetypes}
        fieldStateMap={fieldStateMap}
        programStartDate={programStartDate}
        todayYmd={todayYmd}
        isProgramStarted={isProgramStarted}
        attendanceRecords={attendanceRecords}
      />

      {/* RECHARTS BAR CHART: PLANNED VS REAL HH BY 9 SPECIALTIES */}
      <section className="min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-4 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 shrink-0 text-sky-700" />
              <h3 className="text-sm font-bold text-slate-900">
                Horas-Hombre (HH) Planificadas vs. Reales por Especialidad (9 Especialidades EDT)
              </h3>
            </div>
            <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
              Análisis comparativo de eficiencia · Planificadas:{' '}
              <strong className="font-mono text-sky-700">
                {specialtyTotals.plan.toLocaleString('es-VE')} HH
              </strong>{' '}
              vs. Reales:{' '}
              <strong className="font-mono text-emerald-700">
                {specialtyTotals.real.toLocaleString('es-VE')} HH
              </strong>{' '}
              ({specialtyTotals.pct}% ejecución)
            </p>
          </div>

          <div className="flex w-full flex-wrap items-center gap-2 lg:w-auto">
            <select
              value={chartScope}
              onChange={(e) => setChartScope(e.target.value as ChartTankScope)}
              aria-label="Alcance del gráfico comparativo de HH"
              className="w-full max-w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 sm:w-auto"
            >
              <option value="Campana8Tanques">
                Campaña {INSTITUTIONAL_META.tanques.length} Tanques ({INSTITUTIONAL_META.hhProyeccionCampanaEdt.toLocaleString('es-VE')} HH EDT)
              </option>
              <option value="Base1Tanque">
                Base Estándar 1 Tanque ({INSTITUTIONAL_META.hhTotalTanqueBase.toLocaleString('es-VE')} HH)
              </option>
              {INSTITUTIONAL_META.tanques.map((tId) => (
                <option key={tId} value={tId}>
                  Tanque {tId} ({INSTITUTIONAL_META.hhTotalTanqueBase.toLocaleString('es-VE')} HH)
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setIsEditingRealHh((prev) => !prev)}
              aria-pressed={isEditingRealHh}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${
                isEditingRealHh
                  ? 'border-sky-700 bg-sky-50 text-sky-900'
                  : 'border-slate-300 bg-white text-slate-800 hover:border-sky-600 hover:text-sky-700'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-sky-700" />
              {isEditingRealHh ? 'Ocultar Carga HH Reales' : 'Registrar HH Reales'}
            </button>
          </div>
        </div>

        {/* Recharts Bar Chart Container */}
        <div className="min-w-0 px-3 py-5 sm:px-6">
          <div className="h-[340px] w-full min-w-0 sm:h-[360px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={specialtyComparison}
                margin={{ top: 12, right: 16, left: 4, bottom: 48 }}
                barGap={4}
                barCategoryGap="18%"
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="shortLabel"
                  interval={0}
                  angle={-22}
                  textAnchor="end"
                  height={64}
                  tick={{ fill: '#334155', fontSize: 11, fontWeight: 600 }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#475569', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) => `${v}`}
                  width={52}
                />
                <Tooltip
                  content={<SpecialtyHhTooltip />}
                  cursor={{ fill: '#F1F5F9', opacity: 0.7 }}
                />
                <Legend
                  verticalAlign="top"
                  align="right"
                  height={32}
                  wrapperStyle={{ fontSize: '12px', fontWeight: 600 }}
                />
                <Bar
                  dataKey="planificadas"
                  name="HH Planificadas (EDT)"
                  fill="#0369A1"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={28}
                />
                <Bar
                  dataKey="reales"
                  name="HH Reales (Ejecutadas)"
                  fill="#059669"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={28}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Optional Editable Real HH & Comparative Efficiency Matrix */}
        <div className="border-t border-slate-200">
          {isEditingRealHh && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-sky-50/60 px-5 py-2.5 text-xs text-sky-950">
              <span>
                Ingrese horas reales reportadas en partes diarios para comparar contra el plan EDT, o
                deje vacío para calcular automáticamente según avance de OT en campo.
              </span>
              <button
                type="button"
                onClick={handleResetScopeOverrides}
                className="inline-flex items-center gap-1 rounded border border-sky-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-sky-800 hover:bg-sky-50"
              >
                <RotateCcw className="h-3 w-3" />
                Restablecer Automático
              </button>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  <th className="px-4 py-2">Especialidad de Personal</th>
                  <th className="px-4 py-2 text-right">Planificadas (HH)</th>
                  <th className="px-4 py-2 text-right">
                    {isEditingRealHh ? 'Reales en Campo (HH)' : 'Reales (HH)'}
                  </th>
                  <th className="px-4 py-2 text-right">Diferencia (Δ HH)</th>
                  <th className="px-4 py-2 text-right">Eficiencia / Avance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {specialtyComparison.map((row) => {
                  const overrideKey = `${chartScope}::${row.especialidad}`;
                  const manualVal = realHhOverrides[overrideKey];

                  return (
                    <tr key={row.especialidad} className="hover:bg-slate-50">
                      <td className="px-4 py-2 font-semibold text-slate-900">
                        {row.especialidad}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2 text-right font-mono font-semibold text-sky-700 tabular-nums">
                        {row.planificadas.toLocaleString('es-VE')}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2 text-right font-mono tabular-nums">
                        {isEditingRealHh ? (
                          <input
                            type="number"
                            min={0}
                            step="1"
                            value={
                              typeof manualVal === 'number' ? manualVal : ''
                            }
                            placeholder={String(row.realesDerivadas)}
                            onChange={(e) =>
                              handleRealHhChange(row.especialidad, e.target.value)
                            }
                            aria-label={`Horas reales para ${row.especialidad}`}
                            className="w-24 rounded border border-slate-300 bg-white px-2 py-1 text-right font-mono text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                          />
                        ) : (
                          <span className="font-bold text-emerald-700">
                            {row.reales.toLocaleString('es-VE')}
                            {row.isManualOverride && (
                              <span className="ml-1 font-sans text-[10px] font-semibold text-slate-500">
                                (Campo)
                              </span>
                            )}
                          </span>
                        )}
                      </td>
                      <td
                        className={`whitespace-nowrap px-4 py-2 text-right font-mono font-semibold tabular-nums ${
                          row.variacion >= 0 ? 'text-emerald-700' : 'text-slate-600'
                        }`}
                      >
                        {row.variacion > 0
                          ? `+${row.variacion.toLocaleString('es-VE')}`
                          : row.variacion.toLocaleString('es-VE')}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2 text-right font-mono font-bold text-slate-900 tabular-nums">
                        {row.eficienciaPct}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* RECHARTS BAR CHART: DAILY PLANNED VS EXECUTED HH (LAST 7 DAYS) */}
      <section className="min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-4 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <CalendarRange className="h-4 w-4 shrink-0 text-sky-700" />
              <h3 className="text-sm font-bold text-slate-900">
                Avance Diario de Horas-Hombre (HH): Ejecutadas vs. Planificadas (Últimos 7 Días)
              </h3>
            </div>
            <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
              Período {daily7DaysData[0]?.dateYmd} al {daily7DaysData[daily7DaysData.length - 1]?.dateYmd}{' '}
              · Planificadas:{' '}
              <strong className="font-mono text-sky-700">
                {daily7DaysTotals.plan.toLocaleString('es-VE')} HH
              </strong>{' '}
              vs. Ejecutadas:{' '}
              <strong className="font-mono text-emerald-700">
                {daily7DaysTotals.exec.toLocaleString('es-VE')} HH
              </strong>{' '}
              ({daily7DaysTotals.pct}% cumplimiento)
            </p>
          </div>

          <div className="flex w-full flex-wrap items-center gap-2 lg:w-auto">
            <select
              value={dailyScope}
              onChange={(e) => setDailyScope(e.target.value as DailyHhScope)}
              aria-label="Filtrar gráfico diario de últimos 7 días por tanque"
              className="w-full max-w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 sm:w-auto"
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
              onClick={() => setIsEditingDailyHh((prev) => !prev)}
              aria-pressed={isEditingDailyHh}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${
                isEditingDailyHh
                  ? 'border-sky-700 bg-sky-50 text-sky-900'
                  : 'border-slate-300 bg-white text-slate-800 hover:border-sky-600 hover:text-sky-700'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-sky-700" />
              {isEditingDailyHh ? 'Ocultar Parte Diario' : 'Registrar HH por Día'}
            </button>
          </div>
        </div>

        <div className="min-w-0 px-3 py-5 sm:px-6">
          <div className="h-[300px] w-full min-w-0 sm:h-[330px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={daily7DaysData}
                margin={{ top: 12, right: 16, left: 4, bottom: 16 }}
                barGap={4}
                barCategoryGap="20%"
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="shortDay"
                  interval={0}
                  tick={{ fill: '#334155', fontSize: 11, fontWeight: 600 }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#475569', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) => `${v}`}
                  width={48}
                />
                <Tooltip
                  content={<DailyHhTooltip />}
                  cursor={{ fill: '#F1F5F9', opacity: 0.7 }}
                />
                <Legend
                  verticalAlign="top"
                  align="right"
                  height={32}
                  wrapperStyle={{ fontSize: '12px', fontWeight: 600 }}
                />
                <Bar
                  dataKey="planificadas"
                  name="HH Planificadas / Día"
                  fill="#0369A1"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={32}
                />
                <Bar
                  dataKey="ejecutadas"
                  name="HH Ejecutadas / Día"
                  fill="#059669"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={32}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="border-t border-slate-200">
          {isEditingDailyHh && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-sky-50/60 px-5 py-2.5 text-xs text-sky-950">
              <span>
                Registre las horas ejecutadas del parte diario por fecha o deje vacío para calcular
                automáticamente según el avance y HH reales de cada OT.
              </span>
              <button
                type="button"
                onClick={handleResetDailyOverrides}
                className="inline-flex items-center gap-1 rounded border border-sky-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-sky-800 hover:bg-sky-50"
              >
                <RotateCcw className="h-3 w-3" />
                Restablecer Automático
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 divide-x divide-y divide-slate-200 sm:grid-cols-4 lg:grid-cols-7 lg:divide-y-0">
            {daily7DaysData.map((row) => {
              const overrideKey = `${dailyScope}::${row.dateYmd}`;
              const manualVal = dailyOverrides[overrideKey];
              return (
                <div key={row.dateYmd} className="min-w-0 px-3 py-2.5 text-xs">
                  <div className="font-semibold text-slate-900">{row.shortDay}</div>
                  <div className="mt-1 flex items-center justify-between gap-1 text-[11px] text-slate-600 tabular-nums">
                    <span>Plan:</span>
                    <span className="font-mono font-semibold text-sky-700">
                      {row.planificadas} HH
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center justify-between gap-1 text-[11px] text-slate-600 tabular-nums">
                    <span>Ejec:</span>
                    {isEditingDailyHh ? (
                      <input
                        type="number"
                        min={0}
                        step="1"
                        value={typeof manualVal === 'number' ? manualVal : ''}
                        placeholder={String(row.ejecutadasDerivadas)}
                        onChange={(e) => handleDailyHhChange(row.dateYmd, e.target.value)}
                        aria-label={`HH ejecutadas el ${row.dateYmd}`}
                        className="w-16 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-right font-mono text-[11px] text-slate-900 focus:border-sky-600 focus:outline-none"
                      />
                    ) : (
                      <span className="font-mono font-bold text-emerald-700">
                        {row.ejecutadas} HH
                      </span>
                    )}
                  </div>
                  <div className="mt-1 font-mono text-[10px] font-semibold text-slate-500 tabular-nums">
                    Cumpl.: {row.cumplimientoPct}%
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* RECHARTS LINE CHART: 30-DAY PRODUCTIVITY TREND (HH EJECUTADAS VS PLANIFICADAS) */}
      <section
        aria-label="Tendencia de productividad últimos 30 días"
        className="min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-white"
      >
        <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-4 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <TrendingUp className="h-4 w-4 shrink-0 text-emerald-700" />
              <h3 className="text-sm font-bold text-slate-900">
                Tendencia de Productividad Últimos 30 Días (HH Ejecutadas vs. Planificadas)
              </h3>
              {productivity30d.bestWindow5Days && (
                <span className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-emerald-50 px-2 py-0.5 font-mono text-[10.5px] font-bold text-emerald-800">
                  <Award className="h-3 w-3" />
                  Pico 5d: {productivity30d.bestWindow5Days.startAxisLabel}–
                  {productivity30d.bestWindow5Days.endAxisLabel} (
                  {productivity30d.bestWindow5Days.efficiencyPct}%)
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
              Ventana {productivity30d.points[0]?.dateYmd} al{' '}
              {productivity30d.points[productivity30d.points.length - 1]?.dateYmd} · Planificadas:{' '}
              <strong className="font-mono text-sky-700">
                {productivity30d.totalPlanificadas30.toLocaleString('es-VE')} HH
              </strong>{' '}
              · Ejecutadas:{' '}
              <strong className="font-mono text-emerald-700">
                {productivity30d.totalEjecutadas30.toLocaleString('es-VE')} HH
              </strong>{' '}
              · Eficiencia promedio:{' '}
              <strong className="font-mono text-slate-900">
                {productivity30d.avgEfficiencyPct}%
              </strong>
            </p>
          </div>

          <div className="flex w-full flex-wrap items-center gap-2 lg:w-auto">
            <select
              value={prod30Scope}
              onChange={(e) => setProd30Scope(e.target.value as DailyHhScope)}
              aria-label="Filtrar tendencia de productividad 30 días por tanque"
              className="w-full max-w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 sm:w-auto"
            >
              <option value="Todos">Todos los Tanques</option>
              {INSTITUTIONAL_META.tanques.map((t) => (
                <option key={t} value={t}>
                  Tanque {t}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="min-w-0 px-3 py-5 sm:px-6">
          <div className="h-[310px] w-full min-w-0 sm:h-[340px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={productivity30d.points}
                margin={{ top: 14, right: 20, left: 6, bottom: 16 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                {productivity30d.bestWindow5Days && (
                  <ReferenceArea
                    x1={productivity30d.bestWindow5Days.startAxisLabel}
                    x2={productivity30d.bestWindow5Days.endAxisLabel}
                    fill="#10B981"
                    fillOpacity={0.12}
                    stroke="#059669"
                    strokeOpacity={0.35}
                    strokeDasharray="4 4"
                  />
                )}
                <XAxis
                  dataKey="axisLabel"
                  interval={2}
                  tick={{ fill: '#334155', fontSize: 11, fontWeight: 600 }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#475569', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) => `${v} HH`}
                  width={56}
                />
                <Tooltip content={<Productivity30dTooltip />} />
                <Legend
                  verticalAlign="top"
                  align="right"
                  height={32}
                  wrapperStyle={{ fontSize: '12px', fontWeight: 600 }}
                />
                <Line
                  type="monotone"
                  dataKey="planificadas"
                  name="HH Planificadas (Línea Base)"
                  stroke="#0284C7"
                  strokeWidth={2}
                  strokeDasharray="5 4"
                  dot={false}
                  activeDot={{ r: 4 }}
                />
                <Line
                  type="monotone"
                  dataKey="ejecutadas"
                  name="HH Ejecutadas (Productividad Real)"
                  stroke="#059669"
                  strokeWidth={2.75}
                  dot={{ r: 2.5, fill: '#059669', strokeWidth: 0 }}
                  activeDot={{ r: 5, fill: '#059669', stroke: '#ffffff', strokeWidth: 2 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Peak Efficiency Periods Summary Strip */}
        <div className="grid grid-cols-1 divide-y divide-slate-200 border-t border-slate-200 bg-slate-50/50 sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
          <div className="px-4 py-3 text-xs tabular-nums">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Ventana de Mayor Eficiencia (5 Días)
            </div>
            <div className="mt-1 font-mono text-sm font-bold text-emerald-700">
              {productivity30d.bestWindow5Days
                ? `${productivity30d.bestWindow5Days.startAxisLabel} – ${productivity30d.bestWindow5Days.endAxisLabel} (${productivity30d.bestWindow5Days.efficiencyPct}%)`
                : 'Sin ejecución en últimos 30d'}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-600">
              {productivity30d.bestWindow5Days
                ? `${productivity30d.bestWindow5Days.totalEjecutadas} HH ejec. / ${productivity30d.bestWindow5Days.totalPlanificadas} HH plan.`
                : 'Registre avance o partes diarios para resaltar el pico'}
            </div>
          </div>

          <div className="px-4 py-3 text-xs tabular-nums">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Jornada Pico Individual
            </div>
            <div className="mt-1 font-mono text-sm font-bold text-slate-900">
              {productivity30d.bestSingleDay
                ? `${productivity30d.bestSingleDay.fullLabel} (${productivity30d.bestSingleDay.eficienciaPct}%)`
                : '—'}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-600">
              {productivity30d.bestSingleDay
                ? `${productivity30d.bestSingleDay.ejecutadas} HH ejecutadas frente a ${productivity30d.bestSingleDay.planificadas} HH plan.`
                : 'Sin registros diarios ejecutados'}
            </div>
          </div>

          <div className="px-4 py-3 text-xs tabular-nums">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Eficiencia Media 30 Días
            </div>
            <div
              className={`mt-1 font-mono text-sm font-bold ${
                productivity30d.avgEfficiencyPct >= 95
                  ? 'text-emerald-700'
                  : productivity30d.avgEfficiencyPct >= 75
                    ? 'text-amber-700'
                    : 'text-slate-900'
              }`}
            >
              {productivity30d.avgEfficiencyPct}%
            </div>
            <div className="mt-0.5 text-[11px] text-slate-600">
              {productivity30d.totalEjecutadas30.toLocaleString('es-VE')} /{' '}
              {productivity30d.totalPlanificadas30.toLocaleString('es-VE')} HH acumuladas
            </div>
          </div>

          <div className="px-4 py-3 text-xs tabular-nums">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Días en Meta (≥95% Cumpl.)
            </div>
            <div className="mt-1 font-mono text-sm font-bold text-sky-700">
              {productivity30d.daysOnTarget} / {productivity30d.activeDaysCount} días activos
            </div>
            <div className="mt-0.5 text-[11px] text-slate-600">
              Área sombreada verde indica el bloque consecutivo de máxima productividad
            </div>
          </div>
        </div>
      </section>

      {/* KPI by Modality + KPI by Phase */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="min-w-0 rounded-lg border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 shrink-0 text-sky-700" />
              <h3 className="text-sm font-bold text-slate-900">
                Indicadores por Modalidad de Mantenimiento
              </h3>
            </div>
          </div>
          <div className="divide-y divide-slate-200 p-5">
            {(['Preventivo', 'Predictivo'] as Modality[]).map((mod) => {
              const d = kpis.byModality[mod];
              const pct = d.total > 0 ? Math.round((d.completed / d.total) * 100) : 0;
              return (
                <div key={mod} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-slate-900">{mod}</span>
                    <span className="font-mono font-semibold text-slate-700 tabular-nums">
                      {d.completed} / {d.total} OT ({pct}%) · {d.hhTotal.toLocaleString('es-VE')} HH
                    </span>
                  </div>
                  <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      style={{ width: `${pct}%` }}
                      className="h-full rounded-full bg-sky-700 transition-all duration-300"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="min-w-0 rounded-lg border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <h3 className="text-sm font-bold text-slate-900">
              Avance Físico por Fase EDT ({INSTITUTIONAL_META.tanques.length} Tanques Consolidados)
            </h3>
          </div>
          <div className="divide-y divide-slate-200">
            {phaseBreakdown.map((item) => (
              <div key={item.phase.id} className="px-5 py-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-900">
                    {item.phase.isRoutine ? 'RUTINAS / CBM' : `EDT ${item.phase.edt}`} ·{' '}
                    {item.phase.shortTitle}
                  </span>
                  <span className="font-mono font-semibold text-slate-700 tabular-nums">
                    {item.completed}/{item.total} OT ({item.pct}%)
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    style={{ width: `${item.pct}%` }}
                    className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
        </>
      )}
    </div>
  );
}

/* ============================================================================
 * 3. TRACKING & PROGRESS MODULE VIEW (SEGUIMIENTO Y PROGRESO)
 * ============================================================================ */
interface ProgressTrackingModuleViewProps {
  archetypes?: ActivityArchetype[];
  workOrders?: WorkOrder[];
  fieldStateMap: FieldStateMap;
  todayYmd?: string;
  isProgramStarted?: boolean;
  onSelectWorkOrder: (wo: WorkOrder) => void;
  onToggleNeedsReview?: (otCode: string) => void;
  onUpdateExecutedHh?: (otCode: string, executedHh?: number) => void;
  onRemoveFromDailyPlan?: (otCode: string) => void;
  onOpenDailyPlanner?: () => void;
  onOpenExportModal: () => void;
  onOpenConsolidatedPdfExport?: () => void;
  onOpenAuditPdfExport?: () => void;
  onOpenReviewDailyClosePdfExport?: () => void;
  qaReports?: QaQualityReportRecord[];
  onOpenQaReportPdf?: (otCode: string) => void;
  onOpenHydrostaticReports?: () => void;
}

function formatRecentTime(iso?: string): string | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return null;
  const d = new Date(ms);
  return d.toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' });
}

export function ProgressTrackingModuleView({
  archetypes = ACTIVITY_ARCHETYPES,
  workOrders = WORK_ORDERS,
  fieldStateMap,
  todayYmd = formatYmdLocal(new Date()),
  isProgramStarted = true,
  onSelectWorkOrder,
  onToggleNeedsReview,
  onUpdateExecutedHh,
  onRemoveFromDailyPlan,
  onOpenDailyPlanner,
  onOpenExportModal,
  onOpenConsolidatedPdfExport,
  onOpenAuditPdfExport,
  onOpenReviewDailyClosePdfExport,
  qaReports = [],
  onOpenQaReportPdf,
  onOpenHydrostaticReports,
}: ProgressTrackingModuleViewProps) {
  const [tankFilter, setTankFilter] = useState<'Todos' | TankId>('Todos');
  const [statusFilter, setStatusFilter] = useState<'Todos' | OrderStatus>('Todos');
  const [onlyRecentOrReview, setOnlyRecentOrReview] = useState<boolean>(false);
  const [onlyInReview, setOnlyInReview] = useState<boolean>(false);
  const [onlyHhAlerts, setOnlyHhAlerts] = useState<boolean>(false);
  const [onlyDailyPrioritized, setOnlyDailyPrioritized] = useState<boolean>(false);
  const [alertsExpanded, setAlertsExpanded] = useState<boolean>(true);
  const [showAllAlertCards, setShowAllAlertCards] = useState<boolean>(false);
  const [query, setQuery] = useState<string>('');

  const archetypeByCode = useMemo(() => {
    const map = new Map<string, ActivityArchetype>();
    archetypes.forEach((a) => map.set(a.code, a));
    return map;
  }, [archetypes]);

  const deviationsByOt = useMemo(() => {
    const map = new Map<string, OrderHhDeviation>();
    workOrders.forEach((wo) => {
      const arch = archetypeByCode.get(wo.archetypeCode);
      map.set(
        wo.otCode,
        evaluateOrderHhDeviation(wo, arch, fieldStateMap[wo.otCode], new Date(), isProgramStarted)
      );
    });
    return map;
  }, [workOrders, archetypeByCode, fieldStateMap, isProgramStarted]);

  const alertSummary = useMemo(() => {
    const entries: { wo: WorkOrder; dev: OrderHhDeviation }[] = [];
    let criticalCount = 0;
    let warningCount = 0;
    let totalExcessHh = 0;

    workOrders.forEach((wo) => {
      const dev = deviationsByOt.get(wo.otCode);
      if (!dev || dev.severity === 'none') return;
      entries.push({ wo, dev });
      totalExcessHh += dev.excessHh;
      if (dev.severity === 'critical') criticalCount += 1;
      else warningCount += 1;
    });

    entries.sort((a, b) => {
      if (a.dev.severity !== b.dev.severity) {
        return a.dev.severity === 'critical' ? -1 : 1;
      }
      return b.dev.excessHh - a.dev.excessHh || a.wo.otCode.localeCompare(b.wo.otCode);
    });

    return {
      entries,
      criticalCount,
      warningCount,
      totalExcessHh: Math.round(totalExcessHh * 10) / 10,
    };
  }, [workOrders, deviationsByOt]);

  const recentOrReviewCount = useMemo(
    () =>
      workOrders.filter((wo) =>
        isOrderRecentOrNeedsReview(fieldStateMap[wo.otCode])
      ).length,
    [workOrders, fieldStateMap]
  );

  const inReviewCount = useMemo(
    () =>
      workOrders.filter((wo) => Boolean(fieldStateMap[wo.otCode]?.needsReview)).length,
    [workOrders, fieldStateMap]
  );

  const dailyPrioritizedEntries = useMemo(
    () => getDailyPlannedOrders(workOrders, fieldStateMap, todayYmd),
    [workOrders, fieldStateMap, todayYmd]
  );

  const dailyPriorityRankMap = useMemo(() => {
    const map = new Map<string, number>();
    dailyPrioritizedEntries.forEach((entry) => {
      map.set(entry.wo.otCode, entry.priorityRank);
    });
    return map;
  }, [dailyPrioritizedEntries]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = workOrders.filter((wo) => {
      if (tankFilter !== 'Todos' && wo.tank !== tankFilter) return false;
      const state = fieldStateMap[wo.otCode];
      const st = getOrderStatus(state);
      if (statusFilter !== 'Todos' && st !== statusFilter) return false;
      if (onlyRecentOrReview && !isOrderRecentOrNeedsReview(state)) return false;
      if (onlyInReview && !state?.needsReview) return false;
      if (onlyDailyPrioritized && !dailyPriorityRankMap.has(wo.otCode)) return false;
      const dev = deviationsByOt.get(wo.otCode);
      if (onlyHhAlerts && (!dev || dev.severity === 'none')) return false;
      if (!q) return true;
      const mm = resolveMm001Binding(wo.archetypeCode, {
        phaseId: wo.phaseId,
        modality: wo.modality,
        name: wo.name,
        mmSystemGroup: wo.mmSystemGroup,
        mmProgramCodes: wo.mmProgramCodes,
        mmFrequencyCode: wo.mmFrequencyCode,
      });
      return (
        wo.otCode.toLowerCase().includes(q) ||
        wo.name.toLowerCase().includes(q) ||
        wo.edt.toLowerCase().includes(q) ||
        mm.mmProgramCodes.some((c) => c.toLowerCase().includes(q)) ||
        mm.mmSystemGroup.toLowerCase().includes(q) ||
        mm.mmSopSection.toLowerCase().includes(q)
      );
    });

    if (dailyPriorityRankMap.size === 0) return list;

    return [...list].sort((a, b) => {
      const rankA = dailyPriorityRankMap.get(a.otCode);
      const rankB = dailyPriorityRankMap.get(b.otCode);
      if (rankA !== undefined && rankB !== undefined) return rankA - rankB;
      if (rankA !== undefined) return -1;
      if (rankB !== undefined) return 1;
      return 0;
    });
  }, [
    workOrders,
    tankFilter,
    statusFilter,
    onlyRecentOrReview,
    onlyInReview,
    onlyDailyPrioritized,
    onlyHhAlerts,
    query,
    fieldStateMap,
    deviationsByOt,
    dailyPriorityRankMap,
  ]);

  const visibleAlertCards = showAllAlertCards
    ? alertSummary.entries
    : alertSummary.entries.slice(0, 6);

  return (
    <div className="min-w-0 space-y-4">
      <section className="min-w-0 rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 shrink-0 text-sky-700" />
              <h3 className="text-sm font-bold text-slate-900">
                Seguimiento en Campo, Control de Pasos Niveles I–V y Firmas de Liberación
              </h3>
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              Haga clic en cualquier orden para actualizar sus listas de verificación, registrar HH
              reales ejecutadas, marcar revisión técnica o firmar por rol.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenReviewDailyClosePdfExport && (
              <button
                type="button"
                onClick={onOpenReviewDailyClosePdfExport}
                title="Exportar reporte PDF de cierre diario con observaciones y notas destacadas únicamente de órdenes 'En Revisión'"
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-amber-700 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-amber-800"
              >
                <Flag className="h-3.5 w-3.5" />
                PDF Cierre Diario (En Revisión · {inReviewCount})
              </button>
            )}

            {onOpenAuditPdfExport && (
              <button
                type="button"
                onClick={onOpenAuditPdfExport}
                title="Exportar PDF consolidado de auditoría con todos los comentarios, notas y firmas I–IV de todas las OT (incluye CSV para Excel)"
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-indigo-700 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-800"
              >
                <ClipboardCheck className="h-3.5 w-3.5" />
                Exportar PDF Auditoría (Notas y Firmas)
              </button>
            )}

            {onOpenConsolidatedPdfExport && (
              <button
                type="button"
                onClick={onOpenConsolidatedPdfExport}
                title="Exportar informe PDF consolidado con historial completo de todas las OT para análisis en hojas de cálculo"
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-800"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                Exportar PDF Consolidado (Histórico OT)
              </button>
            )}

            {onOpenHydrostaticReports && (
              <button
                type="button"
                onClick={onOpenHydrostaticReports}
                title="Generar reportes de Prueba Hidrostática PTS con testigos fotográficos en PDF o Word (.docx)"
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800"
              >
                <Droplets className="h-3.5 w-3.5" />
                PTS Prueba Hidrostática (PDF/Word)
              </button>
            )}

            <button
              type="button"
              onClick={onOpenExportModal}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-sky-700 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-sky-800"
            >
              <Printer className="h-3.5 w-3.5" />
              Exportar / Imprimir Seguimiento
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3">
          <div className="relative w-full sm:w-60">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar OT, EDT o actividad..."
              className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
            />
          </div>

          <select
            value={tankFilter}
            onChange={(e) => setTankFilter(e.target.value as 'Todos' | TankId)}
            aria-label="Filtrar seguimiento por tanque"
            className="w-full max-w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 sm:w-auto"
          >
            <option value="Todos">Todos los Tanques ({workOrders.length} OT)</option>
            {INSTITUTIONAL_META.tanques.map((t) => (
              <option key={t} value={t}>
                Tanque {t}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'Todos' | OrderStatus)}
            aria-label="Filtrar seguimiento por estado"
            className="w-full max-w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 sm:w-auto"
          >
            <option value="Todos">Todos los Estados</option>
            <option value="Completada">Completada</option>
            <option value="En Ejecución">En Ejecución</option>
            <option value="Programada">Programada</option>
          </select>

          <button
            type="button"
            onClick={() => setOnlyInReview((prev) => !prev)}
            aria-pressed={onlyInReview}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${
              onlyInReview
                ? 'border-amber-700 bg-amber-100 text-amber-950'
                : 'border-slate-300 bg-white text-slate-700 hover:border-amber-600 hover:text-amber-800'
            }`}
          >
            <Flag className="h-3.5 w-3.5 text-amber-700" />
            <span>Solo En Revisión</span>
            <span className="rounded-full bg-amber-700 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white tabular-nums">
              {inReviewCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setOnlyRecentOrReview((prev) => !prev)}
            aria-pressed={onlyRecentOrReview}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${
              onlyRecentOrReview
                ? 'border-amber-600 bg-amber-50 text-amber-900'
                : 'border-slate-300 bg-white text-slate-700 hover:border-amber-600 hover:text-amber-800'
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            <span>Últimas 24h / Revisión</span>
            <span className="rounded-full bg-amber-600 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white tabular-nums">
              {recentOrReviewCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setOnlyDailyPrioritized((prev) => !prev)}
            aria-pressed={onlyDailyPrioritized}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${
              onlyDailyPrioritized
                ? 'border-sky-700 bg-sky-100 text-sky-950'
                : 'border-slate-300 bg-white text-slate-700 hover:border-sky-600 hover:text-sky-800'
            }`}
          >
            <CalendarCheck className="h-3.5 w-3.5 text-sky-700" />
            <span>Prioridad Hoy</span>
            <span className="font-mono text-[11px] font-bold text-sky-800 tabular-nums">
              {dailyPrioritizedEntries.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setOnlyHhAlerts((prev) => !prev)}
            aria-pressed={onlyHhAlerts}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${
              onlyHhAlerts
                ? 'border-rose-700 bg-rose-50 text-rose-900'
                : 'border-slate-300 bg-white text-slate-700 hover:border-rose-600 hover:text-rose-800'
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5 text-rose-700" />
            <span>Alertas HH / Avance</span>
            <span
              className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold text-white tabular-nums ${
                alertSummary.criticalCount > 0
                  ? 'bg-rose-700'
                  : alertSummary.warningCount > 0
                    ? 'bg-amber-600'
                    : 'bg-emerald-700'
              }`}
            >
              {alertSummary.entries.length}
            </span>
          </button>
        </div>
      </section>

      {/* Interactive 8-Tank Ring Chart (HH Compliance vs Physical Progress + Click-to-Filter) */}
      <TrackingTankRingChart
        workOrders={workOrders}
        archetypes={archetypes}
        fieldStateMap={fieldStateMap}
        selectedTank={tankFilter}
        isProgramStarted={isProgramStarted}
        onSelectTank={setTankFilter}
      />

      {/* Auto-generated QA/QC Control PDF Reports (Niveles I–IV on OT Completion) */}
      {qaReports.length > 0 && (
        <section
          aria-label="Reportes automáticos de control de calidad QA/QC Niveles I–IV"
          className="min-w-0 rounded-lg border border-emerald-200 bg-white"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-100 bg-emerald-50/60 px-4 py-3 sm:px-5">
            <div className="flex min-w-0 items-center gap-2">
              <FileCheck2 className="h-4 w-4 shrink-0 text-emerald-700" />
              <div className="min-w-0">
                <h4 className="text-xs font-bold text-slate-900 sm:text-sm">
                  Reportes Automáticos QA/QC Niveles I–IV ({qaReports.length} OT Liberadas)
                </h4>
                <p className="text-[11px] text-slate-600">
                  Generados automáticamente al completar 4/4 firmas (Residente · SIAHO · QA/QC · Frente) con código de verificación y trazabilidad PDF.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 p-4 sm:grid-cols-2 lg:grid-cols-3">
            {qaReports.slice(0, 6).map((rep) => (
              <div
                key={rep.id}
                className="flex min-w-0 flex-col justify-between gap-2 rounded-md border border-slate-200 bg-slate-50/70 p-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
                    <span className="truncate font-mono font-bold text-emerald-800">
                      {rep.reportCode}
                    </span>
                    <span className="shrink-0 font-mono font-semibold text-slate-500">
                      {rep.tank} · 4/4 Firmas
                    </span>
                  </div>
                  <div className="mt-1 truncate text-xs font-semibold text-slate-900">
                    {rep.otCode} — {rep.otName}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
                    Pasos: {rep.stepsChecked}/{rep.stepsTotal} (
                    {rep.stepsTotal > 0 ? Math.round((rep.stepsChecked / rep.stepsTotal) * 100) : 0}
                    %) · {rep.witnessCount ?? 0} foto(s) Nivel IV ·{' '}
                    {new Date(rep.generatedAt).toLocaleString('es-VE', {
                      dateStyle: 'short',
                      timeStyle: 'short',
                    })}
                  </div>
                </div>

                {onOpenQaReportPdf && (
                  <div className="flex justify-end border-t border-slate-200/80 pt-2">
                    <button
                      type="button"
                      onClick={() => onOpenQaReportPdf(rep.otCode)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-bold text-emerald-800 transition-colors hover:bg-emerald-700 hover:text-white"
                    >
                      <FileCheck2 className="h-3.5 w-3.5" />
                      Descargar PDF QA
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Prioritized Daily Activities from Planificador Diario */}
      {dailyPrioritizedEntries.length > 0 ? (
        <section
          aria-label="Actividades diarias priorizadas para hoy"
          className="min-w-0 rounded-lg border border-sky-300 bg-sky-50/40"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-200 px-4 py-3 sm:px-5">
            <div className="flex min-w-0 items-center gap-2">
              <CalendarCheck className="h-4 w-4 shrink-0 text-sky-700" />
              <div className="min-w-0">
                <h4 className="text-xs font-bold text-slate-900 sm:text-sm">
                  Prioridades Diarias Asignadas Hoy ({todayYmd}) · {dailyPrioritizedEntries.length} OT
                </h4>
                <p className="text-[11px] text-slate-600">
                  Sincronizadas automáticamente desde el Planificador Diario y posicionadas al inicio de la tabla.
                </p>
              </div>
            </div>

            {onOpenDailyPlanner && (
              <button
                type="button"
                onClick={onOpenDailyPlanner}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-sky-600 bg-white px-3 py-1.5 text-xs font-semibold text-sky-800 transition-colors hover:bg-sky-700 hover:text-white"
              >
                <CalendarCheck className="h-3.5 w-3.5" />
                Ajustar Planificador Diario
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-2.5 p-4 md:grid-cols-2 xl:grid-cols-3">
            {dailyPrioritizedEntries.map(({ wo, priorityRank }) => {
              const arch = archetypeByCode.get(wo.archetypeCode);
              const state = fieldStateMap[wo.otCode];
              const status = getOrderStatus(state);
              const prog = arch
                ? getOrderProgress(arch, state)
                : { checked: 0, total: 0, signatures: 0 };
              const pct = prog.total > 0 ? Math.round((prog.checked / prog.total) * 100) : 0;
              const exp = evaluateOrderExpiry48h(wo, state, new Date(), isProgramStarted);

              return (
                <div
                  key={wo.otCode}
                  onClick={() => onSelectWorkOrder(wo)}
                  className="flex cursor-pointer items-start justify-between gap-2.5 rounded-lg border border-slate-200 bg-white p-3 transition-colors hover:border-sky-600"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs tabular-nums">
                      <span className="font-mono font-bold text-sky-800">
                        #{priorityRank}
                      </span>
                      <span className="text-slate-300">·</span>
                      <span className="font-mono font-bold text-slate-900">{wo.otCode}</span>
                      <span className="text-slate-300">·</span>
                      <span className="font-mono text-slate-600">{wo.tank}</span>
                      <span className="text-slate-300">·</span>
                      <span className="font-mono text-slate-600">{wo.hh} HH</span>
                    </div>

                    <div className="mt-1 truncate text-xs font-semibold text-slate-900">
                      {arch?.shortName ?? wo.name}
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-600 tabular-nums">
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
                      <span className="text-slate-300">·</span>
                      <span>
                        Pasos {prog.checked}/{prog.total} ({pct}%)
                      </span>
                      <span className="text-slate-300">·</span>
                      <span>Firmas {prog.signatures}/4</span>
                      {(exp.isExpiringUnder48h || exp.isOverdue) && (
                        <>
                          <span className="text-slate-300">·</span>
                          <span className="font-bold text-rose-700">{exp.urgencyLabel}</span>
                        </>
                      )}
                    </div>
                  </div>

                  {onRemoveFromDailyPlan && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveFromDailyPlan(wo.otCode);
                      }}
                      title="Quitar de prioridades de hoy"
                      aria-label={`Quitar ${wo.otCode} de prioridades de hoy`}
                      className="shrink-0 rounded border border-slate-200 p-1 text-slate-400 transition-colors hover:border-rose-500 hover:text-rose-700"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ) : (
        onOpenDailyPlanner && (
          <section className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <CalendarCheck className="h-4 w-4 shrink-0 text-sky-700" />
              <span>
                No hay actividades priorizadas en el <strong>Planificador Diario</strong> para hoy (
                <span className="font-mono">{todayYmd}</span>).
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenDailyPlanner}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap font-semibold text-sky-700 hover:underline"
            >
              Asignar en Planificador Diario →
            </button>
          </section>
        )
      )}

      {/* Panel de Notificaciones y Alertas Visuales de Exceso HH vs Avance Real */}
      {alertSummary.entries.length > 0 ? (
        <section
          aria-label="Alertas visuales de tiempo estimado HH frente a avance real"
          className={`min-w-0 overflow-hidden rounded-lg border ${
            alertSummary.criticalCount > 0
              ? 'border-rose-300 bg-rose-50/70'
              : 'border-amber-300 bg-amber-50/70'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5">
            <div className="flex min-w-0 items-start gap-2.5">
              <BellRing
                className={`mt-0.5 h-4 w-4 shrink-0 ${
                  alertSummary.criticalCount > 0 ? 'text-rose-700' : 'text-amber-700'
                }`}
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-bold text-slate-900 sm:text-sm">
                  <span>
                    Alertas de Sobrecosto / Desviación HH ({alertSummary.entries.length} OT)
                  </span>
                  {alertSummary.criticalCount > 0 && (
                    <span className="rounded bg-rose-700 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white tabular-nums">
                      {alertSummary.criticalCount} Críticas
                    </span>
                  )}
                  {alertSummary.warningCount > 0 && (
                    <span className="rounded bg-amber-600 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white tabular-nums">
                      {alertSummary.warningCount} Desviación
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-slate-700 tabular-nums">
                  Órdenes cuyo consumo real o tiempo programado transcurrido supera el avance real
                  registrado (Desviación acumulada:{' '}
                  <strong className="font-mono text-rose-800">
                    +{alertSummary.totalExcessHh.toLocaleString('es-VE')} HH
                  </strong>
                  ).
                </p>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setOnlyHhAlerts((prev) => !prev)}
                className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  onlyHhAlerts
                    ? 'border-rose-700 bg-rose-700 text-white'
                    : 'border-slate-300 bg-white text-slate-800 hover:border-rose-600 hover:text-rose-800'
                }`}
              >
                {onlyHhAlerts ? 'Mostrando solo alertas' : 'Filtrar solo alertas en tabla'}
              </button>

              <button
                type="button"
                onClick={() => setAlertsExpanded((prev) => !prev)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
              >
                {alertsExpanded ? (
                  <>
                    <ChevronUp className="h-3.5 w-3.5" />
                    Ocultar detalle
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-3.5 w-3.5" />
                    Ver alertas
                  </>
                )}
              </button>
            </div>
          </div>

          {alertsExpanded && (
            <div className="border-t border-slate-200/80 bg-white/80 px-4 py-3 sm:px-5">
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 xl:grid-cols-3">
                {visibleAlertCards.map(({ wo, dev }) => (
                  <button
                    key={wo.otCode}
                    type="button"
                    onClick={() => onSelectWorkOrder(wo)}
                    className={`flex min-w-0 flex-col justify-between gap-1.5 rounded-lg border p-3 text-left transition-colors ${
                      dev.severity === 'critical'
                        ? 'border-rose-200 bg-rose-50/50 hover:border-rose-500'
                        : 'border-amber-200 bg-amber-50/50 hover:border-amber-500'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-white ${
                            dev.severity === 'critical' ? 'bg-rose-700' : 'bg-amber-600'
                          }`}
                        >
                          {dev.severity === 'critical' ? 'Crítica' : 'Desviación'}
                        </span>
                        <span className="truncate font-mono text-xs font-bold text-slate-900">
                          {wo.otCode}
                        </span>
                        <span className="font-mono text-[11px] text-slate-600">
                          · {wo.tank}
                        </span>
                      </div>
                      <span className="shrink-0 font-mono text-[11px] font-bold text-rose-700 tabular-nums">
                        +{dev.excessHh} HH
                      </span>
                    </div>

                    <div className="truncate text-xs font-semibold text-slate-900">{wo.name}</div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-700 tabular-nums">
                      <span>{dev.reasonLabel}</span>
                      <span className="font-mono font-semibold text-sky-700">
                        Abrir →
                      </span>
                    </div>
                  </button>
                ))}
              </div>

              {alertSummary.entries.length > 6 && (
                <div className="mt-2.5 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setShowAllAlertCards((prev) => !prev)}
                    className="text-xs font-semibold text-sky-700 hover:underline"
                  >
                    {showAllAlertCards
                      ? 'Mostrar menos alertas'
                      : `Ver todas las alertas (${alertSummary.entries.length})`}
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      ) : (
        <section className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-xs font-medium text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
          <span>
            Sin alertas de desviación: todas las órdenes en curso se mantienen dentro de las HH
            estimadas frente a su avance real registrado.
          </span>
        </section>
      )}

      <section className="min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1060px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                <th className="px-4 py-2.5">Orden OT</th>
                <th className="px-4 py-2.5">Tanque · EDT</th>
                <th className="px-4 py-2.5">Actividad</th>
                <th className="px-4 py-2.5 text-center">Pasos I–V</th>
                <th className="px-4 py-2.5">HH Est. / Real vs. Avance</th>
                <th className="px-4 py-2.5 text-center">Firmas (I · II · III · IV)</th>
                <th className="px-4 py-2.5">Estado / Alertas</th>
                <th className="px-4 py-2.5 text-right">Revisión · Ficha</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-xs text-slate-500">
                    No hay órdenes de trabajo que coincidan con el filtro seleccionado.
                  </td>
                </tr>
              ) : (
                filtered.map((wo) => {
                  const arch = archetypeByCode.get(wo.archetypeCode);
                  const state = fieldStateMap[wo.otCode];
                  const st = getOrderStatus(state);
                  const prog = arch
                    ? getOrderProgress(arch, state)
                    : { checked: 0, total: 0, signatures: 0 };
                  const pct = prog.total > 0 ? Math.round((prog.checked / prog.total) * 100) : 0;
                  const updated24h = isOrderUpdatedLast24h(state);
                  const needsReview = Boolean(state?.needsReview);
                  const recentTimeLabel = updated24h ? formatRecentTime(state?.updatedAt) : null;
                  const dev = deviationsByOt.get(wo.otCode);
                  const hasAlert = dev && dev.severity !== 'none';
                  const exp48 = evaluateOrderExpiry48h(wo, state, new Date(), isProgramStarted);
                  const dailyPriorityRank = dailyPriorityRankMap.get(wo.otCode);

                  return (
                    <tr
                      key={wo.otCode}
                      onClick={() => onSelectWorkOrder(wo)}
                      className={`cursor-pointer transition-colors ${
                        exp48.isExpiringUnder48h
                          ? 'border-l-4 border-l-red-600 bg-red-50/80 hover:bg-red-100/70'
                          : dailyPriorityRank !== undefined
                            ? 'bg-sky-50/55 hover:bg-sky-100/60'
                            : dev?.severity === 'critical'
                              ? 'border-l-4 border-l-rose-600 bg-rose-50/35 hover:bg-rose-50/60'
                              : dev?.severity === 'warning'
                                ? 'border-l-4 border-l-amber-500 bg-amber-50/35 hover:bg-amber-50/60'
                                : 'hover:bg-sky-50/50'
                      }`}
                    >
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono font-bold text-sky-700">
                        <div>{wo.otCode}</div>
                        {dailyPriorityRank !== undefined && (
                          <div className="mt-0.5 text-[10px] font-bold text-sky-800 tabular-nums">
                            Prioridad #{dailyPriorityRank} Hoy
                          </div>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono text-slate-700 tabular-nums">
                        {wo.tank} · {wo.edt}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-slate-900">
                        <div>{arch?.shortName ?? wo.name}</div>
                        <div className="mt-0.5 font-mono text-[10px] font-semibold text-indigo-800">
                          {resolveMm001Binding(wo.archetypeCode, {
                            phaseId: wo.phaseId,
                            modality: wo.modality,
                            name: wo.name,
                            mmSystemGroup: wo.mmSystemGroup,
                            mmProgramCodes: wo.mmProgramCodes,
                            mmFrequencyCode: wo.mmFrequencyCode,
                          }).mmProgramCodes.join('/')} · {wo.mmSopSection ?? 'SOP 3.2'}
                        </div>
                        {state?.notes?.trim() && (
                          <div className="mt-0.5 truncate text-[11px] text-slate-500">
                            Bitácora: {state.notes.trim()}
                          </div>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-center font-mono tabular-nums">
                        {prog.checked}/{prog.total} ({pct}%)
                      </td>
                      <td
                        className="whitespace-nowrap px-4 py-2.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
                          <span className="text-slate-600" title="HH estimadas / HH ganadas por avance">
                            Est:{' '}
                            <strong className="text-slate-900">{wo.hh}</strong> · Gan:{' '}
                            <strong className="text-sky-700">{dev?.earnedHh ?? 0}</strong>
                          </span>
                          {onUpdateExecutedHh && (
                            <input
                              type="number"
                              min={0}
                              step="0.5"
                              value={typeof state?.executedHh === 'number' ? state.executedHh : ''}
                              placeholder="HH real"
                              aria-label={`HH reales ejecutadas para ${wo.otCode}`}
                              onChange={(e) => {
                                const raw = e.target.value.trim();
                                if (raw === '') {
                                  onUpdateExecutedHh(wo.otCode, undefined);
                                } else {
                                  const parsed = Number(raw);
                                  if (Number.isFinite(parsed) && parsed >= 0) {
                                    onUpdateExecutedHh(wo.otCode, parsed);
                                  }
                                }
                              }}
                              className={`w-16 rounded border px-1.5 py-0.5 text-right font-mono text-[11px] focus:outline-none ${
                                dev?.severity === 'critical'
                                  ? 'border-rose-400 bg-white text-rose-900 focus:border-rose-600'
                                  : dev?.severity === 'warning'
                                    ? 'border-amber-400 bg-white text-amber-900 focus:border-amber-600'
                                    : 'border-slate-300 bg-white text-slate-900 focus:border-sky-600'
                              }`}
                            />
                          )}
                        </div>
                        {hasAlert && (
                          <div
                            className={`mt-1 inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                              dev.severity === 'critical'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-amber-100 text-amber-900'
                            }`}
                          >
                            <AlertTriangle className="h-3 w-3 shrink-0" />
                            {dev.severity === 'critical' ? 'Exceso HH' : 'Desviación HH'} (+
                            {dev.excessHh} HH)
                          </div>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-center font-mono text-[11px] tabular-nums">
                        <span className={state?.signatures.residente ? 'font-bold text-emerald-700' : 'text-slate-400'}>
                          I
                        </span>{' '}
                        ·{' '}
                        <span className={state?.signatures.siaho ? 'font-bold text-emerald-700' : 'text-slate-400'}>
                          II
                        </span>{' '}
                        ·{' '}
                        <span className={state?.signatures.qaqc ? 'font-bold text-emerald-700' : 'text-slate-400'}>
                          III
                        </span>{' '}
                        ·{' '}
                        <span className={state?.signatures.frente ? 'font-bold text-emerald-700' : 'text-slate-400'}>
                          IV
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5">
                        <div className="flex flex-col gap-0.5">
                          <span
                            className={`inline-flex items-center gap-1 font-semibold ${
                              st === 'Completada'
                                ? 'text-emerald-700'
                                : st === 'En Ejecución'
                                  ? 'text-sky-700'
                                  : 'text-slate-500'
                            }`}
                          >
                            {st === 'Completada' && <CheckCircle2 className="h-3.5 w-3.5" />}
                            {st}
                          </span>
                          {(updated24h || needsReview) && (
                            <span className="font-mono text-[10px] font-semibold text-amber-700 tabular-nums">
                              {needsReview ? 'En Revisión' : `Act. 24h (${recentTimeLabel})`}
                            </span>
                          )}
                          {exp48.isExpiringUnder48h && (
                            <span className="inline-flex w-fit items-center gap-1 rounded bg-red-600 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white tabular-nums">
                              {exp48.urgencyLabel}
                            </span>
                          )}
                          {hasAlert && dev.daysOverdue > 0 && (
                            <span className="font-mono text-[10px] font-bold text-rose-700 tabular-nums">
                              Vencida +{dev.daysOverdue}d
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          {onToggleNeedsReview && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onToggleNeedsReview(wo.otCode);
                              }}
                              title={
                                needsReview
                                  ? 'Quitar marca de revisión'
                                  : 'Marcar OT para revisión técnica'
                              }
                              aria-label={`Marcar revisión para ${wo.otCode}`}
                              className={`rounded border p-1 transition-colors ${
                                needsReview
                                  ? 'border-amber-600 bg-amber-50 text-amber-700'
                                  : 'border-slate-200 text-slate-400 hover:border-amber-500 hover:text-amber-700'
                              }`}
                            >
                              <Flag className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <span className="inline-flex items-center gap-1 font-semibold text-sky-700">
                            Gestionar <ArrowUpRight className="h-3.5 w-3.5" />
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

/* ============================================================================
 * 4. FORMATS & STANDARDS MODULE VIEW (FORMATOS UTILIZADOS BAJO NORMAS)
 * ============================================================================ */
interface FormatsNormsModuleViewProps {
  archetypes?: ActivityArchetype[];
  workOrders?: WorkOrder[];
  fieldStateMap?: FieldStateMap;
  tankApi653Evaluations?: TankApi653EvaluationsMap;
  activeUserName?: string;
  onPhotoWitnessChanged?: (otCode: string, photoCount: number) => void;
  onSelectArchetype: (arch: ActivityArchetype, tank?: TankId) => void;
  onOpenPdfModal: () => void;
  onOpenApi653Calculator?: (target?: Api653CalculatorContextTarget) => void;
  initialGtecTarget?: GtecFormatLaunchTarget | null;
  onConsumeGtecTarget?: () => void;
}

export function FormatsNormsModuleView({
  archetypes = ACTIVITY_ARCHETYPES,
  workOrders = WORK_ORDERS,
  fieldStateMap,
  tankApi653Evaluations,
  activeUserName,
  onPhotoWitnessChanged,
  onSelectArchetype,
  onOpenPdfModal,
  onOpenApi653Calculator,
  initialGtecTarget,
  onConsumeGtecTarget,
}: FormatsNormsModuleViewProps) {
  const [subTab, setSubTab] = useState<'operativos_10' | 'gtec_matriz' | 'api653' | 'formatos' | 'siaho'>(
    'operativos_10'
  );
  const [localGtecTarget, setLocalGtecTarget] = useState<GtecFormatLaunchTarget | null>(null);
  const [gtecMatrixQuery, setGtecMatrixQuery] = useState<string>('');

  useEffect(() => {
    if (initialGtecTarget) {
      setSubTab('operativos_10');
    }
  }, [initialGtecTarget]);

  const effectiveGtecTarget = initialGtecTarget ?? localGtecTarget;

  const filteredGtecChapters = useMemo(() => {
    const allProfiles = Object.values(GTEC_CHAPTER_PROFILES);
    const q = gtecMatrixQuery.trim().toLowerCase();
    if (!q) return allProfiles;
    return allProfiles.filter(
      (p) =>
        p.capituloCodigo.toLowerCase().includes(q) ||
        p.tituloCorto.toLowerCase().includes(q) ||
        p.normasAplicables.toLowerCase().includes(q) ||
        p.linkedArchetypeCodes.some((c) => c.toLowerCase().includes(q)) ||
        p.linkedFmtSgmCodes.some((f) => f.toLowerCase().includes(q))
    );
  }, [gtecMatrixQuery]);

  const triggerGtecAutoFill = (chapterCode: string) => {
    setLocalGtecTarget({
      tank: INSTITUTIONAL_META.tanques[0],
      chapterCode,
      autoApplyKey: Date.now(),
    });
    setSubTab('operativos_10');
  };

  const triggerGtecPacketPdf = (chapterCode: string) => {
    const tank = INSTITUTIONAL_META.tanques[0];
    const pkgs = loadOperationalPackages();
    const pkg =
      pkgs.find((p) => p.tank === tank) ?? createDefaultPackage(tank, `PKG-${tank.replace('T-', '')}-001`);
    const prof = GTEC_CHAPTER_PROFILES[chapterCode];
    const wo =
      workOrders.find((w) => w.tank === tank && prof?.linkedArchetypeCodes.includes(w.archetypeCode)) ??
      workOrders.find((w) => w.tank === tank);
    const { blob, fileName } = buildGtecPartidaFormatPacketPdfBlob({
      tank,
      chapterCode,
      pkg,
      workOrder: wo,
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1800);
  };

  const formatGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        formato: string;
        descripcion: string;
        normas: Set<string>;
        activities: ActivityArchetype[];
      }
    >();

    archetypes.forEach((arch) => {
      const existing = map.get(arch.formatoNormativo);
      if (existing) {
        existing.normas.add(arch.norma);
        existing.activities.push(arch);
      } else {
        map.set(arch.formatoNormativo, {
          formato: arch.formatoNormativo,
          descripcion: arch.formatoDescripcion,
          normas: new Set([arch.norma]),
          activities: [arch],
        });
      }
    });

    return Array.from(map.values());
  }, [archetypes]);

  const tankStatuses = useMemo(
    () =>
      tankApi653Evaluations
        ? INSTITUTIONAL_META.tanques.map((t) => summarizeTankApi653Status(tankApi653Evaluations[t]))
        : [],
    [tankApi653Evaluations]
  );

  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3.5 sm:px-5">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-slate-900">
            Centro Normativo: 10 Formatos de Campo, API 653 ({formatGroups.length} FMT-SGM) y SIAHO
          </h3>
          <p className="text-xs text-slate-600">
            {INSTITUTIONAL_META.normativaRectora} · {INSTITUTIONAL_META.normasAuxiliares} · Manual Maestro MM-MANT-API-001
          </p>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 lg:w-auto">
          <div className="flex flex-wrap rounded-md border border-slate-300 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => setSubTab('operativos_10')}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
                subTab === 'operativos_10'
                  ? 'bg-sky-700 text-white'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <ClipboardCheck className="h-3.5 w-3.5" />
              10 Formatos de Campo
            </button>
            <button
              type="button"
              onClick={() => setSubTab('gtec_matriz')}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
                subTab === 'gtec_matriz'
                  ? 'bg-sky-700 text-white'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <ClipboardList className="h-3.5 w-3.5" />
              Matriz GTEC (6.1–6.20)
            </button>
            <button
              type="button"
              onClick={() => setSubTab('formatos')}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
                subTab === 'formatos'
                  ? 'bg-sky-700 text-white'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <BookOpenCheck className="h-3.5 w-3.5" />
              Catálogo FMT-SGM
            </button>
            <button
              type="button"
              onClick={() => setSubTab('api653')}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
                subTab === 'api653'
                  ? 'bg-sky-700 text-white'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <BookMarked className="h-3.5 w-3.5" />
              Norma API 653 (Secc. 1–13)
            </button>
            <button
              type="button"
              onClick={() => setSubTab('siaho')}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
                subTab === 'siaho'
                  ? 'bg-sky-700 text-white'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              Protocolos SIAHO y EPP
            </button>
          </div>

          {onOpenApi653Calculator && (
            <button
              type="button"
              onClick={() =>
                onOpenApi653Calculator({
                  tankId: INSTITUTIONAL_META.tanques[0],
                  initialStep: 1,
                  sourceLabel: 'Centro Normativo y Formatos',
                })
              }
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-sky-800"
            >
              <Calculator className="h-3.5 w-3.5" />
              Calculadora API 653
            </button>
          )}

          <button
            type="button"
            onClick={onOpenPdfModal}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-sky-600 hover:text-sky-700"
          >
            <FileText className="h-3.5 w-3.5 text-sky-700" />
            Abrir PDFs Originales
          </button>
        </div>
      </div>

      {subTab === 'operativos_10' ? (
        <OperationalFormatsSuite
          workOrders={workOrders}
          fieldStateMap={fieldStateMap}
          tankApi653Evaluations={tankApi653Evaluations}
          activeUserName={activeUserName}
          onPhotoWitnessChanged={onPhotoWitnessChanged}
          initialGtecTarget={effectiveGtecTarget}
          onConsumeGtecTarget={() => {
            setLocalGtecTarget(null);
            onConsumeGtecTarget?.();
          }}
        />
      ) : subTab === 'gtec_matriz' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-sky-200 bg-sky-50/70 px-4 py-3">
            <div>
              <h4 className="text-xs font-bold text-slate-900 sm:text-sm">
                Matriz Integral GTEC-IM-ET-2023-009 Rev. 4 — 20 Capítulos (6.1–6.20 · 109 Partidas) y PIE
              </h4>
              <p className="text-[11px] text-slate-600">
                Cada capítulo vincula automáticamente sus órdenes de trabajo, controles SIHO-A, puntos de inspección (PIE) y los 10 formatos operativos de campo.
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={gtecMatrixQuery}
                onChange={(e) => setGtecMatrixQuery(e.target.value)}
                placeholder="Buscar capítulo, norma, FMT o código OT..."
                className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {filteredGtecChapters.map((prof) => (
              <section
                key={prof.capituloCodigo}
                className="flex min-w-0 flex-col justify-between rounded-lg border border-slate-200 bg-white p-4"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-sky-700">
                      Cap. {prof.capituloCodigo} · {prof.modality}
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-slate-500">
                      {prof.permitType} · {prof.pieMatrix.length} PIE
                    </span>
                  </div>
                  <h4 className="mt-1 text-xs font-bold text-slate-900 sm:text-sm">
                    {prof.tituloCorto}
                  </h4>
                  <p className="mt-1 text-[11px] text-slate-600">
                    Normas: {prof.normasAplicables}
                  </p>
                  <div className="mt-2 rounded-md border border-slate-200 bg-slate-50 p-2.5 text-[11px]">
                    <div className="font-bold text-slate-800">Puntos de Inspección y Ensayo (PIE):</div>
                    <ul className="mt-1 space-y-1 text-slate-700">
                      {prof.pieMatrix.slice(0, 3).map((pie, idx) => (
                        <li key={idx}>
                          • <strong>{pie.parameter}</strong> ({pie.acceptanceCriteria}) — <span className="font-mono text-[10px]">{pie.frequency}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {prof.linkedFormatIds.map((fId) => (
                      <span
                        key={fId}
                        className="rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-800"
                      >
                        {fId}
                      </span>
                    ))}
                    {prof.linkedFmtSgmCodes.map((fmt) => (
                      <span
                        key={fmt}
                        className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700"
                      >
                        {fmt}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                  <div className="flex flex-wrap gap-1">
                    {prof.linkedArchetypeCodes.map((code) => (
                      <span
                        key={code}
                        className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white"
                      >
                        {code}
                      </span>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => triggerGtecAutoFill(prof.capituloCodigo)}
                      className="rounded-md bg-sky-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-sky-800"
                    >
                      Auto-llenar 10 Formatos
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerGtecPacketPdf(prof.capituloCodigo)}
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-800 hover:border-sky-600 hover:text-sky-700"
                    >
                      PDF PIE
                    </button>
                  </div>
                </div>
              </section>
            ))}
          </div>
        </div>
      ) : subTab === 'api653' ? (
        <Api653NormModuleView archetypes={archetypes} onSelectArchetype={onSelectArchetype} />
      ) : subTab === 'formatos' ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {formatGroups.map((grp) => {
            const fmtLink = resolveApi653LinkForFormat(grp.formato);
            return (
              <section
                key={grp.formato}
                className="flex min-w-0 flex-col justify-between rounded-lg border border-slate-200 bg-white p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-sky-700">
                      {grp.formato}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                      {grp.activities.length}{' '}
                      {grp.activities.length === 1 ? 'actividad' : 'actividades'}
                    </span>
                  </div>
                  <h4 className="mt-1 text-xs font-bold leading-snug text-slate-900">
                    {grp.descripcion}
                  </h4>
                  <div className="mt-1.5 text-[11px] font-medium text-slate-600">
                    Normas: {Array.from(grp.normas).join(' · ')}
                  </div>

                  {fmtLink.isApplicable && (
                    <div className="mt-2.5 rounded-md border border-sky-200 bg-sky-50/70 p-2.5 text-[11px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-sky-900">
                          {fmtLink.normativeClause}
                        </span>
                        {onOpenApi653Calculator && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenApi653Calculator({
                                tankId: INSTITUTIONAL_META.tanques[0],
                                initialStep: fmtLink.primaryStep,
                                formatCode: grp.formato,
                                sourceLabel: `Formato ${grp.formato}`,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded bg-sky-700 px-2 py-0.5 font-mono text-[10px] font-bold text-white hover:bg-sky-800"
                          >
                            <Calculator className="h-3 w-3" />
                            Paso {fmtLink.primaryStep}
                          </button>
                        )}
                      </div>
                      <p className="mt-1 text-slate-700">{fmtLink.scopeNote}</p>
                      {tankStatuses.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {tankStatuses.map((ts) => (
                            <span
                              key={ts.tankId}
                              className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                                ts.status === 'PENDIENTE'
                                  ? 'border-slate-300 bg-white text-slate-600'
                                  : ts.status === 'CUMPLE'
                                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                                    : ts.status === 'ADVERTENCIA'
                                      ? 'border-amber-300 bg-amber-50 text-amber-800'
                                      : 'border-rose-300 bg-rose-50 text-rose-800'
                              }`}
                            >
                              {ts.tankId}: {ts.status}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="mt-3 flex flex-col gap-2 border-t border-slate-100 pt-2.5">
                  {(() => {
                    const gtecChapters = getGtecChaptersForFmtSgm(grp.formato);
                    if (gtecChapters.length === 0) return null;
                    return (
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          GTEC:
                        </span>
                        {gtecChapters.map(({ chapter }) => (
                          <button
                            key={chapter.codigo}
                            type="button"
                            onClick={() => triggerGtecAutoFill(chapter.codigo)}
                            title={`Auto-llenar Cap. ${chapter.codigo} en 10 Formatos`}
                            className="rounded border border-emerald-300 bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-800 hover:bg-emerald-700 hover:text-white"
                          >
                            Cap. {chapter.codigo} · Auto-llenar
                          </button>
                        ))}
                      </div>
                    );
                  })()}
                  <div className="flex flex-wrap gap-1.5">
                    {grp.activities.map((arch) => (
                      <button
                        key={arch.code}
                        type="button"
                        onClick={() => onSelectArchetype(arch)}
                        className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[11px] font-semibold text-slate-800 transition-colors hover:border-sky-600 hover:bg-sky-50 hover:text-sky-800"
                      >
                        {arch.code} ({arch.edt})
                        <ArrowUpRight className="h-3 w-3" />
                      </button>
                    ))}
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <SiahoView onSelectArchetype={onSelectArchetype} />
      )}
    </div>
  );
}
