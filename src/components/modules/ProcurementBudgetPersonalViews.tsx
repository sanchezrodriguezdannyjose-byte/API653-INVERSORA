import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import jsQR from 'jsqr';
import QRCode from 'qrcode';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowUpRight,
  BellRing,
  Calculator,
  CalendarClock,
  Camera,
  Check,
  CheckCircle2,
  ClipboardEdit,
  DollarSign,
  HardHat,
  ImageUp,
  PackageCheck,
  PackagePlus,
  Plus,
  QrCode,
  Search,
  ShoppingCart,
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
import { FieldStateMap, getOrderProgress, getOrderStatus } from '../../types/fieldState';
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
  resolveApi653LinkForArchetype,
  summarizeTankApi653Status,
} from '../../utils/api653SystemIntegration';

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
}

export function TanksModuleView({
  fieldStateMap,
  workOrders = WORK_ORDERS,
  programStartDate = INSTITUTIONAL_META.inicioCampana,
  tankApi653Evaluations,
  onSelectWorkOrder,
  onOpenApi653Calculator,
}: TanksModuleViewProps) {
  const [activeTank, setActiveTank] = useState<TankId>('T-2303');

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
        <div className="flex flex-col gap-1 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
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
          <span className="text-[11px] font-medium text-slate-500">
            Seleccione un tanque arriba para cambiar de vista
          </span>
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
                                  tankId: preferredTank ?? 'T-2303',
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

export interface ProcurementModuleViewProps {
  workOrders?: WorkOrder[];
  fieldStateMap?: FieldStateMap;
  inventoryEval?: ReturnType<typeof evaluateConsumablesInventory>;
  logEntries?: DailyConsumptionLogEntry[];
  programEpoch?: number;
  onLogConsumption?: (entry: Omit<DailyConsumptionLogEntry, 'id' | 'createdAt'>) => void;
  onDeleteConsumptionLog?: (id: string) => void;
  onUpdateReorderPoint?: (consumableId: string, nextReorderPoint: number) => void;
  onReceiveRestock?: (consumableId: string, addedQty: number) => void;
}

export function ProcurementModuleView({
  workOrders = WORK_ORDERS,
  fieldStateMap = {},
  inventoryEval: externalInventoryEval,
  logEntries: externalLogEntries,
  programEpoch = 0,
  onLogConsumption,
  onDeleteConsumptionLog,
  onUpdateReorderPoint,
  onReceiveRestock,
}: ProcurementModuleViewProps = {}) {
  const [activeSubView, setActiveSubView] = useState<
    'inventario' | 'qr_recepcion' | 'sugerencias' | 'ordenes'
  >('inventario');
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

  const todayLocalYmd = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
  }, []);

  const [logDateYmd, setLogDateYmd] = useState<string>(todayLocalYmd);
  const [logTank, setLogTank] = useState<TankId>('T-2303');
  const [logOtCode, setLogOtCode] = useState<string>('OT-2303-P11');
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
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 font-mono text-[11px] font-bold text-emerald-900">
                  <Check className="h-3 w-3" />
                  Inventario en Rango Óptimo
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
              Control en tiempo real contra consumibles críticos (mínimo punto de pedido y stock
              máximo) ·{' '}
              <span className="font-semibold text-emerald-700">
                {procuredCount} / {procurementItems.length} requisiciones OC validadas
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap rounded-md border border-slate-300 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => setActiveSubView('inventario')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded px-3 py-1.5 text-xs font-bold transition-colors ${
                  activeSubView === 'inventario'
                    ? 'bg-sky-700 text-white'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                <span>Inventario &amp; Alertas</span>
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
                placeholder="Buscar electrodo, disco, químico, OC..."
                className="sgm-input pl-8"
              />
            </div>
          </div>
        </div>
      </section>

      {activeSubView === 'inventario' ? (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          {/* Left 8 cols: Critical Consumables Reorder Table */}
          <section className="sgm-card overflow-hidden xl:col-span-8">
            <div className="sgm-section-header">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-900">
                  Stock Crítico vs Punto de Pedido (Descuento por Bitácora)
                </h4>
                <p className="text-[11px] text-slate-500">
                  Cuando el inventario cae por debajo del punto de pedido se activa el badge rojo de reposición urgente.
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
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] border-collapse text-left text-xs">
                <thead>
                  <tr className="sgm-table-head">
                    <th className="px-3.5 py-2.5">Consumible Crítico</th>
                    <th className="px-3.5 py-2.5 text-right">Cons. Bitácora</th>
                    <th className="px-3.5 py-2.5 text-right">Stock Actual</th>
                    <th className="px-3.5 py-2.5 text-right">Punto Pedido</th>
                    <th className="px-3.5 py-2.5 text-center">Estado Alerta</th>
                    <th className="px-3.5 py-2.5 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredConsumables.map((item) => (
                    <tr
                      key={item.def.id}
                      className={
                        item.isBelowReorderPoint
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

                      <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-mono tabular-nums">
                        <div className="font-bold text-slate-900">
                          {item.totalConsumed} {item.def.unit}
                        </div>
                        <div className="text-[10.5px] text-slate-500">
                          Prom 30d: {item.avgDailyBurn30d} {item.def.unit}/d · Hoy {item.todayBurn}
                        </div>
                      </td>

                      <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-mono tabular-nums">
                        <div
                          className={`text-sm font-bold ${
                            item.isBelowReorderPoint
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
                              item.isBelowReorderPoint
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

                      <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-mono tabular-nums">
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

                      <td className="whitespace-nowrap px-3.5 py-2.5 text-center">
                        {item.isBelowReorderPoint ? (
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
  } catch {
    // Ignore storage error
  }
}

export function BudgetModuleView({
  programEpoch = 0,
  workOrders = WORK_ORDERS,
  fieldStateMap = {},
}: {
  programEpoch?: number;
  workOrders?: WorkOrder[];
  fieldStateMap?: FieldStateMap;
} = {}) {
  const [rates, setRates] = useState<BudgetRates>(loadBudgetRates);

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
  const total3Tanks = total1Tank * 3;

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
      earnedBudgetUsd: total3Tanks * execRatio,
    };
  }, [workOrders, fieldStateMap, total3Tanks]);

  return (
    <div className="min-w-0 space-y-4">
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
            en las {INSTITUTIONAL_META.totalOrdenes} OT programadas (72 OT Parada Mayor EDT + 24 OT
            Rutinas/CBM MM-MANT-API-001). Ingrese las tarifas contractuales de su empresa (USD/HH y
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
          <div className="sgm-kpi-label">Proyección Campaña 3 Tanques</div>
          <div className="mt-1 break-words font-mono text-xl font-bold text-emerald-700 tabular-nums sm:text-2xl">
            $ {total3Tanks.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="mt-0.5 text-xs text-slate-600">
            T-2303 · T-2208 · T-2209 (~10,608 HH EDT)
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
                <th className="px-4 py-2.5 text-right">HH 3 Tanques</th>
                <th className="px-4 py-2.5 text-right">Tarifa USD / HH</th>
                <th className="px-4 py-2.5 text-right">Subtotal 1 Tanque</th>
                <th className="px-4 py-2.5 text-right">Subtotal 3 Tanques</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {CONSOLIDATED_HH_ROWS.map((row) => {
                const rate = rates.hhRates[row.especialidad] ?? 0;
                const sub1 = row.totalHh * rate;
                const sub3 = sub1 * 3;
                return (
                  <tr key={row.especialidad} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-semibold text-slate-900">
                      {row.especialidad}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono tabular-nums">
                      {row.totalHh.toLocaleString('es-VE')}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono text-slate-600 tabular-nums">
                      {(row.totalHh * 3).toLocaleString('es-VE')}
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
                      $ {sub3.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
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
    </div>
  );
}

/* ============================================================================
 * 5. PERSONNEL & CREWS MODULE VIEW (PERSONAL Y CUADRILLAS NIVELES I–V)
 * ============================================================================ */
export function PersonnelModuleView() {
  const levelsOverview = [
    {
      nivel: 'Nivel I · Dirección Técnica',
      cargo: INSTITUTIONAL_META.residente,
      alcance:
        'Autorización de ruta crítica Fast-Tracking, aprobación técnica API 653 / ASME y firma de cierre DOC-SGM-653-2026.',
    },
    {
      nivel: 'Nivel II · Seguridad SIAHO',
      cargo: 'Supervisor SIAHO y Control Atmosférico',
      alcance:
        'Emisión diaria de Permisos de Trabajo (Frío / Caliente / Confinado / Altura), ART y monitoreo continuo LEL/O₂/H₂S/CO.',
    },
    {
      nivel: 'Nivel III · Control de Calidad',
      cargo: 'Inspectores QA/QC (API 653 / Nivel II–III NDT)',
      alcance:
        'Testificación de MFL, UT, MT, PT, DFT, Holiday Test, Vacuum Box y compilación de Dossier As-Built.',
    },
    {
      nivel: 'Nivel IV · Supervisión y Especialistas',
      cargo: 'Supervisores de Frente, Soldadores 6G, Tuberos, Arenadores y Pintores',
      alcance:
        'Ejecución directa en campo conforme a procedimientos calificados (WPS/PQR, SSPC-SP10, API 650/653).',
    },
    {
      nivel: 'Nivel V · Apoyo y Logística',
      cargo: 'Ayudantes Técnicos y Vigías Exteriores',
      alcance:
        'Bitácora de ingreso a espacios confinados, control de herramientas (FME), contención secundaria y orden en frente.',
    },
  ];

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
              Estructura Jerárquica Operativa (Niveles I–V)
            </h3>
          </div>
        </div>
        <div className="divide-y divide-slate-200">
          {levelsOverview.map((lvl) => (
            <div
              key={lvl.nivel}
              className="grid grid-cols-1 gap-2 px-4 py-3.5 sm:px-5 md:grid-cols-[240px_260px_1fr] md:items-baseline md:gap-4"
            >
              <div className="min-w-0 text-xs font-bold text-sky-700">{lvl.nivel}</div>
              <div className="min-w-0 text-xs font-bold text-slate-900">{lvl.cargo}</div>
              <div className="min-w-0 text-xs leading-relaxed text-slate-700">{lvl.alcance}</div>
            </div>
          ))}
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
                <th className="px-4 py-2.5 text-right">Proyección 3 Tanques</th>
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
                    {(row.totalHh * 3).toLocaleString('es-VE')}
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
