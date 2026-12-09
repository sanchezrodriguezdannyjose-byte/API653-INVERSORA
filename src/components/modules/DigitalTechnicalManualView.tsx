import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Cog,
  ExternalLink,
  FileCheck2,
  FileText,
  Gauge,
  Layers,
  Plus,
  Printer,
  Search,
  ShieldAlert,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  ActivityArchetype,
  INSTITUTIONAL_META,
  Modality,
  PHASE_GROUPS,
  PhaseId,
  TankId,
  WorkOrder,
  buildLevelsForArchetype,
} from '../../data/activitiesData';
import { getGtecChaptersForArchetype } from '../../data/gtecCorrectiveIntegration';
import {
  AssetSystemGroup,
  COMPLEMENTARY_MAINTENANCE_TASKS,
  ComplementaryMaintenanceTask,
  ComponentBreakdownSpec,
  EFFICIENCY_PILLARS,
  EfficiencyPillarSpec,
  FREQUENCY_NOMENCLATURE_MM001,
  ISO_9001_CLAUSES,
  ISO_9001_DOC_META,
  Iso9001ClauseSpec,
  MASTER_ANNUAL_MATRIX_MM001,
  METROLOGY_REQUIREMENTS,
  MPD_NDT_PROGRAM_MM001,
  MasterAnnualMatrixRow,
  OPERATING_PROCEDURES_MM001,
  OperatingProcedureMmSpec,
  SYSTEM_COMPONENTS,
} from '../../data/iso9001MaintenanceData';
import {
  CustomActivityRecord,
  EMPTY_ORDER_STATE,
  FieldStateMap,
  getOrderProgress,
  getOrderStatus,
} from '../../types/fieldState';
import { DesignerCredit } from '../DesignerCredit';

export type ManualSectionTab =
  | 'activities'
  | 'annual_sop'
  | 'components'
  | 'complementary'
  | 'iso_clauses'
  | 'efficiency_metrology';

type ExternalPopupState =
  | { kind: 'activity'; code: string }
  | { kind: 'sop'; id: string }
  | { kind: 'component'; id: string }
  | { kind: 'complementary'; id: string }
  | { kind: 'clause'; clause: string }
  | { kind: 'pillar'; id: string }
  | null;

interface DigitalTechnicalManualViewProps {
  archetypes: ActivityArchetype[];
  workOrders: WorkOrder[];
  fieldStateMap: FieldStateMap;
  programStartDate: string;
  onSelectArchetype?: (arch: ActivityArchetype, tank?: TankId) => void;
  onOpenAddActivity?: (defaultModality?: Modality) => void;
  onDeleteCustomActivity?: (code: string) => void;
  onOpenExport: () => void;
  onOpenPdfModal?: () => void;
  onPopupOpenChange?: (isOpen: boolean) => void;
  suppressPopupEscape?: boolean;
}

function isCustomActivity(arch: ActivityArchetype): arch is CustomActivityRecord {
  return 'isCustom' in arch && (arch as CustomActivityRecord).isCustom === true;
}

function modalityTextColor(mod: Modality): string {
  if (mod === 'Preventivo') return 'text-sky-700';
  if (mod === 'Predictivo') return 'text-amber-700';
  return 'text-rose-700';
}

function matrixCellBadge(code: string): string {
  if (code === '—') return 'text-slate-300';
  if (code.includes('PM')) return 'bg-rose-100 text-rose-900 font-bold';
  if (code.includes('A')) return 'bg-purple-100 text-purple-900 font-bold';
  if (code.includes('SM')) return 'bg-amber-100 text-amber-900 font-bold';
  if (code.includes('T')) return 'bg-emerald-100 text-emerald-900 font-bold';
  if (code.includes('S')) return 'bg-sky-100 text-sky-900 font-bold';
  return 'bg-slate-100 text-slate-800 font-semibold';
}

const MONTH_HEADERS = ['M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7', 'M8', 'M9', 'M10', 'M11', 'M12'] as const;

export function DigitalTechnicalManualView({
  archetypes,
  workOrders,
  fieldStateMap,
  programStartDate,
  onSelectArchetype,
  onOpenAddActivity,
  onDeleteCustomActivity,
  onOpenExport,
  onOpenPdfModal,
  onPopupOpenChange,
  suppressPopupEscape = false,
}: DigitalTechnicalManualViewProps) {
  const [activeTab, setActiveTab] = useState<ManualSectionTab>('activities');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [phaseFilter, setPhaseFilter] = useState<'Todas' | PhaseId | 'PERSONALIZADAS'>('Todas');
  const [modalityFilter, setModalityFilter] = useState<'Todas' | Modality>('Todas');
  const [componentFilter, setComponentFilter] = useState<string>('Todos');
  const [systemGroupFilter, setSystemGroupFilter] = useState<'Todos' | AssetSystemGroup>('Todos');
  const [disciplineFilter, setDisciplineFilter] = useState<'Todas' | MasterAnnualMatrixRow['disciplina']>('Todas');
  const [quickSelectCode, setQuickSelectCode] = useState<string>('');
  const [popup, setPopup] = useState<ExternalPopupState>(null);

  useEffect(() => {
    onPopupOpenChange?.(popup !== null);
  }, [popup, onPopupOpenChange]);

  useEffect(() => {
    return () => onPopupOpenChange?.(false);
  }, [onPopupOpenChange]);

  // Keep popup synchronized if an activity is deleted permanently while open
  useEffect(() => {
    if (popup?.kind === 'activity') {
      const stillExists = archetypes.some((a) => a.code === popup.code);
      if (!stillExists) {
        setPopup(null);
      }
    }
  }, [archetypes, popup]);

  useEffect(() => {
    if (!popup || suppressPopupEscape) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setPopup(null);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [popup, suppressPopupEscape]);

  const archetypeByCode = useMemo(
    () => new Map(archetypes.map((a) => [a.code, a])),
    [archetypes]
  );

  const customCount = useMemo(
    () => archetypes.filter((a) => isCustomActivity(a)).length,
    [archetypes]
  );

  const liveStats = useMemo(() => {
    const totalOt = workOrders.length;
    const totalHh = workOrders.reduce((sum, w) => sum + w.hh, 0);
    let completed = 0;
    let earnedHh = 0;

    for (const wo of workOrders) {
      const st = fieldStateMap[wo.otCode] ?? EMPTY_ORDER_STATE;
      if (getOrderStatus(st) === 'Completada') completed += 1;
      const arch = archetypeByCode.get(wo.archetypeCode);
      if (arch) {
        const prog = getOrderProgress(arch, st);
        const pct = prog.total > 0 ? prog.checked / prog.total : 0;
        earnedHh += wo.hh * pct;
      }
    }

    return {
      totalOt,
      totalHh,
      completed,
      pctGlobal: totalHh > 0 ? Math.round((earnedHh / totalHh) * 100) : 0,
    };
  }, [workOrders, archetypeByCode, fieldStateMap]);

  const q = searchQuery.trim().toLowerCase();

  const filteredActivities = useMemo(() => {
    return archetypes.filter((arch) => {
      const custom = isCustomActivity(arch);
      if (phaseFilter === 'PERSONALIZADAS' && !custom) return false;
      if (phaseFilter !== 'Todas' && phaseFilter !== 'PERSONALIZADAS' && arch.phaseId !== phaseFilter) {
        return false;
      }
      if (modalityFilter !== 'Todas' && arch.modality !== modalityFilter) return false;
      if (!q) return true;
      return [
        arch.code,
        arch.edt,
        arch.name,
        arch.shortName,
        arch.phaseLabel,
        arch.norma,
        arch.formatoNormativo,
        arch.equipos,
        arch.herramientas,
        arch.instrumentos,
        arch.materiales,
        arch.criterioQaQc,
        ...arch.nivel4Steps,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [archetypes, phaseFilter, modalityFilter, q]);

  const filteredComponents = useMemo(() => {
    return SYSTEM_COMPONENTS.filter((comp) => {
      if (systemGroupFilter !== 'Todos' && comp.systemGroup !== systemGroupFilter) return false;
      if (componentFilter !== 'Todos' && comp.id !== componentFilter) return false;
      if (!q) return true;
      return [
        comp.code,
        comp.systemGroup,
        ...comp.mmProgramCodes,
        comp.name,
        comp.category,
        comp.applicableStandards,
        ...comp.subcomponents,
        ...comp.failureModes,
        ...comp.complementaryMaintenances,
        comp.inspectionAndAcceptance,
        comp.metrologyAndTools,
        comp.criticalSparesAndMaterials,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [systemGroupFilter, componentFilter, q]);

  const filteredMatrixRows = useMemo(() => {
    return MASTER_ANNUAL_MATRIX_MM001.filter((row) => {
      if (disciplineFilter !== 'Todas' && row.disciplina !== disciplineFilter) return false;
      if (!q) return true;
      return [
        row.code,
        row.sistemaEquipo,
        row.disciplina,
        row.actividad,
        ...row.linkedOtCodes,
        ...row.linkedComplementaryCodes,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [disciplineFilter, q]);

  const filteredSops = useMemo(() => {
    if (!q) return OPERATING_PROCEDURES_MM001;
    return OPERATING_PROCEDURES_MM001.filter((sop) =>
      [
        sop.sectionNum,
        sop.programCodes,
        sop.title,
        sop.norma,
        sop.systemScope,
        ...sop.toolsAndEquipment,
        ...sop.steps.map((s) => `${s.stepTitle} ${s.detail}`),
        ...sop.linkedOtCodes,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [q]);

  const filteredMpdNdt = useMemo(() => {
    if (!q) return MPD_NDT_PROGRAM_MM001;
    return MPD_NDT_PROGRAM_MM001.filter((item) =>
      [
        item.mmCode,
        item.technique,
        item.equipment,
        item.instrumentation,
        item.frequency,
        item.alarmCriteria,
        ...item.linkedOtCodes,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [q]);

  const filteredComplementary = useMemo(() => {
    return COMPLEMENTARY_MAINTENANCE_TASKS.filter((task) => {
      if (modalityFilter !== 'Todas' && task.modality !== modalityFilter) return false;
      if (componentFilter !== 'Todos' && task.componentId !== componentFilter) return false;
      if (!q) return true;
      return [
        task.code,
        task.mmProgramCode,
        task.componentName,
        task.title,
        task.frequency,
        task.norma,
        task.isoClause,
        task.scopeAndProcedure,
        task.acceptanceCriteria,
        task.requiredInstruments,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [modalityFilter, componentFilter, q]);

  const filteredClauses = useMemo(() => {
    if (!q) return ISO_9001_CLAUSES;
    return ISO_9001_CLAUSES.filter((c) =>
      [
        c.clause,
        c.title,
        c.revision2026Highlight,
        c.objective,
        c.maintenanceApplication,
        ...c.requirements,
        ...c.evidenceAndFormats,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [q]);

  const filteredPillars = useMemo(() => {
    if (!q) return EFFICIENCY_PILLARS;
    return EFFICIENCY_PILLARS.filter((p) =>
      [p.number, p.title, p.isoClause, p.summary, ...p.practices, p.impactMetrics]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [q]);

  const filteredMetrology = useMemo(() => {
    if (!q) return METROLOGY_REQUIREMENTS;
    return METROLOGY_REQUIREMENTS.filter((m) =>
      [
        m.instrument,
        m.controlledActivity,
        m.referenceStandard,
        m.acceptanceTolerance,
        m.isoClause,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [q]);

  const activeSelectValue = useMemo(() => {
    if (quickSelectCode && archetypeByCode.has(quickSelectCode)) return quickSelectCode;
    return archetypes[0]?.code ?? '';
  }, [quickSelectCode, archetypeByCode, archetypes]);

  const handleOpenSelectedQuickActivity = () => {
    if (!activeSelectValue) return;
    setPopup({ kind: 'activity', code: activeSelectValue });
  };

  const tabs: { id: ManualSectionTab; label: string; count?: number; icon: typeof BookOpen }[] = [
    {
      id: 'activities',
      label: 'Manual por Actividad',
      count: archetypes.length,
      icon: FileCheck2,
    },
    {
      id: 'annual_sop',
      label: 'Matriz Anual y SOPs (MM-001)',
      count: OPERATING_PROCEDURES_MM001.length,
      icon: Calendar,
    },
    {
      id: 'components',
      label: 'Taxonomía y Equipos',
      count: SYSTEM_COMPONENTS.length,
      icon: Cog,
    },
    {
      id: 'complementary',
      label: 'Mantenimientos Complementarios',
      count: COMPLEMENTARY_MAINTENANCE_TASKS.length,
      icon: Wrench,
    },
    {
      id: 'iso_clauses',
      label: 'Norma ISO 9001:2026 (Cap. 4–10)',
      count: ISO_9001_CLAUSES.length,
      icon: Award,
    },
    {
      id: 'efficiency_metrology',
      label: 'Eficiencia (7 Pilares) y Metrología',
      count: METROLOGY_REQUIREMENTS.length,
      icon: Gauge,
    },
  ];

  // Resolve popup payload + Prev/Next navigation
  const resolvedPopup = useMemo(() => {
    if (!popup) return null;
    if (popup.kind === 'activity') {
      const idx = archetypes.findIndex((a) => a.code === popup.code);
      if (idx === -1) return null;
      return {
        kind: 'activity' as const,
        item: archetypes[idx],
        index: idx,
        total: archetypes.length,
        onPrev:
          idx > 0
            ? () => setPopup({ kind: 'activity', code: archetypes[idx - 1].code })
            : undefined,
        onNext:
          idx < archetypes.length - 1
            ? () => setPopup({ kind: 'activity', code: archetypes[idx + 1].code })
            : undefined,
      };
    }
    if (popup.kind === 'sop') {
      const idx = OPERATING_PROCEDURES_MM001.findIndex((s) => s.id === popup.id);
      if (idx === -1) return null;
      return {
        kind: 'sop' as const,
        item: OPERATING_PROCEDURES_MM001[idx],
        index: idx,
        total: OPERATING_PROCEDURES_MM001.length,
        onPrev:
          idx > 0
            ? () => setPopup({ kind: 'sop', id: OPERATING_PROCEDURES_MM001[idx - 1].id })
            : undefined,
        onNext:
          idx < OPERATING_PROCEDURES_MM001.length - 1
            ? () => setPopup({ kind: 'sop', id: OPERATING_PROCEDURES_MM001[idx + 1].id })
            : undefined,
      };
    }
    if (popup.kind === 'component') {
      const idx = SYSTEM_COMPONENTS.findIndex((c) => c.id === popup.id);
      if (idx === -1) return null;
      return {
        kind: 'component' as const,
        item: SYSTEM_COMPONENTS[idx],
        index: idx,
        total: SYSTEM_COMPONENTS.length,
        onPrev:
          idx > 0
            ? () => setPopup({ kind: 'component', id: SYSTEM_COMPONENTS[idx - 1].id })
            : undefined,
        onNext:
          idx < SYSTEM_COMPONENTS.length - 1
            ? () => setPopup({ kind: 'component', id: SYSTEM_COMPONENTS[idx + 1].id })
            : undefined,
      };
    }
    if (popup.kind === 'complementary') {
      const idx = COMPLEMENTARY_MAINTENANCE_TASKS.findIndex((t) => t.id === popup.id);
      if (idx === -1) return null;
      return {
        kind: 'complementary' as const,
        item: COMPLEMENTARY_MAINTENANCE_TASKS[idx],
        index: idx,
        total: COMPLEMENTARY_MAINTENANCE_TASKS.length,
        onPrev:
          idx > 0
            ? () =>
                setPopup({
                  kind: 'complementary',
                  id: COMPLEMENTARY_MAINTENANCE_TASKS[idx - 1].id,
                })
            : undefined,
        onNext:
          idx < COMPLEMENTARY_MAINTENANCE_TASKS.length - 1
            ? () =>
                setPopup({
                  kind: 'complementary',
                  id: COMPLEMENTARY_MAINTENANCE_TASKS[idx + 1].id,
                })
            : undefined,
      };
    }
    if (popup.kind === 'clause') {
      const idx = ISO_9001_CLAUSES.findIndex((c) => c.clause === popup.clause);
      if (idx === -1) return null;
      return {
        kind: 'clause' as const,
        item: ISO_9001_CLAUSES[idx],
        index: idx,
        total: ISO_9001_CLAUSES.length,
        onPrev:
          idx > 0
            ? () => setPopup({ kind: 'clause', clause: ISO_9001_CLAUSES[idx - 1].clause })
            : undefined,
        onNext:
          idx < ISO_9001_CLAUSES.length - 1
            ? () => setPopup({ kind: 'clause', clause: ISO_9001_CLAUSES[idx + 1].clause })
            : undefined,
      };
    }
    const idx = EFFICIENCY_PILLARS.findIndex((p) => p.id === popup.id);
    if (idx === -1) return null;
    return {
      kind: 'pillar' as const,
      item: EFFICIENCY_PILLARS[idx],
      index: idx,
      total: EFFICIENCY_PILLARS.length,
      onPrev:
        idx > 0
          ? () => setPopup({ kind: 'pillar', id: EFFICIENCY_PILLARS[idx - 1].id })
          : undefined,
      onNext:
        idx < EFFICIENCY_PILLARS.length - 1
          ? () => setPopup({ kind: 'pillar', id: EFFICIENCY_PILLARS[idx + 1].id })
          : undefined,
    };
  }, [popup, archetypes]);

  return (
    <div className="min-w-0 space-y-5">
      {/* Executive Digital Manual Header & Live Sync Banner */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <span className="font-mono font-bold text-sky-700">{ISO_9001_DOC_META.code}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono font-bold text-amber-700">{ISO_9001_DOC_META.masterManualCode}</span>
              <span aria-hidden="true">·</span>
              <span>{ISO_9001_DOC_META.standard}</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-emerald-700">
                Sincronización permanente con actividades del sistema
              </span>
            </div>
            <h3 className="text-base font-bold text-slate-900 sm:text-lg">
              Manual Técnico Digital Interactivo — Campaña API 653, MP/MPd ({ISO_9001_DOC_META.masterManualCode}) e ISO 9001:2026
            </h3>
            <p className="text-xs leading-relaxed text-slate-600">
              Unifica las {archetypes.length} actividades de campaña ({liveStats.totalOt} OT), el Manual Maestro MP/MPd
              (Sistemas 100/200/300, Matriz Anual M1–M12 y SOPs 3.1–3.6), los programas complementarios y la trazabilidad
              metrológica ISO 9001:2026 sin duplicidad.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {onOpenPdfModal && (
              <button
                type="button"
                onClick={onOpenPdfModal}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-sky-600 hover:text-sky-700"
              >
                <FileText className="h-3.5 w-3.5 text-sky-700" />
                Ver PDFs Oficiales (3)
              </button>
            )}
            {onOpenAddActivity && (
              <button
                type="button"
                onClick={() => onOpenAddActivity('Preventivo')}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-sky-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-800"
              >
                <Plus className="h-3.5 w-3.5" />
                Agregar Actividad al Manual
              </button>
            )}
            <button
              type="button"
              onClick={onOpenExport}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-emerald-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-800"
            >
              <Printer className="h-3.5 w-3.5" />
              Exportar PDF Maestro
            </button>
          </div>
        </div>

        {/* Live Quantitative Strip */}
        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-200 pt-4 sm:grid-cols-4">
          <div>
            <div className="text-[11px] font-medium text-slate-500">
              Actividades en Manual Vivo
            </div>
            <div className="mt-0.5 font-mono text-sm font-bold text-slate-900 tabular-nums">
              {archetypes.length} Act. ({customCount} agregadas)
            </div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500">
              Órdenes Asignadas (T-23-01 a T-23-08)
            </div>
            <div className="mt-0.5 font-mono text-sm font-bold text-sky-700 tabular-nums">
              {liveStats.totalOt} OT · {liveStats.totalHh.toLocaleString('es-VE')} HH
            </div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500">
              Cobertura Física y Complementaria
            </div>
            <div className="mt-0.5 font-mono text-sm font-bold text-emerald-700 tabular-nums">
              {SYSTEM_COMPONENTS.length} Subsist. · {COMPLEMENTARY_MAINTENANCE_TASKS.length} Compl.
            </div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500">
              Avance Campaña · Inicio Vigente
            </div>
            <div className="mt-0.5 font-mono text-sm font-bold text-slate-900 tabular-nums">
              {liveStats.pctGlobal}% · {programStartDate}
            </div>
          </div>
        </div>
      </section>

      {/* Direct Activity Technical Manual Selector + Section Tabs */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0 flex-1 space-y-1">
            <label
              htmlFor="manual-activity-selector"
              className="block text-xs font-bold text-slate-800"
            >
              Selector Rápido de Contenido Técnico por Actividad ({archetypes.length} disponibles)
            </label>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <select
                id="manual-activity-selector"
                value={activeSelectValue}
                onChange={(e) => setQuickSelectCode(e.target.value)}
                className="min-w-0 flex-1 rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-sky-600 focus:bg-white focus:outline-none"
              >
                {archetypes.map((arch) => (
                  <option key={arch.code} value={arch.code}>
                    [{arch.code}] EDT {arch.edt} — {arch.name} ({arch.modality} · {arch.hh} HH)
                    {isCustomActivity(arch) ? ' [Agregada]' : ''}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleOpenSelectedQuickActivity}
                disabled={!activeSelectValue}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Abrir Manual en Ventana Externa
              </button>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mt-4 flex flex-wrap gap-1.5 rounded-lg bg-slate-100 p-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5 text-sky-700" />
                <span>{tab.label}</span>
                {typeof tab.count === 'number' && (
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                    ({tab.count})
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Filter Bar */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar actividad, código, norma, equipo, instrumento o cláusula ISO..."
              className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
            />
          </div>

          {activeTab === 'activities' && (
            <select
              aria-label="Filtrar actividades por fase"
              value={phaseFilter}
              onChange={(e) =>
                setPhaseFilter(e.target.value as 'Todas' | PhaseId | 'PERSONALIZADAS')
              }
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-sky-600 focus:outline-none"
            >
              <option value="Todas">Todas las Fases ({archetypes.length})</option>
              {PHASE_GROUPS.map((pg) => (
                <option key={pg.id} value={pg.id}>
                  {pg.shortTitle} (EDT {pg.edt})
                </option>
              ))}
              <option value="PERSONALIZADAS">
                Actividades Agregadas ({customCount})
              </option>
            </select>
          )}

          {activeTab === 'annual_sop' && (
            <select
              aria-label="Filtrar matriz por disciplina"
              value={disciplineFilter}
              onChange={(e) =>
                setDisciplineFilter(e.target.value as 'Todas' | MasterAnnualMatrixRow['disciplina'])
              }
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-sky-600 focus:outline-none"
            >
              <option value="Todas">Todas las Disciplinas ({MASTER_ANNUAL_MATRIX_MM001.length})</option>
              <option value="Mecánica">Mecánica</option>
              <option value="Eléctrica">Eléctrica</option>
              <option value="Instrumentación">Instrumentación</option>
              <option value="Neumát./Hidr.">Neumát./Hidr.</option>
              <option value="Seguridad/Hidr.">Seguridad/Hidr.</option>
              <option value="Predictivo">Predictivo</option>
              <option value="Predictivo NDT">Predictivo NDT</option>
            </select>
          )}

          {activeTab === 'components' && (
            <select
              aria-label="Filtrar por grupo de sistema"
              value={systemGroupFilter}
              onChange={(e) => setSystemGroupFilter(e.target.value as 'Todos' | AssetSystemGroup)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-sky-600 focus:outline-none"
            >
              <option value="Todos">Todos los Sistemas (100/200/300)</option>
              <option value="Sistema 100 · Tanques Atmosféricos">Sistema 100 · Tanques</option>
              <option value="Sistema 200 · STAA y Auxiliares">Sistema 200 · STAA y Auxiliares</option>
              <option value="Sistema 300 · Red SCI y Control">Sistema 300 · Red SCI y Control</option>
            </select>
          )}

          {(activeTab === 'components' || activeTab === 'complementary') && (
            <select
              aria-label="Filtrar por subsistema"
              value={componentFilter}
              onChange={(e) => setComponentFilter(e.target.value)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-sky-600 focus:outline-none"
            >
              <option value="Todos">Todos los Subsistemas ({SYSTEM_COMPONENTS.length})</option>
              {SYSTEM_COMPONENTS.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} · {c.name}
                </option>
              ))}
            </select>
          )}

          {(activeTab === 'activities' || activeTab === 'complementary') && (
            <select
              aria-label="Filtrar por modalidad"
              value={modalityFilter}
              onChange={(e) => setModalityFilter(e.target.value as 'Todas' | Modality)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-sky-600 focus:outline-none"
            >
              <option value="Todas">Todas las Modalidades</option>
              <option value="Preventivo">Preventivo</option>
              <option value="Predictivo">Predictivo (CBM)</option>
              <option value="Correctivo">Correctivo</option>
            </select>
          )}
        </div>
      </section>

      {/* TAB 1: DYNAMIC ACTIVITIES MANUAL INDEX */}
      {activeTab === 'activities' && (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3 sm:px-5">
            <div>
              <h4 className="text-xs font-bold text-slate-900 sm:text-sm">
                Índice Técnico Vivo de Actividades ({filteredActivities.length} mostradas de{' '}
                {archetypes.length})
              </h4>
              <p className="text-xs text-slate-600">
                Haga clic en cualquier fila o en «Ver Manual Completo» para abrir su ficha técnica
                detallada en una ventana emergente externa.
              </p>
            </div>
          </div>

          {filteredActivities.length === 0 ? (
            <div className="px-6 py-12 text-center text-xs text-slate-600">
              <p>No hay actividades que coincidan con los filtros actuales.</p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setPhaseFilter('Todas');
                  setModalityFilter('Todas');
                }}
                className="mt-3 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-sky-600 hover:text-sky-700"
              >
                Restablecer filtros
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    <th className="px-4 py-2.5">Código · EDT</th>
                    <th className="px-4 py-2.5">Actividad Técnica</th>
                    <th className="px-4 py-2.5">Modalidad · Fase</th>
                    <th className="px-4 py-2.5">Normativa · Formato</th>
                    <th className="px-4 py-2.5 text-right">HH · Días</th>
                    <th className="px-4 py-2.5 text-right">Manual Externo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredActivities.map((arch) => {
                    const custom = isCustomActivity(arch);
                    const assignedOts = workOrders.filter((w) => w.archetypeCode === arch.code);
                    const completedOts = assignedOts.filter(
                      (w) => getOrderStatus(fieldStateMap[w.otCode]) === 'Completada'
                    ).length;

                    return (
                      <tr
                        key={arch.code}
                        onClick={() => setPopup({ kind: 'activity', code: arch.code })}
                        className="cursor-pointer transition-colors hover:bg-sky-50/50"
                      >
                        <td className="whitespace-nowrap px-4 py-3 align-top font-mono tabular-nums">
                          <div className="font-bold text-sky-700">{arch.code}</div>
                          <div className="text-[11px] text-slate-500">EDT {arch.edt}</div>
                        </td>
                        <td className="px-4 py-3 align-top">
                          <div className="font-semibold text-slate-900">{arch.name}</div>
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            {arch.cuadrilla} · {assignedOts.length} OT ({completedOts} completadas)
                            {custom ? ' · Actividad Agregada' : ''}
                          </div>
                          {(() => {
                            const gtec = getGtecChaptersForArchetype(arch.code);
                            if (gtec.length === 0) return null;
                            return (
                              <div className="mt-1 flex flex-wrap gap-1">
                                {gtec.map(({ chapter }) => (
                                  <span
                                    key={chapter.codigo}
                                    className="rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-800"
                                  >
                                    GTEC {chapter.codigo}
                                  </span>
                                ))}
                              </div>
                            );
                          })()}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 align-top">
                          <div className={`font-semibold ${modalityTextColor(arch.modality)}`}>
                            {arch.modality}
                          </div>
                          <div className="text-[11px] text-slate-500">{arch.phaseLabel}</div>
                        </td>
                        <td className="px-4 py-3 align-top text-[11px]">
                          <div className="font-semibold text-slate-800">{arch.norma}</div>
                          <div className="font-mono text-slate-500">{arch.formatoNormativo}</div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 align-top text-right font-mono tabular-nums">
                          <div className="font-bold text-slate-900">{arch.hh} HH</div>
                          <div className="text-[11px] text-slate-500">{arch.days}d</div>
                        </td>
                        <td
                          className="whitespace-nowrap px-4 py-3 align-top text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setPopup({ kind: 'activity', code: arch.code })}
                              className="inline-flex items-center gap-1 rounded-md border border-sky-600 bg-sky-50 px-2.5 py-1.5 text-[11px] font-semibold text-sky-800 transition-colors hover:bg-sky-700 hover:text-white"
                            >
                              <ExternalLink className="h-3 w-3" />
                              Ver Manual Completo
                            </button>
                            {custom && onDeleteCustomActivity && (
                              <button
                                type="button"
                                onClick={() => onDeleteCustomActivity(arch.code)}
                                title="Eliminar actividad agregada del sistema y del manual"
                                aria-label={`Eliminar actividad ${arch.code}`}
                                className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2 py-1.5 text-[11px] font-semibold text-rose-700 transition-colors hover:border-rose-600 hover:bg-rose-50"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* TAB: ANNUAL MATRIX M1-M12, SOPs 3.1-3.6 & PREDICTIVE NDT (MM-MANT-API-001) */}
      {activeTab === 'annual_sop' && (
        <div className="space-y-5">
          {/* Nomenclatura Frecuencias */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div>
                <h4 className="text-xs font-bold text-slate-900 sm:text-sm">
                  Nomenclatura de Frecuencias — Manual Maestro {ISO_9001_DOC_META.masterManualCode}
                </h4>
                <p className="text-xs text-slate-600">
                  Códigos oficiales de programación anual (Semanas M1–M12) integrados con las campañas API 653 y rutinas CBM.
                </p>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
              {FREQUENCY_NOMENCLATURE_MM001.map((f) => (
                <div key={f.code} className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs">
                  <div className="flex items-center justify-between gap-1">
                    <span className={`rounded px-1.5 py-0.5 font-mono text-[11px] ${matrixCellBadge(f.code)}`}>
                      {f.code}
                    </span>
                    <span className="font-semibold text-slate-700">{f.label}</span>
                  </div>
                  <div className="mt-1 font-mono text-[11px] font-bold text-sky-800">{f.interval}</div>
                  <p className="mt-1 text-[11px] leading-snug text-slate-600">{f.description}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Matriz Maestra Anual M1-M12 */}
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 sm:px-5">
              <h4 className="text-xs font-bold text-slate-900 sm:text-sm">
                Matriz Maestra de Programación Anual M1–M12 ({filteredMatrixRows.length} programas activos)
              </h4>
              <p className="text-xs text-slate-600">
                Haga clic en el código de programa o SOP para abrir el procedimiento operativo detallado, o en las OT vinculadas para consultar la ficha en campaña.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1060px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    <th className="px-3 py-2.5">Cód.</th>
                    <th className="px-3 py-2.5">Sistema / Disciplina</th>
                    <th className="px-3 py-2.5">Actividad Programada y Vínculos OT</th>
                    {MONTH_HEADERS.map((mh) => (
                      <th key={mh} className="px-1.5 py-2.5 text-center font-mono">
                        {mh}
                      </th>
                    ))}
                    <th className="px-3 py-2.5 text-right">SOP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredMatrixRows.map((row) => (
                    <tr key={row.code} className="hover:bg-sky-50/40">
                      <td className="whitespace-nowrap px-3 py-2.5 align-top font-mono font-bold text-sky-800">
                        {row.code}
                      </td>
                      <td className="px-3 py-2.5 align-top">
                        <div className="font-semibold text-slate-900">{row.sistemaEquipo}</div>
                        <div className="text-[11px] text-slate-500">{row.disciplina}</div>
                      </td>
                      <td className="px-3 py-2.5 align-top">
                        <div className="font-medium text-slate-900">{row.actividad}</div>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {row.linkedOtCodes.map((code) => (
                            <button
                              key={code}
                              type="button"
                              onClick={() => {
                                if (archetypeByCode.has(code)) {
                                  setPopup({ kind: 'activity', code });
                                }
                              }}
                              className="rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-800 hover:bg-sky-700 hover:text-white"
                            >
                              {code}
                            </button>
                          ))}
                          {row.linkedComplementaryCodes.map((cmp) => (
                            <span
                              key={cmp}
                              className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-800"
                            >
                              {cmp}
                            </span>
                          ))}
                        </div>
                      </td>
                      {row.months.map((val, idx) => (
                        <td key={idx} className="px-1 py-2.5 text-center align-middle font-mono text-[10px]">
                          <span className={`inline-block rounded px-1.5 py-0.5 ${matrixCellBadge(val)}`}>
                            {val}
                          </span>
                        </td>
                      ))}
                      <td className="whitespace-nowrap px-3 py-2.5 text-right align-top">
                        <button
                          type="button"
                          onClick={() => setPopup({ kind: 'sop', id: row.sopId })}
                          className="inline-flex items-center gap-1 rounded-md border border-sky-600 bg-sky-50 px-2 py-1 text-[11px] font-semibold text-sky-800 hover:bg-sky-700 hover:text-white"
                        >
                          <ClipboardList className="h-3 w-3" />
                          Ver SOP
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Procedimientos Operativos Paso a Paso (3.1 - 3.6) */}
          <section className="space-y-3">
            <div>
              <h4 className="text-xs font-bold text-slate-900 sm:text-sm">
                Procedimientos Operativos Estándar Paso a Paso (Secciones 3.1–3.6 · {filteredSops.length})
              </h4>
              <p className="text-xs text-slate-600">
                Seleccione cualquier procedimiento para consultar herramientas calibradas, pasos ejecutivos y vínculos a las OT de campaña.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {filteredSops.map((sop) => (
                <article
                  key={sop.id}
                  onClick={() => setPopup({ kind: 'sop', id: sop.id })}
                  className="flex cursor-pointer flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-sky-600 sm:p-5"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-bold text-sky-700">
                        SOP {sop.sectionNum} · {sop.programCodes}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-500">
                        {sop.steps.length} pasos · {sop.toolsAndEquipment.length} equipos
                      </span>
                    </div>
                    <h4 className="text-sm font-bold text-slate-900">{sop.title}</h4>
                    <p className="text-xs text-slate-600">{sop.systemScope}</p>
                    <p className="text-[11px] font-medium text-slate-700">
                      <strong>Normas:</strong> {sop.norma}
                    </p>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <span className="font-mono text-[11px] text-slate-500">
                      OT: {sop.linkedOtCodes.slice(0, 4).join(', ')}
                      {sop.linkedOtCodes.length > 4 ? '...' : ''}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700">
                      <ExternalLink className="h-3.5 w-3.5" />
                      Abrir Procedimiento
                    </span>
                  </div>
                </article>
              ))}
            </div>
          </section>

          {/* Programa Predictivo MPd y END (Sección 4) */}
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 sm:px-5">
              <h4 className="flex items-center gap-2 text-xs font-bold text-slate-900 sm:text-sm">
                <Activity className="h-4 w-4 text-amber-700" />
                Programa Predictivo (MPd) y Ensayos No Destructivos (END) — Umbrales de Alarma
              </h4>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[880px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    <th className="px-4 py-2.5">Técnica / Cód.</th>
                    <th className="px-4 py-2.5">Equipos Aplicados</th>
                    <th className="px-4 py-2.5">Instrumentación</th>
                    <th className="px-4 py-2.5">Frecuencia</th>
                    <th className="px-4 py-2.5">Criterio de Alarma / Rechazo Normativo</th>
                    <th className="px-4 py-2.5">Vínculo OT</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredMpdNdt.map((item) => (
                    <tr key={item.id} className="hover:bg-amber-50/30">
                      <td className="px-4 py-3 align-top">
                        <div className="font-bold text-slate-900">{item.technique}</div>
                        <div className="font-mono text-[11px] font-bold text-amber-700">{item.mmCode}</div>
                      </td>
                      <td className="px-4 py-3 align-top text-slate-700">{item.equipment}</td>
                      <td className="px-4 py-3 align-top text-slate-700">{item.instrumentation}</td>
                      <td className="whitespace-nowrap px-4 py-3 align-top font-semibold text-sky-800">
                        {item.frequency}
                      </td>
                      <td className="px-4 py-3 align-top font-medium text-rose-900">
                        {item.alarmCriteria}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <div className="flex flex-wrap gap-1">
                          {item.linkedOtCodes.map((code) => (
                            <button
                              key={code}
                              type="button"
                              onClick={() => {
                                if (archetypeByCode.has(code)) {
                                  setPopup({ kind: 'activity', code });
                                }
                              }}
                              className="rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-800 hover:bg-sky-700 hover:text-white"
                            >
                              {code}
                            </button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: COMPONENTS & SUBSYSTEMS */}
      {activeTab === 'components' && (
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredComponents.map((comp) => (
            <article
              key={comp.id}
              onClick={() => setPopup({ kind: 'component', id: comp.id })}
              className="flex cursor-pointer flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-sky-600 sm:p-5"
            >
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                  <span className="font-mono font-bold text-sky-700">
                    {comp.code} · {comp.mmProgramCodes.join(', ')}
                  </span>
                  <span>
                    {comp.systemGroup} · Criticidad {comp.criticality}
                  </span>
                </div>
                <h4 className="text-sm font-bold text-slate-900">{comp.name}</h4>
                <p className="text-xs text-slate-600">
                  <strong>Subcomponentes ({comp.subcomponents.length}):</strong>{' '}
                  {comp.subcomponents.slice(0, 3).join(' · ')}
                  {comp.subcomponents.length > 3 ? '...' : ''}
                </p>
                <p className="text-xs text-slate-700">
                  <strong>Normativa:</strong> {comp.applicableStandards}
                </p>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                <span className="font-mono text-[11px] text-slate-500">
                  OT vinculadas: {comp.scheduledOtCodes.join(', ')}
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700">
                  <ExternalLink className="h-3.5 w-3.5" />
                  Abrir Ficha Detallada
                </span>
              </div>
            </article>
          ))}
        </section>
      )}

      {/* TAB 3: COMPLEMENTARY MAINTENANCE TASKS */}
      {activeTab === 'complementary' && (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 sm:px-5">
            <h4 className="text-xs font-bold text-slate-900 sm:text-sm">
              Mantenimientos Complementarios Continuos ({filteredComplementary.length} de{' '}
              {COMPLEMENTARY_MAINTENANCE_TASKS.length})
            </h4>
            <p className="text-xs text-slate-600">
              Rutinas en servicio para tanques, bombas, separadores STAA, aire/HPU, CCM, protección catódica,
              válvulas P-V y lazos API 2350 bajo ISO 9001:2026 y {ISO_9001_DOC_META.masterManualCode}.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  <th className="px-4 py-2.5">Código · MM-001</th>
                  <th className="px-4 py-2.5">Componente · Frecuencia</th>
                  <th className="px-4 py-2.5">Actividad Complementaria</th>
                  <th className="px-4 py-2.5">Norma · Cláusula ISO</th>
                  <th className="px-4 py-2.5 text-right">Ficha Externa</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredComplementary.map((task) => (
                  <tr
                    key={task.id}
                    onClick={() => setPopup({ kind: 'complementary', id: task.id })}
                    className="cursor-pointer transition-colors hover:bg-emerald-50/40"
                  >
                    <td className="whitespace-nowrap px-4 py-3 font-mono">
                      <div className="font-bold text-emerald-700">{task.code}</div>
                      <div className="text-[10px] font-semibold text-sky-700">{task.mmProgramCode}</div>
                      <div className={`text-[11px] font-semibold ${modalityTextColor(task.modality)}`}>
                        {task.modality}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{task.componentName}</div>
                      <div className="text-[11px] text-slate-500">{task.frequency}</div>
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">{task.title}</td>
                    <td className="px-4 py-3 text-[11px] text-slate-700">
                      <div>{task.norma}</div>
                      <div className="font-mono text-slate-500">ISO {task.isoClause}</div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPopup({ kind: 'complementary', id: task.id });
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-emerald-600 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 transition-colors hover:bg-emerald-700 hover:text-white"
                      >
                        <ExternalLink className="h-3 w-3" />
                        Ver Detalle
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 4: ISO 9001:2026 CLAUSES */}
      {activeTab === 'iso_clauses' && (
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredClauses.map((clause) => (
            <article
              key={clause.clause}
              onClick={() => setPopup({ kind: 'clause', clause: clause.clause })}
              className="flex cursor-pointer flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-sky-600 sm:p-5"
            >
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-mono font-bold text-sky-700">{clause.clause}</span>
                  <span className="text-[11px] text-slate-500">{clause.responsibleRole}</span>
                </div>
                <h4 className="text-sm font-bold text-slate-900">{clause.title}</h4>
                <p className="text-xs leading-relaxed text-slate-600">{clause.objective}</p>
                <p className="text-xs text-slate-700">
                  <strong>Enfoque 2026:</strong> {clause.revision2026Highlight}
                </p>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                <span className="text-slate-500">
                  {clause.requirements.length} requisitos · {clause.evidenceAndFormats.length}{' '}
                  formatos
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-sky-700">
                  <ExternalLink className="h-3.5 w-3.5" />
                  Abrir Capítulo Completo
                </span>
              </div>
            </article>
          ))}
        </section>
      )}

      {/* TAB 5: EFFICIENCY PILLARS & METROLOGY 7.1.5 */}
      {activeTab === 'efficiency_metrology' && (
        <div className="space-y-5">
          <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {filteredPillars.map((pillar) => (
              <article
                key={pillar.id}
                onClick={() => setPopup({ kind: 'pillar', id: pillar.id })}
                className="flex cursor-pointer flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-sky-600 sm:p-5"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-bold text-amber-700">{pillar.number}</span>
                    <span className="font-mono text-[11px] text-slate-500">{pillar.isoClause}</span>
                  </div>
                  <h4 className="text-sm font-bold text-slate-900">{pillar.title}</h4>
                  <p className="text-xs text-slate-600">{pillar.summary}</p>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                  <span className="font-semibold text-emerald-700">{pillar.impactMetrics}</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-sky-700">
                    <ExternalLink className="h-3.5 w-3.5" />
                    Ver Prácticas
                  </span>
                </div>
              </article>
            ))}
          </section>

          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 sm:px-5">
              <h4 className="text-xs font-bold text-slate-900 sm:text-sm">
                Plan Maestro de Trazabilidad Metrológica y Calibración (ISO 9001:2026 Cláusula 7.1.5)
              </h4>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    <th className="px-4 py-2.5">Instrumento / Equipo</th>
                    <th className="px-4 py-2.5">Actividad Controlada</th>
                    <th className="px-4 py-2.5">Frecuencia</th>
                    <th className="px-4 py-2.5">Norma</th>
                    <th className="px-4 py-2.5">Tolerancia de Aceptación</th>
                    <th className="px-4 py-2.5">ISO</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredMetrology.map((m) => (
                    <tr key={m.instrument} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-semibold text-slate-900">{m.instrument}</td>
                      <td className="px-4 py-2.5 text-slate-700">{m.controlledActivity}</td>
                      <td className="px-4 py-2.5 font-semibold text-sky-700">
                        {m.calibrationFrequency}
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">{m.referenceStandard}</td>
                      <td className="px-4 py-2.5 text-emerald-800">{m.acceptanceTolerance}</td>
                      <td className="px-4 py-2.5 font-mono font-bold text-slate-700">
                        {m.isoClause}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* EXTERNAL DETAIL POPUP WINDOW */}
      {resolvedPopup && (
        <ManualDetailPopupModal
          resolved={resolvedPopup}
          workOrders={workOrders}
          fieldStateMap={fieldStateMap}
          onClose={() => setPopup(null)}
          onJumpToActivity={(code) => {
            if (archetypeByCode.has(code)) {
              setPopup({ kind: 'activity', code });
            }
          }}
          onSelectArchetype={onSelectArchetype}
          onDeleteCustomActivity={onDeleteCustomActivity}
        />
      )}
    </div>
  );
}

type ResolvedPopupPayload =
  | {
      kind: 'activity';
      item: ActivityArchetype;
      index: number;
      total: number;
      onPrev?: () => void;
      onNext?: () => void;
    }
  | {
      kind: 'sop';
      item: OperatingProcedureMmSpec;
      index: number;
      total: number;
      onPrev?: () => void;
      onNext?: () => void;
    }
  | {
      kind: 'component';
      item: ComponentBreakdownSpec;
      index: number;
      total: number;
      onPrev?: () => void;
      onNext?: () => void;
    }
  | {
      kind: 'complementary';
      item: ComplementaryMaintenanceTask;
      index: number;
      total: number;
      onPrev?: () => void;
      onNext?: () => void;
    }
  | {
      kind: 'clause';
      item: Iso9001ClauseSpec;
      index: number;
      total: number;
      onPrev?: () => void;
      onNext?: () => void;
    }
  | {
      kind: 'pillar';
      item: EfficiencyPillarSpec;
      index: number;
      total: number;
      onPrev?: () => void;
      onNext?: () => void;
    };

function ManualDetailPopupModal({
  resolved,
  workOrders,
  fieldStateMap,
  onClose,
  onJumpToActivity,
  onSelectArchetype,
  onDeleteCustomActivity,
}: {
  resolved: ResolvedPopupPayload;
  workOrders: WorkOrder[];
  fieldStateMap: FieldStateMap;
  onClose: () => void;
  onJumpToActivity: (code: string) => void;
  onSelectArchetype?: (arch: ActivityArchetype, tank?: TankId) => void;
  onDeleteCustomActivity?: (code: string) => void;
}) {
  const headerMeta = (() => {
    if (resolved.kind === 'activity') {
      const a = resolved.item;
      return {
        kicker: `MANUAL TÉCNICO DE ACTIVIDAD · ${a.code} · EDT ${a.edt} · ${a.phaseLabel}`,
        title: a.name,
        subtitle: `${a.norma} · Formato ${a.formatoNormativo} · Modalidad ${a.modality} · Prioridad ${a.priority}`,
      };
    }
    if (resolved.kind === 'sop') {
      const s = resolved.item;
      return {
        kicker: `PROCEDIMIENTO OPERATIVO ESTÁNDAR · ${ISO_9001_DOC_META.masterManualCode} · SECCIÓN ${s.sectionNum} · ${s.programCodes}`,
        title: s.title,
        subtitle: `${s.systemScope} · ${s.norma}`,
      };
    }
    if (resolved.kind === 'component') {
      const c = resolved.item;
      return {
        kicker: `MANUAL DE SUBSISTEMA Y COMPONENTE · ${c.code} · ${c.systemGroup}`,
        title: c.name,
        subtitle: `Programas MM-001: ${c.mmProgramCodes.join(', ')} · Criticidad ${c.criticality} · ISO 9001:2026 ${c.isoClauses.join(', ')}`,
      };
    }
    if (resolved.kind === 'complementary') {
      const t = resolved.item;
      return {
        kicker: `PROGRAMA COMPLEMENTARIO EN SERVICIO · ${t.code} (${t.mmProgramCode}) · ${t.componentName}`,
        title: t.title,
        subtitle: `Frecuencia: ${t.frequency} · Modalidad ${t.modality} · ${t.norma} · ISO ${t.isoClause}`,
      };
    }
    if (resolved.kind === 'clause') {
      const cl = resolved.item;
      return {
        kicker: `NORMA ISO 9001:2026 · ${cl.clause}`,
        title: cl.title,
        subtitle: `Responsable: ${cl.responsibleRole}`,
      };
    }
    const p = resolved.item;
    return {
      kicker: `EFICIENCIA DE MANTENIMIENTO · ${p.number}`,
      title: p.title,
      subtitle: `${p.isoClause} · ${p.impactMetrics}`,
    };
  })();

  return (
    <div
      className="no-print fixed inset-0 z-[48] flex items-center justify-center bg-slate-900/75 p-2 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={headerMeta.title}
    >
      <div className="flex max-h-[92vh] w-full max-w-[1060px] min-w-0 flex-col overflow-hidden rounded-xl border border-slate-300 bg-white shadow-2xl">
        {/* Popup Header */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 bg-slate-900 px-4 py-3.5 text-white sm:px-6">
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="font-mono text-[11px] font-bold text-sky-300">
              {headerMeta.kicker}
            </div>
            <h3 className="text-sm font-bold leading-snug text-white sm:text-base">
              {headerMeta.title}
            </h3>
            <p className="text-xs text-slate-300">{headerMeta.subtitle}</p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={resolved.onPrev}
              disabled={!resolved.onPrev}
              title="Elemento anterior del manual"
              className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-700 disabled:opacity-40"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Anterior</span>
            </button>
            <span className="px-1.5 font-mono text-[11px] text-slate-300 tabular-nums">
              {resolved.index + 1}/{resolved.total}
            </span>
            <button
              type="button"
              onClick={resolved.onNext}
              disabled={!resolved.onNext}
              title="Siguiente elemento del manual"
              className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-700 disabled:opacity-40"
            >
              <span className="hidden sm:inline">Siguiente</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar ficha del manual técnico"
              className="sgm-close-btn-dark ml-1"
            >
              <X className="h-5 w-5 sm:h-4 sm:w-4" />
            </button>
          </div>
        </div>

        {/* Popup Scrollable Body */}
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
          {resolved.kind === 'activity' && (() => {
            const arch = resolved.item;
            const levels = buildLevelsForArchetype(arch);
            const assignedOts = workOrders.filter((w) => w.archetypeCode === arch.code);
            const custom = isCustomActivity(arch);

            return (
              <div className="space-y-5">
                {/* Summary Spec Grid */}
                <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-4">
                  <div>
                    <div className="text-[11px] font-medium text-slate-500">Duración · HH/Tanque</div>
                    <div className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                      {arch.days} días · {arch.hh} HH
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-medium text-slate-500">Personal · Turno</div>
                    <div className="text-xs font-bold text-slate-900">
                      {arch.headcount} pers. · {arch.turno}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-medium text-slate-500">Permiso SIAHO · LOTO</div>
                    <div className="text-xs font-bold text-amber-800">{arch.permitType}</div>
                  </div>
                  <div>
                    <div className="text-[11px] font-medium text-slate-500">Precedencias</div>
                    <div className="font-mono text-xs font-bold text-slate-900">
                      {arch.predecessors}
                    </div>
                  </div>
                </div>

                {/* Cuadrilla, Formato & QA/QC */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-4">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-sky-800">
                      Especificación Normativa y Cuadrilla
                    </h4>
                    <div className="space-y-1.5 text-xs text-slate-700">
                      <p>
                        <strong className="text-slate-900">Cuadrilla asignada:</strong>{' '}
                        {arch.cuadrilla}
                      </p>
                      <p>
                        <strong className="text-slate-900">Formato auditado:</strong>{' '}
                        <span className="font-mono font-semibold text-sky-800">
                          {arch.formatoNormativo}
                        </span>{' '}
                        — {arch.formatoDescripcion}
                      </p>
                      <p>
                        <strong className="text-slate-900">Régimen de campaña:</strong>{' '}
                        {arch.bannerTipo} {custom ? '(Actividad personalizada agregada)' : '(Base API 653)'}
                      </p>
                      {(() => {
                        const gtec = getGtecChaptersForArchetype(arch.code);
                        if (gtec.length === 0) return null;
                        return (
                          <p>
                            <strong className="text-slate-900">Partidas GTEC-IM-ET-2023-009:</strong>{' '}
                            <span className="font-mono font-semibold text-sky-800">
                              {gtec
                                .map(({ chapter, profile }) => `Cap. ${chapter.codigo} (${profile.tituloCorto})`)
                                .join(' · ')}
                            </span>
                          </p>
                        );
                      })()}
                    </div>
                  </div>

                  <div className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50/50 p-4">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                      Criterio de Aceptación QA/QC y Control SIAHO
                    </h4>
                    <div className="space-y-1.5 text-xs text-slate-800">
                      <p>
                        <strong className="text-emerald-950">Criterio QA/QC:</strong>{' '}
                        {arch.criterioQaQc}
                      </p>
                      <p>
                        <strong className="text-rose-900">Límites SIAHO obligatorios:</strong>{' '}
                        {arch.limitesSiaho}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Resources Breakdown */}
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div className="rounded-lg border border-slate-200 bg-white p-3.5 text-xs">
                    <div className="font-bold text-slate-900">Equipos Mayores y Maquinaria</div>
                    <p className="mt-1 leading-relaxed text-slate-700">{arch.equipos}</p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-3.5 text-xs">
                    <div className="font-bold text-slate-900">Herramientas y Utillaje</div>
                    <p className="mt-1 leading-relaxed text-slate-700">{arch.herramientas}</p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-3.5 text-xs">
                    <div className="font-bold text-slate-900">
                      Instrumentos de Medición y Metrología (ISO 7.1.5)
                    </div>
                    <p className="mt-1 leading-relaxed text-slate-700">{arch.instrumentos}</p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-3.5 text-xs">
                    <div className="font-bold text-slate-900">
                      Materiales, Consumibles y Repuestos (ISO 8.4)
                    </div>
                    <p className="mt-1 leading-relaxed text-slate-700">{arch.materiales}</p>
                  </div>
                </div>

                {/* Specialized PPE */}
                <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-3.5 text-xs text-amber-950">
                  <div className="flex items-center gap-1.5 font-bold">
                    <ShieldAlert className="h-4 w-4 text-amber-700" />
                    <span>EPP Especializado Requerido para la Actividad</span>
                  </div>
                  <p className="mt-1 leading-relaxed">{arch.eppEspecializado}</p>
                </div>

                {/* Full 5-Level Technical Procedure */}
                <div className="space-y-3">
                  <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-800">
                    <ClipboardCheck className="h-4 w-4 text-sky-700" />
                    Procedimiento Técnico Detallado Paso a Paso (Niveles I–V)
                  </h4>
                  <div className="space-y-2.5">
                    {levels.map((lvl) => (
                      <div
                        key={lvl.levelNum}
                        className="rounded-lg border border-slate-200 bg-white p-3.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                          <span className="font-bold text-slate-900">
                            {lvl.levelNum} — {lvl.levelTitle}
                          </span>
                          <span className="text-[11px] text-slate-500">{lvl.scopeNote}</span>
                        </div>
                        <ol className="mt-2 list-decimal space-y-1 pl-5 text-slate-700">
                          {lvl.steps.map((step, idx) => (
                            <li key={idx} className="leading-relaxed">
                              {step}
                            </li>
                          ))}
                        </ol>
                        <div className="mt-2 text-[11px] text-slate-500">
                          <strong>EPP del Nivel:</strong> {lvl.epp}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Live Tank Work Orders */}
                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                    Órdenes de Trabajo Asignadas en Vivo ({assignedOts.length})
                  </h4>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    {assignedOts.map((wo) => {
                      const st = fieldStateMap[wo.otCode] ?? EMPTY_ORDER_STATE;
                      const status = getOrderStatus(st);
                      const prog = getOrderProgress(arch, st);
                      const pct =
                        prog.total > 0 ? Math.round((prog.checked / prog.total) * 100) : 0;

                      return (
                        <div
                          key={wo.otCode}
                          className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2 font-mono">
                              <span className="font-bold text-sky-700">{wo.otCode}</span>
                              <span className="font-semibold text-slate-700">{wo.tank}</span>
                            </div>
                            <div className="mt-1 font-mono text-[11px] text-slate-600 tabular-nums">
                              {wo.startDate} → {wo.endDate} · {wo.hh} HH
                            </div>
                            <div className="mt-1 text-[11px] text-slate-700 tabular-nums">
                              Estado: <strong>{status}</strong> · {pct}% ({prog.signatures}/4 firmas)
                            </div>
                          </div>
                          {onSelectArchetype && (
                            <button
                              type="button"
                              onClick={() => onSelectArchetype(arch, wo.tank)}
                              className="mt-2.5 inline-flex items-center justify-center gap-1 rounded-md border border-sky-600 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-sky-800 transition-colors hover:bg-sky-700 hover:text-white"
                            >
                              Gestionar Ficha OT en Campo
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {custom && onDeleteCustomActivity && (
                  <div className="flex justify-end border-t border-slate-200 pt-3">
                    <button
                      type="button"
                      onClick={() => onDeleteCustomActivity(arch.code)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Eliminar Actividad Agregada del Sistema y Manual
                    </button>
                  </div>
                )}
              </div>
            );
          })()}

          {resolved.kind === 'sop' && (() => {
            const sop = resolved.item;
            return (
              <div className="space-y-4 text-xs">
                <div className="rounded-lg border border-sky-200 bg-sky-50/60 p-4">
                  <div className="font-bold uppercase tracking-wider text-sky-900">
                    Equipos, Herramientas e Instrumentación Requerida ({sop.toolsAndEquipment.length})
                  </div>
                  <ul className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {sop.toolsAndEquipment.map((tool) => (
                      <li key={tool} className="flex items-start gap-2 text-slate-800">
                        <Wrench className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-700" />
                        <span>{tool}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2.5">
                  <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-800">
                    <ClipboardCheck className="h-4 w-4 text-sky-700" />
                    Secuencia Operativa Estándar ({sop.steps.length} pasos)
                  </h4>
                  <div className="space-y-2">
                    {sop.steps.map((st, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-slate-200 bg-white p-3.5"
                      >
                        <div className="font-bold text-slate-900">{st.stepTitle}</div>
                        <p className="mt-1 leading-relaxed text-slate-700">{st.detail}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <div className="font-bold text-slate-900">
                    Actividades de Campaña Vinculadas (Pulse para abrir su manual técnico y OT en vivo)
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {sop.linkedOtCodes.map((code) => (
                      <button
                        key={code}
                        type="button"
                        onClick={() => onJumpToActivity(code)}
                        className="inline-flex items-center gap-1 rounded-md border border-sky-600 bg-white px-3 py-1.5 font-mono text-xs font-bold text-sky-800 transition-colors hover:bg-sky-700 hover:text-white"
                      >
                        <ExternalLink className="h-3 w-3" />
                        {code}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            );
          })()}

          {resolved.kind === 'component' && (() => {
            const comp = resolved.item;
            return (
              <div className="space-y-4 text-xs">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <div className="font-bold uppercase tracking-wider text-sky-800">
                    Subcomponentes Integrados ({comp.subcomponents.length})
                  </div>
                  <ul className="mt-2 space-y-1.5 text-slate-800">
                    {comp.subcomponents.map((sub) => (
                      <li key={sub} className="flex items-start gap-2">
                        <Layers className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-600" />
                        <span>{sub}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="rounded-lg border border-rose-200 bg-rose-50/60 p-4">
                    <div className="font-bold uppercase tracking-wider text-rose-900">
                      Modos de Falla y Degradación (FMEA)
                    </div>
                    <ul className="mt-2 list-disc space-y-1.5 pl-4 text-rose-950">
                      {comp.failureModes.map((fm) => (
                        <li key={fm}>{fm}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-4">
                    <div className="font-bold uppercase tracking-wider text-emerald-900">
                      Mantenimientos Complementarios para Buen Funcionamiento
                    </div>
                    <ul className="mt-2 space-y-1.5 text-emerald-950">
                      {comp.complementaryMaintenances.map((cm) => (
                        <li key={cm} className="flex items-start gap-2">
                          <Wrench className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
                          <span>{cm}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <div className="rounded-lg border border-slate-200 bg-white p-3.5">
                    <div className="font-bold text-slate-900">
                      Inspección y Criterio de Aceptación QA/QC
                    </div>
                    <p className="mt-1.5 leading-relaxed text-slate-700">
                      {comp.inspectionAndAcceptance}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-3.5">
                    <div className="font-bold text-slate-900">
                      Metrología e Instrumentación (ISO 7.1.5)
                    </div>
                    <p className="mt-1.5 leading-relaxed text-slate-700">
                      {comp.metrologyAndTools}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-3.5">
                    <div className="font-bold text-slate-900">
                      Repuestos Críticos y Trazabilidad MTR 3.1
                    </div>
                    <p className="mt-1.5 leading-relaxed text-slate-700">
                      {comp.criticalSparesAndMaterials}
                    </p>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <div className="font-bold text-slate-900">
                    Actividades del Manual Vinculadas a este Subsistema (Pulse para abrir su manual)
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {comp.scheduledOtCodes.map((code) => (
                      <button
                        key={code}
                        type="button"
                        onClick={() => onJumpToActivity(code)}
                        className="inline-flex items-center gap-1 rounded-md border border-sky-600 bg-white px-3 py-1.5 font-mono text-xs font-bold text-sky-800 transition-colors hover:bg-sky-700 hover:text-white"
                      >
                        <ExternalLink className="h-3 w-3" />
                        {code}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            );
          })()}

          {resolved.kind === 'complementary' && (() => {
            const t = resolved.item;
            return (
              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3">
                  <div>
                    <div className="text-[11px] text-slate-500">Componente / Equipo</div>
                    <div className="font-bold text-slate-900">{t.componentName}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Frecuencia Recomendada</div>
                    <div className="font-bold text-sky-800">{t.frequency}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Responsable Designado</div>
                    <div className="font-bold text-slate-900">{t.responsible}</div>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-4">
                  <div className="font-bold uppercase tracking-wider text-slate-800">
                    Alcance y Procedimiento Técnico Completo
                  </div>
                  <p className="mt-2 leading-relaxed text-slate-700">{t.scopeAndProcedure}</p>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-4">
                    <div className="font-bold uppercase tracking-wider text-emerald-900">
                      Criterio de Aceptación ISO / QA-QC
                    </div>
                    <p className="mt-2 leading-relaxed text-emerald-950">{t.acceptanceCriteria}</p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-4">
                    <div className="font-bold uppercase tracking-wider text-slate-800">
                      Instrumentos y Equipos Calibrados Requeridos
                    </div>
                    <p className="mt-2 leading-relaxed text-slate-700">{t.requiredInstruments}</p>
                  </div>
                </div>
              </div>
            );
          })()}

          {resolved.kind === 'clause' && (() => {
            const c = resolved.item;
            return (
              <div className="space-y-4 text-xs">
                <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-4 text-amber-950">
                  <div className="font-bold uppercase tracking-wider">
                    Novedad y Enfoque ISO 9001:2026
                  </div>
                  <p className="mt-1.5 leading-relaxed">{c.revision2026Highlight}</p>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-4">
                  <div className="font-bold uppercase tracking-wider text-slate-800">Objetivo</div>
                  <p className="mt-1.5 leading-relaxed text-slate-700">{c.objective}</p>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-4">
                  <div className="font-bold uppercase tracking-wider text-slate-800">
                    Requisitos Normativos Obligatorios
                  </div>
                  <ul className="mt-2 space-y-2 text-slate-700">
                    {c.requirements.map((req) => (
                      <li key={req} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-700" />
                        <span className="leading-relaxed">{req}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="rounded-lg border border-sky-200 bg-sky-50/60 p-4">
                    <div className="font-bold uppercase tracking-wider text-sky-900">
                      Aplicación Directa en Planta (SGM API 653)
                    </div>
                    <p className="mt-1.5 leading-relaxed text-slate-800">
                      {c.maintenanceApplication}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-4">
                    <div className="font-bold uppercase tracking-wider text-slate-800">
                      Evidencias, Formatos y KPIs Auditables
                    </div>
                    <ul className="mt-1.5 list-disc space-y-1 pl-4 text-slate-700">
                      {c.evidenceAndFormats.map((ev) => (
                        <li key={ev}>{ev}</li>
                      ))}
                    </ul>
                    <div className="mt-2.5 border-t border-slate-100 pt-2 font-semibold text-emerald-800">
                      KPIs: {c.kpis.join(' · ')}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {resolved.kind === 'pillar' && (() => {
            const p = resolved.item;
            return (
              <div className="space-y-4 text-xs">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <div className="font-bold text-slate-900">Resumen Estratégico</div>
                  <p className="mt-1.5 leading-relaxed text-slate-700">{p.summary}</p>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-4">
                  <div className="font-bold uppercase tracking-wider text-slate-800">
                    Prácticas Operativas de Ingeniería y Control
                  </div>
                  <ul className="mt-2 space-y-2 text-slate-700">
                    {p.practices.map((pr) => (
                      <li key={pr} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        <span className="leading-relaxed">{pr}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 font-bold text-emerald-900">
                  Impacto Medible Esperado: {p.impactMetrics}
                </div>
              </div>
            );
          })()}
        </div>

        <DesignerCredit />
      </div>
    </div>
  );
}
