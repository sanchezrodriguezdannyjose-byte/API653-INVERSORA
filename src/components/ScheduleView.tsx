import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  GanttChartSquare,
  Layers,
  Printer,
  Search,
  Table2,
} from 'lucide-react';
import {
  ACTIVITY_ARCHETYPES,
  ActivityArchetype,
  INSTITUTIONAL_META,
  Modality,
  PHASE_GROUPS,
  PhaseId,
  TankId,
  WORK_ORDERS,
  WorkOrder,
  buildGanttMilestones,
  buildLevelsForArchetype,
  getCampaignEndDate,
  getTankWindowsForStart,
} from '../data/activitiesData';
import {
  EMPTY_ORDER_STATE,
  FieldStateMap,
  OrderStatus,
  evaluateOrderExpiry48h,
  getOrderProgress,
  getOrderStatus,
  resolveOrderAssignee,
} from '../types/fieldState';
import {
  MM001_PROGRAM_LABELS,
  MM001_SYSTEM_LABELS,
  MmProgramCode,
  MmSystemCode,
  resolveMm001Binding,
} from '../data/mmMantApi001Catalog';
import {
  FREQUENCY_NOMENCLATURE_MM001,
  MASTER_ANNUAL_MATRIX_MM001,
  OPERATING_PROCEDURES_MM001,
} from '../data/iso9001MaintenanceData';
import {
  Api653CalculatorContextTarget,
  TankApi653EvaluationsMap,
  resolveApi653LinkForArchetype,
  summarizeTankApi653Status,
} from '../utils/api653SystemIntegration';
import { OfficialLogo } from './OfficialLogo';
import { useComputosAlignment } from '../utils/computosAlignmentEngine';
import { ComputosScopeAlignmentPanel } from './modules/ComputosScopeAlignmentPanel';

interface ScheduleViewProps {
  fieldStateMap: FieldStateMap;
  archetypes?: ActivityArchetype[];
  workOrders?: WorkOrder[];
  programStartDate?: string;
  isProgramStarted?: boolean;
  tankApi653Evaluations?: TankApi653EvaluationsMap;
  onOpenApi653Calculator?: (target: Api653CalculatorContextTarget) => void;
  onSelectWorkOrder: (wo: WorkOrder, options?: { fullView?: boolean }) => void;
  onOpenComputosModule?: () => void;
}

type ScheduleSubView = 'tabla' | 'gantt' | 'anual_mm001' | 'alcance_computos' | 'contenido_completo';

const BASE_CAMPAIGN_DAYS = INSTITUTIONAL_META.totalCampanaDias;

export function ScheduleView({
  fieldStateMap,
  archetypes = ACTIVITY_ARCHETYPES,
  workOrders = WORK_ORDERS,
  programStartDate = INSTITUTIONAL_META.inicioCampana,
  isProgramStarted = true,
  tankApi653Evaluations,
  onOpenApi653Calculator,
  onSelectWorkOrder,
  onOpenComputosModule,
}: ScheduleViewProps) {
  const [subView, setSubView] = useState<ScheduleSubView>('tabla');
  const [tankFilter, setTankFilter] = useState<'Todos' | TankId>('Todos');
  const [phaseFilter, setPhaseFilter] = useState<'Todas' | PhaseId>('Todas');
  const [modalityFilter, setModalityFilter] = useState<'Todas' | Modality>('Todas');
  const [statusFilter, setStatusFilter] = useState<'Todos' | OrderStatus>('Todos');
  const [systemFilter, setSystemFilter] = useState<'Todos' | MmSystemCode>('Todos');
  const [mmProgramFilter, setMmProgramFilter] = useState<'Todos' | MmProgramCode>('Todos');
  const [chapterFilter, setChapterFilter] = useState<string>('Todos');
  const [query, setQuery] = useState<string>('');
  const computosAlignment = useComputosAlignment(archetypes, workOrders, fieldStateMap);
  const [fullContentScope, setFullContentScope] = useState<'total' | 'individual'>('total');
  const [totalSourceMode, setTotalSourceMode] = useState<'todas' | 'filtradas'>('filtradas');
  const [showAllFullCards, setShowAllFullCards] = useState<boolean>(false);
  const [individualOtCode, setIndividualOtCode] = useState<string>(
    workOrders[0]?.otCode ?? ''
  );

  const tankWindows = useMemo(
    () => getTankWindowsForStart(programStartDate),
    [programStartDate]
  );
  const campaignEndDate = useMemo(
    () => getCampaignEndDate(programStartDate),
    [programStartDate]
  );
  const ganttMilestones = useMemo(
    () => buildGanttMilestones(programStartDate),
    [programStartDate]
  );
  const totalCampaignDays = useMemo(
    () => Math.max(BASE_CAMPAIGN_DAYS, ...workOrders.map((w) => w.endDay)),
    [workOrders]
  );

  const archetypeByCode = useMemo(() => {
    const map = new Map<string, ActivityArchetype>();
    archetypes.forEach((a) => map.set(a.code, a));
    return map;
  }, [archetypes]);

  const filteredOrders = useMemo(() => {
    const q = query.trim().toLowerCase();
    return workOrders.filter((wo) => {
      if (tankFilter !== 'Todos' && wo.tank !== tankFilter) return false;
      if (phaseFilter !== 'Todas' && wo.phaseId !== phaseFilter) return false;
      if (modalityFilter !== 'Todas' && wo.modality !== modalityFilter) return false;

      const mm = resolveMm001Binding(wo.archetypeCode, {
        phaseId: wo.phaseId,
        modality: wo.modality,
        name: wo.name,
        mmSystemGroup: wo.mmSystemGroup,
        mmProgramCodes: wo.mmProgramCodes,
        mmFrequencyCode: wo.mmFrequencyCode,
      });
      if (systemFilter !== 'Todos' && mm.mmSystemGroup !== systemFilter) return false;
      if (mmProgramFilter !== 'Todos' && !mm.mmProgramCodes.includes(mmProgramFilter)) {
        return false;
      }

      const compSummary = computosAlignment.getArchetypeSummary(wo.archetypeCode, wo.phaseId);
      if (chapterFilter !== 'Todos' && !compSummary.chapterCodes.includes(chapterFilter)) {
        return false;
      }

      const status = getOrderStatus(fieldStateMap[wo.otCode]);
      if (statusFilter !== 'Todos' && status !== statusFilter) return false;

      if (!q) return true;
      return (
        wo.otCode.toLowerCase().includes(q) ||
        wo.name.toLowerCase().includes(q) ||
        wo.permisoSiaho.toLowerCase().includes(q) ||
        wo.norma.toLowerCase().includes(q) ||
        wo.edt.toLowerCase().includes(q) ||
        wo.tank.toLowerCase().includes(q) ||
        compSummary.chapterCodes.some((c) => `cap. ${c}`.includes(q) || c.includes(q)) ||
        compSummary.samplePartidaCodes.some((p) => p.toLowerCase().includes(q)) ||
        mm.mmProgramCodes.some((c) => c.toLowerCase().includes(q)) ||
        mm.mmSopSection.toLowerCase().includes(q) ||
        mm.mmSystemGroup.toLowerCase().includes(q)
      );
    });
  }, [
    workOrders,
    tankFilter,
    phaseFilter,
    modalityFilter,
    statusFilter,
    systemFilter,
    mmProgramFilter,
    chapterFilter,
    computosAlignment,
    query,
    fieldStateMap,
  ]);

  const totalFilteredHh = useMemo(
    () => filteredOrders.reduce((acc, wo) => acc + wo.hh, 0),
    [filteredOrders]
  );

  const modalityCounts = useMemo(() => {
    let prev = 0;
    let pred = 0;
    workOrders.forEach((wo) => {
      if (wo.modality === 'Preventivo') prev += 1;
      else if (wo.modality === 'Predictivo') pred += 1;
    });
    return { prev, pred };
  }, [workOrders]);

  const tankOrderCounts = useMemo(() => {
    const counts = {} as Record<TankId, number>;
    INSTITUTIONAL_META.tanques.forEach((t) => {
      counts[t] = 0;
    });
    const q = query.trim().toLowerCase();
    workOrders.forEach((wo) => {
      if (phaseFilter !== 'Todas' && wo.phaseId !== phaseFilter) return;
      if (modalityFilter !== 'Todas' && wo.modality !== modalityFilter) return;
      const mm = resolveMm001Binding(wo.archetypeCode, {
        phaseId: wo.phaseId,
        modality: wo.modality,
        name: wo.name,
        mmSystemGroup: wo.mmSystemGroup,
        mmProgramCodes: wo.mmProgramCodes,
        mmFrequencyCode: wo.mmFrequencyCode,
      });
      if (systemFilter !== 'Todos' && mm.mmSystemGroup !== systemFilter) return;
      if (mmProgramFilter !== 'Todos' && !mm.mmProgramCodes.includes(mmProgramFilter)) return;
      const status = getOrderStatus(fieldStateMap[wo.otCode]);
      if (statusFilter !== 'Todos' && status !== statusFilter) return;
      if (
        q &&
        !(
          wo.otCode.toLowerCase().includes(q) ||
          wo.name.toLowerCase().includes(q) ||
          wo.permisoSiaho.toLowerCase().includes(q) ||
          wo.norma.toLowerCase().includes(q) ||
          wo.edt.toLowerCase().includes(q) ||
          wo.tank.toLowerCase().includes(q) ||
          mm.mmProgramCodes.some((c) => c.toLowerCase().includes(q)) ||
          mm.mmSopSection.toLowerCase().includes(q) ||
          mm.mmSystemGroup.toLowerCase().includes(q)
        )
      ) {
        return;
      }
      counts[wo.tank] = (counts[wo.tank] ?? 0) + 1;
    });
    return counts;
  }, [
    workOrders,
    phaseFilter,
    modalityFilter,
    systemFilter,
    mmProgramFilter,
    statusFilter,
    query,
    fieldStateMap,
  ]);

  return (
    <div className="min-w-0 space-y-4">
      {/* Control Header */}
      <section className="sgm-card sgm-card-body">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <OfficialLogo
              className="h-9 w-auto"
              frameClassName="px-1.5 py-0.5"
              heightPx={34}
            />
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-sky-800">
                {INSTITUTIONAL_META.empresa} · RIF {INSTITUTIONAL_META.rif} · FORMATO OT ISO 9001 / API 653
              </div>
              <h2 className="mt-0.5 text-sm font-bold text-slate-900">
                Órdenes de Trabajo y Cronograma Maestro ({workOrders.length} OT · Fast-Tracking +14 Días)
              </h2>
              <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
                Campaña {programStartDate} → {campaignEndDate} · Mostrando{' '}
                <span className="font-bold text-slate-900">{filteredOrders.length}</span> de{' '}
                {workOrders.length} OT · Carga filtrada:{' '}
                <span className="font-bold text-sky-700">
                  {totalFilteredHh.toLocaleString('es-VE')} HH
                </span>{' '}
                · Alineado a{' '}
                <span className="font-semibold text-sky-800">
                  {computosAlignment.totalChapters} cap. / {computosAlignment.totalPartidas} partidas
                </span>
              </p>
            </div>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-md border border-slate-300 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => setSubView('tabla')}
                className={`inline-flex items-center gap-1.5 rounded px-3 py-1 text-xs font-semibold transition-colors ${
                  subView === 'tabla'
                    ? 'bg-sky-700 text-white'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                <Table2 className="h-3.5 w-3.5" />
                Tabla {workOrders.length} OT
              </button>
              <button
                type="button"
                onClick={() => setSubView('gantt')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded px-3 py-1 text-xs font-semibold transition-colors ${
                  subView === 'gantt'
                    ? 'bg-sky-700 text-white'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                <GanttChartSquare className="h-3.5 w-3.5" />
                Gantt Días 1–{totalCampaignDays}
              </button>
              <button
                type="button"
                onClick={() => setSubView('anual_mm001')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded px-3 py-1 text-xs font-semibold transition-colors ${
                  subView === 'anual_mm001'
                    ? 'bg-indigo-700 text-white'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                <CalendarDays className="h-3.5 w-3.5" />
                Programa Anual M1–M12 (MM-001)
              </button>
              <button
                type="button"
                onClick={() => setSubView('alcance_computos')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded px-3 py-1 text-xs font-semibold transition-colors tabular-nums ${
                  subView === 'alcance_computos'
                    ? 'bg-sky-700 text-white'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                <Table2 className="h-3.5 w-3.5" />
                Alcance Cómputos ({computosAlignment.totalPartidas})
              </button>
              <button
                type="button"
                onClick={() => setSubView('contenido_completo')}
                title="Ver todo el contenido completo del total de las OT o de una OT individual"
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded px-3 py-1 text-xs font-semibold transition-colors ${
                  subView === 'contenido_completo'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                Contenido Completo OT
              </button>
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="no-print mt-4 grid grid-cols-1 gap-2.5 border-t border-slate-200 pt-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
          <div className="relative min-w-0 xl:col-span-2">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar OT, PT-, EDT, MEC-01, SOP..."
              className="w-full min-w-0 rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
            />
          </div>

          <select
            value={tankFilter}
            onChange={(e) => setTankFilter(e.target.value as 'Todos' | TankId)}
            aria-label="Filtrar por tanque"
            className="w-full min-w-0 cursor-pointer rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 transition-[border-color,box-shadow,background-color] duration-200 hover:border-sky-500 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
          >
            <option value="Todos">Todos los Tanques ({workOrders.length} OT)</option>
            {INSTITUTIONAL_META.tanques.map((t) => (
              <option key={t} value={t}>
                {tankWindows[t].label}
              </option>
            ))}
          </select>

          <select
            value={phaseFilter}
            onChange={(e) => setPhaseFilter(e.target.value as 'Todas' | PhaseId)}
            aria-label="Filtrar por fase"
            className="w-full min-w-0 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-sky-600 focus:outline-none"
          >
            <option value="Todas">Todas las Fases EDT</option>
            {PHASE_GROUPS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.roman} — {p.shortTitle}
              </option>
            ))}
          </select>

          <select
            value={modalityFilter}
            onChange={(e) => setModalityFilter(e.target.value as 'Todas' | Modality)}
            aria-label="Filtrar por modalidad"
            className="w-full min-w-0 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-sky-600 focus:outline-none"
          >
            <option value="Todas">Todas las Modalidades</option>
            <option value="Preventivo">Preventivo ({modalityCounts.prev} OT)</option>
            <option value="Predictivo">Predictivo ({modalityCounts.pred} OT)</option>
          </select>

          <select
            value={systemFilter}
            onChange={(e) => setSystemFilter(e.target.value as 'Todos' | MmSystemCode)}
            aria-label="Filtrar por sistema MM-MANT-API-001"
            className="w-full min-w-0 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-sky-600 focus:outline-none"
          >
            <option value="Todos">Todos Sistemas MM-001</option>
            {(Object.keys(MM001_SYSTEM_LABELS) as MmSystemCode[]).map((sys) => (
              <option key={sys} value={sys}>
                {sys}
              </option>
            ))}
          </select>

          <select
            value={chapterFilter}
            onChange={(e) => setChapterFilter(e.target.value)}
            aria-label="Filtrar OT por capítulo de Cómputos Métricos"
            className="w-full min-w-0 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-sky-600 focus:outline-none"
          >
            <option value="Todos">Cap. Cómputos (6.1–6.20)</option>
            {computosAlignment.chapters.map((ch) => (
              <option key={ch.codigo} value={ch.codigo}>
                Cap. {ch.codigo} ({ch.items.length} part.)
              </option>
            ))}
          </select>

          <div className="flex gap-2">
            <select
              value={mmProgramFilter}
              onChange={(e) => setMmProgramFilter(e.target.value as 'Todos' | MmProgramCode)}
              aria-label="Filtrar por programa MM-MANT-API-001"
              className="w-full min-w-0 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-sky-600 focus:outline-none"
            >
              <option value="Todos">Prog. MM-001</option>
              {(Object.keys(MM001_PROGRAM_LABELS) as MmProgramCode[]).map((prog) => (
                <option key={prog} value={prog}>
                  {prog}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'Todos' | OrderStatus)}
              aria-label="Filtrar por estado de avance"
              className="w-full min-w-0 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-sky-600 focus:outline-none"
            >
              <option value="Todos">Estado</option>
              <option value="Programada">Programada</option>
              <option value="En Ejecución">En Ejecución</option>
              <option value="Completada">Completada</option>
            </select>
          </div>
        </div>
      </section>

      {/* Sub-View 1: Table */}
      {subView === 'tabla' && (
        <section className="sgm-card overflow-hidden print:overflow-visible print:border-slate-300">
          <div className="overflow-x-auto print:overflow-visible">
            <table className="w-full min-w-[980px] border-collapse text-left text-xs print:min-w-0 print:text-[10px]">
              <thead>
                <tr className="sgm-table-head">
                  <th className="px-4 py-2.5">Código OT</th>
                  <th className="px-4 py-2.5">Tanque</th>
                  <th className="px-4 py-2.5">Fase / EDT</th>
                  <th className="px-4 py-2.5">Actividad Programada</th>
                  <th className="px-4 py-2.5">Modalidad</th>
                  <th className="px-4 py-2.5">Inicio → Fin</th>
                  <th className="px-4 py-2.5 text-right">HH</th>
                  <th className="px-4 py-2.5">Permiso SIAHO</th>
                  <th className="px-4 py-2.5">Estado</th>
                  <th className="no-print px-4 py-2.5 text-right">Ficha</th>
                </tr>
              </thead>
              <tbody key={`table-tank-${tankFilter}`} className="animate-tank-content-fade divide-y divide-slate-200">
                {filteredOrders.map((wo) => {
                  const state = fieldStateMap[wo.otCode];
                  const status = getOrderStatus(state);
                  const exp48 = evaluateOrderExpiry48h(wo, state, new Date(), isProgramStarted);
                  const mm = resolveMm001Binding(wo.archetypeCode, {
                    phaseId: wo.phaseId,
                    modality: wo.modality,
                    name: wo.name,
                    mmSystemGroup: wo.mmSystemGroup,
                    mmProgramCodes: wo.mmProgramCodes,
                    mmFrequencyCode: wo.mmFrequencyCode,
                  });
                  return (
                    <tr
                      key={wo.otCode}
                      onClick={() => onSelectWorkOrder(wo)}
                      className={`cursor-pointer transition-colors ${
                        exp48.isExpiringUnder48h
                          ? 'border-l-4 border-l-red-600 bg-red-50/75 hover:bg-red-100/70'
                          : 'hover:bg-sky-50/50'
                      }`}
                    >
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono font-bold text-sky-700">
                        <div className="flex flex-col gap-0.5">
                          <span className={exp48.isExpiringUnder48h ? 'text-red-800' : 'text-sky-700'}>
                            {wo.otCode}
                          </span>
                          {exp48.isExpiringUnder48h && (
                            <span className="inline-flex w-fit rounded bg-red-600 px-1.5 py-0.5 text-[9px] font-bold text-white tabular-nums">
                              {exp48.urgencyLabel}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono font-semibold text-slate-900">
                        {wo.tank}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-slate-600 tabular-nums">
                        <div>{wo.phaseLabel}</div>
                        <div className="font-mono text-[10px] font-semibold text-indigo-700">
                          {mm.mmSystemGroup}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 font-medium text-slate-900">
                        <div>{wo.name}</div>
                        {(() => {
                          const comp = computosAlignment.getArchetypeSummary(
                            wo.archetypeCode,
                            wo.phaseId
                          );
                          if (comp.chapterCodes.length === 0) return null;
                          return (
                            <div
                              className={`mt-0.5 font-mono text-[10px] tabular-nums ${
                                comp.newPartidasCount > 0 ? 'font-bold text-amber-800' : 'font-medium text-sky-800'
                              }`}
                              title={comp.samplePartidaCodes.length > 0 ? `Ej. partidas: ${comp.samplePartidaCodes.join(', ')}` : undefined}
                            >
                              {comp.label}
                              {comp.newPartidasCount > 0 && ` (+${comp.newPartidasCount} nueva${comp.newPartidasCount === 1 ? '' : 's'})`}
                            </div>
                          );
                        })()}
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[10px] font-semibold text-indigo-800">
                          <span>
                            {mm.mmProgramCodes.join(' / ')} · {mm.mmSopSection} · {mm.mmFrequencyCode}
                          </span>
                          {(() => {
                            const arch = archetypeByCode.get(wo.archetypeCode);
                            const apiLink = resolveApi653LinkForArchetype(
                              arch ?? {
                                code: wo.archetypeCode,
                                edt: wo.edt,
                                norma: wo.norma,
                                formatoNormativo: '',
                                name: wo.name,
                              }
                            );
                            if (!apiLink.isApplicable) return null;
                            const tankRec = tankApi653Evaluations?.[wo.tank];
                            const summary = tankRec ? summarizeTankApi653Status(tankRec) : null;
                            const statusLabel = summary?.status ?? 'PENDIENTE';
                            const pillClass =
                              statusLabel === 'CUMPLE'
                                ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                                : statusLabel === 'ADVERTENCIA'
                                  ? 'border-amber-300 bg-amber-50 text-amber-900'
                                  : statusLabel === 'NO CUMPLE'
                                    ? 'border-rose-300 bg-rose-50 text-rose-900'
                                    : 'border-sky-300 bg-sky-50 text-sky-900';
                            return onOpenApi653Calculator ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onOpenApi653Calculator({
                                    tankId: wo.tank,
                                    initialStep: apiLink.primaryStep,
                                    otCode: wo.otCode,
                                    archetypeCode: wo.archetypeCode,
                                    formatCode: arch?.formatoNormativo,
                                    sourceLabel: `OT ${wo.otCode}`,
                                  });
                                }}
                                title={`Abrir Calculadora API 653 (Paso ${apiLink.primaryStep}) para ${wo.tank}`}
                                className={`no-print inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[9.5px] font-bold transition-colors hover:opacity-85 ${pillClass}`}
                              >
                                API 653 · P{apiLink.primaryStep} ({statusLabel})
                              </button>
                            ) : (
                              <span
                                className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[9.5px] font-bold ${pillClass}`}
                              >
                                API 653 · P{apiLink.primaryStep} ({statusLabel})
                              </span>
                            );
                          })()}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5">
                        <span
                          className={`font-semibold ${
                            wo.modality === 'Predictivo'
                              ? 'text-indigo-700'
                              : 'text-sky-700'
                          }`}
                        >
                          {wo.modality}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono text-slate-700 tabular-nums">
                        {wo.startDate === wo.endDate
                          ? wo.startDate
                          : `${wo.startDate} → ${wo.endDate}`}
                        <span className="ml-1.5 text-[11px] text-slate-400">
                          (D{wo.startDay}
                          {wo.endDay !== wo.startDay ? `–${wo.endDay}` : ''})
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        {wo.hh}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5">
                        <span className="font-mono text-slate-800">{wo.permisoSiaho}</span>
                        <div className="text-[11px] text-slate-500">{wo.permitType}</div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5">
                        <span
                          className={`font-semibold ${
                            status === 'Completada'
                              ? 'text-emerald-700'
                              : status === 'En Ejecución'
                                ? 'text-sky-700'
                                : 'text-slate-500'
                          }`}
                        >
                          {status}
                        </span>
                      </td>
                      <td className="no-print whitespace-nowrap px-4 py-2.5 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectWorkOrder(wo);
                            }}
                            className="inline-flex items-center gap-1 font-semibold text-sky-700 hover:text-sky-900"
                          >
                            Abrir <ArrowUpRight className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectWorkOrder(wo, { fullView: true });
                            }}
                            title={`Ver contenido completo de ${wo.otCode}`}
                            className="inline-flex items-center gap-1 rounded border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-800 hover:bg-indigo-100"
                          >
                            <Layers className="h-3 w-3" />
                            Completa
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredOrders.length === 0 && (
                  <tr>
                    <td colSpan={10} className="px-4 py-8 text-center text-xs text-slate-500">
                      No hay órdenes programadas que coincidan con los filtros seleccionados.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Sub-View 2: Fast-Tracking Gantt Timeline */}
      {subView === 'gantt' && (
        <section className="sgm-card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs sm:px-5">
            <div className="font-semibold text-slate-800">
              Línea de Tiempo Fast-Tracking (Días 1–{totalCampaignDays} · {programStartDate} → {campaignEndDate})
            </div>
            <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-sky-700" /> Preventivo
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-indigo-600" /> Predictivo
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-600" /> Completada
              </span>
            </div>
          </div>

          {/* Quick Tank Isolation Selector for Gantt */}
          <div className="no-print flex flex-col gap-2 border-b border-slate-200 bg-white px-4 py-2.5 sm:px-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                Filtro Rápido por Tanque (Gantt)
              </span>
              {tankFilter !== 'Todos' && (
                <div
                  key={`isolated-${tankFilter}`}
                  className="animate-filter-chip-in flex flex-wrap items-center gap-2 text-[11px] text-sky-900 tabular-nums"
                >
                  <span className="font-semibold">
                    Tanque aislado: <span className="font-mono font-bold">{tankFilter}</span> · Ventana:{' '}
                    {tankWindows[tankFilter].ventanaInicio} → {tankWindows[tankFilter].ventanaFin} (+
                    {tankWindows[tankFilter].desfaseDias}d) · {filteredOrders.length} OT ·{' '}
                    {totalFilteredHh.toLocaleString('es-VE')} HH
                  </span>
                  <button
                    type="button"
                    onClick={() => setTankFilter('Todos')}
                    className="sgm-tank-filter-btn whitespace-nowrap rounded border border-sky-300 bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-800 hover:bg-sky-100"
                  >
                    Ver todos
                  </button>
                </div>
              )}
            </div>

            <div
              role="group"
              aria-label="Selector rápido de tanque en cronograma Gantt"
              className="flex flex-wrap items-center gap-1.5"
            >
              <button
                type="button"
                onClick={() => setTankFilter('Todos')}
                aria-pressed={tankFilter === 'Todos'}
                className={`sgm-tank-filter-btn whitespace-nowrap rounded-md border px-2.5 py-1 font-mono text-[11px] font-semibold tabular-nums ${
                  tankFilter === 'Todos'
                    ? 'border-slate-900 bg-slate-900 text-white shadow-sm'
                    : 'border-slate-300 bg-slate-50 text-slate-700 hover:border-sky-600 hover:text-sky-800'
                }`}
              >
                Todos (
                {INSTITUTIONAL_META.tanques.reduce((acc, t) => acc + (tankOrderCounts[t] ?? 0), 0)})
              </button>
              {INSTITUTIONAL_META.tanques.map((t) => {
                const active = tankFilter === t;
                const count = tankOrderCounts[t] ?? 0;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTankFilter(active ? 'Todos' : t)}
                    aria-pressed={active}
                    title={`Aislar actividades de ${t} (${tankWindows[t].ventanaInicio} → ${tankWindows[t].ventanaFin})`}
                    className={`sgm-tank-filter-btn whitespace-nowrap rounded-md border px-2.5 py-1 font-mono text-[11px] font-semibold tabular-nums ${
                      active
                        ? 'border-sky-700 bg-sky-700 text-white shadow-[0_6px_14px_-4px_rgba(3,105,161,0.45)] ring-2 ring-sky-200'
                        : 'border-slate-300 bg-white text-slate-700 hover:border-sky-600 hover:bg-sky-50 hover:text-sky-800'
                    }`}
                  >
                    {t} ({count})
                  </button>
                );
              })}
            </div>
          </div>

          <div className="overflow-x-auto">
            <div className="min-w-[960px]">
              {/* Timeline header */}
              <div className="grid grid-cols-[270px_1fr] border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-600">
                <div className="border-r border-slate-200 px-4 py-2">
                  Orden / Tanque / EDT
                </div>
                <div className="relative h-8">
                  {ganttMilestones.map((m) => (
                    <div
                      key={m.day}
                      style={{
                        left: `${((m.day - 1) / totalCampaignDays) * 100}%`,
                      }}
                      className="absolute top-0 bottom-0 border-l border-slate-200 px-1.5 py-2 font-mono text-[10px] tabular-nums"
                    >
                      {m.label}
                    </div>
                  ))}
                </div>
              </div>

              {/* Gantt Rows */}
              <div key={`gantt-tank-${tankFilter}`} className="animate-tank-content-fade divide-y divide-slate-200">
                {filteredOrders.map((wo) => {
                  const arch = archetypeByCode.get(wo.archetypeCode);
                  const status = getOrderStatus(fieldStateMap[wo.otCode]);
                  const leftPct = ((wo.startDay - 1) / totalCampaignDays) * 100;
                  const widthPct = Math.max(
                    (wo.days / totalCampaignDays) * 100,
                    1.2
                  );

                  const barColor =
                    status === 'Completada'
                      ? 'bg-emerald-600'
                      : wo.modality === 'Predictivo'
                        ? 'bg-indigo-600'
                        : 'bg-sky-700';

                  return (
                    <div
                      key={wo.otCode}
                      onClick={() => onSelectWorkOrder(wo)}
                      className="grid cursor-pointer grid-cols-[270px_1fr] items-center transition-colors hover:bg-sky-50/50"
                    >
                      <div className="truncate border-r border-slate-200 px-4 py-2 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold text-slate-900">
                            {wo.otCode}
                          </span>
                          <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                            {wo.days}d · {wo.hh}HH
                          </span>
                        </div>
                        <div className="truncate text-[11px] text-slate-600">
                          {arch?.shortName ?? wo.name}
                        </div>
                        <div className="truncate font-mono text-[10px] font-semibold text-indigo-700">
                          {resolveMm001Binding(wo.archetypeCode, {
                            phaseId: wo.phaseId,
                            modality: wo.modality,
                            name: wo.name,
                            mmSystemGroup: wo.mmSystemGroup,
                            mmProgramCodes: wo.mmProgramCodes,
                            mmFrequencyCode: wo.mmFrequencyCode,
                          }).mmProgramCodes.join('/')} · {wo.mmFrequencyCode ?? 'PM'}
                        </div>
                      </div>

                      <div className="relative h-9 px-1">
                        <div
                          style={{
                            left: `${leftPct}%`,
                            width: `${widthPct}%`,
                          }}
                          title={`${wo.otCode}: ${wo.startDate} → ${wo.endDate} (${wo.days}d)`}
                          className={`absolute top-2 h-5 rounded ${barColor} flex items-center overflow-hidden px-1.5 text-[10px] font-mono font-semibold text-white tabular-nums`}
                        >
                          {wo.days >= 3 ? `D${wo.startDay}–${wo.endDay}` : `D${wo.startDay}`}
                        </div>
                      </div>
                    </div>
                  );
                })}
                {filteredOrders.length === 0 && (
                  <div className="px-4 py-8 text-center text-xs text-slate-500">
                    No hay órdenes en el cronograma para los filtros actuales.
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Sub-View 3: Programa Anual M1-M12 (MM-MANT-API-001) */}
      {subView === 'anual_mm001' && (
        <section className="min-w-0 space-y-4">
          <div className="sgm-card sgm-card-body">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Programa Maestro Anual M1–M12 (MM-MANT-API-001) Vinculado a Órdenes de Trabajo
                </h3>
                <p className="mt-0.5 text-xs text-slate-600">
                  Cada código del programa anual enlaza directamente con las {workOrders.length} OT
                  ejecutables en campo (
                  {tankFilter === 'Todos'
                    ? `abre frente ${INSTITUTIONAL_META.tanques[0]} o tanque activo`
                    : `frente ${tankFilter}`}
                  ).
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {FREQUENCY_NOMENCLATURE_MM001.map((f) => (
                  <span
                    key={f.code}
                    title={f.description}
                    className="rounded border border-indigo-200 bg-indigo-50 px-2 py-0.5 font-mono text-[10px] font-bold text-indigo-900"
                  >
                    {f.code}: {f.label} ({f.interval})
                  </span>
                ))}
              </div>
            </div>

            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[1040px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                    <th className="px-3 py-2">Código</th>
                    <th className="px-3 py-2">Sistema / Equipo</th>
                    <th className="px-3 py-2">Actividad Programada</th>
                    {['M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7', 'M8', 'M9', 'M10', 'M11', 'M12'].map(
                      (m) => (
                        <th key={m} className="px-1.5 py-2 text-center font-mono">
                          {m}
                        </th>
                      )
                    )}
                    <th className="px-3 py-2">OT Vinculadas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {MASTER_ANNUAL_MATRIX_MM001.filter(
                    (row) => mmProgramFilter === 'Todos' || row.code === mmProgramFilter
                  ).map((row) => {
                    const preferredTank: TankId =
                      tankFilter !== 'Todos' ? tankFilter : INSTITUTIONAL_META.tanques[0];
                    return (
                      <tr key={row.code} className="hover:bg-slate-50">
                        <td className="whitespace-nowrap px-3 py-2.5 font-mono font-bold text-indigo-800">
                          {row.code}
                        </td>
                        <td className="px-3 py-2.5 text-slate-700">
                          <div className="font-semibold text-slate-900">{row.sistemaEquipo}</div>
                          <div className="text-[10px] text-slate-500">{row.disciplina}</div>
                        </td>
                        <td className="px-3 py-2.5 text-slate-800">{row.actividad}</td>
                        {row.months.map((cell, idx) => (
                          <td
                            key={idx}
                            className={`whitespace-nowrap px-1.5 py-2.5 text-center font-mono text-[10px] font-bold ${
                              cell === '—'
                                ? 'text-slate-300'
                                : cell.includes('PM')
                                  ? 'bg-amber-50 text-amber-800'
                                  : cell.includes('S')
                                    ? 'bg-rose-50 text-rose-800'
                                    : 'bg-sky-50 text-sky-800'
                            }`}
                          >
                            {cell}
                          </td>
                        ))}
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap gap-1">
                            {row.linkedOtCodes.map((archCode) => {
                              const targetWo =
                                workOrders.find(
                                  (w) =>
                                    w.archetypeCode === archCode && w.tank === preferredTank
                                ) ?? workOrders.find((w) => w.archetypeCode === archCode);
                              if (!targetWo) return null;
                              return (
                                <button
                                  key={archCode}
                                  type="button"
                                  onClick={() => onSelectWorkOrder(targetWo)}
                                  title={`Abrir ${targetWo.otCode} (${targetWo.tank})`}
                                  className="inline-flex items-center gap-0.5 rounded border border-sky-300 bg-sky-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-800 transition-colors hover:bg-sky-700 hover:text-white"
                                >
                                  {archCode}
                                  <ArrowUpRight className="h-2.5 w-2.5" />
                                </button>
                              );
                            })}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}
      {/* Sub-View 4: Contenido Completo (Total de las OT o Individual) */}
      {subView === 'contenido_completo' && (() => {
        const totalSourceOrders =
          totalSourceMode === 'todas' ? workOrders : filteredOrders;
        const selectedIndividualOrder =
          workOrders.find((w) => w.otCode === individualOtCode) ??
          filteredOrders[0] ??
          workOrders[0] ??
          null;
        const selectedIndividualIdx = selectedIndividualOrder
          ? workOrders.findIndex((w) => w.otCode === selectedIndividualOrder.otCode)
          : -1;

        const ordersToRender =
          fullContentScope === 'individual'
            ? selectedIndividualOrder
              ? [selectedIndividualOrder]
              : []
            : showAllFullCards
              ? totalSourceOrders
              : totalSourceOrders.slice(0, 12);

        return (
          <section className="min-w-0 space-y-4">
            {/* Control Strip for Full Content View */}
            <div className="sgm-card sgm-card-body no-print flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-md border border-slate-300 bg-slate-50 p-0.5">
                  <button
                    type="button"
                    onClick={() => setFullContentScope('total')}
                    className={`rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
                      fullContentScope === 'total'
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-700 hover:text-slate-900'
                    }`}
                  >
                    Total de las OT ({totalSourceOrders.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFullContentScope('individual')}
                    className={`rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
                      fullContentScope === 'individual'
                        ? 'bg-sky-700 text-white'
                        : 'text-slate-700 hover:text-slate-900'
                    }`}
                  >
                    OT Individual
                  </button>
                </div>

                {fullContentScope === 'total' ? (
                  <div className="inline-flex rounded-md border border-slate-200 bg-white p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setTotalSourceMode('filtradas')}
                      className={`rounded px-2.5 py-1 font-semibold ${
                        totalSourceMode === 'filtradas'
                          ? 'bg-sky-100 text-sky-900'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Según filtros ({filteredOrders.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setTotalSourceMode('todas')}
                      className={`rounded px-2.5 py-1 font-semibold ${
                        totalSourceMode === 'todas'
                          ? 'bg-sky-100 text-sky-900'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Total Global ({workOrders.length} OT)
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={selectedIndividualIdx <= 0}
                      onClick={() => {
                        if (selectedIndividualIdx > 0) {
                          setIndividualOtCode(workOrders[selectedIndividualIdx - 1].otCode);
                        }
                      }}
                      className="inline-flex h-8 w-8 items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                      aria-label="OT anterior"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <select
                      aria-label="Seleccionar OT individual para ver contenido completo"
                      value={selectedIndividualOrder?.otCode ?? ''}
                      onChange={(e) => setIndividualOtCode(e.target.value)}
                      className="max-w-[340px] rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-900 focus:border-sky-600 focus:outline-none"
                    >
                      {workOrders.map((w) => (
                        <option key={w.otCode} value={w.otCode}>
                          {w.otCode} ({w.tank}) · {w.name.slice(0, 48)}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={
                        selectedIndividualIdx < 0 ||
                        selectedIndividualIdx >= workOrders.length - 1
                      }
                      onClick={() => {
                        if (
                          selectedIndividualIdx >= 0 &&
                          selectedIndividualIdx < workOrders.length - 1
                        ) {
                          setIndividualOtCode(workOrders[selectedIndividualIdx + 1].otCode);
                        }
                      }}
                      className="inline-flex h-8 w-8 items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                      aria-label="Siguiente OT"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {fullContentScope === 'total' && totalSourceOrders.length > 12 && (
                  <button
                    type="button"
                    onClick={() => setShowAllFullCards((prev) => !prev)}
                    className="rounded-md border border-indigo-300 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-900 hover:bg-indigo-100"
                  >
                    {showAllFullCards
                      ? `Contraer a 12 de ${totalSourceOrders.length}`
                      : `Mostrar todas las ${totalSourceOrders.length} OT completas`}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-sky-600 hover:text-sky-700"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Imprimir Vista
                </button>
              </div>
            </div>

            {ordersToRender.length === 0 ? (
              <div className="sgm-card p-8 text-center text-xs text-slate-500">
                No hay órdenes de trabajo para mostrar con los filtros actuales.
              </div>
            ) : (
              <div className="space-y-4">
                {ordersToRender.map((wo) => {
                  const arch = archetypeByCode.get(wo.archetypeCode);
                  const state = fieldStateMap[wo.otCode] ?? EMPTY_ORDER_STATE;
                  const status = getOrderStatus(state);
                  const levels = arch ? buildLevelsForArchetype(arch) : [];
                  const progress = arch
                    ? getOrderProgress(arch, state)
                    : { checked: 0, total: 0, signatures: 0 };
                  const progressPct =
                    progress.total > 0
                      ? Math.round((progress.checked / progress.total) * 100)
                      : 0;
                  const assignee = resolveOrderAssignee(wo, state);
                  const mm = resolveMm001Binding(wo.archetypeCode, {
                    phaseId: wo.phaseId,
                    modality: wo.modality,
                    name: wo.name,
                    mmSystemGroup: wo.mmSystemGroup,
                    mmProgramCodes: wo.mmProgramCodes,
                    mmFrequencyCode: wo.mmFrequencyCode,
                  });
                  const sop =
                    OPERATING_PROCEDURES_MM001.find((s) => s.id === mm.mmSopId) ?? null;

                  return (
                    <article
                      key={wo.otCode}
                      className="sgm-card overflow-hidden border-slate-300"
                    >
                      {/* OT Card Top Banner — Cajetín Institucional Normativo */}
                      <div className="flex flex-col gap-3 border-b-2 border-slate-900 bg-slate-900 px-4 py-3 text-white sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                          <OfficialLogo
                            className="h-9 w-auto"
                            frameClassName="px-1.5 py-0.5"
                            heightPx={34}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                              ORDEN DE TRABAJO (OT) · {INSTITUTIONAL_META.empresa} · RIF{' '}
                              {INSTITUTIONAL_META.rif}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                              <span className="rounded bg-sky-600 px-2 py-0.5 font-bold text-white">
                                {wo.otCode}
                              </span>
                              <span className="font-bold text-sky-300">{wo.tank}</span>
                              <span className="text-slate-400">·</span>
                              <span className="text-slate-200">EDT {wo.edt}</span>
                              <span className="text-slate-400">·</span>
                              <span className="text-slate-200">
                                {arch?.formatoNormativo ?? wo.formatoNormativo} (REV-01)
                              </span>
                              <span className="text-slate-400">·</span>
                              <span className="text-indigo-300">
                                {mm.mmProgramCodes.join(' / ')} ({mm.mmSopSection})
                              </span>
                              <span className="text-slate-400">·</span>
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                  status === 'Completada'
                                    ? 'bg-emerald-600 text-white'
                                    : status === 'En Ejecución'
                                      ? 'bg-sky-500 text-white'
                                      : 'bg-slate-700 text-slate-200'
                                }`}
                              >
                                {status} ({progressPct}%)
                              </span>
                            </div>
                            <h3 className="mt-1 text-sm font-bold text-white">{wo.name}</h3>
                          </div>
                        </div>

                        <div className="no-print flex shrink-0 items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectWorkOrder(wo, { fullView: true })}
                            className="inline-flex items-center gap-1 rounded bg-sky-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-sky-500"
                          >
                            Abrir Ficha Interactiva
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Core Technical Metadata Grid */}
                      <div className="grid grid-cols-2 divide-x divide-y divide-slate-200 border-b border-slate-200 bg-slate-50 text-xs sm:grid-cols-3 lg:grid-cols-6">
                        <div className="px-3.5 py-2">
                          <div className="text-[10px] font-bold uppercase text-slate-500">
                            Fase / Modalidad
                          </div>
                          <div className="mt-0.5 font-semibold text-slate-900">
                            {wo.phaseLabel} · {wo.modality} ({wo.priority})
                          </div>
                        </div>
                        <div className="px-3.5 py-2">
                          <div className="text-[10px] font-bold uppercase text-slate-500">
                            Norma / Formato
                          </div>
                          <div className="mt-0.5 font-semibold text-slate-900">
                            {wo.norma} ·{' '}
                            <span className="font-mono text-sky-800">
                              {arch?.formatoNormativo ?? wo.formatoNormativo}
                            </span>
                          </div>
                        </div>
                        <div className="px-3.5 py-2">
                          <div className="text-[10px] font-bold uppercase text-slate-500">
                            Ventana (Días {wo.startDay}–{wo.endDay})
                          </div>
                          <div className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                            {wo.startDate} → {wo.endDate} ({wo.days}d)
                          </div>
                        </div>
                        <div className="px-3.5 py-2">
                          <div className="text-[10px] font-bold uppercase text-slate-500">
                            Carga HH / Personal
                          </div>
                          <div className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                            {wo.hh} HH · {wo.headcount} pers. ({wo.turno})
                          </div>
                        </div>
                        <div className="px-3.5 py-2">
                          <div className="text-[10px] font-bold uppercase text-slate-500">
                            Cuadrilla / Responsable
                          </div>
                          <div className="mt-0.5 font-semibold text-slate-900">
                            {wo.cuadrilla} · {assignee.userName}
                          </div>
                        </div>
                        <div className="px-3.5 py-2">
                          <div className="text-[10px] font-bold uppercase text-slate-500">
                            Permiso SIAHO
                          </div>
                          <div className="mt-0.5 font-mono font-semibold text-amber-900">
                            {wo.permisoSiaho} ({wo.permitType})
                          </div>
                        </div>
                      </div>

                      {/* Complete Details Body */}
                      <div className="space-y-4 p-4 text-xs">
                        {/* MM-001 & SOP */}
                        <div className="rounded-lg border border-indigo-200 bg-indigo-50/50 p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2 font-bold text-indigo-950">
                            <span>
                              Manual Maestro MM-MANT-API-001 · {mm.mmSystemLabel} · Frecuencia:{' '}
                              {mm.mmFrequencyCode} ({mm.mmFrequencyLabel})
                            </span>
                            {arch && (
                              <span className="font-mono text-[11px] text-slate-600">
                                Precedencias: {arch.predecessors}
                              </span>
                            )}
                          </div>
                          {sop && (
                            <div className="mt-2 grid grid-cols-1 gap-2 border-t border-indigo-200 pt-2 md:grid-cols-2">
                              <div>
                                <div className="text-[10px] font-bold uppercase text-indigo-900">
                                  {sop.sectionNum} · {sop.title}
                                </div>
                                <ul className="mt-1 space-y-0.5 text-[11px] text-slate-800">
                                  {sop.steps.map((s, idx) => (
                                    <li key={idx}>
                                      <strong>{s.stepTitle}:</strong> {s.detail}
                                    </li>
                                  ))}
                                </ul>
                              </div>
                              <div>
                                <div className="text-[10px] font-bold uppercase text-indigo-900">
                                  Umbrales Predictivos y Regla SIAHO
                                </div>
                                <ul className="mt-1 space-y-0.5 text-[11px] text-slate-800">
                                  {mm.mpdThresholds.map((th, i) => (
                                    <li key={i}>• {th}</li>
                                  ))}
                                </ul>
                                <p className="mt-1 text-[11px] font-medium text-amber-950">
                                  <strong>SIAHO:</strong> {mm.siahoMmRule}
                                </p>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Procedure Levels I–V */}
                        {levels.length > 0 && (
                          <div>
                            <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-700">
                              Procedimiento Operativo Completo (Niveles I–V) — {progress.checked}/
                              {progress.total} Pasos
                            </div>
                            <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">
                              {levels.map((lvl, lIdx) => (
                                <div
                                  key={lvl.levelNum}
                                  className="rounded-lg border border-slate-200 bg-slate-50/70 p-3"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-mono text-[10px] font-bold uppercase text-sky-700">
                                      {lvl.levelNum}
                                    </span>
                                    <span className="text-[10px] font-semibold text-slate-500">
                                      EPP: {lvl.epp}
                                    </span>
                                  </div>
                                  <div className="mt-0.5 font-bold text-slate-900">
                                    {lvl.levelTitle}
                                  </div>
                                  <ol className="mt-1.5 space-y-1 text-[11px] text-slate-700">
                                    {lvl.steps.map((st, sIdx) => {
                                      const done = Boolean(
                                        state.checkedSteps[`${lIdx}-${sIdx}`]
                                      );
                                      return (
                                        <li key={sIdx} className="flex items-start gap-1.5">
                                          <span
                                            className={`mt-0.5 inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border text-[9px] font-bold ${
                                              done
                                                ? 'border-emerald-600 bg-emerald-600 text-white'
                                                : 'border-slate-300 bg-white text-slate-400'
                                            }`}
                                          >
                                            {done ? <Check className="h-2.5 w-2.5" /> : sIdx + 1}
                                          </span>
                                          <span className={done ? 'line-through opacity-75' : ''}>
                                            {st}
                                          </span>
                                        </li>
                                      );
                                    })}
                                  </ol>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Resources, SIAHO & QA/QC */}
                        {arch && (
                          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-3">
                            <div className="rounded-lg border border-slate-200 bg-white p-3">
                              <div className="text-[10px] font-bold uppercase text-slate-500">
                                Equipos y Herramientas
                              </div>
                              <p className="mt-1 text-[11px] text-slate-800">
                                <strong>Equipos:</strong> {arch.equipos}
                              </p>
                              <p className="mt-1 text-[11px] text-slate-800">
                                <strong>Herramientas:</strong> {arch.herramientas}
                              </p>
                            </div>
                            <div className="rounded-lg border border-slate-200 bg-white p-3">
                              <div className="text-[10px] font-bold uppercase text-slate-500">
                                Instrumentos, Materiales y EPP
                              </div>
                              <p className="mt-1 text-[11px] text-slate-800">
                                <strong>Instrumentos:</strong> {arch.instrumentos}
                              </p>
                              <p className="mt-1 text-[11px] text-slate-800">
                                <strong>Materiales:</strong> {arch.materiales}
                              </p>
                              <p className="mt-1 text-[11px] text-slate-800">
                                <strong>EPP:</strong> {arch.eppEspecializado}
                              </p>
                            </div>
                            <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-3">
                              <div className="text-[10px] font-bold uppercase text-amber-900">
                                Límites SIAHO, QA/QC y Firmas ({progress.signatures}/4)
                              </div>
                              <p className="mt-1 text-[11px] text-amber-950">
                                <strong>SIAHO:</strong> {arch.limitesSiaho}
                              </p>
                              <p className="mt-1 text-[11px] text-slate-900">
                                <strong>Criterio QA/QC:</strong> {arch.criterioQaQc}
                              </p>
                              {state.notes.trim() && (
                                <p className="mt-1 rounded border border-slate-200 bg-white p-1.5 text-[11px] text-slate-700">
                                  <strong>Bitácora:</strong> {state.notes}
                                </p>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {fullContentScope === 'total' &&
              !showAllFullCards &&
              totalSourceOrders.length > 12 && (
                <div className="no-print flex justify-center">
                  <button
                    type="button"
                    onClick={() => setShowAllFullCards(true)}
                    className="rounded-lg bg-slate-900 px-5 py-2.5 text-xs font-bold text-white shadow hover:bg-slate-800"
                  >
                    Cargar todas las {totalSourceOrders.length} OT completas (mostrando 12 de{' '}
                    {totalSourceOrders.length})
                  </button>
                </div>
              )}
          </section>
        );
      })()}

      {subView === 'alcance_computos' && (
        <ComputosScopeAlignmentPanel
          context="ordenes"
          chapterRows={computosAlignment.chapterRows}
          totalPartidas={computosAlignment.totalPartidas}
          basePartidasCount={computosAlignment.basePartidasCount}
          newPartidasCount={computosAlignment.newPartidasCount}
          totalArchetypes={archetypes.length}
          coveredArchetypesCount={computosAlignment.coveredArchetypesCount}
          totalWorkOrders={workOrders.length}
          totalHh={workOrders.reduce((acc, w) => acc + w.hh, 0)}
          activeChapterFilter={chapterFilter}
          onApplyChapterFilter={(chap) => {
            setChapterFilter(chap);
            if (chap !== 'Todos') setSubView('tabla');
          }}
          onSelectArchetype={(arch) => {
            const matchingWo = workOrders.find((w) => w.archetypeCode === arch.code);
            if (matchingWo) onSelectWorkOrder(matchingWo);
          }}
          onOpenComputosModule={onOpenComputosModule}
        />
      )}
    </div>
  );
}
