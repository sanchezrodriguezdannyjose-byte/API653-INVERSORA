import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import jsQR from 'jsqr';
import QRCode from 'qrcode';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowUpRight,
  BellRing,
  Box,
  Calculator,
  CalendarClock,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ClipboardEdit,
  DollarSign,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  FolderArchive,
  HardHat,
  History,
  ImageUp,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  LogOut,
  PackageCheck,
  PackagePlus,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Trash2,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import {
  ACTIVITY_ARCHETYPES,
  ActivityArchetype,
  CONSOLIDATED_HH_ROWS,
  INSTITUTIONAL_META,
  Modality,
  PHASE_GROUPS,
  PHASE_TECH_SPECS,
  PhaseId,
  TankId,
  WORK_ORDERS,
  WorkOrder,
  getTankWindowsForStart,
} from '../../data/activitiesData';
import { StudioAssetId } from '../../data/fracTankData';
import {
  ORG_CHART_NODES,
  ORG_CHART_NODE_BY_ID,
  OrgChartRoleId,
  inferOrgRoleIdFromMember,
} from '../../data/orgChartData';
import { PersonnelMember } from '../../types/personnel';
import { FieldStateMap, getOrderProgress, getOrderStatus } from '../../types/fieldState';
import {
  ModuleAuthMode,
  createLocalSessionToken,
  resolveModuleAuthStatus,
  saveLocalPasscodeVerifier,
  verifyLocalPasscode,
} from '../../utils/moduleAccessGate';
import {
  ConsumableCategory,
  CRITICAL_CONSUMABLES,
  DailyConsumptionLogEntry,
  EvaluatedConsumableStatus,
  MaterialReceiptAlertAssessment,
  MaterialReceiptScanRecord,
  ReplenishmentOrderRecord,
  evaluateConsumablesInventory,
  evaluateMaterialReceiptScan,
  createDefaultConsumablesConfig,
  loadBitacoraConsumptionLogs,
  loadMaterialReceiptLogs,
  loadReplenishmentOrders,
  matchCriticalConsumableByQr,
  parseMaterialReceiptQrPayload,
  saveMaterialReceiptLogs,
  saveReplenishmentOrders,
} from '../../utils/consumablesInventory';
import {
  GeneralInventoryItem,
  loadGeneralInventory,
  matchRequirementAgainstInventory,
  saveGeneralInventory,
} from '../../utils/generalInventoryStorage';
import { ProcuraGeneralInventoryTab } from './ProcuraGeneralInventoryTab';
import { TankCircularProgress } from '../TankCircularProgress';
import {
  MM001_SYSTEM_LABELS,
  MmSystemCode,
  resolveMm001Binding,
} from '../../data/mmMantApi001Catalog';
import {
  Api653CalculatorContextTarget,
  TankApi653EvaluationsMap,
  deriveRecommendedActionsFromEvaluations,
  loadTankApi653Evaluations,
  resolveApi653LinkForArchetype,
  summarizeTankApi653Status,
} from '../../utils/api653SystemIntegration';
import { ProcurementSubTab } from '../../context/SgmWorkspaceContext';
import {
  NormativeProcurementItem,
  PROCUREMENT_PACKAGES,
  PROCUREMENT_STAGES,
  ProcurementDisciplinePackageId,
  ProcurementLifecycleStage,
  ProcurementPriority,
  SystemDetectedProcurementAlert,
  buildProcurementMatrixExcelBlob,
  buildProcurementMatrixPdfBlob,
  evaluateSystemProcurementNeeds,
  loadNormativeProcurementItems,
  resetNormativeProcurementToZero,
  resolveNormativeItemSystemContext,
  restoreDefaultNormativeProcurements,
  saveNormativeProcurementItems,
  saveProcurementMatrixToArchiver,
} from '../../utils/procurementNormativeEngine';
import { ComputosMetricosSection } from './ComputosMetricosSection';
import { resetComputosPricingToZero } from '../../data/computosMetricosData';
import { OfficialLogo } from '../OfficialLogo';
import { useProcuraCloud } from '../../context/ProcuraCloudContext';

/* ============================================================================
 * 1. TANKS MODULE VIEW
 * ============================================================================ */
interface TanksModuleViewProps {
  fieldStateMap: FieldStateMap;
  workOrders?: WorkOrder[];
  programStartDate?: string;
  tankApi653Evaluations?: TankApi653EvaluationsMap;
  onSelectWorkOrder: (wo: WorkOrder) => void;
  onOpenApi653Calculator?: (target?: Api653CalculatorContextTarget) => void;
  onOpenTankDimensionsStudio?: (tankId: StudioAssetId) => void;
}

export function TanksModuleView({
  fieldStateMap,
  workOrders = WORK_ORDERS,
  programStartDate = INSTITUTIONAL_META.inicioCampana,
  tankApi653Evaluations,
  onSelectWorkOrder,
  onOpenApi653Calculator,
  onOpenTankDimensionsStudio,
}: TanksModuleViewProps) {
  const [activeTank, setActiveTank] = useState<TankId>(INSTITUTIONAL_META.tanques[0]);

  const tankOrders = useMemo(
    () => workOrders.filter((w) => w.tank === activeTank),
    [workOrders, activeTank]
  );

  const tankHhTotal = useMemo(
    () => tankOrders.reduce((sum, w) => sum + w.hh, 0),
    [tankOrders]
  );

  const tankWindows = useMemo(
    () => getTankWindowsForStart(programStartDate),
    [programStartDate]
  );
  const info = tankWindows[activeTank];
  const activeTankApi653Summary = useMemo(() => {
    const rec = tankApi653Evaluations?.[activeTank];
    return rec ? summarizeTankApi653Status(rec) : null;
  }, [tankApi653Evaluations, activeTank]);

  return (
    <div className="min-w-0 space-y-5">
      <TankCircularProgress
        fieldStateMap={fieldStateMap}
        selectedTank={activeTank}
        workOrders={workOrders}
        programStartDate={programStartDate}
        onSelectTank={(t) => {
          if (t !== 'Todos') setActiveTank(t);
        }}
      />

      <div key={`tank-detail-${activeTank}`} className="animate-tank-content-fade space-y-5">
      {activeTankApi653Summary && (
        <section className="flex flex-col gap-3 rounded-lg border border-sky-200 bg-sky-50/60 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 space-y-1 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <Calculator className="h-4 w-4 text-sky-700" />
              <span className="font-bold text-slate-900">
                Integridad API 653 · {activeTank}
              </span>
              <span
                className={`rounded border px-2 py-0.5 text-[11px] font-bold ${
                  activeTankApi653Summary.status === 'PENDIENTE'
                    ? 'border-slate-300 bg-white text-slate-700'
                    : activeTankApi653Summary.status === 'CUMPLE'
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                      : activeTankApi653Summary.status === 'ADVERTENCIA'
                        ? 'border-amber-300 bg-amber-50 text-amber-800'
                        : 'border-rose-300 bg-rose-50 text-rose-800'
                }`}
              >
                {activeTankApi653Summary.status} ({activeTankApi653Summary.evaluatedCount}/5 pasos)
              </span>
            </div>
            <p className="font-mono text-[11px] text-slate-700 tabular-nums">
              H_max: {activeTankApi653Summary.hMaxLabel} · MRT Fondo: {activeTankApi653Summary.mrtLabel} · Intervalos Sec. 6: {activeTankApi653Summary.intervalsLabel}
            </p>
          </div>
          {onOpenApi653Calculator && (
            <button
              type="button"
              onClick={() =>
                onOpenApi653Calculator({
                  tankId: activeTank,
                  initialStep: 1,
                  sourceLabel: `Módulo Tanques (${activeTank})`,
                })
              }
              className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-sky-700 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-sky-800"
            >
              <Calculator className="h-3.5 w-3.5" />
              <span>Abrir Calculadora API 653 ({activeTank})</span>
            </button>
          )}
        </section>
      )}

      <section className="min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-col gap-2 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Detalle Operativo del Activo: {info.label}
            </h3>
            <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
              Ventana Parada Mayor: <span className="font-mono font-semibold">{info.ventanaInicio}</span>{' '}
              → <span className="font-mono font-semibold">{info.ventanaFin}</span> ·{' '}
              <span className="font-mono font-semibold">{tankOrders.length} OT</span> ·{' '}
              <span className="font-mono font-semibold">
                {tankHhTotal.toLocaleString('es-VE')} HH Directas
              </span>{' '}
              (Ruta Crítica Base: {INSTITUTIONAL_META.rutaCriticaBaseDias} días)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onOpenTankDimensionsStudio && (
              <button
                type="button"
                onClick={() => onOpenTankDimensionsStudio(activeTank)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-slate-800"
              >
                <Box className="h-3.5 w-3.5 text-sky-300" />
                <span>Ver Dibujo 3D / 2D y Capacidades ({info.displayCode})</span>
              </button>
            )}
            {onOpenTankDimensionsStudio && activeTank === 'T-23-03' && (
              <button
                type="button"
                onClick={() => onOpenTankDimensionsStudio('FRAC-T23-03')}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-amber-600 bg-amber-700 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-amber-800"
              >
                <Box className="h-3.5 w-3.5 text-amber-200" />
                <span>Ver Frac Tank T 23-03 (3D / 2D)</span>
              </button>
            )}
            <span className="text-[11px] font-medium text-slate-500">
              Seleccione un tanque arriba para cambiar de vista
            </span>
          </div>
        </div>

        {/* Planta Guatire Physical & Volumetric Spec Strip */}
        <div className="grid grid-cols-2 divide-x divide-y divide-slate-200 border-b border-slate-200 bg-slate-50/70 text-xs sm:grid-cols-4 lg:grid-cols-8 lg:divide-y-0 tabular-nums">
          <div className="px-3.5 py-2.5">
            <div className="text-[10px] font-bold uppercase text-slate-500">Combustible</div>
            <div className="mt-0.5 font-bold text-slate-900">{info.fuelType}</div>
          </div>
          <div className="px-3.5 py-2.5">
            <div className="text-[10px] font-bold uppercase text-slate-500">Tipo de Techo</div>
            <div className="mt-0.5 font-bold text-slate-900">{info.roofType}</div>
          </div>
          <div className="px-3.5 py-2.5">
            <div className="text-[10px] font-bold uppercase text-slate-500">Diámetro</div>
            <div className="mt-0.5 font-mono font-bold text-slate-900">{info.diameterM} m</div>
          </div>
          <div className="px-3.5 py-2.5">
            <div className="text-[10px] font-bold uppercase text-slate-500">Radio</div>
            <div className="mt-0.5 font-mono font-bold text-slate-900">{info.radiusM} m</div>
          </div>
          <div className="px-3.5 py-2.5">
            <div className="text-[10px] font-bold uppercase text-slate-500">Altura</div>
            <div className="mt-0.5 font-mono font-bold text-slate-900">{info.heightM} m</div>
          </div>
          <div className="px-3.5 py-2.5">
            <div className="text-[10px] font-bold uppercase text-slate-500">Volumen (m³)</div>
            <div className="mt-0.5 font-mono font-bold text-sky-800">
              {info.volumeM3.toLocaleString('es-VE', { maximumFractionDigits: 2 })} m³
            </div>
          </div>
          <div className="px-3.5 py-2.5">
            <div className="text-[10px] font-bold uppercase text-slate-500">Capacidad (L)</div>
            <div className="mt-0.5 font-mono font-bold text-slate-900">
              {info.volumeLiters.toLocaleString('es-VE', { maximumFractionDigits: 0 })} L
            </div>
          </div>
          <div className="px-3.5 py-2.5">
            <div className="text-[10px] font-bold uppercase text-slate-500">Barriles (Bbl)</div>
            <div className="mt-0.5 font-mono font-bold text-emerald-800">
              {info.volumeBarrels.toLocaleString('es-VE', { maximumFractionDigits: 2 })} Bbl
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                <th className="px-4 py-2.5">Código OT</th>
                <th className="px-4 py-2.5">Fase / EDT</th>
                <th className="px-4 py-2.5">Actividad</th>
                <th className="px-4 py-2.5">Modalidad</th>
                <th className="px-4 py-2.5">Inicio → Fin</th>
                <th className="px-4 py-2.5 text-right">HH</th>
                <th className="px-4 py-2.5">Estado</th>
                <th className="px-4 py-2.5 text-right">Ficha</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {tankOrders.map((wo) => {
                const st = getOrderStatus(fieldStateMap[wo.otCode]);
                return (
                  <tr
                    key={wo.otCode}
                    onClick={() => onSelectWorkOrder(wo)}
                    className="cursor-pointer transition-colors hover:bg-sky-50/50"
                  >
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono font-bold text-sky-700">
                      {wo.otCode}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-slate-600 tabular-nums">
                      {wo.phaseLabel}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{wo.name}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 font-semibold text-slate-700">
                      {wo.modality}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-slate-700 tabular-nums">
                      {wo.startDate === wo.endDate
                        ? wo.startDate
                        : `${wo.startDate} → ${wo.endDate}`}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono font-semibold tabular-nums">
                      {wo.hh}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5">
                      <span
                        className={`font-semibold ${
                          st === 'Completada'
                            ? 'text-emerald-700'
                            : st === 'En Ejecución'
                              ? 'text-sky-700'
                              : 'text-slate-500'
                        }`}
                      >
                        {st}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right">
                      <span className="inline-flex items-center gap-1 font-semibold text-sky-700">
                        Abrir <ArrowUpRight className="h-3.5 w-3.5" />
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      </div>
    </div>
  );
}

/* ============================================================================
 * 2. MAINTENANCE PROGRAM MODULE VIEW (PREVENTIVO / PREDICTIVO / CORRECTIVO)
 * ============================================================================ */
interface MaintenanceProgramModuleViewProps {
  archetypes?: ActivityArchetype[];
  workOrders?: WorkOrder[];
  fieldStateMap: FieldStateMap;
  tankApi653Evaluations?: TankApi653EvaluationsMap;
  onSelectArchetype: (arch: ActivityArchetype, tank?: TankId) => void;
  onOpenAddActivity?: (defaultModality: Modality) => void;
  onDeleteCustomActivity?: (code: string) => void;
  onOpenApi653Calculator?: (target?: Api653CalculatorContextTarget) => void;
  onOpenCorrectiveHistory?: () => void;
}

export function MaintenanceProgramModuleView({
  archetypes = ACTIVITY_ARCHETYPES,
  workOrders = WORK_ORDERS,
  fieldStateMap,
  tankApi653Evaluations,
  onSelectArchetype,
  onOpenAddActivity,
  onDeleteCustomActivity,
  onOpenApi653Calculator,
  onOpenCorrectiveHistory,
}: MaintenanceProgramModuleViewProps) {
  const [selectedModality, setSelectedModality] = useState<Modality>('Preventivo');
  const [systemFilter, setSystemFilter] = useState<'Todos' | MmSystemCode>('Todos');
  const [query, setQuery] = useState<string>('');

  const api653Recs = useMemo(
    () =>
      tankApi653Evaluations
        ? deriveRecommendedActionsFromEvaluations(tankApi653Evaluations, workOrders)
        : [],
    [tankApi653Evaluations, workOrders]
  );

  const modalityCounts = useMemo(() => {
    const counts: Record<Modality, { arch: number; ot: number; hh: number }> = {
      Preventivo: { arch: 0, ot: 0, hh: 0 },
      Predictivo: { arch: 0, ot: 0, hh: 0 },
      Correctivo: { arch: 0, ot: 0, hh: 0 },
    };
    archetypes.forEach((a) => {
      counts[a.modality].arch += 1;
    });
    workOrders.forEach((wo) => {
      counts[wo.modality].ot += 1;
      counts[wo.modality].hh += wo.hh;
    });
    return counts;
  }, [archetypes, workOrders]);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return archetypes.filter((a) => {
      if (a.modality !== selectedModality) return false;
      const mm = resolveMm001Binding(a.code, {
        phaseId: a.phaseId,
        modality: a.modality,
        name: a.name,
        mmSystemGroup: a.mmSystemGroup,
        mmProgramCodes: a.mmProgramCodes,
        mmFrequencyCode: a.mmFrequencyCode,
      });
      if (systemFilter !== 'Todos' && mm.mmSystemGroup !== systemFilter) return false;
      if (!q) return true;
      return (
        a.code.toLowerCase().includes(q) ||
        a.edt.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        a.norma.toLowerCase().includes(q) ||
        a.formatoNormativo.toLowerCase().includes(q) ||
        mm.mmProgramCodes.some((c) => c.toLowerCase().includes(q)) ||
        mm.mmSopSection.toLowerCase().includes(q) ||
        mm.mmSystemGroup.toLowerCase().includes(q)
      );
    });
  }, [archetypes, selectedModality, systemFilter, query]);

  return (
    <div className="min-w-0 space-y-5">
      {/* 3 Modality Summary Cards */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {(['Preventivo', 'Predictivo', 'Correctivo'] as Modality[]).map((mod) => {
          const isSelected = selectedModality === mod;
          const stats = modalityCounts[mod];
          return (
            <button
              key={mod}
              type="button"
              onClick={() => setSelectedModality(mod)}
              className={`rounded-lg border p-4 text-left transition-colors ${
                isSelected
                  ? 'border-sky-700 bg-sky-50/40'
                  : 'border-slate-200 bg-white hover:border-sky-600'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-slate-900">
                  Mantenimiento {mod}
                </span>
                <Wrench
                  className={`h-4 w-4 ${isSelected ? 'text-sky-700' : 'text-slate-400'}`}
                />
              </div>
              <div className="mt-2 font-mono text-xl font-bold text-slate-900 tabular-nums">
                {stats.ot} OT ({stats.arch} actividades)
              </div>
              <div className="mt-0.5 text-xs text-slate-600 tabular-nums">
                Carga total tanques: {stats.hh.toLocaleString('es-VE')} HH
              </div>
            </button>
          );
        })}
      </div>

      {/* API 653 Program Alerts Banner */}
      {api653Recs.length > 0 && (
        <section className="rounded-lg border border-amber-300 bg-amber-50/70 px-4 py-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 font-bold text-amber-950">
            <div className="flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4 text-amber-700" />
              <span>Integración API 653 → Programa de Mantenimiento ({api653Recs.length} alertas normativas)</span>
            </div>
            {onOpenApi653Calculator && (
              <button
                type="button"
                onClick={() =>
                  onOpenApi653Calculator({
                    tankId: api653Recs[0].tankId,
                    initialStep: 5,
                    sourceLabel: `Programa ${selectedModality}`,
                  })
                }
                className="inline-flex items-center gap-1 rounded border border-amber-400 bg-white px-2.5 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-100"
              >
                <Calculator className="h-3 w-3" />
                <span>Revisar Calculadora</span>
              </button>
            )}
          </div>
          <div className="mt-2 grid grid-cols-1 gap-2 md:grid-cols-2">
            {api653Recs.slice(0, 4).map((rec) => (
              <div key={rec.id} className="rounded border border-amber-200 bg-white px-3 py-2 text-[11px]">
                <div className="flex items-center justify-between gap-2 font-bold text-slate-900">
                  <span>{rec.title}</span>
                  <span className="font-mono text-[10px] text-sky-700">{rec.modality}</span>
                </div>
                <p className="mt-0.5 text-slate-600">{rec.detail}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Filtered Activity Table */}
      <section className="min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900">
              Programa de Mantenimiento {selectedModality} ({items.length} Actividades Maestras)
            </h3>
            <p className="mt-0.5 text-xs text-slate-600">
              Seleccione cualquier actividad para abrir su orden técnica, pasos Niveles I–V y firmas,
              o agregue nuevas actividades complementarias.
            </p>
          </div>
          <div className="flex w-full flex-wrap items-center gap-2 lg:w-auto">
            <div className="relative w-full sm:w-56">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar actividad, MEC-01, SOP..."
                className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
              />
            </div>

            <select
              value={systemFilter}
              onChange={(e) => setSystemFilter(e.target.value as 'Todos' | MmSystemCode)}
              aria-label="Filtrar programa por sistema MM-MANT-API-001"
              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 sm:w-auto"
            >
              <option value="Todos">Todos Sistemas MM-001</option>
              {(Object.keys(MM001_SYSTEM_LABELS) as MmSystemCode[]).map((sys) => (
                <option key={sys} value={sys}>
                  {sys}
                </option>
              ))}
            </select>

            {onOpenCorrectiveHistory && (
              <button
                type="button"
                onClick={onOpenCorrectiveHistory}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-sky-600 hover:text-sky-700"
              >
                <History className="h-3.5 w-3.5 text-sky-700" />
                Historial Correctivo
              </button>
            )}

            {onOpenAddActivity && (
              <button
                type="button"
                onClick={() => onOpenAddActivity(selectedModality)}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-sky-800"
              >
                <Plus className="h-3.5 w-3.5" />
                Agregar Actividad ({selectedModality})
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                <th className="px-4 py-2.5">Código / EDT</th>
                <th className="px-4 py-2.5">Actividad</th>
                <th className="px-4 py-2.5">Norma / Formato</th>
                <th className="px-4 py-2.5">Prioridad</th>
                <th className="px-4 py-2.5 text-right">Duración · HH</th>
                <th className="px-4 py-2.5 text-center">Avance Tanques</th>
                <th className="px-4 py-2.5 text-right">Ficha</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {items.map((arch) => {
                const isCustom = 'isCustom' in arch && Boolean((arch as { isCustom?: boolean }).isCustom);
                const tankWos = workOrders.filter((w) => w.archetypeCode === arch.code);
                const doneCount = tankWos.filter(
                  (w) => getOrderStatus(fieldStateMap[w.otCode]) === 'Completada'
                ).length;
                const preferredTank = tankWos[0]?.tank;

                return (
                  <tr
                    key={arch.code}
                    onClick={() => onSelectArchetype(arch, preferredTank)}
                    className="cursor-pointer transition-colors hover:bg-sky-50/50"
                  >
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono font-bold text-sky-700 tabular-nums">
                      <div>{arch.code} · {arch.edt}</div>
                      {isCustom && (
                        <div className="mt-0.5 font-sans text-[10px] font-bold uppercase tracking-wide text-amber-700">
                          Complementaria
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">
                      <div>{arch.name}</div>
                      {(() => {
                        const mm = resolveMm001Binding(arch.code, {
                          phaseId: arch.phaseId,
                          modality: arch.modality,
                          name: arch.name,
                          mmSystemGroup: arch.mmSystemGroup,
                          mmProgramCodes: arch.mmProgramCodes,
                          mmFrequencyCode: arch.mmFrequencyCode,
                        });
                        return (
                          <div className="mt-0.5 font-mono text-[10px] font-semibold text-indigo-800">
                            {mm.mmSystemGroup} · {mm.mmProgramCodes.join('/')} · {mm.mmSopSection} ({mm.mmFrequencyCode})
                          </div>
                        );
                      })()}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">
                      <div>{arch.norma}</div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {arch.formatoNormativo}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 font-semibold">
                      <span
                        className={
                          arch.priority === 'Crítica'
                            ? 'text-red-700'
                            : arch.priority === 'Alta'
                              ? 'text-amber-700'
                              : 'text-slate-700'
                        }
                      >
                        {arch.priority}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono tabular-nums">
                      {arch.days}d · {arch.hh} HH
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-center font-mono font-semibold text-slate-800 tabular-nums">
                      {doneCount} / {tankWos.length} OT
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        {(() => {
                          const apiLink = resolveApi653LinkForArchetype(arch);
                          if (!apiLink.isApplicable || !onOpenApi653Calculator) return null;
                          return (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenApi653Calculator({
                                  tankId: preferredTank ?? INSTITUTIONAL_META.tanques[0],
                                  initialStep: apiLink.primaryStep,
                                  archetypeCode: arch.code,
                                  formatCode: arch.formatoNormativo,
                                  sourceLabel: `Programa ${arch.code} (${arch.name})`,
                                });
                              }}
                              title={apiLink.normativeClause}
                              className="inline-flex items-center gap-1 rounded border border-sky-200 bg-sky-50 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-800 hover:bg-sky-100"
                            >
                              <Calculator className="h-3 w-3" />
                              P{apiLink.primaryStep}
                            </button>
                          );
                        })()}
                        {isCustom && onDeleteCustomActivity && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteCustomActivity(arch.code);
                            }}
                            title={`Eliminar actividad complementaria ${arch.code}`}
                            aria-label={`Eliminar actividad complementaria ${arch.code}`}
                            className="rounded border border-slate-200 p-1 text-slate-500 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <span className="inline-flex items-center gap-1 font-semibold text-sky-700">
                          Abrir <ArrowUpRight className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

/* ============================================================================
 * 3. PROCUREMENT / PURCHASE ORDERS MODULE VIEW (ÓRDENES DE COMPRA Y MATERIALES)
 * ============================================================================ */
interface ProcurementItem {
  id: string;
  ocCode: string;
  phaseId: PhaseId;
  phaseLabel: string;
  edtRefs: string;
  category: 'Materiales y Consumibles' | 'Equipos y Herramientas' | 'Instrumentación';
  description: string;
  normaRef: string;
}

const PROCUREMENT_STORAGE_KEY = 'sgm_api653_procurement_v1';

export function loadProcurementState(): Record<string, boolean> {
  try {
    const raw = window.localStorage.getItem(PROCUREMENT_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

export function saveProcurementState(map: Record<string, boolean>): void {
  try {
    window.localStorage.setItem(PROCUREMENT_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage error
  }
}

function triggerProcurementBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export interface ProcurementModuleViewProps {
  workOrders?: WorkOrder[];
  fieldStateMap?: FieldStateMap;
  inventoryEval?: ReturnType<typeof evaluateConsumablesInventory>;
  logEntries?: DailyConsumptionLogEntry[];
  generalInventory?: GeneralInventoryItem[];
  programEpoch?: number;
  initialSubView?: ProcurementSubTab;
  tankApi653Evaluations?: TankApi653EvaluationsMap;
  onLogConsumption?: (entry: Omit<DailyConsumptionLogEntry, 'id' | 'createdAt'>) => void;
  onDeleteConsumptionLog?: (id: string) => void;
  onUpdateReorderPoint?: (consumableId: string, nextReorderPoint: number) => void;
  onUpdateInitialStock?: (
    consumableId: string,
    nextInitialStock: number,
    markInitialized?: boolean
  ) => void;
  onResetConsumablesToZero?: () => void;
  onChangeGeneralInventory?: (next: GeneralInventoryItem[]) => void;
  onReceiveRestock?: (consumableId: string, addedQty: number) => void;
  onLockModule?: () => void;
}

export function ProcurementModuleView({
  workOrders = WORK_ORDERS,
  fieldStateMap = {},
  inventoryEval: externalInventoryEval,
  logEntries: externalLogEntries,
  generalInventory: externalGeneralInventory,
  programEpoch = 0,
  initialSubView,
  tankApi653Evaluations,
  onLogConsumption,
  onDeleteConsumptionLog,
  onUpdateReorderPoint,
  onUpdateInitialStock,
  onResetConsumablesToZero,
  onChangeGeneralInventory,
  onReceiveRestock,
  onLockModule,
}: ProcurementModuleViewProps = {}) {
  const { isAuthorizedOnline, canWriteOnline, signOutGoogle, member } = useProcuraCloud();
  const isWarehouseReadOnly = isAuthorizedOnline && !canWriteOnline;
  const [activeSubView, setActiveSubView] = useState<ProcurementSubTab>(
    initialSubView ?? 'inventario'
  );
  const [localGeneralInventory, setLocalGeneralInventory] = useState<GeneralInventoryItem[]>(
    loadGeneralInventory
  );
  const resolvedGeneralInventory = externalGeneralInventory ?? localGeneralInventory;
  const handleUpdateGeneralInventory = useCallback(
    (next: GeneralInventoryItem[]) => {
      if (isWarehouseReadOnly) return;
      if (onChangeGeneralInventory) {
        onChangeGeneralInventory(next);
      } else {
        setLocalGeneralInventory(next);
        saveGeneralInventory(next);
      }
    },
    [isWarehouseReadOnly, onChangeGeneralInventory]
  );
  const [phaseFilter, setPhaseFilter] = useState<'Todas' | PhaseId>('Todas');
  const [query, setQuery] = useState<string>('');
  const [procuredMap, setProcuredMap] = useState<Record<string, boolean>>(loadProcurementState);
  const [replenishmentOrders, setReplenishmentOrders] = useState<ReplenishmentOrderRecord[]>(
    loadReplenishmentOrders
  );
  const [receiptLogs, setReceiptLogs] = useState<MaterialReceiptScanRecord[]>(
    loadMaterialReceiptLogs
  );
  const [orderQtyOverrides, setOrderQtyOverrides] = useState<Record<string, number>>({});

  // Procura Normativa Integral states
  const [normativeItems, setNormativeItems] = useState<NormativeProcurementItem[]>(
    loadNormativeProcurementItems
  );
  const [normativeStageFilter, setNormativeStageFilter] = useState<
    'Todas' | ProcurementLifecycleStage
  >('Todas');
  const [normativePkgFilter, setNormativePkgFilter] = useState<
    'Todos' | ProcurementDisciplinePackageId
  >('Todos');
  const [normativeTankFilter, setNormativeTankFilter] = useState<'ALL' | TankId | 'Todos'>('ALL');
  const [normativePriorityFilter, setNormativePriorityFilter] = useState<
    'Todas' | ProcurementPriority
  >('Todas');
  const [showNormativeFramework, setShowNormativeFramework] = useState<boolean>(true);
  const [expandedNormativeId, setExpandedNormativeId] = useState<string | null>(null);
  const [normativeToast, setNormativeToast] = useState<{
    message: string;
    tone: 'success' | 'info';
  } | null>(null);
  const [isArchivingMatrix, setIsArchivingMatrix] = useState<boolean>(false);
  const [confirmResetZero, setConfirmResetZero] = useState<boolean>(false);
  const [newCheckDraftByItem, setNewCheckDraftByItem] = useState<Record<string, string>>({});
  const [showCreateRequisitionModal, setShowCreateRequisitionModal] = useState<boolean>(false);
  const [newReqTitle, setNewReqTitle] = useState<string>('');
  const [newReqPackageId, setNewReqPackageId] =
    useState<ProcurementDisciplinePackageId>('aceros_mtr');
  const [newReqTank, setNewReqTank] = useState<TankId | 'Todos'>(INSTITUTIONAL_META.tanques[0]);
  const [newReqPhase, setNewReqPhase] = useState<PhaseId>('FASE_III');
  const [newReqLinkedOts, setNewReqLinkedOts] = useState<string>(
    `OT-${INSTITUTIONAL_META.tanques[0].replace('T-', '')}-P11`
  );
  const [newReqPriority, setNewReqPriority] = useState<ProcurementPriority>('Alta');
  const [newReqQty, setNewReqQty] = useState<string>('1');
  const [newReqUnit, setNewReqUnit] = useState<string>('Lote');
  const [newReqCostUsd, setNewReqCostUsd] = useState<string>('1500');
  const [newReqSupplier, setNewReqSupplier] = useState<string>('');
  const [newReqTargetDate, setNewReqTargetDate] = useState<string>(
    INSTITUTIONAL_META.inicioCampana
  );
  const [newReqConsumableId, setNewReqConsumableId] = useState<string>('');
  const [newReqManualStock, setNewReqManualStock] = useState<string>('0');
  const [newReqNormaRefs, setNewReqNormaRefs] = useState<string>('');
  const [newReqDeliveryLoc, setNewReqDeliveryLoc] = useState<string>('Almacén Obra');
  const [newReqNotes, setNewReqNotes] = useState<string>('');

  useEffect(() => {
    if (initialSubView) {
      setActiveSubView(initialSubView);
    }
  }, [initialSubView]);

  // QR Material Receipt Scanner States
  const [qrRawInput, setQrRawInput] = useState<string>('');
  const [qrScanError, setQrScanError] = useState<string | null>(null);
  const [qrCameraActive, setQrCameraActive] = useState<boolean>(false);
  const [qrCameraState, setQrCameraState] = useState<'idle' | 'starting' | 'active' | 'error'>('idle');
  const [qrCameraError, setQrCameraError] = useState<string | null>(null);
  const [autoApplyOnQrScan, setAutoApplyOnQrScan] = useState<boolean>(true);
  const [qrDraftQty, setQrDraftQty] = useState<string>('');
  const [qrDraftExpectedQty, setQrDraftExpectedQty] = useState<string>('');
  const [qrDraftLot, setQrDraftLot] = useState<string>('');
  const [lastReceiptResult, setLastReceiptResult] = useState<{
    record: MaterialReceiptScanRecord;
    assessment: MaterialReceiptAlertAssessment;
  } | null>(null);
  // Test QR Label Generator state
  const [sampleConsumableId, setSampleConsumableId] = useState<string>(CRITICAL_CONSUMABLES[0].id);
  const [sampleQty, setSampleQty] = useState<string>('180');
  const [sampleExpectedQty, setSampleExpectedQty] = useState<string>('180');
  const [sampleQrDataUrl, setSampleQrDataUrl] = useState<string>('');

  const qrVideoRef = useRef<HTMLVideoElement | null>(null);
  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const qrStreamRef = useRef<MediaStream | null>(null);
  const qrFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (programEpoch > 0) {
      setProcuredMap(loadProcurementState());
      setReplenishmentOrders(loadReplenishmentOrders());
      setReceiptLogs(loadMaterialReceiptLogs());
      setNormativeItems(loadNormativeProcurementItems());
      setOrderQtyOverrides({});
      setLastReceiptResult(null);
      setQrRawInput('');
    }
  }, [programEpoch]);

  const [categoryFilter, setCategoryFilter] = useState<'Todas' | ConsumableCategory>('Todas');
  const [onlyAlerts, setOnlyAlerts] = useState<boolean>(false);

  // Local fallback if mounted standalone without App props
  const fallbackLogs = useMemo(() => externalLogEntries ?? loadBitacoraConsumptionLogs(), [externalLogEntries]);
  const fallbackEval = useMemo(
    () =>
      externalInventoryEval ??
      evaluateConsumablesInventory({
        configMap: createDefaultConsumablesConfig(),
        logEntries: fallbackLogs,
        workOrders,
        fieldStateMap,
      }),
    [externalInventoryEval, fallbackLogs, workOrders, fieldStateMap]
  );

  const resolvedTankEvaluations = useMemo(
    () => tankApi653Evaluations ?? loadTankApi653Evaluations(),
    [tankApi653Evaluations]
  );

  const normativeAudit = useMemo(
    () =>
      evaluateSystemProcurementNeeds({
        items: normativeItems,
        workOrders,
        fieldStateMap,
        consumablesEval: fallbackEval,
        tankApi653Evaluations: resolvedTankEvaluations,
      }),
    [normativeItems, workOrders, fieldStateMap, fallbackEval, resolvedTankEvaluations]
  );

  const stageCountsMap = useMemo(() => {
    const map = new Map<ProcurementLifecycleStage, number>();
    PROCUREMENT_STAGES.forEach((s) => map.set(s.id, 0));
    normativeItems.forEach((item) => {
      map.set(item.stage, (map.get(item.stage) ?? 0) + 1);
    });
    return map;
  }, [normativeItems]);

  const filteredNormativeItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return normativeItems.filter((item) => {
      if (normativeStageFilter !== 'Todas' && item.stage !== normativeStageFilter) return false;
      if (normativePkgFilter !== 'Todos' && item.packageId !== normativePkgFilter) return false;
      if (normativePriorityFilter !== 'Todas' && item.priority !== normativePriorityFilter) {
        return false;
      }
      if (normativeTankFilter === 'Todos' && item.tankTag !== 'Todos') return false;
      if (
        normativeTankFilter !== 'ALL' &&
        normativeTankFilter !== 'Todos' &&
        item.tankTag !== normativeTankFilter &&
        item.tankTag !== 'Todos'
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.code.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.normaRefs.toLowerCase().includes(q) ||
        item.linkedOts.toLowerCase().includes(q) ||
        item.supplierName.toLowerCase().includes(q) ||
        item.ocNumber.toLowerCase().includes(q)
      );
    });
  }, [
    normativeItems,
    normativeStageFilter,
    normativePkgFilter,
    normativeTankFilter,
    normativePriorityFilter,
    query,
  ]);

  const updateNormativeItems = useCallback(
    (updater: (prev: NormativeProcurementItem[]) => NormativeProcurementItem[]) => {
      setNormativeItems((prev) => {
        const next = updater(prev);
        saveNormativeProcurementItems(next);
        return next;
      });
    },
    []
  );

  const handleToggleNormativeCheck = useCallback(
    (itemId: string, checkId: string) => {
      const nowIso = new Date().toISOString();
      updateNormativeItems((prev) =>
        prev.map((item) =>
          item.id === itemId
            ? {
                ...item,
                updatedAtIso: nowIso,
                checklist: item.checklist.map((chk) =>
                  chk.id === checkId ? { ...chk, done: !chk.done } : chk
                ),
              }
            : item
        )
      );
    },
    [updateNormativeItems]
  );

  const handleChangeNormativeStage = useCallback(
    (itemId: string, nextStage: ProcurementLifecycleStage) => {
      const nowIso = new Date().toISOString();
      updateNormativeItems((prev) =>
        prev.map((item) =>
          item.id === itemId ? { ...item, stage: nextStage, updatedAtIso: nowIso } : item
        )
      );
    },
    [updateNormativeItems]
  );

  const handleAdvanceNormativeStage = useCallback(
    (itemId: string) => {
      const nowIso = new Date().toISOString();
      updateNormativeItems((prev) =>
        prev.map((item) => {
          if (item.id !== itemId) return item;
          const idx = PROCUREMENT_STAGES.findIndex((s) => s.id === item.stage);
          if (idx < 0 || idx >= PROCUREMENT_STAGES.length - 1) return item;
          return {
            ...item,
            stage: PROCUREMENT_STAGES[idx + 1].id,
            updatedAtIso: nowIso,
          };
        })
      );
    },
    [updateNormativeItems]
  );

  const handlePatchNormativeField = useCallback(
    (
      itemId: string,
      patch: Partial<Omit<NormativeProcurementItem, 'id' | 'checklist' | 'updatedAtIso'>>
    ) => {
      const nowIso = new Date().toISOString();
      updateNormativeItems((prev) =>
        prev.map((item) =>
          item.id === itemId ? { ...item, ...patch, updatedAtIso: nowIso } : item
        )
      );
    },
    [updateNormativeItems]
  );

  const handleAddNormativeCheck = useCallback(
    (itemId: string) => {
      const label = (newCheckDraftByItem[itemId] ?? '').trim();
      if (!label) return;
      const nowIso = new Date().toISOString();
      updateNormativeItems((prev) =>
        prev.map((item) =>
          item.id === itemId
            ? {
                ...item,
                updatedAtIso: nowIso,
                checklist: [
                  ...item.checklist,
                  {
                    id: `chk-custom-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                    label,
                    done: false,
                  },
                ],
              }
            : item
        )
      );
      setNewCheckDraftByItem((prev) => ({ ...prev, [itemId]: '' }));
    },
    [newCheckDraftByItem, updateNormativeItems]
  );

  const handleDeleteNormativeCheck = useCallback(
    (itemId: string, checkId: string) => {
      const nowIso = new Date().toISOString();
      updateNormativeItems((prev) =>
        prev.map((item) =>
          item.id === itemId
            ? {
                ...item,
                updatedAtIso: nowIso,
                checklist: item.checklist.filter((c) => c.id !== checkId),
              }
            : item
        )
      );
    },
    [updateNormativeItems]
  );

  const handleSyncItemToRealStock = useCallback(
    (item: NormativeProcurementItem, addedQty: number) => {
      if (!item.linkedConsumableId || !onReceiveRestock || addedQty <= 0) return;
      onReceiveRestock(item.linkedConsumableId, addedQty);
      const nowIso = new Date().toISOString();
      updateNormativeItems((prev) =>
        prev.map((it) =>
          it.id === item.id
            ? {
                ...it,
                restockSyncedQty: (it.restockSyncedQty ?? 0) + addedQty,
                updatedAtIso: nowIso,
              }
            : it
        )
      );
      setNormativeToast({
        tone: 'success',
        message: `Ingresado +${addedQty} ${item.unit} desde ${item.code} al Inventario Real de Consumibles Críticos.`,
      });
    },
    [onReceiveRestock, updateNormativeItems]
  );

  const handleResetNormativeToEmpty = useCallback(() => {
    const empty = resetNormativeProcurementToZero();
    setNormativeItems(empty);
    setExpandedNormativeId(null);
    setConfirmResetZero(false);
    setNormativeToast({
      tone: 'info',
      message:
        'Procura Normativa reiniciada a cero (0 registros). Ahora puede crear registros nuevos desde cero o cargar la guía base.',
    });
  }, []);

  const handleLoadBaseNormativeTemplate = useCallback(() => {
    const defaults = restoreDefaultNormativeProcurements();
    setNormativeItems(defaults);
    setExpandedNormativeId(null);
    setNormativeToast({
      tone: 'success',
      message: `Guía base cargada (${defaults.length} requisiciones normativas enlazadas al sistema).`,
    });
  }, []);

  const handleCreateRequisitionFromAlert = useCallback(
    (alert: SystemDetectedProcurementAlert) => {
      const pkg =
        PROCUREMENT_PACKAGES.find((p) => p.id === alert.suggestedPackageId) ??
        PROCUREMENT_PACKAGES[0];
      const existing = normativeItems.some(
        (i) => i.title.toLowerCase() === alert.title.toLowerCase()
      );
      if (existing) {
        setNormativeToast({
          tone: 'info',
          message: `Ya existe una requisición activa para "${alert.title}".`,
        });
        return;
      }
      const seq = String(normativeItems.length + 1).padStart(2, '0');
      const nowIso = new Date().toISOString();
      const created: NormativeProcurementItem = {
        id: `proc-alert-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        code: `PROC-SYS-${seq}`,
        packageId: pkg.id,
        title: alert.title,
        description: alert.detail,
        phaseId: alert.suggestedPhaseId,
        tankTag: alert.suggestedTank,
        linkedOts: alert.suggestedLinkedOts,
        normaRefs: alert.normaRef,
        priority: alert.severity === 'critica' ? 'Crítica' : 'Alta',
        stage: 'solped',
        quantity: alert.suggestedQuantity,
        unit: alert.suggestedUnit,
        estimatedCostUsd: alert.suggestedCostUsd,
        supplierName: 'Por Cotizar (Proveedor Homologado)',
        ocNumber: '',
        targetDateYmd: INSTITUTIONAL_META.inicioCampana,
        deliveryLocation: 'Almacén Obra',
        qaRequirements: pkg.mandatoryDocs,
        preservationSpec: pkg.preservationRule,
        checklist: [
          {
            id: `chk-${Date.now()}-1`,
            label: `Validar documentación obligatoria: ${pkg.mandatoryDocs.slice(0, 72)}`,
            done: false,
          },
          {
            id: `chk-${Date.now()}-2`,
            label: `Verificar regla de preservación: ${pkg.preservationRule.slice(0, 72)}`,
            done: false,
          },
          {
            id: `chk-${Date.now()}-3`,
            label: `Liberación Hold Point QA/QC (${pkg.holdPointNote.slice(0, 68)})`,
            done: false,
          },
        ],
        notes: `Generada desde alerta en ${alert.sourceModule}: ${alert.detail}`,
        linkedConsumableId: alert.suggestedConsumableId,
        manualStockAvailable: 0,
        isCustom: true,
        updatedAtIso: nowIso,
      };
      updateNormativeItems((prev) => [created, ...prev]);
      setExpandedNormativeId(created.id);
      setNormativeToast({
        tone: 'success',
        message: `Requisición ${created.code} generada y enlazada desde ${alert.sourceModule}.`,
      });
    },
    [normativeItems, updateNormativeItems]
  );

  const handleSyncAllSystemGaps = useCallback(() => {
    const newItems: NormativeProcurementItem[] = [];
    const existingTitles = new Set(normativeItems.map((i) => i.title.toLowerCase()));
    const nowIso = new Date().toISOString();

    normativeAudit.detectedAlerts.forEach((alert, idx) => {
      if (existingTitles.has(alert.title.toLowerCase())) return;
      const pkg =
        PROCUREMENT_PACKAGES.find((p) => p.id === alert.suggestedPackageId) ??
        PROCUREMENT_PACKAGES[0];
      const seq = String(normativeItems.length + newItems.length + 1).padStart(2, '0');
      newItems.push({
        id: `proc-alert-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        code: `PROC-SYS-${seq}`,
        packageId: pkg.id,
        title: alert.title,
        description: alert.detail,
        phaseId: alert.suggestedPhaseId,
        tankTag: alert.suggestedTank,
        linkedOts: alert.suggestedLinkedOts,
        normaRefs: alert.normaRef,
        priority: alert.severity === 'critica' ? 'Crítica' : 'Alta',
        stage: 'solped',
        quantity: alert.suggestedQuantity,
        unit: alert.suggestedUnit,
        estimatedCostUsd: alert.suggestedCostUsd,
        supplierName: 'Por Cotizar (Proveedor Homologado)',
        ocNumber: '',
        targetDateYmd: INSTITUTIONAL_META.inicioCampana,
        deliveryLocation: 'Almacén Obra',
        qaRequirements: pkg.mandatoryDocs,
        preservationSpec: pkg.preservationRule,
        checklist: [
          {
            id: `chk-sync-${idx}-1`,
            label: `Validar documentación obligatoria: ${pkg.mandatoryDocs.slice(0, 72)}`,
            done: false,
          },
          {
            id: `chk-sync-${idx}-2`,
            label: `Verificar preservación: ${pkg.preservationRule.slice(0, 72)}`,
            done: false,
          },
          {
            id: `chk-sync-${idx}-3`,
            label: `Hold Point QA/QC: ${pkg.holdPointNote.slice(0, 72)}`,
            done: false,
          },
        ],
        notes: `Sincronizado desde ${alert.sourceModule}: ${alert.detail}`,
        linkedConsumableId: alert.suggestedConsumableId,
        manualStockAvailable: 0,
        isCustom: true,
        updatedAtIso: nowIso,
      });
    });

    if (newItems.length === 0) {
      setNormativeToast({
        tone: 'info',
        message:
          normativeAudit.detectedAlerts.length === 0
            ? 'No se detectaron brechas pendientes en Bitácora, Calculadora API 653 ni OT en Ejecución.'
            : 'Todas las alertas activas del sistema ya cuentan con su requisición en la matriz.',
      });
      return;
    }

    updateNormativeItems((prev) => [...newItems, ...prev]);
    setNormativeToast({
      tone: 'success',
      message: `Se sincronizaron ${newItems.length} nueva(s) requisición(es) normativa(s) desde las alertas del sistema.`,
    });
  }, [normativeItems, normativeAudit.detectedAlerts, updateNormativeItems]);

  const handleSubmitCreateNormativeRequisition = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newReqTitle.trim();
    if (!title) return;
    const pkg =
      PROCUREMENT_PACKAGES.find((p) => p.id === newReqPackageId) ?? PROCUREMENT_PACKAGES[0];
    const seq = String(normativeItems.length + 1).padStart(2, '0');
    const nowIso = new Date().toISOString();
    const created: NormativeProcurementItem = {
      id: `proc-custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      code: `PROC-REQ-${seq}`,
      packageId: pkg.id,
      title,
      description:
        newReqNotes.trim() ||
        `${pkg.shortTitle} · ${pkg.mandatoryDocs}`,
      phaseId: newReqPhase,
      tankTag: newReqTank,
      linkedOts: newReqLinkedOts.trim() || `OT-${newReqTank === 'Todos' ? 'GENERAL' : newReqTank}`,
      normaRefs: newReqNormaRefs.trim() || pkg.norms,
      priority: newReqPriority,
      stage: 'solped',
      quantity: Math.max(1, Number(newReqQty) || 1),
      unit: newReqUnit.trim() || 'Lote',
      estimatedCostUsd: Math.max(0, Number(newReqCostUsd) || 0),
      supplierName: newReqSupplier.trim() || 'Por Cotizar (Evaluación ISO Cl. 8.4.1)',
      ocNumber: '',
      targetDateYmd: newReqTargetDate || INSTITUTIONAL_META.inicioCampana,
      deliveryLocation: newReqDeliveryLoc.trim() || 'Almacén Obra',
      qaRequirements: pkg.mandatoryDocs,
      preservationSpec: pkg.preservationRule,
      checklist: [
        {
          id: `chk-new-1-${Date.now()}`,
          label: `Documentación obligatoria: ${pkg.mandatoryDocs.slice(0, 75)}`,
          done: false,
        },
        {
          id: `chk-new-2-${Date.now()}`,
          label: `Preservación Cl. 8.5.4: ${pkg.preservationRule.slice(0, 75)}`,
          done: false,
        },
        {
          id: `chk-new-3-${Date.now()}`,
          label: `Hold Point QA/QC: ${pkg.holdPointNote.slice(0, 75)}`,
          done: false,
        },
      ],
      notes: newReqNotes.trim() || 'Requisición creada desde el módulo Procura Normativa Integral.',
      linkedConsumableId: newReqConsumableId || undefined,
      manualStockAvailable: newReqConsumableId
        ? undefined
        : Math.max(0, Number(newReqManualStock) || 0),
      isCustom: true,
      updatedAtIso: nowIso,
    };
    updateNormativeItems((prev) => [created, ...prev]);
    setExpandedNormativeId(created.id);
    setShowCreateRequisitionModal(false);
    setNewReqTitle('');
    setNewReqNotes('');
    setNewReqNormaRefs('');
    setNewReqConsumableId('');
    setNewReqManualStock('0');
    setNormativeToast({
      tone: 'success',
      message: `Requisición ${created.code} creada en etapa 1 (SOLPED) y enlazada al sistema.`,
    });
  };

  const handleDeleteRequisition = useCallback(
    (itemId: string) => {
      updateNormativeItems((prev) => prev.filter((i) => i.id !== itemId));
      if (expandedNormativeId === itemId) setExpandedNormativeId(null);
    },
    [updateNormativeItems, expandedNormativeId]
  );

  const handleExportProcurementPdf = useCallback(() => {
    const stamp = new Date().toISOString().slice(0, 10);
    const blob = buildProcurementMatrixPdfBlob(normativeItems, normativeAudit);
    triggerProcurementBlobDownload(blob, `Matriz_Procura_Normativa_API653_${stamp}.pdf`);
    setNormativeToast({
      tone: 'success',
      message: `Matriz de Procura Normativa descargada en PDF (${normativeItems.length} ítems).`,
    });
  }, [normativeItems, normativeAudit]);

  const handleExportProcurementExcel = useCallback(async () => {
    const stamp = new Date().toISOString().slice(0, 10);
    const blob = await buildProcurementMatrixExcelBlob(normativeItems, normativeAudit);
    triggerProcurementBlobDownload(blob, `Matriz_Procura_Normativa_API653_${stamp}.xlsx`);
    setNormativeToast({
      tone: 'success',
      message: `Libro Excel (.XLSX) de Procura Normativa descargado (${normativeItems.length} ítems).`,
    });
  }, [normativeItems, normativeAudit]);

  const handleSaveProcurementToArchiver = useCallback(async () => {
    setIsArchivingMatrix(true);
    try {
      const saved = await saveProcurementMatrixToArchiver(normativeItems, normativeAudit);
      setNormativeToast({
        tone: 'success',
        message: `Archivado en Registro API 653 (Carpeta 13_procura_scada_kpi): ${saved.pdfName} y ${saved.xlsName}.`,
      });
    } catch {
      setNormativeToast({
        tone: 'info',
        message: 'No se pudo escribir en el archivador local. Intente nuevamente.',
      });
    } finally {
      setIsArchivingMatrix(false);
    }
  }, [normativeItems, normativeAudit]);

  const todayLocalYmd = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
  }, []);

  const [logDateYmd, setLogDateYmd] = useState<string>(todayLocalYmd);
  const [logTank, setLogTank] = useState<TankId>(INSTITUTIONAL_META.tanques[0]);
  const [logOtCode, setLogOtCode] = useState<string>(
    `OT-${INSTITUTIONAL_META.tanques[0].replace('T-', '')}-P11`
  );
  const [logConsumableId, setLogConsumableId] = useState<string>(CRITICAL_CONSUMABLES[0].id);
  const [logQuantity, setLogQuantity] = useState<string>('18');
  const [logOperator, setLogOperator] = useState<string>('Supervisor de Frente / Bitácora');
  const [logNote, setLogNote] = useState<string>('');

  const tankWorkOrders = useMemo(
    () => workOrders.filter((w) => w.tank === logTank),
    [workOrders, logTank]
  );

  const procurementItems = useMemo<ProcurementItem[]>(() => {
    const items: ProcurementItem[] = [];
    const phaseIdMap: PhaseId[] = [
      'FASE_I',
      'FASE_II',
      'FASE_III',
      'FASE_IV',
      'FASE_V',
      'FASE_VI',
    ];

    PHASE_TECH_SPECS.forEach((spec, pIdx) => {
      const pId = phaseIdMap[pIdx];
      const phaseMeta = PHASE_GROUPS.find((p) => p.id === pId);
      const romanNum = String(pIdx + 1).padStart(2, '0');

      spec.materiales.forEach((mat, mIdx) => {
        items.push({
          id: `OC-MAT-${pId}-${mIdx + 1}`,
          ocCode: `OC-653-F${romanNum}-M${String(mIdx + 1).padStart(2, '0')}`,
          phaseId: pId,
          phaseLabel: phaseMeta?.roman ?? spec.fase,
          edtRefs: spec.edtRange,
          category: 'Materiales y Consumibles',
          description: mat,
          normaRef: phaseMeta?.norma ?? 'API 653',
        });
      });

      items.push({
        id: `OC-EQP-${pId}`,
        ocCode: `OC-653-F${romanNum}-EQ1`,
        phaseId: pId,
        phaseLabel: phaseMeta?.roman ?? spec.fase,
        edtRefs: spec.edtRange,
        category: 'Equipos y Herramientas',
        description: `${spec.equipos} | Herramientas: ${spec.herramientas}`,
        normaRef: phaseMeta?.norma ?? 'API 653',
      });

      items.push({
        id: `OC-INS-${pId}`,
        ocCode: `OC-653-F${romanNum}-IN1`,
        phaseId: pId,
        phaseLabel: phaseMeta?.roman ?? spec.fase,
        edtRefs: spec.edtRange,
        category: 'Instrumentación',
        description: spec.instrumentos,
        normaRef: `${phaseMeta?.norma ?? 'API 653'} (Calibración Vigente)`,
      });
    });

    // Add Rutinas / CBM specialized supply items
    ACTIVITY_ARCHETYPES.filter((a) => a.phaseId === 'RUTINAS').forEach((arch, idx) => {
      items.push({
        id: `OC-RUT-${arch.code}`,
        ocCode: `OC-653-RUT-${String(idx + 1).padStart(2, '0')}`,
        phaseId: 'RUTINAS',
        phaseLabel: 'Rutinas / CBM',
        edtRefs: `EDT ${arch.edt} (${arch.code})`,
        category: 'Materiales y Consumibles',
        description: `${arch.materiales} · Instrumentos: ${arch.instrumentos}`,
        normaRef: arch.norma,
      });
    });

    return items;
  }, []);

  const toggleProcured = (id: string) => {
    setProcuredMap((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        window.localStorage.setItem(PROCUREMENT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return procurementItems.filter((item) => {
      if (phaseFilter !== 'Todas' && item.phaseId !== phaseFilter) return false;
      if (!q) return true;
      return (
        item.ocCode.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.normaRef.toLowerCase().includes(q)
      );
    });
  }, [procurementItems, phaseFilter, query]);

  const filteredConsumables = useMemo(() => {
    const q = query.trim().toLowerCase();
    return fallbackEval.items.filter((entry) => {
      if (categoryFilter !== 'Todas' && entry.def.category !== categoryFilter) return false;
      if (onlyAlerts && !entry.isBelowReorderPoint) return false;
      if (!q) return true;
      return (
        entry.def.name.toLowerCase().includes(q) ||
        entry.def.code.toLowerCase().includes(q) ||
        entry.def.category.toLowerCase().includes(q) ||
        entry.def.linkedOcCode.toLowerCase().includes(q)
      );
    });
  }, [fallbackEval.items, categoryFilter, onlyAlerts, query]);

  const procuredCount = procurementItems.filter((i) => procuredMap[i.id]).length;
  const criticalCount = fallbackEval.belowReorderItems.length;
  const overMaxCount = fallbackEval.aboveMaxItems.length;
  const uninitializedCount = fallbackEval.uninitializedItems.length;
  const initializedCount = fallbackEval.items.length - uninitializedCount;

  const urgentSuggestionsCount = useMemo(
    () =>
      fallbackEval.items.filter(
        (i) =>
          i.suggestedOrderUrgency === 'Inmediato' || i.suggestedOrderUrgency === 'Próximo'
      ).length,
    [fallbackEval.items]
  );

  // Parsed QR Payload & Matched Consumable for Reception Scanner
  const parsedQrPayload = useMemo(
    () => parseMaterialReceiptQrPayload(qrRawInput),
    [qrRawInput]
  );

  const matchedQrResult = useMemo(
    () => matchCriticalConsumableByQr(parsedQrPayload, replenishmentOrders),
    [parsedQrPayload, replenishmentOrders]
  );

  const matchedConsumableStatus = useMemo(() => {
    if (!matchedQrResult.matchedConsumable) return null;
    return (
      fallbackEval.items.find((i) => i.def.id === matchedQrResult.matchedConsumable!.id) ?? null
    );
  }, [matchedQrResult.matchedConsumable, fallbackEval.items]);

  const effectivePreviewReceivedQty = useMemo(() => {
    const parsed = Number(qrDraftQty);
    if (qrDraftQty.trim() !== '' && Number.isFinite(parsed) && parsed >= 0) return parsed;
    if (parsedQrPayload.receivedQty !== null) return parsedQrPayload.receivedQty;
    return matchedConsumableStatus?.def.recommendedOrderQty ?? 0;
  }, [qrDraftQty, parsedQrPayload.receivedQty, matchedConsumableStatus]);

  const effectivePreviewExpectedQty = useMemo(() => {
    const parsed = Number(qrDraftExpectedQty);
    if (qrDraftExpectedQty.trim() !== '' && Number.isFinite(parsed) && parsed > 0) return parsed;
    if (parsedQrPayload.expectedQty !== null) return parsedQrPayload.expectedQty;
    return matchedQrResult.matchedReplenishmentOrder?.orderedQty ?? null;
  }, [
    qrDraftExpectedQty,
    parsedQrPayload.expectedQty,
    matchedQrResult.matchedReplenishmentOrder,
  ]);

  const previewAssessment = useMemo(() => {
    if (!matchedConsumableStatus || effectivePreviewReceivedQty <= 0) return null;
    return evaluateMaterialReceiptScan({
      currentStatus: matchedConsumableStatus,
      receivedQty: effectivePreviewReceivedQty,
      expectedQty: effectivePreviewExpectedQty,
    });
  }, [matchedConsumableStatus, effectivePreviewReceivedQty, effectivePreviewExpectedQty]);

  const applyMaterialReceipt = useCallback(
    (params: {
      rawText: string;
      statusItem: EvaluatedConsumableStatus;
      receivedQty: number;
      expectedQty: number | null;
      ocCode?: string;
      lotNumber?: string;
      matchedOrderId?: string | null;
    }) => {
      const { statusItem, receivedQty, expectedQty, ocCode, lotNumber, matchedOrderId, rawText } =
        params;
      if (!Number.isFinite(receivedQty) || receivedQty <= 0) {
        setQrScanError('Ingrese una cantidad recibida mayor a 0 para actualizar el inventario.');
        return;
      }

      const assessment = evaluateMaterialReceiptScan({
        currentStatus: statusItem,
        receivedQty,
        expectedQty,
      });

      if (onReceiveRestock) {
        onReceiveRestock(statusItem.def.id, receivedQty);
      }

      if (matchedOrderId) {
        setReplenishmentOrders((prev) => {
          const next = prev.map((o) =>
            o.id === matchedOrderId && o.status === 'Emitida'
              ? { ...o, status: 'Recibida' as const, receivedAt: new Date().toISOString() }
              : o
          );
          saveReplenishmentOrders(next);
          return next;
        });
      }

      const record: MaterialReceiptScanRecord = {
        id: `recqr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        scannedAt: new Date().toISOString(),
        rawQrText: rawText,
        consumableId: statusItem.def.id,
        consumableCode: statusItem.def.code,
        consumableName: statusItem.def.name,
        unit: statusItem.def.unit,
        ocCode: ocCode || statusItem.def.linkedOcCode,
        lotNumber,
        receivedQty,
        expectedQty,
        previousStock: assessment.previousStock,
        newStock: assessment.newStock,
        alertLevel: assessment.alertLevel,
        alertHeadline: assessment.headline,
      };

      setReceiptLogs((prev) => {
        const next = [record, ...prev].slice(0, 120);
        saveMaterialReceiptLogs(next);
        return next;
      });
      setLastReceiptResult({ record, assessment });
      setQrScanError(null);
    },
    [onReceiveRestock]
  );

  const handleIncomingQrCodeString = useCallback(
    (rawText: string) => {
      const clean = rawText.trim();
      if (!clean) return;
      setQrRawInput(clean);
      setQrScanError(null);

      const parsed = parseMaterialReceiptQrPayload(clean);
      const { matchedConsumable, matchedReplenishmentOrder } = matchCriticalConsumableByQr(
        parsed,
        replenishmentOrders
      );

      if (!matchedConsumable) {
        setQrScanError(
          `El código "${parsed.itemCode || clean}" no coincide con ningún ítem del listado de Consumibles Críticos.`
        );
        return;
      }

      const statusItem = fallbackEval.items.find((i) => i.def.id === matchedConsumable.id);
      if (!statusItem) return;

      const qtyFromQr = parsed.receivedQty;
      const expFromQr = parsed.expectedQty ?? matchedReplenishmentOrder?.orderedQty ?? null;

      setQrDraftQty(qtyFromQr !== null ? String(qtyFromQr) : String(matchedConsumable.recommendedOrderQty));
      setQrDraftExpectedQty(expFromQr !== null ? String(expFromQr) : '');
      setQrDraftLot(parsed.lotNumber ?? '');

      if (autoApplyOnQrScan && qtyFromQr !== null && qtyFromQr > 0) {
        applyMaterialReceipt({
          rawText: clean,
          statusItem,
          receivedQty: qtyFromQr,
          expectedQty: expFromQr,
          ocCode: parsed.ocCode ?? matchedReplenishmentOrder?.ocCode,
          lotNumber: parsed.lotNumber,
          matchedOrderId: matchedReplenishmentOrder?.id ?? null,
        });
        setQrCameraActive(false);
      }
    },
    [replenishmentOrders, fallbackEval.items, autoApplyOnQrScan, applyMaterialReceipt]
  );

  // Live Camera Scanner Effect when QR Scanner is active
  useEffect(() => {
    if (activeSubView !== 'qr_recepcion' || !qrCameraActive) {
      if (qrStreamRef.current) {
        qrStreamRef.current.getTracks().forEach((t) => t.stop());
        qrStreamRef.current = null;
      }
      setQrCameraState('idle');
      return;
    }

    let cancelled = false;
    let rafId = 0;
    let lastCheckMs = 0;
    let isDetecting = false;

    const stopStream = () => {
      if (qrStreamRef.current) {
        qrStreamRef.current.getTracks().forEach((t) => t.stop());
        qrStreamRef.current = null;
      }
    };

    const startCamera = async () => {
      stopStream();
      setQrCameraState('starting');
      setQrCameraError(null);

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setQrCameraState('error');
        setQrCameraError(
          'Este navegador no expone cámara en vivo. Use "Subir Foto QR" o pegue el contenido.'
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices
          .getUserMedia({
            video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
            audio: false,
          })
          .catch(() => navigator.mediaDevices.getUserMedia({ video: true, audio: false }));

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        qrStreamRef.current = stream;
        if (qrVideoRef.current) {
          qrVideoRef.current.srcObject = stream;
          await qrVideoRef.current.play().catch(() => undefined);
        }
        setQrCameraState('active');

        const loop = (ts: number) => {
          if (cancelled) return;
          if (!isDetecting && ts - lastCheckMs >= 260) {
            lastCheckMs = ts;
            const v = qrVideoRef.current;
            const c = qrCanvasRef.current;
            if (v && c && v.readyState >= 2 && v.videoWidth > 0 && v.videoHeight > 0) {
              isDetecting = true;
              try {
                const scale = Math.min(1, 480 / v.videoWidth);
                const w = Math.max(1, Math.floor(v.videoWidth * scale));
                const h = Math.max(1, Math.floor(v.videoHeight * scale));
                if (c.width !== w || c.height !== h) {
                  c.width = w;
                  c.height = h;
                }
                const ctx = c.getContext('2d', { willReadFrequently: true });
                if (ctx) {
                  ctx.drawImage(v, 0, 0, w, h);
                  const imgData = ctx.getImageData(0, 0, w, h);
                  const decoded = jsQR(imgData.data, w, h, {
                    inversionAttempts: 'attemptBoth',
                  });
                  if (decoded?.data) {
                    handleIncomingQrCodeString(decoded.data);
                  }
                }
              } catch {
                // Ignore frame failure
              } finally {
                isDetecting = false;
              }
            }
          }
          rafId = window.requestAnimationFrame(loop);
        };
        rafId = window.requestAnimationFrame(loop);
      } catch {
        if (!cancelled) {
          setQrCameraState('error');
          setQrCameraError(
            'Permiso de cámara denegado o no disponible. Use "Subir Foto QR" o pegue el código.'
          );
        }
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      stopStream();
    };
  }, [activeSubView, qrCameraActive, handleIncomingQrCodeString]);

  // Generate Sample QR Label DataURL for warehouse testing
  const sampleConsumableDef = useMemo(
    () => CRITICAL_CONSUMABLES.find((c) => c.id === sampleConsumableId) ?? CRITICAL_CONSUMABLES[0],
    [sampleConsumableId]
  );

  const sampleQrJsonText = useMemo(() => {
    const qtyNum = Math.max(0, Number(sampleQty) || 0);
    const expNum = Math.max(0, Number(sampleExpectedQty) || 0);
    return JSON.stringify({
      code: sampleConsumableDef.code,
      qty: qtyNum,
      orderedQty: expNum,
      ocCode: sampleConsumableDef.linkedOcCode,
      lot: 'LOTE-2026-A1',
    });
  }, [sampleConsumableDef, sampleQty, sampleExpectedQty]);

  useEffect(() => {
    if (activeSubView !== 'qr_recepcion') return;
    let active = true;
    void QRCode.toDataURL(sampleQrJsonText, {
      width: 220,
      margin: 2,
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setSampleQrDataUrl(url);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [activeSubView, sampleQrJsonText]);

  const handleDecodeQrFromImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('No se pudo cargar la imagen QR.'));
        img.src = objectUrl;
      });
      const canvas = document.createElement('canvas');
      const maxDim = 900;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas no disponible.');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const decoded = jsQR(imageData.data, canvas.width, canvas.height, {
        inversionAttempts: 'attemptBoth',
      });
      if (!decoded?.data) {
        setQrScanError('No se detectó un código QR legible en la imagen seleccionada.');
        return;
      }
      handleIncomingQrCodeString(decoded.data);
    } catch {
      setQrScanError('Error leyendo la imagen QR. Verifique que la etiqueta sea nítida.');
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  };

  const handleEmitSuggestedOrder = (item: EvaluatedConsumableStatus) => {
    const chosenQty = Math.max(
      1,
      Math.round(orderQtyOverrides[item.def.id] ?? item.suggestedOrderQty)
    );
    const seq = String(replenishmentOrders.length + 1).padStart(3, '0');
    const newOrder: ReplenishmentOrderRecord = {
      id: `REP-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      ocCode: `${item.def.linkedOcCode}-R${seq}`,
      consumableId: item.def.id,
      consumableCode: item.def.code,
      consumableName: item.def.name,
      unit: item.def.unit,
      orderedQty: chosenQty,
      avgDailyBurn30d: item.avgDailyBurn30d,
      suggestedOrderDateYmd: item.suggestedOrderDateYmd ?? todayLocalYmd,
      stockoutDateYmd: item.stockoutDateYmd,
      status: 'Emitida',
      createdAt: new Date().toISOString(),
    };
    const next = [newOrder, ...replenishmentOrders];
    setReplenishmentOrders(next);
    saveReplenishmentOrders(next);
  };

  const handleEmitAllUrgentOrders = () => {
    const existingPendingIds = new Set(
      replenishmentOrders.filter((o) => o.status === 'Emitida').map((o) => o.consumableId)
    );
    const toCreate = fallbackEval.items.filter(
      (item) =>
        (item.suggestedOrderUrgency === 'Inmediato' ||
          item.suggestedOrderUrgency === 'Próximo') &&
        item.suggestedOrderQty > 0 &&
        !existingPendingIds.has(item.def.id)
    );
    if (toCreate.length === 0) return;

    const created = toCreate.map((item, idx) => {
      const chosenQty = Math.max(
        1,
        Math.round(orderQtyOverrides[item.def.id] ?? item.suggestedOrderQty)
      );
      const seq = String(replenishmentOrders.length + idx + 1).padStart(3, '0');
      return {
        id: `REP-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        ocCode: `${item.def.linkedOcCode}-R${seq}`,
        consumableId: item.def.id,
        consumableCode: item.def.code,
        consumableName: item.def.name,
        unit: item.def.unit,
        orderedQty: chosenQty,
        avgDailyBurn30d: item.avgDailyBurn30d,
        suggestedOrderDateYmd: item.suggestedOrderDateYmd ?? todayLocalYmd,
        stockoutDateYmd: item.stockoutDateYmd,
        status: 'Emitida' as const,
        createdAt: new Date().toISOString(),
      };
    });
    const next = [...created, ...replenishmentOrders];
    setReplenishmentOrders(next);
    saveReplenishmentOrders(next);
  };

  const handleMarkReplenishmentReceived = (orderId: string) => {
    const target = replenishmentOrders.find((o) => o.id === orderId);
    if (!target || target.status === 'Recibida') return;
    if (onReceiveRestock) {
      onReceiveRestock(target.consumableId, target.orderedQty);
    }
    const next = replenishmentOrders.map((o) =>
      o.id === orderId
        ? { ...o, status: 'Recibida' as const, receivedAt: new Date().toISOString() }
        : o
    );
    setReplenishmentOrders(next);
    saveReplenishmentOrders(next);
  };

  const handleDeleteReplenishmentOrder = (orderId: string) => {
    const next = replenishmentOrders.filter((o) => o.id !== orderId);
    setReplenishmentOrders(next);
    saveReplenishmentOrders(next);
  };

  const handleSubmitConsumption = (e: React.FormEvent) => {
    e.preventDefault();
    if (isWarehouseReadOnly) return;
    const qty = Number(logQuantity);
    if (!Number.isFinite(qty) || qty <= 0 || !onLogConsumption) return;
    const def = CRITICAL_CONSUMABLES.find((c) => c.id === logConsumableId);
    onLogConsumption({
      dateYmd: logDateYmd,
      tank: logTank,
      otCode: logOtCode,
      consumableId: logConsumableId,
      quantity: qty,
      operator: logOperator.trim() || 'Supervisor de Campo',
      note:
        logNote.trim() ||
        `Consumo diario registrado en bitácora (${qty} ${def?.unit ?? 'unid'})`,
    });
    setLogNote('');
  };

  const handleOpenQuickConsumption = (item: EvaluatedConsumableStatus) => {
    setLogConsumableId(item.def.id);
    setLogQuantity(String(Math.max(1, Math.round(item.def.dailyBurnHint * 0.5))));
    setActiveSubView('inventario');
  };

  return (
    <div className="min-w-0 space-y-4">
      {/* Critical Red Alert Banner when consumables drop below reorder point */}
      {criticalCount > 0 && (
        <section
          aria-label="Alertas rojas de punto de pedido de consumibles"
          className="min-w-0 overflow-hidden rounded-lg border-2 border-rose-600 bg-rose-50"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 bg-rose-700 px-4 py-2.5 text-white">
            <div className="flex items-center gap-2">
              <BellRing className="h-4 w-4 shrink-0 text-rose-100" />
              <span className="rounded bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-rose-700 tabular-nums">
                ALERTA ROJA · {criticalCount}
              </span>
              <h3 className="text-xs font-bold uppercase tracking-wide sm:text-sm">
                Consumibles críticos por debajo del punto de pedido (Consumo Bitácora)
              </h3>
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveSubView('inventario');
                setOnlyAlerts((v) => !v);
              }}
              className="rounded border border-rose-300 bg-rose-800 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-900"
            >
              {onlyAlerts ? 'Ver Todos los Consumibles' : 'Filtrar Alertas Rojas'}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2.5 p-3.5 md:grid-cols-2 lg:grid-cols-3">
            {fallbackEval.belowReorderItems.map((item) => (
              <div
                key={item.def.id}
                className="flex flex-col justify-between gap-2 rounded-md border border-rose-300 bg-white p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="inline-flex items-center rounded bg-rose-600 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                        BAJO PUNTO PEDIDO
                      </span>
                      <span className="font-mono text-[10.5px] font-bold text-slate-600">
                        {item.def.category}
                      </span>
                    </div>
                    <div className="mt-1 text-xs font-bold text-slate-900">{item.def.name}</div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1.5 rounded bg-rose-50/70 px-2 py-1.5 text-center font-mono text-[11px] tabular-nums">
                  <div>
                    <div className="text-[9.5px] font-semibold text-slate-500">Stock Actual</div>
                    <div className="font-bold text-rose-700">
                      {item.currentStock} {item.def.unit}
                    </div>
                  </div>
                  <div>
                    <div className="text-[9.5px] font-semibold text-slate-500">Punto Pedido</div>
                    <div className="font-bold text-slate-800">
                      {item.reorderPoint} {item.def.unit}
                    </div>
                  </div>
                  <div>
                    <div className="text-[9.5px] font-semibold text-slate-500">Cons./Día</div>
                    <div className="font-bold text-slate-800">
                      {item.avgDailyBurn} {item.def.unit}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-mono font-semibold text-sky-800">
                    {item.def.linkedOcCode}
                    {item.daysOfCover !== null ? ` · Cobertura ${item.daysOfCover}d` : ''}
                  </span>
                  {onReceiveRestock && (
                    <button
                      type="button"
                      onClick={() =>
                        onReceiveRestock(item.def.id, item.def.recommendedOrderQty)
                      }
                      className="inline-flex shrink-0 items-center gap-1 rounded bg-rose-700 px-2.5 py-1 text-[11px] font-bold text-white transition-colors hover:bg-rose-800"
                    >
                      <PackagePlus className="h-3 w-3" />
                      Reponer +{item.def.recommendedOrderQty} {item.def.unit}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Over-Max Stock Amber Alert Banner when stock exceeds maximum allowed */}
      {overMaxCount > 0 && (
        <section
          aria-label="Alertas de sobrestock en inventario de consumibles"
          className="min-w-0 overflow-hidden rounded-lg border-2 border-amber-500 bg-amber-50"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-600 px-4 py-2 text-white">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-100" />
              <span className="rounded bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-amber-800 tabular-nums">
                SOBRESTOCK · {overMaxCount}
              </span>
              <h3 className="text-xs font-bold uppercase tracking-wide sm:text-sm">
                Consumibles superan el Stock Máximo de Almacén
              </h3>
            </div>
            <span className="font-mono text-[11px] text-amber-50">
              {fallbackEval.aboveMaxItems
                .map((i) => `${i.def.code}: ${i.currentStock}/${i.maxStock} ${i.def.unit} (+${i.excessAboveMaxQty})`)
                .join(' · ')}
            </span>
          </div>
        </section>
      )}

      {/* Header & Sub-View Navigation */}
      <section className="sgm-card sgm-card-body">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <PackageCheck className="h-4 w-4 shrink-0 text-sky-700" />
              <h3 className="text-sm font-bold text-slate-900">
                Órdenes de Compra (OC), Inventario de Consumibles Críticos y Recepción QR
              </h3>
              {criticalCount > 0 ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2.5 py-0.5 font-mono text-[11px] font-bold text-white tabular-nums">
                  <AlertTriangle className="h-3 w-3" />
                  {criticalCount} {criticalCount === 1 ? 'Alerta Roja' : 'Alertas Rojas'}
                </span>
              ) : overMaxCount > 0 ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-0.5 font-mono text-[11px] font-bold text-white tabular-nums">
                  <AlertTriangle className="h-3 w-3" />
                  {overMaxCount} Sobrestock
                </span>
              ) : uninitializedCount === fallbackEval.items.length ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 font-mono text-[11px] font-bold text-slate-800">
                  <ClipboardEdit className="h-3 w-3" />
                  Inventario en Cero · Registros por Ingresar
                </span>
              ) : uninitializedCount > 0 ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 font-mono text-[11px] font-bold text-amber-900">
                  <ClipboardEdit className="h-3 w-3" />
                  Inventario Parcial · {initializedCount}/{fallbackEval.items.length} Ingresados
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 font-mono text-[11px] font-bold text-emerald-900">
                  <Check className="h-3 w-3" />
                  Inventario en Rango Óptimo
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
              Control en tiempo real contra consumibles críticos e inventario general (desde cero, solo comprar faltantes) ·{' '}
              <span className="font-semibold text-emerald-700">
                {procuredCount} / {procurementItems.length} requisiciones OC validadas
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap rounded-md border border-slate-300 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => setActiveSubView('procura_normativa')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded px-3 py-1.5 text-xs font-bold transition-colors ${
                  activeSubView === 'procura_normativa'
                    ? 'bg-emerald-700 text-white'
                    : 'text-emerald-800 hover:bg-emerald-50'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Procura Normativa</span>
                <span
                  className={`inline-flex h-4 min-w-4 items-center justify-center rounded px-1 font-mono text-[10px] font-bold tabular-nums ${
                    activeSubView === 'procura_normativa'
                      ? 'bg-white/20 text-white'
                      : 'bg-emerald-100 text-emerald-900'
                  }`}
                >
                  {normativeAudit.compliancePct}%
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveSubView('inventario')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded px-3 py-1.5 text-xs font-bold transition-colors ${
                  activeSubView === 'inventario'
                    ? 'bg-sky-700 text-white'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                <span>Almacén e Inventario</span>
                {resolvedGeneralInventory.length > 0 && (
                  <span
                    className={`inline-flex h-4 min-w-4 items-center justify-center rounded px-1 font-mono text-[10px] font-bold tabular-nums ${
                      activeSubView === 'inventario'
                        ? 'bg-white/20 text-white'
                        : 'bg-sky-100 text-sky-900'
                    }`}
                  >
                    {resolvedGeneralInventory.length}
                  </span>
                )}
                {criticalCount > 0 && (
                  <span className="inline-flex h-4 min-w-4 items-center justify-center rounded bg-rose-600 px-1 font-mono text-[10px] font-bold text-white tabular-nums">
                    {criticalCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveSubView('qr_recepcion')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded px-3 py-1.5 text-xs font-bold transition-colors ${
                  activeSubView === 'qr_recepcion'
                    ? 'bg-sky-700 text-white'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                <QrCode className="h-3.5 w-3.5" />
                <span>Escáner QR Recepción</span>
                {receiptLogs.length > 0 && (
                  <span className="inline-flex h-4 min-w-4 items-center justify-center rounded bg-emerald-600 px-1 font-mono text-[10px] font-bold text-white tabular-nums">
                    {receiptLogs.length}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveSubView('sugerencias')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded px-3 py-1.5 text-xs font-bold transition-colors ${
                  activeSubView === 'sugerencias'
                    ? 'bg-sky-700 text-white'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                <CalendarClock className="h-3.5 w-3.5" />
                <span>Pedidos Sugeridos (30d)</span>
                {urgentSuggestionsCount > 0 && (
                  <span className="inline-flex h-4 min-w-4 items-center justify-center rounded bg-amber-600 px-1 font-mono text-[10px] font-bold text-white tabular-nums">
                    {urgentSuggestionsCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveSubView('ordenes')}
                className={`whitespace-nowrap rounded px-3 py-1.5 text-xs font-bold transition-colors ${
                  activeSubView === 'ordenes'
                    ? 'bg-sky-700 text-white'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                Catálogo OC ({procurementItems.length})
              </button>
            </div>

            <div className="relative w-full sm:w-52">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar norma, electrodo, OC..."
                className="sgm-input pl-8"
              />
            </div>

            {(onLockModule || isAuthorizedOnline) && (
              <button
                type="button"
                onClick={() => {
                  if (isAuthorizedOnline) {
                    void signOutGoogle();
                  }
                  onLockModule?.();
                }}
                title={
                  isAuthorizedOnline
                    ? `Cerrar sesión (${member?.emailLower ?? ''}) y bloquear Procura`
                    : 'Bloquear Procura y requerir clave nuevamente'
                }
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-800"
              >
                {isAuthorizedOnline ? <LogOut className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                <span>{isAuthorizedOnline ? 'Salir' : 'Bloquear'}</span>
              </button>
            )}
          </div>
        </div>
        {isAuthorizedOnline && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 text-[11px] text-emerald-900">
            <span>
              Sincronización en línea activa · Usuario:{' '}
              <strong>{member?.fullName || member?.emailLower || ''}</strong>
            </span>
            {isWarehouseReadOnly && (
              <span className="font-bold text-amber-800">
                Modo Solo Lectura (consulta y descargas habilitadas)
              </span>
            )}
          </div>
        )}
      </section>

      {activeSubView === 'procura_normativa' ? (
        <div className="space-y-4">
          {normativeToast && (
            <div
              className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-xs font-semibold ${
                normativeToast.tone === 'success'
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                  : 'border-sky-300 bg-sky-50 text-sky-900'
              }`}
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{normativeToast.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setNormativeToast(null)}
                className="rounded p-1 hover:bg-white/70"
                aria-label="Cerrar notificación"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Top Executive Banner + Action Buttons */}
          <section className="sgm-card sgm-card-body space-y-4">
            <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-700" />
                  <h4 className="text-sm font-bold text-slate-900 sm:text-base">
                    Sistema Integral de Procura Normativa — ISO 9001:2026 Cl. 8.4 · API 653 / 650 · ASME V/IX · SIAHO
                  </h4>
                </div>
                <p className="text-xs text-slate-600">
                  Control completo del ciclo de procura (SOLPED → Cotización → OC → QA/MTR 3.1 → Preservación Cl. 8.5.4 → Liberación FME) integrado con Bitácora, Calculadora API 653, Campo OT y Archivador.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateRequisitionModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-emerald-800"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Nueva Requisición</span>
                </button>
                <button
                  type="button"
                  onClick={handleSyncAllSystemGaps}
                  className="inline-flex items-center gap-1.5 rounded-md bg-sky-700 px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-sky-800"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Sincronizar Brechas ({normativeAudit.detectedAlerts.length})</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportProcurementPdf}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 hover:border-sky-600 hover:text-sky-700"
                >
                  <FileText className="h-3.5 w-3.5 text-rose-700" />
                  <span>PDF Matriz</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportProcurementExcel}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 hover:border-emerald-600 hover:text-emerald-700"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
                  <span>Excel (.XLS)</span>
                </button>
                <button
                  type="button"
                  disabled={isArchivingMatrix}
                  onClick={() => void handleSaveProcurementToArchiver()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-sky-300 bg-sky-50 px-2.5 py-1.5 text-xs font-bold text-sky-900 hover:bg-sky-100 disabled:opacity-60"
                >
                  <FolderArchive className="h-3.5 w-3.5 text-sky-700" />
                  <span>{isArchivingMatrix ? 'Archivando...' : 'Guardar en Archivador'}</span>
                </button>

                {normativeItems.length === 0 ? (
                  <button
                    type="button"
                    onClick={handleLoadBaseNormativeTemplate}
                    className="inline-flex items-center gap-1.5 rounded-md border border-emerald-400 bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-900 hover:bg-emerald-100"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-emerald-700" />
                    <span>Cargar Guía API 653 (18)</span>
                  </button>
                ) : confirmResetZero ? (
                  <div className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-rose-50 px-2 py-1">
                    <span className="text-[11px] font-bold text-rose-900">¿Limpiar todo?</span>
                    <button
                      type="button"
                      onClick={handleResetNormativeToEmpty}
                      className="rounded bg-rose-700 px-2 py-0.5 text-[11px] font-bold text-white hover:bg-rose-800"
                    >
                      Sí, Cero
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmResetZero(false)}
                      className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      No
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmResetZero(true)}
                    title="Limpiar matriz actual y comenzar con registros nuevos desde cero"
                    className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Comenzar en Cero</span>
                  </button>
                )}
              </div>
            </div>

            {/* KPI Summary Strip */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
                <div className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500">
                  Requisiciones Activas
                </div>
                <div className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                  {normativeAudit.totalItems}
                </div>
                <div className="text-[11px] text-slate-600">
                  {normativeAudit.qaApprovedCount} con pase QA/MTR
                </div>
              </div>
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2.5">
                <div className="text-[10.5px] font-bold uppercase tracking-wide text-emerald-800">
                  Liberadas a Obra (FME)
                </div>
                <div className="mt-1 font-mono text-lg font-bold text-emerald-800 tabular-nums">
                  {normativeAudit.releasedCount} / {normativeAudit.totalItems} ({normativeAudit.releasedPct}%)
                </div>
                <div className="text-[11px] text-emerald-700">Material en frente seguro</div>
              </div>
              <div className="rounded-lg border border-sky-200 bg-sky-50/70 px-3 py-2.5">
                <div className="text-[10.5px] font-bold uppercase tracking-wide text-sky-800">
                  Cumplimiento Normativo QA
                </div>
                <div className="mt-1 font-mono text-lg font-bold text-sky-800 tabular-nums">
                  {normativeAudit.compliancePct}%
                </div>
                <div className="text-[11px] text-sky-700 tabular-nums">
                  {normativeAudit.checklistDone} / {normativeAudit.checklistTotal} requisitos verificados
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5">
                <div className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500">
                  Comprometido OC vs Est.
                </div>
                <div className="mt-1 font-mono text-base font-bold text-slate-900 tabular-nums">
                  ${normativeAudit.committedBudgetUsd.toLocaleString('en-US')}
                </div>
                <div className="text-[11px] text-slate-600 tabular-nums">
                  de ${normativeAudit.totalBudgetUsd.toLocaleString('en-US')} USD
                </div>
              </div>
              <div
                className={`rounded-lg border px-3 py-2.5 ${
                  normativeAudit.detectedAlerts.length > 0 || normativeAudit.criticalPendingCount > 0
                    ? 'border-amber-300 bg-amber-50'
                    : 'border-emerald-200 bg-emerald-50/40'
                }`}
              >
                <div className="text-[10.5px] font-bold uppercase tracking-wide text-slate-700">
                  Brechas / Críticos Pend.
                </div>
                <div className="mt-1 font-mono text-lg font-bold text-amber-800 tabular-nums">
                  {normativeAudit.detectedAlerts.length} · {normativeAudit.criticalPendingCount} crít.
                </div>
                <div className="text-[11px] text-slate-600">Lectura viva del sistema</div>
              </div>
            </div>

            {/* 6-Stage ISO 9001:2026 Cl. 8.4 Pipeline */}
            <div>
              <div className="mb-2 flex items-center justify-between text-[11px] font-bold uppercase tracking-wide text-slate-600">
                <span>Ciclo de Vida Normativo de Procura (Clic para filtrar etapa)</span>
                {normativeStageFilter !== 'Todas' && (
                  <button
                    type="button"
                    onClick={() => setNormativeStageFilter('Todas')}
                    className="text-sky-700 hover:underline"
                  >
                    Ver todas las etapas
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-6">
                {PROCUREMENT_STAGES.map((st) => {
                  const count = stageCountsMap.get(st.id) ?? 0;
                  const isActive = normativeStageFilter === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() =>
                        setNormativeStageFilter((curr) => (curr === st.id ? 'Todas' : st.id))
                      }
                      className={`rounded-lg border p-2.5 text-left transition-colors ${
                        isActive
                          ? 'border-sky-700 bg-sky-700 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-sky-500 hover:bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`font-mono text-[10px] font-bold ${
                            isActive ? 'text-sky-100' : 'text-sky-700'
                          }`}
                        >
                          {st.isoClause}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                            isActive ? 'bg-white/20 text-white' : 'bg-white text-slate-900'
                          }`}
                        >
                          {count}
                        </span>
                      </div>
                      <div className="mt-1 text-xs font-bold leading-tight">{st.label}</div>
                      <div
                        className={`mt-1 line-clamp-2 text-[10.5px] leading-snug ${
                          isActive ? 'text-sky-100' : 'text-slate-500'
                        }`}
                      >
                        {st.description}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Dynamic System-Wide Detected Alerts */}
          {normativeAudit.detectedAlerts.length > 0 && (
            <section className="overflow-hidden rounded-lg border border-amber-300 bg-amber-50/70">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-100/80 px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-amber-800" />
                  <h4 className="text-xs font-bold uppercase tracking-wide text-amber-950">
                    Requerimientos de Procura Detectados Automáticamente en el Sistema ({normativeAudit.detectedAlerts.length})
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={handleSyncAllSystemGaps}
                  className="inline-flex items-center gap-1 rounded bg-amber-800 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-amber-900"
                >
                  <Plus className="h-3 w-3" />
                  Generar Todas en SOLPED
                </button>
              </div>
              <div className="grid grid-cols-1 gap-2.5 p-3.5 lg:grid-cols-2">
                {normativeAudit.detectedAlerts.map((al) => (
                  <div
                    key={al.id}
                    className="flex flex-col justify-between gap-2 rounded-md border border-amber-200 bg-white p-3"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-white ${
                            al.severity === 'critica' ? 'bg-rose-600' : 'bg-amber-600'
                          }`}
                        >
                          {al.severity === 'critica' ? 'Crítica' : 'Alta'}
                        </span>
                        <span className="font-mono text-[10.5px] font-bold text-sky-800">
                          {al.sourceModule}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className="text-[10.5px] font-semibold text-slate-600">
                          {al.normaRef}
                        </span>
                      </div>
                      <div className="mt-1 text-xs font-bold text-slate-900">{al.title}</div>
                      <p className="mt-0.5 text-[11px] text-slate-600">{al.detail}</p>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px]">
                      <span className="font-mono text-slate-600">
                        {al.suggestedTank} · {al.suggestedQuantity} {al.suggestedUnit} · Est. $
                        {al.suggestedCostUsd.toLocaleString('en-US')}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCreateRequisitionFromAlert(al)}
                        className="inline-flex shrink-0 items-center gap-1 rounded bg-sky-700 px-2.5 py-1 font-bold text-white hover:bg-sky-800"
                      >
                        <Plus className="h-3 w-3" />
                        Crear SOLPED
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Collapsible 6 Normative Discipline Packages Guide */}
          <section className="sgm-card overflow-hidden">
            <div className="sgm-section-header">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-sky-700" />
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wide text-slate-900">
                    Marco Normativo Integral por Paquete Técnico (A–F)
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Especificaciones obligatorias de certificación MTR 3.1, calibración ISO 17025, preservación Cl. 8.5.4 y Hold Points QA/QC para todo el sistema.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowNormativeFramework((v) => !v)}
                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:border-sky-600"
              >
                {showNormativeFramework ? (
                  <>
                    <ChevronUp className="h-3.5 w-3.5" />
                    Ocultar Marco
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-3.5 w-3.5" />
                    Ver Paquetes Normativos (6)
                  </>
                )}
              </button>
            </div>

            {showNormativeFramework && (
              <div className="grid grid-cols-1 gap-3 p-4 md:grid-cols-2 xl:grid-cols-3">
                {PROCUREMENT_PACKAGES.map((pkg) => {
                  const isSelected = normativePkgFilter === pkg.id;
                  const pkgCount = normativeItems.filter((i) => i.packageId === pkg.id).length;
                  return (
                    <div
                      key={pkg.id}
                      onClick={() =>
                        setNormativePkgFilter((curr) => (curr === pkg.id ? 'Todos' : pkg.id))
                      }
                      className={`cursor-pointer rounded-lg border p-3.5 transition-colors ${
                        isSelected
                          ? 'border-sky-600 bg-sky-50/70'
                          : 'border-slate-200 bg-white hover:border-sky-400'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h5 className="text-xs font-bold text-slate-900">{pkg.title}</h5>
                        <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-700 tabular-nums">
                          {pkgCount} ítem(s)
                        </span>
                      </div>
                      <div className="mt-1.5 rounded bg-slate-100 px-2 py-1 font-mono text-[10.5px] font-semibold text-sky-900">
                        {pkg.norms}
                      </div>
                      <div className="mt-2 space-y-1 text-[11px] text-slate-700">
                        <div>
                          <span className="font-bold text-slate-900">Docs. Obligatorios: </span>
                          {pkg.mandatoryDocs}
                        </div>
                        <div>
                          <span className="font-bold text-slate-900">Preservación: </span>
                          {pkg.preservationRule}
                        </div>
                        <div className="text-emerald-800">
                          <span className="font-bold">Hold Point QA/QC: </span>
                          {pkg.holdPointNote}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Main Requisitions Table & Interactive QA/QC Workbench */}
          <section className="sgm-card overflow-hidden">
            <div className="sgm-section-header flex-wrap gap-2">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-900">
                  Matriz Ejecutiva de Requisiciones y Trazabilidad ({filteredNormativeItems.length} de {normativeItems.length})
                </h4>
                <p className="text-[11px] text-slate-500">
                  Expanda cualquier requisición para verificar sus requisitos normativos, registrar OC, proveedor, costo y liberar a frente de obra.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={normativePkgFilter}
                  onChange={(e) =>
                    setNormativePkgFilter(
                      e.target.value as 'Todos' | ProcurementDisciplinePackageId
                    )
                  }
                  aria-label="Filtrar por paquete normativo"
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800"
                >
                  <option value="Todos">Todos los Paquetes (A–F)</option>
                  {PROCUREMENT_PACKAGES.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.shortTitle}
                    </option>
                  ))}
                </select>
                <select
                  value={normativeTankFilter}
                  onChange={(e) =>
                    setNormativeTankFilter(e.target.value as 'ALL' | TankId | 'Todos')
                  }
                  aria-label="Filtrar por tanque"
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800"
                >
                  <option value="ALL">Todos los Tanques</option>
                  {INSTITUTIONAL_META.tanques.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                  <option value="Todos">
                    Transversales ({INSTITUTIONAL_META.tanques.length} Tanques)
                  </option>
                </select>
                <select
                  value={normativePriorityFilter}
                  onChange={(e) =>
                    setNormativePriorityFilter(e.target.value as 'Todas' | ProcurementPriority)
                  }
                  aria-label="Filtrar por prioridad"
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800"
                >
                  <option value="Todas">Todas las Prioridades</option>
                  <option value="Crítica">Prioridad Crítica</option>
                  <option value="Alta">Prioridad Alta</option>
                  <option value="Normal">Prioridad Normal</option>
                </select>
              </div>
            </div>

            {filteredNormativeItems.length === 0 ? (
              <div className="space-y-3 px-6 py-10 text-center">
                <p className="text-xs font-semibold text-slate-600">
                  {normativeItems.length === 0
                    ? 'Matriz limpia en cero (0 registros). Comience registrando una nueva requisición normativa con todas sus variables o sincronice brechas reales del sistema.'
                    : 'No hay requisiciones que coincidan con los filtros seleccionados.'}
                </p>
                {normativeItems.length === 0 && (
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowCreateRequisitionModal(true)}
                      className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Crear Primer Registro Nuevo</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleLoadBaseNormativeTemplate}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:border-sky-600"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-sky-700" />
                      <span>Cargar Guía Base API 653 (18)</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {filteredNormativeItems.map((item) => {
                  const isExpanded = expandedNormativeId === item.id;
                  const checksDone = item.checklist.filter((c) => c.done).length;
                  const checksTotal = item.checklist.length;
                  const checkPct =
                    checksTotal > 0 ? Math.round((checksDone / checksTotal) * 100) : 100;
                  const stageIdx = PROCUREMENT_STAGES.findIndex((s) => s.id === item.stage);
                  const stageMeta = PROCUREMENT_STAGES[stageIdx] ?? PROCUREMENT_STAGES[0];
                  const sysCtx = resolveNormativeItemSystemContext({
                    item,
                    workOrders,
                    fieldStateMap,
                    consumablesEval: fallbackEval,
                    tankApi653Evaluations: resolvedTankEvaluations,
                  });

                  return (
                    <div
                      key={item.id}
                      className={`transition-colors ${
                        item.stage === 'liberada_obra' ? 'bg-emerald-50/25' : 'bg-white'
                      }`}
                    >
                      <div className="flex flex-col gap-3 px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-xs font-bold text-sky-800">
                              {item.code}
                            </span>
                            <span
                              className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                                item.priority === 'Crítica'
                                  ? 'bg-rose-600 text-white'
                                  : item.priority === 'Alta'
                                    ? 'bg-amber-100 text-amber-900'
                                    : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {item.priority}
                            </span>
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-800">
                              {item.tankTag} · {item.phaseId}
                            </span>
                            <span className="font-mono text-[10.5px] font-semibold text-emerald-800">
                              {item.normaRefs}
                            </span>
                            {sysCtx.api653WorstStatus !== 'PENDIENTE' && (
                              <span
                                className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                                  sysCtx.api653WorstStatus === 'CUMPLE'
                                    ? 'bg-emerald-100 text-emerald-900'
                                    : sysCtx.api653WorstStatus === 'ADVERTENCIA'
                                      ? 'bg-amber-100 text-amber-900'
                                      : 'bg-rose-100 text-rose-900'
                                }`}
                              >
                                API 653: {sysCtx.api653WorstStatus}
                              </span>
                            )}
                          </div>

                          <div className="text-xs font-bold text-slate-900 sm:text-sm">
                            {item.title}
                          </div>
                          {item.description && (
                            <p className="text-[11px] leading-snug text-slate-600">
                              {item.description}
                            </p>
                          )}

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 tabular-nums">
                            <span>
                              <strong>OT:</strong> {item.linkedOts} ({sysCtx.activeOtsCount} act. /{' '}
                              {sysCtx.completedOtsCount} comp. · {sysCtx.phaseHhPct}% HH)
                            </span>
                            <span>
                              <strong>Req.:</strong> {item.quantity} {item.unit}
                            </span>
                            <span
                              className={`rounded px-1.5 py-0.5 font-mono text-[10.5px] font-bold ${
                                sysCtx.hasStockDeficit
                                  ? 'bg-rose-50 text-rose-800'
                                  : 'bg-emerald-50 text-emerald-800'
                              }`}
                            >
                              {sysCtx.stockSourceLabel}: {sysCtx.availableStock} · Faltante:{' '}
                              {sysCtx.netRequiredQty}
                            </span>
                            <span>
                              <strong>Proveedor:</strong> {item.supplierName}
                            </span>
                            {item.ocNumber && (
                              <span className="font-mono font-semibold text-sky-800">
                                OC: {item.ocNumber}
                              </span>
                            )}
                            <span className="font-mono font-bold text-slate-900">
                              Est. ${item.estimatedCostUsd.toLocaleString('en-US')} USD
                            </span>
                          </div>
                        </div>

                        {/* Right: QA Progress + Stage Selector + Expand Button */}
                        <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                          <div className="min-w-[115px] rounded border border-slate-200 bg-slate-50 px-2.5 py-1">
                            <div className="flex items-center justify-between text-[10px] font-bold text-slate-600 tabular-nums">
                              <span>QA/QC</span>
                              <span
                                className={
                                  checkPct === 100 ? 'text-emerald-700' : 'text-amber-700'
                                }
                              >
                                {checksDone}/{checksTotal} ({checkPct}%)
                              </span>
                            </div>
                            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                              <div
                                className={`h-full ${
                                  checkPct === 100 ? 'bg-emerald-600' : 'bg-sky-600'
                                }`}
                                style={{ width: `${checkPct}%` }}
                              />
                            </div>
                          </div>

                          <select
                            value={item.stage}
                            onChange={(e) =>
                              handleChangeNormativeStage(
                                item.id,
                                e.target.value as ProcurementLifecycleStage
                              )
                            }
                            aria-label={`Etapa de procura para ${item.code}`}
                            className={`rounded-md border px-2 py-1.5 text-[11px] font-bold ${
                              item.stage === 'liberada_obra'
                                ? 'border-emerald-400 bg-emerald-50 text-emerald-900'
                                : 'border-slate-300 bg-white text-slate-800'
                            }`}
                          >
                            {PROCUREMENT_STAGES.map((st) => (
                              <option key={st.id} value={st.id}>
                                {st.label}
                              </option>
                            ))}
                          </select>

                          {stageIdx < PROCUREMENT_STAGES.length - 1 && (
                            <button
                              type="button"
                              onClick={() => handleAdvanceNormativeStage(item.id)}
                              title={`Avanzar a ${PROCUREMENT_STAGES[stageIdx + 1]?.label}`}
                              className="inline-flex items-center gap-1 rounded-md bg-sky-700 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-sky-800"
                            >
                              <span>Avanzar</span>
                              <ChevronRight className="h-3.5 w-3.5" />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() =>
                              setExpandedNormativeId((curr) =>
                                curr === item.id ? null : item.id
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:border-sky-600 hover:text-sky-700"
                          >
                            {isExpanded ? (
                              <>
                                <ChevronUp className="h-3.5 w-3.5" />
                                <span>Cerrar Edición</span>
                              </>
                            ) : (
                              <>
                                <ChevronDown className="h-3.5 w-3.5" />
                                <span>Editar Variables &amp; QA</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="border-t border-slate-200 bg-slate-50/90 px-4 py-4">
                          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
                            {/* Left 5 cols: Mandatory Normative QA/QC Checklist + Live Stock Sync */}
                            <div className="space-y-3 xl:col-span-5">
                              {/* Live Inventory Link & Stock Action Card */}
                              <div className="rounded-lg border border-sky-200 bg-white p-3 text-xs space-y-2">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-bold text-slate-900">
                                    Enlace con Existencias Reales del Sistema
                                  </span>
                                  {sysCtx.linkedConsumable && onReceiveRestock && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleSyncItemToRealStock(
                                          item,
                                          sysCtx.netRequiredQty > 0
                                            ? sysCtx.netRequiredQty
                                            : sysCtx.linkedConsumable!.def.recommendedOrderQty
                                        )
                                      }
                                      className="inline-flex items-center gap-1 rounded bg-emerald-700 px-2 py-1 text-[11px] font-bold text-white hover:bg-emerald-800"
                                    >
                                      <PackagePlus className="h-3 w-3" />
                                      Ingresar +
                                      {sysCtx.netRequiredQty > 0
                                        ? sysCtx.netRequiredQty
                                        : sysCtx.linkedConsumable.def.recommendedOrderQty}{' '}
                                      a Stock
                                    </button>
                                  )}
                                </div>
                                <div className="grid grid-cols-3 gap-2 rounded bg-slate-50 p-2 text-center font-mono text-[11px] tabular-nums">
                                  <div>
                                    <div className="text-[10px] text-slate-500">Requerido</div>
                                    <div className="font-bold text-slate-900">
                                      {item.quantity} {item.unit}
                                    </div>
                                  </div>
                                  <div>
                                    <div className="text-[10px] text-slate-500">Existencia</div>
                                    <div className="font-bold text-sky-800">
                                      {sysCtx.availableStock} {item.unit}
                                    </div>
                                  </div>
                                  <div>
                                    <div className="text-[10px] text-slate-500">Faltante Neto</div>
                                    <div
                                      className={`font-bold ${
                                        sysCtx.netRequiredQty > 0
                                          ? 'text-rose-700'
                                          : 'text-emerald-700'
                                      }`}
                                    >
                                      {sysCtx.netRequiredQty} {item.unit}
                                    </div>
                                  </div>
                                </div>
                                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                  <label className="block">
                                    <span className="text-[10.5px] font-semibold text-slate-700">
                                      Vincular a Consumible Crítico
                                    </span>
                                    <select
                                      value={item.linkedConsumableId ?? ''}
                                      onChange={(e) =>
                                        handlePatchNormativeField(item.id, {
                                          linkedConsumableId: e.target.value || undefined,
                                        })
                                      }
                                      className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-900"
                                    >
                                      <option value="">-- Control Manual en Obra --</option>
                                      {CRITICAL_CONSUMABLES.map((c) => (
                                        <option key={c.id} value={c.id}>
                                          {c.code} · {c.name.slice(0, 30)}
                                        </option>
                                      ))}
                                    </select>
                                  </label>
                                  {!item.linkedConsumableId && (
                                    <label className="block">
                                      <span className="text-[10.5px] font-semibold text-slate-700">
                                        Existencia Disponible Actual
                                      </span>
                                      <input
                                        type="number"
                                        min={0}
                                        value={item.manualStockAvailable ?? 0}
                                        onChange={(e) =>
                                          handlePatchNormativeField(item.id, {
                                            manualStockAvailable: Math.max(
                                              0,
                                              Number(e.target.value) || 0
                                            ),
                                          })
                                        }
                                        className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] font-bold text-slate-900"
                                      />
                                    </label>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center justify-between">
                                <h5 className="text-xs font-bold uppercase tracking-wide text-slate-900">
                                  Verificación Normativa ({stageMeta.isoClause})
                                </h5>
                                <span className="font-mono text-[11px] font-semibold text-sky-800">
                                  {checksDone} / {checksTotal} cumplidos
                                </span>
                              </div>

                              <div className="space-y-1.5">
                                {item.checklist.map((chk) => (
                                  <div
                                    key={chk.id}
                                    className={`flex items-start justify-between gap-2 rounded-md border p-2 text-xs transition-colors ${
                                      chk.done
                                        ? 'border-emerald-300 bg-emerald-50/70 text-emerald-950'
                                        : 'border-slate-200 bg-white text-slate-800 hover:border-sky-400'
                                    }`}
                                  >
                                    <label className="flex flex-1 cursor-pointer items-start gap-2">
                                      <input
                                        type="checkbox"
                                        checked={chk.done}
                                        onChange={() =>
                                          handleToggleNormativeCheck(item.id, chk.id)
                                        }
                                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-700"
                                      />
                                      <span className={chk.done ? 'line-through opacity-80' : ''}>
                                        {chk.label}
                                      </span>
                                    </label>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleDeleteNormativeCheck(item.id, chk.id)
                                      }
                                      title="Quitar requisito"
                                      className="shrink-0 rounded p-0.5 text-slate-400 hover:text-rose-700"
                                    >
                                      <X className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                ))}
                              </div>

                              <div className="flex gap-1.5">
                                <input
                                  type="text"
                                  value={newCheckDraftByItem[item.id] ?? ''}
                                  onChange={(e) =>
                                    setNewCheckDraftByItem((prev) => ({
                                      ...prev,
                                      [item.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="Agregar nuevo requisito QA/QC o norma..."
                                  className="flex-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleAddNormativeCheck(item.id)}
                                  className="inline-flex items-center gap-1 rounded bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-slate-900"
                                >
                                  <Plus className="h-3 w-3" />
                                  Check
                                </button>
                              </div>
                            </div>

                            {/* Right 7 cols: Full Variable Editor */}
                            <div className="space-y-2.5 xl:col-span-7">
                              <div className="flex items-center justify-between">
                                <h5 className="text-xs font-bold uppercase tracking-wide text-slate-900">
                                  Edición Completa de Variables de Procura
                                </h5>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteRequisition(item.id)}
                                  className="inline-flex items-center gap-1 rounded border border-rose-300 bg-white px-2 py-0.5 text-[11px] font-bold text-rose-700 hover:bg-rose-50"
                                >
                                  <Trash2 className="h-3 w-3" />
                                  Eliminar Registro
                                </button>
                              </div>

                              <div className="grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2 lg:grid-cols-3">
                                <label className="block sm:col-span-2 lg:col-span-3">
                                  <span className="text-[11px] font-semibold text-slate-700">
                                    Título / Especificación del Requerimiento
                                  </span>
                                  <input
                                    type="text"
                                    value={item.title}
                                    onChange={(e) =>
                                      handlePatchNormativeField(item.id, {
                                        title: e.target.value,
                                      })
                                    }
                                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-900"
                                  />
                                </label>
                                <label className="block sm:col-span-2 lg:col-span-3">
                                  <span className="text-[11px] font-semibold text-slate-700">
                                    Descripción Técnica Detallada
                                  </span>
                                  <input
                                    type="text"
                                    value={item.description}
                                    onChange={(e) =>
                                      handlePatchNormativeField(item.id, {
                                        description: e.target.value,
                                      })
                                    }
                                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900"
                                  />
                                </label>
                                <label className="block">
                                  <span className="text-[11px] font-semibold text-slate-700">
                                    Paquete Normativo
                                  </span>
                                  <select
                                    value={item.packageId}
                                    onChange={(e) =>
                                      handlePatchNormativeField(item.id, {
                                        packageId: e.target
                                          .value as ProcurementDisciplinePackageId,
                                      })
                                    }
                                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
                                  >
                                    {PROCUREMENT_PACKAGES.map((p) => (
                                      <option key={p.id} value={p.id}>
                                        {p.shortTitle}
                                      </option>
                                    ))}
                                  </select>
                                </label>
                                <label className="block">
                                  <span className="text-[11px] font-semibold text-slate-700">
                                    Tanque
                                  </span>
                                  <select
                                    value={item.tankTag}
                                    onChange={(e) =>
                                      handlePatchNormativeField(item.id, {
                                        tankTag: e.target.value as TankId | 'Todos',
                                      })
                                    }
                                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
                                  >
                                    {INSTITUTIONAL_META.tanques.map((t) => (
                                      <option key={t} value={t}>
                                        {t}
                                      </option>
                                    ))}
                                    <option value="Todos">Todos</option>
                                  </select>
                                </label>
                                <label className="block">
                                  <span className="text-[11px] font-semibold text-slate-700">
                                    Fase / Prioridad
                                  </span>
                                  <div className="mt-0.5 grid grid-cols-2 gap-1">
                                    <select
                                      value={item.phaseId}
                                      onChange={(e) =>
                                        handlePatchNormativeField(item.id, {
                                          phaseId: e.target.value as PhaseId,
                                        })
                                      }
                                      className="w-full rounded border border-slate-300 bg-white px-1.5 py-1 text-[11px] text-slate-900"
                                    >
                                      {PHASE_GROUPS.map((p) => (
                                        <option key={p.id} value={p.id}>
                                          {p.roman}
                                        </option>
                                      ))}
                                      <option value="RUTINAS">RUT</option>
                                    </select>
                                    <select
                                      value={item.priority}
                                      onChange={(e) =>
                                        handlePatchNormativeField(item.id, {
                                          priority: e.target.value as ProcurementPriority,
                                        })
                                      }
                                      className="w-full rounded border border-slate-300 bg-white px-1.5 py-1 text-[11px] text-slate-900"
                                    >
                                      <option value="Crítica">Crítica</option>
                                      <option value="Alta">Alta</option>
                                      <option value="Normal">Normal</option>
                                    </select>
                                  </div>
                                </label>
                                <label className="block">
                                  <span className="text-[11px] font-semibold text-slate-700">
                                    Cantidad Requerida
                                  </span>
                                  <input
                                    type="number"
                                    min={0}
                                    value={item.quantity}
                                    onChange={(e) =>
                                      handlePatchNormativeField(item.id, {
                                        quantity: Math.max(0, Number(e.target.value) || 0),
                                      })
                                    }
                                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs font-bold text-slate-900"
                                  />
                                </label>
                                <label className="block">
                                  <span className="text-[11px] font-semibold text-slate-700">
                                    Unidad
                                  </span>
                                  <input
                                    type="text"
                                    value={item.unit}
                                    onChange={(e) =>
                                      handlePatchNormativeField(item.id, { unit: e.target.value })
                                    }
                                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900"
                                  />
                                </label>
                                <label className="block">
                                  <span className="text-[11px] font-semibold text-slate-700">
                                    Presupuesto Est. (USD)
                                  </span>
                                  <input
                                    type="number"
                                    min={0}
                                    step={50}
                                    value={item.estimatedCostUsd}
                                    onChange={(e) =>
                                      handlePatchNormativeField(item.id, {
                                        estimatedCostUsd: Math.max(0, Number(e.target.value) || 0),
                                      })
                                    }
                                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs font-bold text-slate-900"
                                  />
                                </label>
                                <label className="block">
                                  <span className="text-[11px] font-semibold text-slate-700">
                                    OT(s) Vinculadas
                                  </span>
                                  <input
                                    type="text"
                                    value={item.linkedOts}
                                    onChange={(e) =>
                                      handlePatchNormativeField(item.id, {
                                        linkedOts: e.target.value,
                                      })
                                    }
                                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs text-slate-900"
                                  />
                                </label>
                                <label className="block sm:col-span-2">
                                  <span className="text-[11px] font-semibold text-slate-700">
                                    Normas Rectoras
                                  </span>
                                  <input
                                    type="text"
                                    value={item.normaRefs}
                                    onChange={(e) =>
                                      handlePatchNormativeField(item.id, {
                                        normaRefs: e.target.value,
                                      })
                                    }
                                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900"
                                  />
                                </label>
                                <label className="block">
                                  <span className="text-[11px] font-semibold text-slate-700">
                                    Proveedor Homologado
                                  </span>
                                  <input
                                    type="text"
                                    value={item.supplierName}
                                    onChange={(e) =>
                                      handlePatchNormativeField(item.id, {
                                        supplierName: e.target.value,
                                      })
                                    }
                                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900"
                                  />
                                </label>
                                <label className="block">
                                  <span className="text-[11px] font-semibold text-slate-700">
                                    Número de OC
                                  </span>
                                  <input
                                    type="text"
                                    value={item.ocNumber}
                                    placeholder="Ej. OC-653-2026-014"
                                    onChange={(e) =>
                                      handlePatchNormativeField(item.id, {
                                        ocNumber: e.target.value,
                                      })
                                    }
                                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs font-semibold text-slate-900"
                                  />
                                </label>
                                <label className="block">
                                  <span className="text-[11px] font-semibold text-slate-700">
                                    Fecha Meta en Sitio
                                  </span>
                                  <input
                                    type="date"
                                    value={item.targetDateYmd}
                                    onChange={(e) =>
                                      handlePatchNormativeField(item.id, {
                                        targetDateYmd: e.target.value,
                                      })
                                    }
                                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs text-slate-900"
                                  />
                                </label>
                                <label className="block sm:col-span-2 lg:col-span-3">
                                  <span className="text-[11px] font-semibold text-slate-700">
                                    Punto de Entrega / Resguardo
                                  </span>
                                  <input
                                    type="text"
                                    list={`loc-opts-${item.id}`}
                                    value={item.deliveryLocation}
                                    onChange={(e) =>
                                      handlePatchNormativeField(item.id, {
                                        deliveryLocation: e.target.value,
                                      })
                                    }
                                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900"
                                  />
                                  <datalist id={`loc-opts-${item.id}`}>
                                    <option value="Almacén Obra" />
                                    <option value="Termo Horno 120-150°C" />
                                    <option value="Frente Tanque Directo" />
                                    <option value="Almacén QA/QC" />
                                    <option value="Laboratorio NDT" />
                                  </datalist>
                                </label>
                                <label className="block sm:col-span-2 lg:col-span-3">
                                  <span className="text-[11px] font-semibold text-slate-700">
                                    Requisitos QA/QC y Preservación (ISO Cl. 8.5.4)
                                  </span>
                                  <div className="mt-0.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                                    <input
                                      type="text"
                                      value={item.qaRequirements}
                                      onChange={(e) =>
                                        handlePatchNormativeField(item.id, {
                                          qaRequirements: e.target.value,
                                        })
                                      }
                                      placeholder="Requisitos QA/QC"
                                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900"
                                    />
                                    <input
                                      type="text"
                                      value={item.preservationSpec}
                                      onChange={(e) =>
                                        handlePatchNormativeField(item.id, {
                                          preservationSpec: e.target.value,
                                        })
                                      }
                                      placeholder="Regla de preservación"
                                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900"
                                    />
                                  </div>
                                </label>
                                <label className="block sm:col-span-2 lg:col-span-3">
                                  <span className="text-[11px] font-semibold text-slate-700">
                                    Observaciones Técnicas / Certificados MTR / Lotes
                                  </span>
                                  <textarea
                                    rows={2}
                                    value={item.notes}
                                    onChange={(e) =>
                                      handlePatchNormativeField(item.id, { notes: e.target.value })
                                    }
                                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                                  />
                                </label>
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Modal to Add New Normative Requisition */}
          {showCreateRequisitionModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
              <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
                <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3.5">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-5 w-5 text-emerald-700" />
                    <h4 className="text-sm font-bold text-slate-900">
                      Nueva Requisición de Procura Normativa (SOLPED)
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCreateRequisitionModal(false)}
                    className="rounded p-1 text-slate-500 hover:bg-slate-200 hover:text-slate-900"
                    aria-label="Cerrar modal"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <form
                  onSubmit={handleSubmitCreateNormativeRequisition}
                  className="space-y-3 p-5 text-xs"
                >
                  <label className="block">
                    <span className="font-bold text-slate-800">
                      Descripción Técnica del Material, Equipo o Servicio *
                    </span>
                    <input
                      type="text"
                      required
                      value={newReqTitle}
                      onChange={(e) => setNewReqTitle(e.target.value)}
                      placeholder="Ej. Planchas ASTM A516 Gr.70 esp. 1/2 pulg con MTR EN 10204 3.1"
                      className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900"
                    />
                  </label>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="block">
                      <span className="font-bold text-slate-800">Paquete Normativo</span>
                      <select
                        value={newReqPackageId}
                        onChange={(e) =>
                          setNewReqPackageId(e.target.value as ProcurementDisciplinePackageId)
                        }
                        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
                      >
                        {PROCUREMENT_PACKAGES.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.title}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block">
                      <span className="font-bold text-slate-800">Prioridad</span>
                      <select
                        value={newReqPriority}
                        onChange={(e) =>
                          setNewReqPriority(e.target.value as ProcurementPriority)
                        }
                        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
                      >
                        <option value="Crítica">Crítica (Ruta Crítica API 653 / SIAHO)</option>
                        <option value="Alta">Alta</option>
                        <option value="Normal">Normal</option>
                      </select>
                    </label>

                    <label className="block">
                      <span className="font-bold text-slate-800">Tanque Destino</span>
                      <select
                        value={newReqTank}
                        onChange={(e) => setNewReqTank(e.target.value as TankId | 'Todos')}
                        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
                      >
                        {INSTITUTIONAL_META.tanques.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                        <option value="Todos">
                          Todos ({INSTITUTIONAL_META.tanques.length} Tanques)
                        </option>
                      </select>
                    </label>

                    <label className="block">
                      <span className="font-bold text-slate-800">Fase Constructiva</span>
                      <select
                        value={newReqPhase}
                        onChange={(e) => setNewReqPhase(e.target.value as PhaseId)}
                        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
                      >
                        {PHASE_GROUPS.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.roman} — {p.shortTitle}
                          </option>
                        ))}
                        <option value="RUTINAS">Rutinas / CBM</option>
                      </select>
                    </label>

                    <label className="block">
                      <span className="font-bold text-slate-800">Cantidad Requerida</span>
                      <input
                        type="number"
                        min={1}
                        value={newReqQty}
                        onChange={(e) => setNewReqQty(e.target.value)}
                        className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs text-slate-900"
                      />
                    </label>

                    <label className="block">
                      <span className="font-bold text-slate-800">Unidad</span>
                      <input
                        type="text"
                        value={newReqUnit}
                        onChange={(e) => setNewReqUnit(e.target.value)}
                        placeholder="Lote, kg, láminas, kits..."
                        className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                      />
                    </label>

                    <label className="block">
                      <span className="font-bold text-slate-800">
                        Vincular a Consumible Real (Inventario)
                      </span>
                      <select
                        value={newReqConsumableId}
                        onChange={(e) => setNewReqConsumableId(e.target.value)}
                        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                      >
                        <option value="">Control manual de existencias en obra</option>
                        {CRITICAL_CONSUMABLES.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.code} · {c.name}
                          </option>
                        ))}
                      </select>
                    </label>

                    {!newReqConsumableId ? (
                      <label className="block">
                        <span className="font-bold text-slate-800">
                          Existencia Disponible Inicial
                        </span>
                        <input
                          type="number"
                          min={0}
                          value={newReqManualStock}
                          onChange={(e) => setNewReqManualStock(e.target.value)}
                          className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs text-slate-900"
                        />
                      </label>
                    ) : (
                      <div className="rounded-md border border-sky-200 bg-sky-50 px-3 py-2 text-[11px] font-semibold text-sky-900">
                        Existencia sincronizada automáticamente desde Inventario &amp; Bitácora.
                      </div>
                    )}

                    <label className="block">
                      <span className="font-bold text-slate-800">Costo Estimado (USD)</span>
                      <input
                        type="number"
                        min={0}
                        value={newReqCostUsd}
                        onChange={(e) => setNewReqCostUsd(e.target.value)}
                        className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs text-slate-900"
                      />
                    </label>

                    <label className="block">
                      <span className="font-bold text-slate-800">Fecha Meta Entrega</span>
                      <input
                        type="date"
                        value={newReqTargetDate}
                        onChange={(e) => setNewReqTargetDate(e.target.value)}
                        className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs text-slate-900"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="block">
                      <span className="font-bold text-slate-800">OT(s) Vinculadas</span>
                      <input
                        type="text"
                        value={newReqLinkedOts}
                        onChange={(e) => setNewReqLinkedOts(e.target.value)}
                        className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs text-slate-900"
                      />
                    </label>
                    <label className="block">
                      <span className="font-bold text-slate-800">Proveedor Propuesto</span>
                      <input
                        type="text"
                        value={newReqSupplier}
                        onChange={(e) => setNewReqSupplier(e.target.value)}
                        placeholder="Opcional"
                        className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                      />
                    </label>
                    <label className="block">
                      <span className="font-bold text-slate-800">Normas Aplicables</span>
                      <input
                        type="text"
                        value={newReqNormaRefs}
                        onChange={(e) => setNewReqNormaRefs(e.target.value)}
                        placeholder="Opcional (toma las del paquete por defecto)"
                        className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                      />
                    </label>
                    <label className="block">
                      <span className="font-bold text-slate-800">Punto de Entrega</span>
                      <input
                        type="text"
                        value={newReqDeliveryLoc}
                        onChange={(e) => setNewReqDeliveryLoc(e.target.value)}
                        className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                      />
                    </label>
                  </div>

                  <label className="block">
                    <span className="font-bold text-slate-800">Notas / Especificación QA</span>
                    <textarea
                      rows={2}
                      value={newReqNotes}
                      onChange={(e) => setNewReqNotes(e.target.value)}
                      className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                    />
                  </label>

                  <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3">
                    <button
                      type="button"
                      onClick={() => setShowCreateRequisitionModal(false)}
                      className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Registrar SOLPED Normativa
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      ) : activeSubView === 'inventario' ? (
        <div className="space-y-4">
          {/* Almacén e Inventario General (Comienza desde Cero) */}
          <ProcuraGeneralInventoryTab
            items={resolvedGeneralInventory}
            onChangeItems={handleUpdateGeneralInventory}
            compactHeader
            readOnly={isWarehouseReadOnly}
          />

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          {/* Left 8 cols: Critical Consumables Reorder Table */}
          <section className="sgm-card overflow-hidden xl:col-span-8">
            <div className="sgm-section-header flex-wrap gap-2">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-900">
                  Consumibles Críticos vs Punto de Pedido (Inicio desde Cero)
                </h4>
                <p className="text-[11px] text-slate-500">
                  Ingrese la existencia inicial real en almacén (o confirme 0 si no hay stock) para evaluar Rango Óptimo y evitar compras duplicadas.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(['Todas', 'Electrodos', 'Discos de Desbaste', 'Químicos'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`rounded border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      categoryFilter === cat
                        ? 'border-sky-700 bg-sky-700 text-white'
                        : 'border-slate-300 bg-white text-slate-700 hover:border-sky-600'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
                {onResetConsumablesToZero && (
                  <button
                    type="button"
                    onClick={onResetConsumablesToZero}
                    title="Reiniciar inventario inicial y registros de consumibles a cero"
                    className="inline-flex items-center gap-1 rounded border border-rose-200 bg-white px-2 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-50"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Poner en Cero
                  </button>
                )}
              </div>
            </div>

            {uninitializedCount > 0 && (
              <div className="border-b border-amber-200 bg-amber-50/70 px-4 py-2 text-[11.5px] font-semibold text-amber-950">
                {uninitializedCount} de {fallbackEval.items.length} consumibles están en cero por ingresar. Registre la existencia física real en la columna &ldquo;Existencia Inicial&rdquo; o pulse &ldquo;Confirmar 0&rdquo; si requiere compra.
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full min-w-[880px] border-collapse text-left text-xs">
                <thead>
                  <tr className="sgm-table-head">
                    <th className="px-3.5 py-2.5">Consumible Crítico</th>
                    <th className="px-3 py-2.5 text-right">Existencia Inicial</th>
                    <th className="px-3 py-2.5 text-right">Cons. Bitácora</th>
                    <th className="px-3 py-2.5 text-right">Stock Actual</th>
                    <th className="px-3 py-2.5 text-right">Punto Pedido</th>
                    <th className="px-3 py-2.5 text-center">Estado Alerta</th>
                    <th className="px-3.5 py-2.5 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredConsumables.map((item) => (
                    <tr
                      key={item.def.id}
                      className={
                        !item.stockInitialized
                          ? 'bg-slate-50/60 hover:bg-slate-100/70'
                          : item.isBelowReorderPoint
                            ? 'bg-rose-50/70'
                            : item.isNearReorderPoint
                              ? 'bg-amber-50/40'
                              : 'hover:bg-slate-50'
                      }
                    >
                      <td className="px-3.5 py-2.5">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[10.5px] font-bold text-sky-700">
                            {item.def.code}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span className="text-[11px] font-semibold text-slate-600">
                            {item.def.category}
                          </span>
                        </div>
                        <div className="mt-0.5 font-semibold text-slate-900">{item.def.name}</div>
                        <div className="mt-0.5 font-mono text-[10.5px] text-slate-500">
                          OC Ref: {item.def.linkedOcCode}
                          {item.suggestedOrderDateYmd && (
                            <span className="text-sky-800">
                              {' '}
                              · Pedir: {item.suggestedOrderDateYmd} ({item.suggestedOrderQty}{' '}
                              {item.def.unit})
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums">
                        {onUpdateInitialStock ? (
                          <div className="inline-flex items-center gap-1">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              value={item.initialStock}
                              onChange={(e) =>
                                onUpdateInitialStock(
                                  item.def.id,
                                  Math.max(0, Number(e.target.value) || 0),
                                  true
                                )
                              }
                              aria-label={`Existencia inicial para ${item.def.name}`}
                              className="w-16 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-right font-mono text-xs font-bold text-slate-900 focus:border-sky-600 focus:outline-none"
                            />
                            <span className="text-[10.5px] text-slate-500">{item.def.unit}</span>
                          </div>
                        ) : (
                          <span>
                            {item.initialStock} {item.def.unit}
                          </span>
                        )}
                      </td>

                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums">
                        <div className="font-bold text-slate-900">
                          {item.totalConsumed} {item.def.unit}
                        </div>
                        <div className="text-[10.5px] text-slate-500">
                          Prom 30d: {item.avgDailyBurn30d} {item.def.unit}/d · Hoy {item.todayBurn}
                        </div>
                      </td>

                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums">
                        <div
                          className={`text-sm font-bold ${
                            !item.stockInitialized
                              ? 'text-slate-600'
                              : item.isBelowReorderPoint
                                ? 'text-rose-700'
                                : item.isAboveMaxStock
                                  ? 'text-amber-700'
                                  : item.isNearReorderPoint
                                    ? 'text-amber-700'
                                    : 'text-emerald-700'
                          }`}
                        >
                          {item.currentStock} / {item.maxStock} {item.def.unit}
                        </div>
                        <div className="mt-1 h-1.5 w-24 overflow-hidden rounded-full bg-slate-200 ml-auto">
                          <div
                            className={`h-full ${
                              !item.stockInitialized
                                ? 'bg-slate-400'
                                : item.isBelowReorderPoint
                                  ? 'bg-rose-600'
                                  : item.isAboveMaxStock
                                    ? 'bg-amber-600'
                                    : item.isNearReorderPoint
                                      ? 'bg-amber-500'
                                      : 'bg-emerald-600'
                            }`}
                            style={{ width: `${item.stockPctOfInitial}%` }}
                          />
                        </div>
                      </td>

                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums">
                        {onUpdateReorderPoint ? (
                          <div className="inline-flex items-center gap-1">
                            <input
                              type="number"
                              min={0}
                              step={5}
                              value={item.reorderPoint}
                              onChange={(e) =>
                                onUpdateReorderPoint(
                                  item.def.id,
                                  Math.max(0, Number(e.target.value) || 0)
                                )
                              }
                              aria-label={`Punto de pedido para ${item.def.name}`}
                              className="w-16 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-right font-mono text-xs font-bold text-slate-900 focus:border-sky-600 focus:outline-none"
                            />
                            <span className="text-[10.5px] text-slate-500">{item.def.unit}</span>
                          </div>
                        ) : (
                          <span>
                            {item.reorderPoint} {item.def.unit}
                          </span>
                        )}
                      </td>

                      <td className="whitespace-nowrap px-3 py-2.5 text-center">
                        {!item.stockInitialized ? (
                          <span className="inline-flex items-center rounded border border-slate-300 bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-700">
                            POR INGRESAR (0)
                          </span>
                        ) : item.isBelowReorderPoint ? (
                          <span className="inline-flex items-center gap-1 rounded bg-rose-600 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                            <AlertTriangle className="h-3 w-3" />
                            BAJO PUNTO PEDIDO
                          </span>
                        ) : item.isAboveMaxStock ? (
                          <span className="inline-flex items-center gap-1 rounded bg-amber-600 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                            <AlertTriangle className="h-3 w-3" />
                            SOBRESTOCK (+{item.excessAboveMaxQty})
                          </span>
                        ) : item.isNearReorderPoint ? (
                          <span className="inline-flex items-center rounded bg-amber-100 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-900">
                            PRÓXIMO A PEDIDO
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded bg-emerald-100 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-900">
                            STOCK ÓPTIMO
                          </span>
                        )}
                      </td>

                      <td className="whitespace-nowrap px-3.5 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {!item.stockInitialized && onUpdateInitialStock && (
                            <button
                              type="button"
                              onClick={() => onUpdateInitialStock(item.def.id, 0, true)}
                              title="Confirmar que actualmente hay 0 existencias en almacén"
                              className="rounded border border-amber-300 bg-amber-50 px-2 py-1 text-[10.5px] font-bold text-amber-900 hover:bg-amber-100"
                            >
                              Confirmar 0
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleOpenQuickConsumption(item)}
                            className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-sky-600 hover:text-sky-700"
                          >
                            + Consumo
                          </button>
                          {onReceiveRestock && (
                            <button
                              type="button"
                              onClick={() =>
                                onReceiveRestock(
                                  item.def.id,
                                  item.suggestedOrderQty > 0
                                    ? item.suggestedOrderQty
                                    : item.def.recommendedOrderQty
                                )
                              }
                              className={`rounded px-2 py-1 text-[11px] font-bold text-white transition-colors ${
                                item.isBelowReorderPoint
                                  ? 'bg-rose-700 hover:bg-rose-800'
                                  : 'bg-emerald-700 hover:bg-emerald-800'
                              }`}
                            >
                              +
                              {item.suggestedOrderQty > 0
                                ? item.suggestedOrderQty
                                : item.def.recommendedOrderQty}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Right 4 cols: Daily Logbook Consumption Registration & History */}
          <section className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4 xl:col-span-4">
            <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
              <ClipboardEdit className="h-4 w-4 text-sky-700" />
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-900">
                  Bitácora de Consumo Diario
                </h4>
                <p className="text-[11px] text-slate-500">
                  Cada registro descuenta inventario y evalúa alertas rojas
                </p>
              </div>
            </div>

            {onLogConsumption && (
              <form onSubmit={handleSubmitConsumption} className="space-y-2.5 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="text-[11px] font-semibold text-slate-700">Fecha</span>
                    <input
                      type="date"
                      value={logDateYmd}
                      onChange={(e) => setLogDateYmd(e.target.value)}
                      className="mt-0.5 w-full rounded border border-slate-300 px-2 py-1 font-mono text-xs text-slate-900"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-semibold text-slate-700">Tanque</span>
                    <select
                      value={logTank}
                      onChange={(e) => {
                        const nextTank = e.target.value as TankId;
                        setLogTank(nextTank);
                        const firstWo = workOrders.find((w) => w.tank === nextTank);
                        if (firstWo) setLogOtCode(firstWo.otCode);
                      }}
                      className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs font-bold text-slate-900"
                    >
                      {INSTITUTIONAL_META.tanques.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-700">Orden de Trabajo (OT)</span>
                  <select
                    value={logOtCode}
                    onChange={(e) => setLogOtCode(e.target.value)}
                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-slate-900"
                  >
                    {tankWorkOrders.map((w) => (
                      <option key={w.otCode} value={w.otCode}>
                        {w.otCode} · {w.name.slice(0, 42)}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-700">Consumible Crítico</span>
                  <select
                    value={logConsumableId}
                    onChange={(e) => setLogConsumableId(e.target.value)}
                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-900"
                  >
                    {CRITICAL_CONSUMABLES.map((c) => (
                      <option key={c.id} value={c.id}>
                        [{c.category}] {c.name} ({c.unit})
                      </option>
                    ))}
                  </select>
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="text-[11px] font-semibold text-slate-700">Cantidad Consumida</span>
                    <input
                      type="number"
                      min={0.5}
                      step="0.5"
                      required
                      value={logQuantity}
                      onChange={(e) => setLogQuantity(e.target.value)}
                      className="mt-0.5 w-full rounded border border-slate-300 px-2 py-1 font-mono text-xs font-bold text-slate-900"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-semibold text-slate-700">Responsable / Frente</span>
                    <input
                      type="text"
                      value={logOperator}
                      onChange={(e) => setLogOperator(e.target.value)}
                      className="mt-0.5 w-full rounded border border-slate-300 px-2 py-1 text-xs text-slate-900"
                    />
                  </label>
                </div>

                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-700">Nota en Bitácora</span>
                  <input
                    type="text"
                    value={logNote}
                    onChange={(e) => setLogNote(e.target.value)}
                    placeholder="Ej. Soldadura cordón anular / desbaste boquilla..."
                    className="mt-0.5 w-full rounded border border-slate-300 px-2 py-1 text-xs text-slate-900"
                  />
                </label>

                <button
                  type="submit"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-sky-700 px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-sky-800"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Registrar Consumo en Bitácora</span>
                </button>
              </form>
            )}

            <div className="mt-1 border-t border-slate-200 pt-2">
              <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold uppercase tracking-wide text-slate-600">
                <span>Últimos Registros de Bitácora ({fallbackLogs.length})</span>
              </div>
              <div className="max-h-[260px] divide-y divide-slate-200 overflow-y-auto rounded border border-slate-200">
                {fallbackLogs.slice(0, 15).map((entry) => {
                  const def = CRITICAL_CONSUMABLES.find((c) => c.id === entry.consumableId);
                  return (
                    <div key={entry.id} className="flex items-start justify-between gap-2 p-2 text-[11px]">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-mono font-bold text-slate-900 tabular-nums">
                          <span>{entry.dateYmd}</span>
                          <span className="text-slate-300">·</span>
                          <span className="text-sky-700">{entry.otCode}</span>
                          <span className="text-rose-700">
                            -{entry.quantity} {def?.unit ?? 'u'}
                          </span>
                        </div>
                        <div className="truncate font-semibold text-slate-700">
                          {def?.name ?? entry.consumableId}
                        </div>
                        <div className="truncate text-[10px] text-slate-500">{entry.note}</div>
                      </div>
                      {onDeleteConsumptionLog && (
                        <button
                          type="button"
                          onClick={() => onDeleteConsumptionLog(entry.id)}
                          title="Eliminar registro de bitácora"
                          className="shrink-0 rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        </div>
        </div>
      ) : activeSubView === 'qr_recepcion' ? (
        <div className="space-y-4">
          {/* Last Processed Scan Alert Result Banner */}
          {lastReceiptResult && (
            <section
              aria-label="Resultado de recepción QR de materiales"
              className={`rounded-lg border-2 p-4 ${
                lastReceiptResult.assessment.alertLevel === 'normal'
                  ? 'border-emerald-500 bg-emerald-50'
                  : lastReceiptResult.assessment.alertLevel === 'sobrestock'
                    ? 'border-amber-500 bg-amber-50'
                    : 'border-rose-600 bg-rose-50'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  {lastReceiptResult.assessment.alertLevel === 'normal' ? (
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
                  ) : lastReceiptResult.assessment.alertLevel === 'sobrestock' ? (
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                  ) : (
                    <AlertOctagon className="mt-0.5 h-5 w-5 shrink-0 text-rose-700" />
                  )}
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wide text-slate-900 sm:text-sm">
                      {lastReceiptResult.assessment.headline}
                    </div>
                    <div className="mt-0.5 font-mono text-xs font-semibold text-slate-700">
                      {lastReceiptResult.record.consumableCode} · {lastReceiptResult.record.consumableName}
                      {lastReceiptResult.record.lotNumber
                        ? ` · Lote ${lastReceiptResult.record.lotNumber}`
                        : ''}
                    </div>
                    <ul className="mt-1.5 space-y-1 text-xs text-slate-800">
                      {lastReceiptResult.assessment.details.map((d, idx) => (
                        <li key={idx}>• {d}</li>
                      ))}
                    </ul>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setLastReceiptResult(null)}
                  className="rounded p-1 text-slate-500 hover:bg-white/70 hover:text-slate-900"
                  aria-label="Cerrar aviso de recepción"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </section>
          )}

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            {/* Left 7 cols: Live Camera / File / Manual QR Reception Scanner */}
            <section className="sgm-card sgm-card-body space-y-4 xl:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                <div className="flex items-center gap-2">
                  <QrCode className="h-4 w-4 text-sky-700" />
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wide text-slate-900 sm:text-sm">
                      Escáner QR de Recepción de Materiales en Almacén
                    </h4>
                    <p className="text-[11px] text-slate-600">
                      Compara el código QR contra el catálogo de Consumibles Críticos, actualiza el
                      stock en tiempo real y alerta sobre Sobrestock (&gt;Máximo) o Faltantes.
                    </p>
                  </div>
                </div>

                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={autoApplyOnQrScan}
                    onChange={(e) => setAutoApplyOnQrScan(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-sky-700"
                  />
                  Actualizar stock al escanear QR
                </label>
              </div>

              {/* Camera & File Action Controls */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setQrCameraActive((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-bold text-white transition-colors ${
                    qrCameraActive ? 'bg-rose-700 hover:bg-rose-800' : 'bg-sky-700 hover:bg-sky-800'
                  }`}
                >
                  <Camera className="h-3.5 w-3.5" />
                  {qrCameraActive ? 'Detener Cámara en Vivo' : 'Activar Cámara QR en Vivo'}
                </button>

                <input
                  ref={qrFileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleDecodeQrFromImageFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => qrFileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:border-sky-600 hover:text-sky-700"
                >
                  <ImageUp className="h-3.5 w-3.5 text-sky-700" />
                  Subir / Tomar Foto QR
                </button>
              </div>

              {/* Live Video Viewport */}
              {qrCameraActive && (
                <div className="overflow-hidden rounded-lg border border-slate-300 bg-slate-950">
                  {qrCameraError ? (
                    <div className="p-4 text-xs font-semibold text-amber-300">
                      {qrCameraError}
                    </div>
                  ) : (
                    <div className="relative aspect-video max-h-64 w-full">
                      <video
                        ref={qrVideoRef}
                        playsInline
                        muted
                        className="h-full w-full object-cover"
                      />
                      <canvas ref={qrCanvasRef} className="hidden" />
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                        <div className="h-36 w-36 rounded-lg border-2 border-sky-400/90 shadow-[0_0_0_9999px_rgba(15,23,42,0.35)]" />
                      </div>
                      <span className="absolute bottom-2 left-2 rounded bg-slate-900/80 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-300">
                        {qrCameraState === 'starting'
                          ? 'Iniciando cámara...'
                          : 'Apunte al código QR de la guía/etiqueta'}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Manual / Paste QR Code Input */}
              <div className="space-y-1.5">
                <label
                  htmlFor="qr-material-raw-input"
                  className="block text-[11px] font-bold uppercase tracking-wide text-slate-700"
                >
                  Lectura Directa / Pegado de Código QR o Código de Ítem
                </label>
                <div className="flex flex-wrap gap-2">
                  <input
                    id="qr-material-raw-input"
                    type="text"
                    value={qrRawInput}
                    onChange={(e) => handleIncomingQrCodeString(e.target.value)}
                    placeholder='Ej. MAT-EL-7018 o {"code":"MAT-EL-7018","qty":180,"orderedQty":200,"lot":"L-2026"}'
                    className="sgm-input min-w-[240px] flex-1 font-mono text-xs"
                  />
                  {qrRawInput && (
                    <button
                      type="button"
                      onClick={() => {
                        setQrRawInput('');
                        setQrScanError(null);
                      }}
                      className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
                    >
                      Limpiar
                    </button>
                  )}
                </div>
                {qrScanError && (
                  <p className="text-xs font-semibold text-rose-700">{qrScanError}</p>
                )}
              </div>

              {/* Matched Item Verification & Real-Time Stock Update Panel */}
              {matchedConsumableStatus && (
                <div className="rounded-lg border border-sky-300 bg-sky-50/50 p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <span className="inline-flex items-center gap-1 rounded bg-sky-700 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                        <Check className="h-3 w-3" />
                        CONSUMIBLE CRÍTICO IDENTIFICADO
                      </span>
                      <div className="mt-1 text-sm font-bold text-slate-900">
                        {matchedConsumableStatus.def.code} · {matchedConsumableStatus.def.name}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-slate-600">
                        OC Ref: {parsedQrPayload.ocCode || matchedConsumableStatus.def.linkedOcCode} ·
                        Stock Actual: <strong>{matchedConsumableStatus.currentStock}</strong> ·
                        Pedido: <strong>{matchedConsumableStatus.reorderPoint}</strong> · Máximo:{' '}
                        <strong>{matchedConsumableStatus.maxStock} {matchedConsumableStatus.def.unit}</strong>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <label className="block">
                      <span className="text-[11px] font-semibold text-slate-700">
                        Cantidad Recibida ({matchedConsumableStatus.def.unit})
                      </span>
                      <input
                        type="number"
                        min={0.5}
                        step="0.5"
                        value={qrDraftQty}
                        onChange={(e) => setQrDraftQty(e.target.value)}
                        className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-slate-900"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[11px] font-semibold text-slate-700">
                        Cant. Solicitada OC (opc.)
                      </span>
                      <input
                        type="number"
                        min={0}
                        step="0.5"
                        value={qrDraftExpectedQty}
                        onChange={(e) => setQrDraftExpectedQty(e.target.value)}
                        placeholder="Ej. 180"
                        className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[11px] font-semibold text-slate-700">
                        N° Lote / Guía (opc.)
                      </span>
                      <input
                        type="text"
                        value={qrDraftLot}
                        onChange={(e) => setQrDraftLot(e.target.value)}
                        placeholder="Ej. LOTE-2026-01"
                        className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
                      />
                    </label>
                  </div>

                  {previewAssessment && (
                    <div
                      className={`rounded-md border px-3 py-2 text-xs ${
                        previewAssessment.alertLevel === 'normal'
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                          : previewAssessment.alertLevel === 'sobrestock'
                            ? 'border-amber-400 bg-amber-50 text-amber-950'
                            : 'border-rose-400 bg-rose-50 text-rose-950'
                      }`}
                    >
                      <div className="font-bold">{previewAssessment.headline}</div>
                      <div className="mt-0.5 text-[11px]">
                        Stock proyectado: <strong>{previewAssessment.previousStock}</strong> →{' '}
                        <strong>{previewAssessment.newStock} {matchedConsumableStatus.def.unit}</strong>{' '}
                        (Límite Máx: {previewAssessment.maxStock} · Reorden: {previewAssessment.reorderPoint})
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        applyMaterialReceipt({
                          rawText: qrRawInput || matchedConsumableStatus.def.code,
                          statusItem: matchedConsumableStatus,
                          receivedQty: effectivePreviewReceivedQty,
                          expectedQty: effectivePreviewExpectedQty,
                          ocCode:
                            parsedQrPayload.ocCode ||
                            matchedQrResult.matchedReplenishmentOrder?.ocCode ||
                            matchedConsumableStatus.def.linkedOcCode,
                          lotNumber: qrDraftLot.trim() || undefined,
                          matchedOrderId: matchedQrResult.matchedReplenishmentOrder?.id ?? null,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800"
                    >
                      <PackagePlus className="h-3.5 w-3.5" />
                      Confirmar Recepción y Actualizar Stock en Tiempo Real
                    </button>
                  </div>
                </div>
              )}
            </section>

            {/* Right 5 cols: Warehouse QR Label Simulator / Generator */}
            <section className="sgm-card sgm-card-body space-y-3 xl:col-span-5">
              <div className="border-b border-slate-200 pb-2">
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-900">
                  Generador de Etiqueta QR de Recepción (Pruebas / Almacén)
                </h4>
                <p className="text-[11px] text-slate-500">
                  Genere una etiqueta QR real para un consumible crítico o pruebe alertas de
                  Sobrestock y Faltante directamente.
                </p>
              </div>

              <label className="block">
                <span className="text-[11px] font-semibold text-slate-700">Consumible Crítico</span>
                <select
                  value={sampleConsumableId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setSampleConsumableId(nextId);
                    const def = CRITICAL_CONSUMABLES.find((c) => c.id === nextId);
                    if (def) {
                      setSampleQty(String(def.recommendedOrderQty));
                      setSampleExpectedQty(String(def.recommendedOrderQty));
                    }
                  }}
                  className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                >
                  {CRITICAL_CONSUMABLES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} · {c.name} ({c.unit})
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-700">
                    Cant. Recibida ({sampleConsumableDef.unit})
                  </span>
                  <input
                    type="number"
                    min={1}
                    value={sampleQty}
                    onChange={(e) => setSampleQty(e.target.value)}
                    className="mt-0.5 w-full rounded border border-slate-300 px-2.5 py-1 font-mono text-xs font-bold text-slate-900"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-700">
                    Cant. Pedida OC ({sampleConsumableDef.unit})
                  </span>
                  <input
                    type="number"
                    min={1}
                    value={sampleExpectedQty}
                    onChange={(e) => setSampleExpectedQty(e.target.value)}
                    className="mt-0.5 w-full rounded border border-slate-300 px-2.5 py-1 font-mono text-xs text-slate-900"
                  />
                </label>
              </div>

              <div className="flex flex-col items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                {sampleQrDataUrl && (
                  <img
                    src={sampleQrDataUrl}
                    alt={`QR etiqueta ${sampleConsumableDef.code}`}
                    className="h-36 w-36 rounded border border-slate-200 bg-white p-1"
                  />
                )}
                <code className="w-full break-all rounded bg-white p-2 font-mono text-[10px] text-slate-700">
                  {sampleQrJsonText}
                </code>
                <button
                  type="button"
                  onClick={() => handleIncomingQrCodeString(sampleQrJsonText)}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-sky-700"
                >
                  <QrCode className="h-3.5 w-3.5" />
                  Simular Escaneo de Esta Etiqueta QR
                </button>
              </div>
            </section>
          </div>

          {/* Receipt Audit History Table */}
          <section className="sgm-card overflow-hidden">
            <div className="sgm-section-header">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-900">
                  Historial de Recepciones por Escaneo QR ({receiptLogs.length})
                </h4>
                <p className="text-[11px] text-slate-500">
                  Trazabilidad en tiempo real de ingresos al inventario y alertas disparadas.
                </p>
              </div>
            </div>
            {receiptLogs.length === 0 ? (
              <div className="px-5 py-8 text-center text-xs text-slate-500">
                Aún no se han escaneado recepciones QR en esta sesión. Active la cámara, suba una
                etiqueta o use el simulador de etiqueta QR.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="sgm-table-head">
                      <th className="px-4 py-2.5">Fecha / Hora</th>
                      <th className="px-4 py-2.5">Código / Ítem</th>
                      <th className="px-3 py-2.5 text-right">Recibido / Pedido</th>
                      <th className="px-3 py-2.5 text-right">Stock Antes → Después</th>
                      <th className="px-4 py-2.5">Alerta Generada</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {receiptLogs.map((rec) => (
                      <tr key={rec.id} className="hover:bg-slate-50">
                        <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11px] text-slate-600 tabular-nums">
                          {new Date(rec.scannedAt).toLocaleString('es-VE')}
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="font-mono text-[11px] font-bold text-sky-700">
                            {rec.consumableCode} {rec.ocCode ? `· ${rec.ocCode}` : ''}
                          </div>
                          <div className="font-semibold text-slate-900">{rec.consumableName}</div>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono font-bold text-slate-900 tabular-nums">
                          +{rec.receivedQty} {rec.unit}
                          {rec.expectedQty !== null && (
                            <span className="text-[11px] font-normal text-slate-500">
                              {' '}
                              / {rec.expectedQty}
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-slate-800 tabular-nums">
                          {rec.previousStock} → <strong>{rec.newStock}</strong> {rec.unit}
                        </td>
                        <td className="px-4 py-2.5">
                          <span
                            className={`inline-flex rounded px-2 py-0.5 text-[10.5px] font-bold ${
                              rec.alertLevel === 'normal'
                                ? 'bg-emerald-100 text-emerald-900'
                                : rec.alertLevel === 'sobrestock'
                                  ? 'bg-amber-100 text-amber-950'
                                  : 'bg-rose-600 text-white'
                            }`}
                          >
                            {rec.alertHeadline}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      ) : activeSubView === 'sugerencias' ? (
        <div className="space-y-4">
          {/* 30-Day Rolling Consumption Auto-Order Panel */}
          <section className="sgm-card overflow-hidden">
            <div className="sgm-section-header">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <CalendarClock className="h-4 w-4 shrink-0 text-sky-700" />
                  <h4 className="text-sm font-bold text-slate-900">
                    Plan Automático de Reorden por Consumo Promedio (Últimos 30 Días)
                  </h4>
                </div>
                <p className="mt-0.5 text-xs text-slate-600">
                  Calcula la tasa diaria de consumo de los últimos 30 días (bitácora y ejecución OT),
                  proyecta la fecha de agotamiento e indica la fecha límite de pedido descontando{' '}
                  <span className="font-mono font-semibold">Lead Time + 3 días de seguridad</span>.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleEmitAllUrgentOrders}
                  disabled={urgentSuggestionsCount === 0}
                  className="sgm-btn-primary font-bold"
                >
                  <ShoppingCart className="h-3.5 w-3.5" />
                  Generar OC Pedidos Urgentes ({urgentSuggestionsCount})
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[960px] border-collapse text-left text-xs">
                <thead>
                  <tr className="sgm-table-head">
                    <th className="px-4 py-2.5">Consumible Crítico</th>
                    <th className="px-3 py-2.5 text-right">Cons. 30d</th>
                    <th className="px-3 py-2.5 text-right">Tasa Prom. / Día</th>
                    <th className="px-3 py-2.5 text-right">Stock / Cobertura</th>
                    <th className="px-3 py-2.5 text-center">Quiebre Estimado</th>
                    <th className="px-3 py-2.5 text-center">Fecha Pedido Sugerida</th>
                    <th className="px-3 py-2.5 text-right">Cant. Sugerida (30d+LT)</th>
                    <th className="px-4 py-2.5 text-right">Acción OC</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredConsumables.map((item) => {
                    const draftQty =
                      orderQtyOverrides[item.def.id] ?? item.suggestedOrderQty;
                    const urgencyBadgeClass =
                      item.suggestedOrderUrgency === 'Inmediato'
                        ? 'bg-rose-600 text-white'
                        : item.suggestedOrderUrgency === 'Próximo'
                          ? 'bg-amber-100 text-amber-900 border border-amber-300'
                          : item.suggestedOrderUrgency === 'Planificado'
                            ? 'bg-sky-50 text-sky-800 border border-sky-200'
                            : 'bg-slate-100 text-slate-600 border border-slate-200';
                    const hasOpenOrder = replenishmentOrders.some(
                      (o) => o.consumableId === item.def.id && o.status === 'Emitida'
                    );

                    return (
                      <tr key={item.def.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <div className="font-mono text-[10.5px] font-bold text-sky-700">
                            {item.def.code} · {item.def.linkedOcCode}
                          </div>
                          <div className="mt-0.5 font-semibold text-slate-900">{item.def.name}</div>
                          <div className="text-[11px] text-slate-500">
                            Lead Time: {item.leadTimeDays}d · Seg: +{item.safetyBufferDays}d
                          </div>
                        </td>

                        <td className="whitespace-nowrap px-3 py-3 text-right font-mono font-semibold text-slate-800 tabular-nums">
                          {item.last30DaysConsumed} {item.def.unit}
                        </td>

                        <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums">
                          <span className="font-bold text-slate-900">
                            {item.avgDailyBurn30d} {item.def.unit}/d
                          </span>
                        </td>

                        <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums">
                          <div className="font-bold text-slate-900">
                            {item.currentStock} {item.def.unit}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {item.daysOfCover30d !== null
                              ? `${item.daysOfCover30d} días cob.`
                              : 'Sin demanda 30d'}
                          </div>
                        </td>

                        <td className="whitespace-nowrap px-3 py-3 text-center font-mono tabular-nums">
                          {item.stockoutDateYmd ? (
                            <span className="font-semibold text-slate-800">
                              {item.stockoutDateYmd}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>

                        <td className="whitespace-nowrap px-3 py-3 text-center">
                          <div className="inline-flex flex-col items-center gap-0.5">
                            <span
                              className={`rounded px-2 py-0.5 font-mono text-[10.5px] font-bold tabular-nums ${urgencyBadgeClass}`}
                            >
                              {item.suggestedOrderDateYmd
                                ? `${item.suggestedOrderUrgency} · ${item.suggestedOrderDateYmd}`
                                : item.suggestedOrderUrgency}
                            </span>
                            {item.daysUntilSuggestedOrder !== null && (
                              <span className="text-[10px] text-slate-500 tabular-nums">
                                {item.daysUntilSuggestedOrder === 0
                                  ? 'Emitir hoy para evitar quiebre'
                                  : `En ${item.daysUntilSuggestedOrder} día(s)`}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums">
                          <div className="inline-flex items-center gap-1">
                            <input
                              type="number"
                              min={0}
                              step={item.def.unit === 'kits' ? 1 : 5}
                              value={draftQty}
                              onChange={(e) =>
                                setOrderQtyOverrides((prev) => ({
                                  ...prev,
                                  [item.def.id]: Math.max(0, Number(e.target.value) || 0),
                                }))
                              }
                              aria-label={`Cantidad sugerida de pedido para ${item.def.name}`}
                              className="w-20 rounded border border-slate-300 bg-white px-2 py-1 text-right font-mono text-xs font-bold text-slate-900 focus:border-sky-600 focus:outline-none"
                            />
                            <span className="text-[11px] text-slate-500">{item.def.unit}</span>
                          </div>
                        </td>

                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <button
                            type="button"
                            disabled={draftQty <= 0}
                            onClick={() => handleEmitSuggestedOrder(item)}
                            className={`inline-flex items-center gap-1 rounded px-2.5 py-1.5 text-[11px] font-bold text-white transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                              item.suggestedOrderUrgency === 'Inmediato'
                                ? 'bg-rose-700 hover:bg-rose-800'
                                : 'bg-sky-700 hover:bg-sky-800'
                            }`}
                          >
                            <PackagePlus className="h-3.5 w-3.5" />
                            {hasOpenOrder ? 'Emitir Otra OC' : 'Emitir OC'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Issued Replenishment Purchase Orders */}
          <section className="sgm-card overflow-hidden">
            <div className="sgm-section-header">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-900">
                  Órdenes de Compra de Reposición Generadas ({replenishmentOrders.length})
                </h4>
                <p className="text-[11px] text-slate-500">
                  Al marcar una OC como recibida, la cantidad pedida se suma automáticamente al stock actual.
                </p>
              </div>
            </div>

            {replenishmentOrders.length === 0 ? (
              <div className="px-5 py-8 text-center text-xs text-slate-500">
                No hay órdenes de reposición emitidas aún. Registre consumo en Bitácora o seleccione
                &ldquo;Emitir OC&rdquo; arriba para programar la reposición preventiva.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="sgm-table-head">
                      <th className="px-4 py-2.5">OC Reposición</th>
                      <th className="px-4 py-2.5">Consumible</th>
                      <th className="px-3 py-2.5 text-right">Cantidad Pedida</th>
                      <th className="px-3 py-2.5 text-center">Fecha Sugerida</th>
                      <th className="px-3 py-2.5 text-center">Estado</th>
                      <th className="px-4 py-2.5 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {replenishmentOrders.map((ord) => (
                      <tr key={ord.id} className="hover:bg-slate-50">
                        <td className="whitespace-nowrap px-4 py-2.5 font-mono font-bold text-sky-700">
                          {ord.ocCode}
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="font-semibold text-slate-900">{ord.consumableName}</div>
                          <div className="font-mono text-[10.5px] text-slate-500">
                            {ord.consumableCode} · Tasa 30d: {ord.avgDailyBurn30d} {ord.unit}/d
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono font-bold text-slate-900 tabular-nums">
                          {ord.orderedQty} {ord.unit}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-center font-mono text-slate-700 tabular-nums">
                          {ord.suggestedOrderDateYmd}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-center">
                          <span
                            className={`rounded px-2 py-0.5 text-[10.5px] font-bold ${
                              ord.status === 'Recibida'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-900'
                            }`}
                          >
                            {ord.status === 'Recibida' ? 'Recibida en Stock' : 'Pendiente Entrega'}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {ord.status === 'Emitida' && (
                              <button
                                type="button"
                                onClick={() => handleMarkReplenishmentReceived(ord.id)}
                                className="inline-flex items-center gap-1 rounded bg-emerald-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-800"
                              >
                                <Check className="h-3 w-3" />
                                Recibir en Stock
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDeleteReplenishmentOrder(ord.id)}
                              title="Eliminar orden de reposición"
                              className="rounded border border-slate-200 p-1 text-slate-400 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      ) : (
        <section className="sgm-card overflow-hidden">
          <div className="sgm-section-header">
            <span className="text-xs font-bold text-slate-800">
              Requisiciones y Órdenes de Compra por Fase API 653
            </span>
            <select
              value={phaseFilter}
              onChange={(e) => setPhaseFilter(e.target.value as 'Todas' | PhaseId)}
              aria-label="Filtrar órdenes de compra por fase"
              className="rounded-md border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-800"
            >
              <option value="Todas">Todas las Fases</option>
              {PHASE_GROUPS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.roman} — {p.shortTitle}
                </option>
              ))}
            </select>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] border-collapse text-left text-xs">
              <thead>
                <tr className="sgm-table-head">
                  <th className="px-4 py-2.5">Código OC</th>
                  <th className="px-4 py-2.5">Fase / EDT</th>
                  <th className="px-4 py-2.5">Categoría</th>
                  <th className="px-4 py-2.5">Especificación Técnica de Procura</th>
                  <th className="px-4 py-2.5">Norma / Certificación</th>
                  <th className="px-4 py-2.5 text-center">Recepción en Obra</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filtered.map((item) => {
                  const isDone = Boolean(procuredMap[item.id]);
                  const linkedAlerts = fallbackEval.belowByOcItemId.get(item.id) ?? [];
                  const invMatch = matchRequirementAgainstInventory({
                    description: item.description,
                    partNumber: item.ocCode,
                    requiredQty: 1,
                    generalItems: resolvedGeneralInventory,
                    criticalConsumables: fallbackEval.items,
                  });
                  return (
                    <tr
                      key={item.id}
                      onClick={() => toggleProcured(item.id)}
                      className={`cursor-pointer transition-colors ${
                        linkedAlerts.length > 0
                          ? 'bg-rose-50/50 hover:bg-rose-50'
                          : isDone
                            ? 'bg-emerald-50/40'
                            : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="whitespace-nowrap px-4 py-3 font-mono font-bold text-sky-700">
                        <div>{item.ocCode}</div>
                        {linkedAlerts.length > 0 && (
                          <span className="mt-1 inline-flex items-center gap-1 rounded bg-rose-600 px-1.5 py-0.5 text-[9.5px] font-bold text-white">
                            <AlertTriangle className="h-2.5 w-2.5" />
                            REPOSICIÓN ({linkedAlerts.length})
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-700 tabular-nums">
                        <div className="font-semibold text-slate-900">{item.phaseLabel}</div>
                        <div className="font-mono text-[11px] text-slate-500">{item.edtRefs}</div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-semibold text-slate-700">
                        {item.category}
                      </td>
                      <td className="px-4 py-3 leading-relaxed text-slate-900">
                        <div>{item.description}</div>
                        {invMatch.availableStock > 0 && (
                          <div className="mt-1 inline-flex items-center gap-1 rounded bg-emerald-100 px-2 py-0.5 text-[10.5px] font-bold text-emerald-900">
                            En Inventario ({invMatch.matchedItemCode}): {invMatch.availableStock} en existencia — Verificar antes de comprar
                          </div>
                        )}
                        {linkedAlerts.length > 0 && (
                          <div className="mt-1 text-[11px] font-semibold text-rose-700">
                            Alerta Stock: {linkedAlerts.map((a) => `${a.def.name} (${a.currentStock}/${a.reorderPoint} ${a.def.unit})`).join(' · ')}
                          </div>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">{item.normaRef}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-center">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-bold ${
                            isDone
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-slate-300 bg-white text-slate-700'
                          }`}
                        >
                          {isDone && <Check className="h-3 w-3" />}
                          {isDone ? 'En Almacén / Obra' : 'Por Suministrar'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

/* ============================================================================
 * 4. BUDGET MODULE VIEW (PRESUPUESTO BASADO EN HH REALES DEL EDT)
 * ============================================================================ */
const BUDGET_STORAGE_KEY = 'sgm_api653_budget_rates_v1';

export interface BudgetRates {
  hhRates: Record<string, number>;
  materialesPorTanque: number;
  equiposPorTanque: number;
  ndtExternosPorTanque: number;
}

const DEFAULT_BUDGET_RATES: BudgetRates = {
  hhRates: {},
  materialesPorTanque: 0,
  equiposPorTanque: 0,
  ndtExternosPorTanque: 0,
};

export function loadBudgetRates(): BudgetRates {
  try {
    const raw = window.localStorage.getItem(BUDGET_STORAGE_KEY);
    if (!raw) return DEFAULT_BUDGET_RATES;
    const parsed = JSON.parse(raw) as Partial<BudgetRates>;
    return {
      hhRates: parsed.hhRates ?? {},
      materialesPorTanque: Number(parsed.materialesPorTanque) || 0,
      equiposPorTanque: Number(parsed.equiposPorTanque) || 0,
      ndtExternosPorTanque: Number(parsed.ndtExternosPorTanque) || 0,
    };
  } catch {
    return DEFAULT_BUDGET_RATES;
  }
}

export function saveBudgetRates(next: BudgetRates): void {
  try {
    window.localStorage.setItem(BUDGET_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage error
  }
}

export function resetProcurementAndBudgetStorageToZero(): void {
  try {
    window.localStorage.setItem(PROCUREMENT_STORAGE_KEY, JSON.stringify({}));
    window.localStorage.setItem(BUDGET_STORAGE_KEY, JSON.stringify(DEFAULT_BUDGET_RATES));
    resetNormativeProcurementToZero();
    resetComputosPricingToZero();
  } catch {
    // Ignore storage error
  }
}

export function BudgetModuleView({
  programEpoch = 0,
  workOrders = WORK_ORDERS,
  fieldStateMap = {},
  onOpenComputosPdf,
  onLaunchFormats,
  onLaunchTestigos,
}: {
  programEpoch?: number;
  workOrders?: WorkOrder[];
  fieldStateMap?: FieldStateMap;
  onOpenComputosPdf?: () => void;
  onLaunchFormats?: (target: { chapterCode: string; partidaCode?: string }) => void;
  onLaunchTestigos?: (target: { chapterCode: string; partidaCode?: string }) => void;
} = {}) {
  const [budgetTab, setBudgetTab] = useState<'computos' | 'tarifas_hh'>('computos');
  const [rates, setRates] = useState<BudgetRates>(loadBudgetRates);

  // Access Gate State (session token held strictly in React memory)
  const [authMode, setAuthMode] = useState<ModuleAuthMode>('loading');
  const [resolvedApiBase, setResolvedApiBase] = useState<string>('/api/budget-auth');
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pinConfirmInput, setPinConfirmInput] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const loadBudgetAuthStatus = useCallback(async () => {
    setAuthMode('loading');
    setAuthError(null);
    const resolved = await resolveModuleAuthStatus('budget', '/api/budget-auth');
    setResolvedApiBase(resolved.resolvedBasePath);
    setAuthMode(resolved.mode);
  }, []);

  useEffect(() => {
    void loadBudgetAuthStatus();
  }, [loadBudgetAuthStatus]);

  const handleBudgetAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = pinInput.trim();
    if (!trimmed) {
      setAuthError('Ingresa la clave de acceso.');
      return;
    }

    const isClaimMode = authMode === 'needs_claim' || authMode === 'local_needs_claim';
    if (isClaimMode) {
      if (trimmed.length < 4) {
        setAuthError('La clave debe tener al menos 4 caracteres.');
        return;
      }
      if (!pinConfirmInput.trim() || pinConfirmInput.trim() !== trimmed) {
        setAuthError('Las claves ingresadas no coinciden.');
        return;
      }
    }

    setAuthSubmitting(true);
    setAuthError(null);

    try {
      if (authMode === 'local_needs_claim') {
        await saveLocalPasscodeVerifier('budget', trimmed);
        setAccessToken(createLocalSessionToken('budget'));
        setPinInput('');
        setPinConfirmInput('');
        setShowPin(false);
        setAuthError(null);
        return;
      }

      if (authMode === 'local_claimed') {
        const validLocal = await verifyLocalPasscode('budget', trimmed);
        if (!validLocal) {
          setAuthError('Clave incorrecta. Verifica e intenta nuevamente.');
          return;
        }
        setAccessToken(createLocalSessionToken('budget'));
        setPinInput('');
        setPinConfirmInput('');
        setShowPin(false);
        setAuthError(null);
        return;
      }

      const endpoint =
        authMode === 'needs_claim'
          ? `${resolvedApiBase}/claim`
          : `${resolvedApiBase}/verify`;
      const res = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ passcode: trimmed }),
      });

      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (!contentType.includes('application/json')) {
        const validLocal = await verifyLocalPasscode('budget', trimmed);
        if (validLocal) {
          setAccessToken(createLocalSessionToken('budget'));
          setPinInput('');
          setPinConfirmInput('');
          setShowPin(false);
          setAuthError(null);
          return;
        }
        const resolved = await resolveModuleAuthStatus('budget', '/api/budget-auth');
        setAuthMode(resolved.mode);
        setAuthError('Conexión con servidor no disponible. Usa verificación local.');
        return;
      }

      const data = (await res.json()) as {
        ok?: boolean;
        token?: string;
        error?: string;
      };

      if (!res.ok || !data.ok || !data.token) {
        if (res.status === 409 && authMode === 'needs_claim') {
          setAuthMode('configured_claimed');
          setAuthError('La clave ya fue registrada previamente. Ingrésala para desbloquear.');
        } else {
          setAuthError(data.error || 'Clave incorrecta. Verifica e intenta nuevamente.');
        }
        return;
      }

      void saveLocalPasscodeVerifier('budget', trimmed);
      setAccessToken(data.token);
      setPinInput('');
      setPinConfirmInput('');
      setShowPin(false);
      setAuthError(null);
    } catch {
      const validLocal = await verifyLocalPasscode('budget', trimmed);
      if (validLocal) {
        setAccessToken(createLocalSessionToken('budget'));
        setPinInput('');
        setPinConfirmInput('');
        setShowPin(false);
        setAuthError(null);
        return;
      }
      const resolved = await resolveModuleAuthStatus('budget', '/api/budget-auth');
      setAuthMode(resolved.mode);
      setAuthError('Sin conexión al servidor. Puedes continuar en modo local.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLockBudgetModule = () => {
    setAccessToken(null);
    setPinInput('');
    setPinConfirmInput('');
    setAuthError(null);
    setShowPin(false);
    void loadBudgetAuthStatus();
  };

  useEffect(() => {
    if (programEpoch > 0) {
      setRates(loadBudgetRates());
    }
  }, [programEpoch]);

  const saveRates = (next: BudgetRates) => {
    setRates(next);
    try {
      window.localStorage.setItem(BUDGET_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage error
    }
  };

  const handleHhRateChange = (especialidad: string, val: string) => {
    const num = Math.max(0, Number(val) || 0);
    saveRates({
      ...rates,
      hhRates: {
        ...rates.hhRates,
        [especialidad]: num,
      },
    });
  };

  const laborTotal1Tank = CONSOLIDATED_HH_ROWS.reduce((sum, row) => {
    const rate = rates.hhRates[row.especialidad] ?? 0;
    return sum + row.totalHh * rate;
  }, 0);

  const nonLaborTotal1Tank =
    rates.materialesPorTanque + rates.equiposPorTanque + rates.ndtExternosPorTanque;
  const total1Tank = laborTotal1Tank + nonLaborTotal1Tank;
  const tankCount = INSTITUTIONAL_META.tanques.length;
  const totalCampana = total1Tank * tankCount;

  const campaignExecStats = useMemo(() => {
    let totalPlannedHh = 0;
    let earnedHh = 0;
    let completedOt = 0;
    workOrders.forEach((wo) => {
      totalPlannedHh += wo.hh;
      const st = fieldStateMap[wo.otCode];
      const status = getOrderStatus(st);
      if (status === 'Completada') {
        completedOt += 1;
        earnedHh += wo.hh;
      } else if (status === 'En Ejecución') {
        const checkedCount = Object.values(st?.checkedSteps ?? {}).filter(Boolean).length;
        const partial = Math.min(0.85, checkedCount / 14);
        earnedHh += wo.hh * partial;
      }
    });
    const execRatio = totalPlannedHh > 0 ? earnedHh / totalPlannedHh : 0;
    return {
      completedOt,
      totalOt: workOrders.length,
      execPct: Math.round(execRatio * 100),
      earnedBudgetUsd: totalCampana * execRatio,
    };
  }, [workOrders, fieldStateMap, totalCampana]);

  if (!accessToken) {
    return (
      <div className="mx-auto flex min-h-[500px] max-w-md items-center justify-center py-6">
        <div className="w-full rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-5 flex flex-col items-center text-center">
            <OfficialLogo className="mb-3 h-10 w-auto" heightPx={38} />
            <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-full border border-sky-200 bg-sky-50 text-sky-800">
              <Lock className="h-5 w-5" />
            </div>
            <h2 className="text-base font-bold text-slate-900">
              Acceso Protegido · Presupuesto y Cómputos Métricos
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Cómputos Métricos GTEC-IM-ET-2023-009 (109 Partidas) y Tarifas HH EDT
            </p>
          </div>

          {authMode === 'loading' ? (
            <div className="flex flex-col items-center gap-2 py-6 text-xs text-slate-600">
              <Loader2 className="h-5 w-5 animate-spin text-sky-700" />
              <span>Verificando estado de seguridad...</span>
            </div>
          ) : (
            <form onSubmit={(e) => void handleBudgetAuthSubmit(e)} className="space-y-4">
              {authMode === 'needs_claim' && (
                <div className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-[11px] leading-relaxed text-sky-950">
                  <p className="font-bold">Configuración inicial de clave (1 sola vez)</p>
                  <p className="mt-0.5 text-sky-900">
                    Registra la clave de acceso del módulo (también puedes definir{' '}
                    <code className="font-mono font-semibold">BUDGET_ACCESS_PASSCODE</code> en Secrets). Se almacenará cifrada en el servidor y en este dispositivo.
                  </p>
                </div>
              )}

              {authMode === 'local_needs_claim' && (
                <div className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-[11px] leading-relaxed text-sky-950">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-bold">Modo autónomo / PWA (sin servidor)</p>
                    <button
                      type="button"
                      onClick={() => void loadBudgetAuthStatus()}
                      className="inline-flex shrink-0 items-center gap-1 rounded border border-sky-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-sky-900 hover:bg-sky-100"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Reintentar servidor</span>
                    </button>
                  </div>
                  <p className="mt-1 text-sky-900">
                    Define la clave de acceso para este dispositivo (se cifra con PBKDF2-SHA256 en tu navegador para operar offline o en app instalada).
                  </p>
                </div>
              )}

              {authMode === 'local_claimed' && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-700">
                  <span>Verificación local segura activa (modo sin conexión).</span>
                  <button
                    type="button"
                    onClick={() => void loadBudgetAuthStatus()}
                    className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-800 hover:bg-slate-100"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Servidor</span>
                  </button>
                </div>
              )}

              <div>
                <label
                  htmlFor="budget-access-pin"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  {authMode === 'needs_claim' || authMode === 'local_needs_claim'
                    ? 'Definir clave de acceso del módulo'
                    : 'Ingresa la clave de acceso'}
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="budget-access-pin"
                    type={showPin ? 'text' : 'password'}
                    inputMode="numeric"
                    autoComplete="off"
                    autoFocus
                    value={pinInput}
                    onChange={(e) => {
                      setPinInput(e.target.value);
                      if (authError) setAuthError(null);
                    }}
                    placeholder="Ingresa la clave numérica..."
                    className="w-full rounded-md border border-slate-300 bg-white py-2 pr-10 pl-9 font-mono text-sm font-semibold tracking-wider text-slate-900 focus:border-sky-700 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPin((s) => !s)}
                    aria-label={showPin ? 'Ocultar clave' : 'Mostrar clave'}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
                  >
                    {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {(authMode === 'needs_claim' || authMode === 'local_needs_claim') && (
                <div>
                  <label
                    htmlFor="budget-access-pin-confirm"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Confirmar clave de acceso
                  </label>
                  <input
                    id="budget-access-pin-confirm"
                    type={showPin ? 'text' : 'password'}
                    inputMode="numeric"
                    autoComplete="off"
                    value={pinConfirmInput}
                    onChange={(e) => {
                      setPinConfirmInput(e.target.value);
                      if (authError) setAuthError(null);
                    }}
                    placeholder="Repite la clave..."
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm font-semibold tracking-wider text-slate-900 focus:border-sky-700 focus:outline-none"
                  />
                </div>
              )}

              {authError && (
                <div
                  role="alert"
                  className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
                >
                  {authError}
                </div>
              )}

              <button
                type="submit"
                disabled={authSubmitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-sky-700 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-sky-800 disabled:opacity-60"
              >
                {authSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Verificando...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" />
                    <span>
                      {authMode === 'needs_claim' || authMode === 'local_needs_claim'
                        ? 'Guardar clave y abrir módulo'
                        : 'Desbloquear módulo'}
                    </span>
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-w-0 space-y-4">
      {/* Sub-navigation between Cómputos Métricos (109 partidas) & Tarifas HH EDT */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setBudgetTab('computos')}
            className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-bold transition-colors ${
              budgetTab === 'computos'
                ? 'bg-sky-700 text-white'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <ClipboardEdit className="h-3.5 w-3.5" />
            <span>Cómputos Métricos Oficiales (GTEC-IM-ET-2023-009 · 109 Partidas)</span>
          </button>
          <button
            type="button"
            onClick={() => setBudgetTab('tarifas_hh')}
            className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-bold transition-colors ${
              budgetTab === 'tarifas_hh'
                ? 'bg-sky-700 text-white'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <DollarSign className="h-3.5 w-3.5" />
            <span>Tarifas HH por Especialidad y Suministros EDT (3,536 HH)</span>
          </button>
        </div>

        <button
          type="button"
          onClick={handleLockBudgetModule}
          title="Bloquear módulo y requerir clave nuevamente"
          className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-800"
        >
          <Lock className="h-3.5 w-3.5" />
          <span>Bloquear</span>
        </button>
      </div>

      {budgetTab === 'computos' ? (
        <ComputosMetricosSection
          programEpoch={programEpoch}
          onOpenOfficialPdf={onOpenComputosPdf}
          onLaunchFormats={onLaunchFormats}
          onLaunchTestigos={onLaunchTestigos}
        />
      ) : (
        <>
      <section className="min-w-0 rounded-lg border border-sky-200 bg-sky-50 px-4 py-3.5 text-xs text-sky-950 sm:px-5">
        <div className="flex items-start gap-2.5">
          <DollarSign className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" />
          <div className="min-w-0">
            <span className="font-bold">
              Estructura Presupuestaria Auditada sobre HH Oficiales del EDT:
            </span>{' '}
            Los documentos normativos definen{' '}
            <span className="font-mono font-bold tabular-nums">
              {INSTITUTIONAL_META.hhTotalTanqueBase.toLocaleString('es-VE')} HH/tanque
            </span>{' '}
            ({INSTITUTIONAL_META.hhDirectasTanqueBase.toLocaleString('es-VE')} HH directas +{' '}
            {INSTITUTIONAL_META.hhPermObraTanqueBase.toLocaleString('es-VE')} HH permanencia) y{' '}
            <span className="font-mono font-bold tabular-nums">
              {INSTITUTIONAL_META.totalHhCampana.toLocaleString('es-VE')} HH
            </span>{' '}
            en las {INSTITUTIONAL_META.totalOrdenes} OT programadas ({24 * tankCount} OT Parada Mayor EDT +{' '}
            {8 * tankCount} OT Rutinas/CBM MM-MANT-API-001). Ingrese las tarifas contractuales de su empresa (USD/HH y
            partidas) para calcular el presupuesto total sin datos supuestos.
          </div>
        </div>
      </section>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="sgm-kpi-card">
          <div className="sgm-kpi-label">Mano de Obra (Base 3,536 HH / Tanque)</div>
          <div className="mt-1 break-words font-mono text-xl font-bold text-slate-900 tabular-nums sm:text-2xl">
            $ {laborTotal1Tank.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="mt-0.5 text-xs text-slate-600">Calculado por especialidad EDT</div>
        </div>

        <div className="sgm-kpi-card">
          <div className="sgm-kpi-label">Presupuesto Total / Tanque</div>
          <div className="mt-1 break-words font-mono text-xl font-bold text-sky-700 tabular-nums sm:text-2xl">
            $ {total1Tank.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="mt-0.5 text-xs text-slate-600">
            Incluye materiales, equipos y servicios NDT
          </div>
        </div>

        <div className="sgm-kpi-card">
          <div className="sgm-kpi-label">Proyección Campaña {tankCount} Tanques</div>
          <div className="mt-1 break-words font-mono text-xl font-bold text-emerald-700 tabular-nums sm:text-2xl">
            $ {totalCampana.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="mt-0.5 text-xs text-slate-600">
            T-23-01 a T-23-08 (~{INSTITUTIONAL_META.hhProyeccionCampanaEdt.toLocaleString('es-VE')} HH EDT)
          </div>
        </div>

        <div className="min-w-0 rounded-lg border border-indigo-200 bg-indigo-50/40 p-4">
          <div className="sgm-kpi-label text-indigo-800">
            Valor Ganado Ejecutado (EV en Campo)
          </div>
          <div className="mt-1 break-words font-mono text-xl font-bold text-indigo-700 tabular-nums sm:text-2xl">
            $ {campaignExecStats.earnedBudgetUsd.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="mt-0.5 text-xs text-indigo-900 tabular-nums">
            {campaignExecStats.execPct}% ejecutado · {campaignExecStats.completedOt}/{campaignExecStats.totalOt} OT
          </div>
        </div>
      </div>

      {/* Labor Rate Table */}
      <section className="sgm-card overflow-hidden">
        <div className="sgm-section-header">
          <h3 className="text-sm font-bold text-slate-900">
            Partida 1 · Mano de Obra Directa y Permanencia en Obra (HH Reales EDT)
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-xs">
            <thead>
              <tr className="sgm-table-head">
                <th className="px-4 py-2.5">Especialidad / Cargo</th>
                <th className="px-4 py-2.5 text-right">HH / Tanque</th>
                <th className="px-4 py-2.5 text-right">HH {tankCount} Tanques</th>
                <th className="px-4 py-2.5 text-right">Tarifa USD / HH</th>
                <th className="px-4 py-2.5 text-right">Subtotal 1 Tanque</th>
                <th className="px-4 py-2.5 text-right">Subtotal {tankCount} Tanques</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {CONSOLIDATED_HH_ROWS.map((row) => {
                const rate = rates.hhRates[row.especialidad] ?? 0;
                const sub1 = row.totalHh * rate;
                const subCamp = sub1 * tankCount;
                return (
                  <tr key={row.especialidad} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-semibold text-slate-900">
                      {row.especialidad}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono tabular-nums">
                      {row.totalHh.toLocaleString('es-VE')}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono text-slate-600 tabular-nums">
                      {(row.totalHh * tankCount).toLocaleString('es-VE')}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2 text-right">
                      <input
                        type="number"
                        min={0}
                        step="0.5"
                        value={rate || ''}
                        placeholder="0.00"
                        onChange={(e) => handleHhRateChange(row.especialidad, e.target.value)}
                        aria-label={`Tarifa USD por hora para ${row.especialidad}`}
                        className="w-24 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-right font-mono text-xs text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none"
                      />
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      $ {sub1.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono font-bold text-sky-700 tabular-nums">
                      $ {subCamp.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Materials / Equipment / NDT Partidas */}
      <section className="sgm-card sgm-card-body">
        <h3 className="text-sm font-bold text-slate-900">
          Partida 2 · Suministros, Equipos Mayores y Ensayos Especiales (Estimado por Tanque)
        </h3>
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Materiales ASTM / Pinturas / Sellos (USD / Tanque)
            </label>
            <input
              type="number"
              min={0}
              step="100"
              value={rates.materialesPorTanque || ''}
              placeholder="0.00"
              onChange={(e) =>
                saveRates({
                  ...rates,
                  materialesPorTanque: Math.max(0, Number(e.target.value) || 0),
                })
              }
              className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Equipos, Grúas, Compresores y Andamios (USD / Tanque)
            </label>
            <input
              type="number"
              min={0}
              step="100"
              value={rates.equiposPorTanque || ''}
              placeholder="0.00"
              onChange={(e) =>
                saveRates({
                  ...rates,
                  equiposPorTanque: Math.max(0, Number(e.target.value) || 0),
                })
              }
              className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Servicios NDT MFL / UT / Termografía / Disposición Lodos (USD / Tanque)
            </label>
            <input
              type="number"
              min={0}
              step="100"
              value={rates.ndtExternosPorTanque || ''}
              placeholder="0.00"
              onChange={(e) =>
                saveRates({
                  ...rates,
                  ndtExternosPorTanque: Math.max(0, Number(e.target.value) || 0),
                })
              }
              className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none"
            />
          </div>
        </div>
      </section>
        </>
      )}
    </div>
  );
}

/* ============================================================================
 * 5. PERSONNEL & CREWS MODULE VIEW (PERSONAL Y CUADRILLAS NIVELES I–V)
 * ============================================================================ */
export function PersonnelModuleView({ roster = [] }: { roster?: PersonnelMember[] }) {
  const membersByRole = useMemo(() => {
    const map = new Map<OrgChartRoleId, PersonnelMember[]>();
    ORG_CHART_NODES.forEach((n) => map.set(n.id, []));
    roster.forEach((m) => {
      const rId = m.orgRoleId ?? inferOrgRoleIdFromMember(m);
      const list = map.get(rId) ?? [];
      list.push(m);
      map.set(rId, list);
    });
    return map;
  }, [roster]);

  const totalDirect = CONSOLIDATED_HH_ROWS.reduce((s, r) => s + r.hhDirectas, 0);
  const totalPerm = CONSOLIDATED_HH_ROWS.reduce((s, r) => s + r.hhPermObra, 0);
  const totalBase = CONSOLIDATED_HH_ROWS.reduce((s, r) => s + r.totalHh, 0);

  return (
    <div className="min-w-0 space-y-4">
      <section className="sgm-card">
        <div className="sgm-section-header">
          <div className="flex items-center gap-2">
            <HardHat className="h-4 w-4 text-sky-700" />
            <h3 className="text-sm font-bold text-slate-900">
              Estructura Organizacional Mantenimiento Tanque ({ORG_CHART_NODES.length} Cargos Oficiales)
            </h3>
          </div>
        </div>
        <div className="divide-y divide-slate-200">
          {ORG_CHART_NODES.map((node) => {
            const assigned = membersByRole.get(node.id) ?? [];
            const parentTitle = node.reportsTo
              ? `Reporta a: ${ORG_CHART_NODE_BY_ID[node.reportsTo].shortTitle}`
              : 'Dirección General en Sitio';
            return (
              <div
                key={node.id}
                className="grid grid-cols-1 gap-2 px-4 py-3.5 sm:px-5 md:grid-cols-[240px_260px_1fr] md:items-baseline md:gap-4"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-sky-700">{node.title}</div>
                  <div className="text-[11px] text-slate-500">{parentTitle}</div>
                </div>
                <div className="min-w-0 text-xs font-bold text-slate-900">
                  {assigned.length > 0
                    ? assigned.map((m) => m.fullName).join(', ')
                    : 'Por asignar en Organigrama'}
                </div>
                <div className="min-w-0 text-xs leading-relaxed text-slate-700">{node.scope}</div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="sgm-card overflow-hidden">
        <div className="sgm-section-header">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-sky-700" />
            <h3 className="text-sm font-bold text-slate-900">
              Distribución de Personal y Horas-Hombre por Especialidad (Base Tanque y Campaña)
            </h3>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-xs">
            <thead>
              <tr className="sgm-table-head">
                <th className="px-4 py-2.5">Especialidad / Cargo</th>
                <th className="px-4 py-2.5 text-right">HH Directas</th>
                <th className="px-4 py-2.5 text-right">HH Permanencia</th>
                <th className="px-4 py-2.5 text-right">Total / Tanque</th>
                <th className="px-4 py-2.5 text-right">
                  Proyección {INSTITUTIONAL_META.tanques.length} Tanques
                </th>
                <th className="px-4 py-2.5">Responsabilidad Principal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {CONSOLIDATED_HH_ROWS.map((row) => (
                <tr key={row.especialidad} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-semibold text-slate-900">
                    {row.especialidad}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono tabular-nums">
                    {row.hhDirectas.toLocaleString('es-VE')}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono tabular-nums">
                    {row.hhPermObra.toLocaleString('es-VE')}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono font-bold text-slate-900 tabular-nums">
                    {row.totalHh.toLocaleString('es-VE')}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono font-semibold text-sky-700 tabular-nums">
                    {(row.totalHh * INSTITUTIONAL_META.tanques.length).toLocaleString('es-VE')}
                  </td>
                  <td className="px-4 py-2.5 text-slate-600">{row.notas}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-300 bg-slate-50 font-bold text-slate-900">
                <td className="px-4 py-3">TOTAL FUERZA LABORAL</td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums">
                  {totalDirect.toLocaleString('es-VE')} HH
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums">
                  {totalPerm.toLocaleString('es-VE')} HH
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums">
                  {totalBase.toLocaleString('es-VE')} HH
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-sky-700 tabular-nums">
                  {(totalBase * 3).toLocaleString('es-VE')} HH
                </td>
                <td className="px-4 py-3 font-medium text-slate-600">
                  Campaña Fast-Tracking +14 días
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </div>
  );
}

/* Re-export helper for unused warning avoidance */
export type { ActivityArchetype };
export { getOrderProgress };
