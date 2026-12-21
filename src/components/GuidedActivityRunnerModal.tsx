import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  FileCheck2,
  ListChecks,
  Lock,
  Play,
  ShieldCheck,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  ActivityArchetype,
  INSTITUTIONAL_META,
  LevelProcedureBlock,
  PHASE_GROUPS,
  PhaseId,
  TankId,
  WorkOrder,
  buildLevelsForArchetype,
} from '../data/activitiesData';
import { OPERATING_PROCEDURES_MM001 } from '../data/iso9001MaintenanceData';
import { resolveMm001Binding } from '../data/mmMantApi001Catalog';
import {
  Api653ClosureOverride,
  EMPTY_ORDER_STATE,
  FieldStateMap,
  SignatureRole,
  getOrderProgress,
  getOrderStatus,
  resolveOrderAssignee,
} from '../types/fieldState';
import { QaQualityReportRecord } from '../utils/qaReportPdf';
import { CRITICAL_CONSUMABLES } from '../utils/consumablesInventory';
import {
  Api653CalculatorContextTarget,
  TankApi653EvaluationsMap,
  evaluateApi653OtClosureGate,
} from '../utils/api653SystemIntegration';
import {
  EvidenceRecord,
  deleteEvidence,
  formatBytes,
  listAllEvidences,
} from '../utils/evidenceStorage';
import { CameraPhotoCaptureControl } from './CameraPhotoCaptureControl';
import { DesignerCredit } from './DesignerCredit';
import { OfficialLogo } from './OfficialLogo';

interface GuidedActivityRunnerModalProps {
  isOpen: boolean;
  initialOtCode?: string;
  workOrders: WorkOrder[];
  archetypes: ActivityArchetype[];
  fieldStateMap: FieldStateMap;
  qaReports: QaQualityReportRecord[];
  activeUserName: string;
  isProgramStarted: boolean;
  tankApi653Evaluations?: TankApi653EvaluationsMap;
  onOpenApi653Calculator?: (target: Api653CalculatorContextTarget) => void;
  onSaveApi653ClosureOverride?: (otCode: string, override: Api653ClosureOverride) => void;
  onScheduleRepairOrder?: (repairOtCode: string, dateYmd: string) => void;
  onToggleStep: (otCode: string, stepKey: string) => void;
  onToggleSignature: (otCode: string, role: SignatureRole) => void;
  onCompleteActivityAutomatically: (
    otCode: string,
    payload: {
      allStepKeys: string[];
      executedHh?: number;
      finalNote?: string;
      consumableLog?: { consumableId: string; quantity: number };
    }
  ) => void;
  onAppendStepNote: (otCode: string, noteLine: string) => void;
  onOpenFullOrderDetail: (wo: WorkOrder) => void;
  onOpenQaReportPdf: (otCode: string) => void;
  onPhotoWitnessChanged?: (otCode: string, photoCount: number) => void;
  onClose: () => void;
}

interface FlatStepNode {
  key: string;
  levelIndex: number;
  stepIndex: number;
  globalIndex: number;
  levelNum: string;
  levelTitle: string;
  roleTitle: string;
  scopeNote: string;
  epp: string;
  instruction: string;
  isChecked: boolean;
}

const PHASE_ORDER_INDEX: Record<PhaseId, number> = {
  FASE_I: 1,
  FASE_II: 2,
  FASE_III: 3,
  FASE_IV: 4,
  FASE_V: 5,
  FASE_VI: 6,
  RUTINAS: 7,
};

const SIGNATURE_META: {
  role: SignatureRole;
  level: string;
  title: string;
}[] = [
  { role: 'residente', level: 'Nivel I', title: 'Ingeniero Residente' },
  { role: 'siaho', level: 'Nivel II', title: 'Supervisor SIAHO' },
  { role: 'qaqc', level: 'Nivel III', title: 'Inspector QA/QC' },
  { role: 'frente', level: 'Nivel IV', title: 'Supervisor de Frente' },
];

function parseEdtSortValue(edt: string): number {
  const match = edt.match(/(\d+(?:\.\d+)?)/);
  if (!match) return 999;
  return Number.parseFloat(match[1]) || 999;
}

export function GuidedActivityRunnerModal({
  isOpen,
  initialOtCode,
  workOrders,
  archetypes,
  fieldStateMap,
  qaReports,
  activeUserName,
  isProgramStarted,
  tankApi653Evaluations,
  onOpenApi653Calculator,
  onSaveApi653ClosureOverride,
  onScheduleRepairOrder,
  onToggleStep,
  onToggleSignature,
  onCompleteActivityAutomatically,
  onAppendStepNote,
  onOpenFullOrderDetail,
  onOpenQaReportPdf,
  onPhotoWitnessChanged,
  onClose,
}: GuidedActivityRunnerModalProps) {
  const [tankFilter, setTankFilter] = useState<'Todos' | TankId>('Todos');
  const [selectedOtCode, setSelectedOtCode] = useState<string>('');
  const [expandedPhases, setExpandedPhases] = useState<Record<string, boolean>>({
    FASE_I: true,
    FASE_II: true,
    FASE_III: true,
    FASE_IV: true,
    FASE_V: true,
    FASE_VI: true,
    RUTINAS: true,
  });
  const [stepObservation, setStepObservation] = useState<string>('');
  const [closureHhInput, setClosureHhInput] = useState<string>('');
  const [closureNote, setClosureNote] = useState<string>('');
  const [closureConsumableId, setClosureConsumableId] = useState<string>('');
  const [closureConsumableQty, setClosureConsumableQty] = useState<string>('');
  const [showSopInline, setShowSopInline] = useState<boolean>(false);
  const [showCompletedTrail, setShowCompletedTrail] = useState<boolean>(false);
  const [mobileTreeOpen, setMobileTreeOpen] = useState<boolean>(false);
  const [justAutoRegisteredOt, setJustAutoRegisteredOt] = useState<string | null>(null);
  const [closureBlockError, setClosureBlockError] = useState<string | null>(null);
  const [photoClosureError, setPhotoClosureError] = useState<string | null>(null);
  const [otPhotoWitnesses, setOtPhotoWitnesses] = useState<EvidenceRecord[]>([]);
  const [otPhotoUrls, setOtPhotoUrls] = useState<Record<string, string>>({});
  const [overrideMode, setOverrideMode] = useState<'justificacion_tecnica' | 'reparacion_previa'>(
    'justificacion_tecnica'
  );
  const [overrideJustification, setOverrideJustification] = useState<string>('');
  const [overrideRepairRef, setOverrideRepairRef] = useState<string>('');
  const [repairScheduleDate, setRepairScheduleDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [repairScheduledNotice, setRepairScheduledNotice] = useState<string | null>(null);
  const [overrideFormError, setOverrideFormError] = useState<string | null>(null);

  const archetypeByCode = useMemo(() => {
    const map = new Map<string, ActivityArchetype>();
    archetypes.forEach((a) => map.set(a.code, a));
    return map;
  }, [archetypes]);

  const hierarchicalOrders = useMemo(() => {
    const tankRank = Object.fromEntries(
      INSTITUTIONAL_META.tanques.map((tId, idx) => [tId, idx + 1])
    ) as Record<TankId, number>;

    return workOrders
      .filter((wo) => tankFilter === 'Todos' || wo.tank === tankFilter)
      .slice()
      .sort((a, b) => {
        if (tankFilter === 'Todos' && tankRank[a.tank] !== tankRank[b.tank]) {
          return tankRank[a.tank] - tankRank[b.tank];
        }
        const pa = PHASE_ORDER_INDEX[a.phaseId] ?? 99;
        const pb = PHASE_ORDER_INDEX[b.phaseId] ?? 99;
        if (pa !== pb) return pa - pb;
        const ea = parseEdtSortValue(a.edt);
        const eb = parseEdtSortValue(b.edt);
        if (ea !== eb) return ea - eb;
        return a.startDay - b.startDay || a.otCode.localeCompare(b.otCode);
      });
  }, [workOrders, tankFilter]);

  // Select initial OT intelligently when modal opens or filter changes
  useEffect(() => {
    if (!isOpen) return;

    if (initialOtCode) {
      const target = workOrders.find((w) => w.otCode === initialOtCode);
      if (target) {
        setTankFilter(target.tank);
        setSelectedOtCode(target.otCode);
        setExpandedPhases((prev) => ({ ...prev, [target.phaseId]: true }));
        setJustAutoRegisteredOt(null);
        return;
      }
    }

    const firstInProgress = hierarchicalOrders.find(
      (wo) => getOrderStatus(fieldStateMap[wo.otCode]) === 'En Ejecución'
    );
    const firstPending = hierarchicalOrders.find(
      (wo) => getOrderStatus(fieldStateMap[wo.otCode]) !== 'Completada'
    );
    const chosen = firstInProgress ?? firstPending ?? hierarchicalOrders[0];
    if (chosen) {
      setSelectedOtCode(chosen.otCode);
      setExpandedPhases((prev) => ({ ...prev, [chosen.phaseId]: true }));
    }
    setJustAutoRegisteredOt(null);
  }, [isOpen, initialOtCode]);

  // Keep selectedOtCode valid if tankFilter changes
  useEffect(() => {
    if (!isOpen) return;
    if (
      selectedOtCode &&
      hierarchicalOrders.some((w) => w.otCode === selectedOtCode)
    ) {
      return;
    }
    const firstPending =
      hierarchicalOrders.find(
        (wo) => getOrderStatus(fieldStateMap[wo.otCode]) !== 'Completada'
      ) ?? hierarchicalOrders[0];
    if (firstPending) {
      setSelectedOtCode(firstPending.otCode);
      setExpandedPhases((prev) => ({ ...prev, [firstPending.phaseId]: true }));
    }
  }, [isOpen, tankFilter, hierarchicalOrders, selectedOtCode, fieldStateMap]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const activeWorkOrder = useMemo(
    () =>
      hierarchicalOrders.find((w) => w.otCode === selectedOtCode) ??
      hierarchicalOrders[0] ??
      null,
    [hierarchicalOrders, selectedOtCode]
  );

  const activeArchetype = useMemo(
    () =>
      activeWorkOrder
        ? archetypeByCode.get(activeWorkOrder.archetypeCode) ?? null
        : null,
    [activeWorkOrder, archetypeByCode]
  );

  // Sync closure HH default & reset API 653 closure gate error when switching active OT
  useEffect(() => {
    if (!activeWorkOrder) return;
    const st = fieldStateMap[activeWorkOrder.otCode];
    const preset =
      typeof st?.executedHh === 'number' && Number.isFinite(st.executedHh)
        ? String(st.executedHh)
        : String(activeWorkOrder.hh);
    setClosureHhInput(preset);
    setStepObservation('');
    setClosureNote('');
    setShowSopInline(false);
    setShowCompletedTrail(false);
    setClosureBlockError(null);
    setOverrideFormError(null);
  }, [activeWorkOrder?.otCode]);

  // Phase tree grouped cleanly by PhaseGroup
  const phaseTree = useMemo(() => {
    return PHASE_GROUPS.map((phase) => {
      const orders = hierarchicalOrders.filter((wo) => wo.phaseId === phase.id);
      const completed = orders.filter(
        (wo) => getOrderStatus(fieldStateMap[wo.otCode]) === 'Completada'
      ).length;
      return {
        phase,
        orders,
        completed,
        total: orders.length,
      };
    }).filter((group) => group.orders.length > 0);
  }, [hierarchicalOrders, fieldStateMap]);

  // Campaign-wide hierarchical summary
  const scopeStats = useMemo(() => {
    const total = hierarchicalOrders.length;
    const completed = hierarchicalOrders.filter(
      (w) => getOrderStatus(fieldStateMap[w.otCode]) === 'Completada'
    ).length;
    const inProgress = hierarchicalOrders.filter(
      (w) => getOrderStatus(fieldStateMap[w.otCode]) === 'En Ejecución'
    ).length;
    return {
      total,
      completed,
      inProgress,
      pct: total > 0 ? Math.round((completed / total) * 100) : 0,
    };
  }, [hierarchicalOrders, fieldStateMap]);

  // Predecessor validation for active OT (within same tank)
  const predecessorCheck = useMemo(() => {
    if (!activeWorkOrder || !activeArchetype) {
      return { pendingPredecessors: [] as WorkOrder[], totalPredecessors: 0 };
    }
    const raw = activeArchetype.predecessors.trim();
    if (!raw || raw === '—') {
      return { pendingPredecessors: [] as WorkOrder[], totalPredecessors: 0 };
    }
    const tokens = raw
      .split(',')
      .map((s) => s.trim())
      .filter((s) => /^\d+\.\d+$/.test(s));
    const matches = tokens
      .map((edtToken) =>
        workOrders.find(
          (wo) => wo.tank === activeWorkOrder.tank && wo.edt === edtToken
        )
      )
      .filter((wo): wo is WorkOrder => Boolean(wo));
    const pending = matches.filter(
      (wo) => getOrderStatus(fieldStateMap[wo.otCode]) !== 'Completada'
    );
    return {
      pendingPredecessors: pending,
      totalPredecessors: matches.length,
    };
  }, [activeWorkOrder, activeArchetype, workOrders, fieldStateMap]);

  const activeOrderState = activeWorkOrder
    ? fieldStateMap[activeWorkOrder.otCode] ?? EMPTY_ORDER_STATE
    : EMPTY_ORDER_STATE;

  const levels: LevelProcedureBlock[] = useMemo(
    () => (activeArchetype ? buildLevelsForArchetype(activeArchetype) : []),
    [activeArchetype]
  );

  const flatSteps: FlatStepNode[] = useMemo(() => {
    const list: FlatStepNode[] = [];
    let counter = 0;
    levels.forEach((lvl, lIdx) => {
      lvl.steps.forEach((instruction, sIdx) => {
        const key = `${lIdx}-${sIdx}`;
        list.push({
          key,
          levelIndex: lIdx,
          stepIndex: sIdx,
          globalIndex: counter,
          levelNum: lvl.levelNum,
          levelTitle: lvl.levelTitle,
          roleTitle: lvl.roleTitle,
          scopeNote: lvl.scopeNote,
          epp: lvl.epp,
          instruction,
          isChecked: Boolean(activeOrderState.checkedSteps[key]),
        });
        counter += 1;
      });
    });
    return list;
  }, [levels, activeOrderState.checkedSteps]);

  const currentStrictStep = useMemo(
    () => flatSteps.find((s) => !s.isChecked) ?? null,
    [flatSteps]
  );

  const completedStepsList = useMemo(
    () => flatSteps.filter((s) => s.isChecked),
    [flatSteps]
  );

  const upcomingStepsList = useMemo(() => {
    if (!currentStrictStep) return [];
    return flatSteps
      .filter((s) => !s.isChecked && s.key !== currentStrictStep.key)
      .slice(0, 3);
  }, [flatSteps, currentStrictStep]);

  const mmBinding = useMemo(() => {
    if (!activeArchetype) return null;
    return resolveMm001Binding(activeArchetype.code, {
      phaseId: activeArchetype.phaseId,
      modality: activeArchetype.modality,
      name: activeArchetype.name,
      mmSystemGroup: activeArchetype.mmSystemGroup,
      mmProgramCodes: activeArchetype.mmProgramCodes,
      mmFrequencyCode: activeArchetype.mmFrequencyCode,
    });
  }, [activeArchetype]);

  const linkedSop = useMemo(() => {
    if (!mmBinding) return null;
    return OPERATING_PROCEDURES_MM001.find((s) => s.id === mmBinding.mmSopId) ?? null;
  }, [mmBinding]);

  const nextPendingHierarchicalOrder = useMemo(() => {
    if (!activeWorkOrder) return null;
    const idx = hierarchicalOrders.findIndex(
      (w) => w.otCode === activeWorkOrder.otCode
    );
    const after = hierarchicalOrders
      .slice(idx + 1)
      .find((w) => getOrderStatus(fieldStateMap[w.otCode]) !== 'Completada');
    if (after) return after;
    return (
      hierarchicalOrders.find(
        (w) =>
          w.otCode !== activeWorkOrder.otCode &&
          getOrderStatus(fieldStateMap[w.otCode]) !== 'Completada'
      ) ?? null
    );
  }, [hierarchicalOrders, activeWorkOrder, fieldStateMap]);

  const phaseConsumables = useMemo(() => {
    if (!activeWorkOrder) return CRITICAL_CONSUMABLES;
    const matched = CRITICAL_CONSUMABLES.filter((c) =>
      c.phases.includes(activeWorkOrder.phaseId)
    );
    return matched.length > 0 ? matched : CRITICAL_CONSUMABLES;
  }, [activeWorkOrder]);

  const closureGate = useMemo(() => {
    if (!activeWorkOrder || !activeArchetype) return null;
    return evaluateApi653OtClosureGate({
      workOrder: activeWorkOrder,
      archetype: activeArchetype,
      tankRecord: tankApi653Evaluations?.[activeWorkOrder.tank],
      orderState: activeOrderState,
      allWorkOrders: workOrders,
      fieldStateMap,
    });
  }, [
    activeWorkOrder,
    activeArchetype,
    tankApi653Evaluations,
    activeOrderState,
    workOrders,
    fieldStateMap,
  ]);

  useEffect(() => {
    setPhotoClosureError(null);
    setClosureBlockError(null);
    setOverrideFormError(null);
    setRepairScheduledNotice(null);
    if (!isOpen || !activeWorkOrder) return;
    let active = true;
    const otCode = activeWorkOrder.otCode;
    async function loadPhotos() {
      const all = await listAllEvidences();
      if (!active) return;
      const imgs = all.filter((r) => r.otCode === otCode && r.kind === 'image');
      setOtPhotoWitnesses(imgs);
      onPhotoWitnessChanged?.(otCode, imgs.length);
    }
    void loadPhotos();
    return () => {
      active = false;
    };
  }, [isOpen, activeWorkOrder?.otCode]);

  useEffect(() => {
    const urls: Record<string, string> = {};
    otPhotoWitnesses.forEach((p) => {
      urls[p.id] = URL.createObjectURL(p.blob);
    });
    setOtPhotoUrls(urls);
    return () => {
      Object.values(urls).forEach((u) => URL.revokeObjectURL(u));
    };
  }, [otPhotoWitnesses]);

  if (!isOpen || !activeWorkOrder || !activeArchetype) return null;

  const orderStatus = getOrderStatus(activeOrderState);
  const orderProgress = getOrderProgress(activeArchetype, activeOrderState);
  const allStepsDone =
    flatSteps.length > 0 && currentStrictStep === null;
  const isCompletedOt = orderStatus === 'Completada';
  const existingQaReport = qaReports.find(
    (r) => r.otCode === activeWorkOrder.otCode
  );
  const activePhaseMeta =
    PHASE_GROUPS.find((p) => p.id === activeWorkOrder.phaseId) ?? PHASE_GROUPS[0];

  const handleSelectOrderFromTree = (wo: WorkOrder) => {
    setSelectedOtCode(wo.otCode);
    setExpandedPhases((prev) => ({ ...prev, [wo.phaseId]: true }));
    setJustAutoRegisteredOt(null);
    setMobileTreeOpen(false);
  };

  const handleConfirmCurrentStep = () => {
    if (!currentStrictStep) return;
    const trimmedObs = stepObservation.trim();
    if (trimmedObs) {
      const stamp = new Date().toLocaleTimeString('es-VE', {
        hour: '2-digit',
        minute: '2-digit',
      });
      onAppendStepNote(
        activeWorkOrder.otCode,
        `[${stamp} · ${currentStrictStep.levelNum} · Paso ${currentStrictStep.globalIndex + 1}] ${trimmedObs}`
      );
      setStepObservation('');
    }
    onToggleStep(activeWorkOrder.otCode, currentStrictStep.key);
  };

  const handleGuidedPhotoSaved = (rec: EvidenceRecord) => {
    setOtPhotoWitnesses((prev) => {
      const next = [rec, ...prev];
      setPhotoClosureError(null);
      onPhotoWitnessChanged?.(activeWorkOrder.otCode, next.length);
      return next;
    });
  };

  const handleDeleteGuidedPhoto = async (id: string) => {
    if (activeOrderState.signatures.frente && otPhotoWitnesses.length <= 1) {
      setPhotoClosureError(
        'No puede eliminar la única fotografía de cierre mientras la firma Nivel IV esté activa.'
      );
      return;
    }
    await deleteEvidence(id);
    setOtPhotoWitnesses((prev) => {
      const next = prev.filter((p) => p.id !== id);
      onPhotoWitnessChanged?.(activeWorkOrder.otCode, next.length);
      return next;
    });
  };

  const handleAutoCompleteFinalPhase = () => {
    if (otPhotoWitnesses.length === 0) {
      setPhotoClosureError(
        `Evidencia fotográfica obligatoria de Nivel IV: capture al menos 1 fotografía con la cámara antes de completar y registrar ${activeWorkOrder.otCode}.`
      );
      return;
    }

    if (closureGate?.isBlocked) {
      setClosureBlockError(
        `Cierre bloqueado por API 653 (t_min): existen ${closureGate.violations.length} espesor(es) por debajo de norma en ${activeWorkOrder.tank}. Registre una Justificación Técnica o Reparación Previa antes de cerrar.`
      );
      return;
    }

    const parsedHh = Number(closureHhInput);
    const validHh =
      Number.isFinite(parsedHh) && parsedHh >= 0 ? parsedHh : activeWorkOrder.hh;

    const parsedQty = Number(closureConsumableQty);
    const consumableLog =
      closureConsumableId && Number.isFinite(parsedQty) && parsedQty > 0
        ? { consumableId: closureConsumableId, quantity: parsedQty }
        : undefined;

    onCompleteActivityAutomatically(activeWorkOrder.otCode, {
      allStepKeys: flatSteps.map((s) => s.key),
      executedHh: validHh,
      finalNote: closureNote.trim() || undefined,
      consumableLog,
    });
    setClosureConsumableId('');
    setClosureConsumableQty('');
    setClosureBlockError(null);
    setPhotoClosureError(null);
    setJustAutoRegisteredOt(activeWorkOrder.otCode);
  };

  const handleAdvanceToNextActivity = () => {
    if (!nextPendingHierarchicalOrder) return;
    setSelectedOtCode(nextPendingHierarchicalOrder.otCode);
    setExpandedPhases((prev) => ({
      ...prev,
      [nextPendingHierarchicalOrder.phaseId]: true,
    }));
    setJustAutoRegisteredOt(null);
  };

  const renderHierarchyTree = () => (
    <div className="flex h-full flex-col bg-slate-50">
      <div className="border-b border-slate-200 bg-white p-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-900">
            Jerarquía del Sistema Integrado
          </span>
          <span className="font-mono text-xs font-semibold text-sky-700 tabular-nums">
            {scopeStats.completed}/{scopeStats.total} OT ({scopeStats.pct}%)
          </span>
        </div>

        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
          <div
            className="h-full bg-emerald-600 transition-all duration-300"
            style={{ width: `${scopeStats.pct}%` }}
          />
        </div>

        <div className="mt-3 grid grid-cols-4 gap-1 rounded-lg bg-slate-100 p-1">
          {(['Todos', ...INSTITUTIONAL_META.tanques] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTankFilter(t)}
              className={`rounded-md px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                tankFilter === t
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t === 'Todos' ? 'Todos' : t}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
        {phaseTree.map(({ phase, orders, completed, total }) => {
          const isExpanded = Boolean(expandedPhases[phase.id]);
          const phaseDone = completed === total && total > 0;
          return (
            <div
              key={phase.id}
              className="rounded-lg border border-slate-200 bg-white overflow-hidden"
            >
              <button
                type="button"
                onClick={() =>
                  setExpandedPhases((prev) => ({
                    ...prev,
                    [phase.id]: !isExpanded,
                  }))
                }
                className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors hover:bg-slate-50"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-900">
                    {isExpanded ? (
                      <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                    )}
                    <span className="truncate">
                      {phase.roman} · {phase.shortTitle}
                    </span>
                  </div>
                  <div className="mt-0.5 pl-5 text-[11px] text-slate-500 tabular-nums">
                    EDT {phase.edt} · {completed}/{total} completadas
                  </div>
                </div>
                {phaseDone && (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                )}
              </button>

              {isExpanded && (
                <div className="divide-y divide-slate-100 border-t border-slate-100">
                  {orders.map((wo) => {
                    const st = fieldStateMap[wo.otCode];
                    const status = getOrderStatus(st);
                    const arch = archetypeByCode.get(wo.archetypeCode);
                    const prog = arch
                      ? getOrderProgress(arch, st)
                      : { checked: 0, total: 0, signatures: 0 };
                    const isSelected = wo.otCode === activeWorkOrder.otCode;

                    return (
                      <button
                        key={wo.otCode}
                        type="button"
                        onClick={() => handleSelectOrderFromTree(wo)}
                        className={`flex w-full items-start justify-between gap-2 px-3 py-2 text-left transition-colors ${
                          isSelected
                            ? 'bg-sky-50 text-sky-950'
                            : 'bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-[11px] tabular-nums">
                            <span
                              className={`font-mono font-bold ${
                                isSelected ? 'text-sky-800' : 'text-slate-900'
                              }`}
                            >
                              {wo.edt}
                            </span>
                            <span className="text-slate-300">·</span>
                            <span className="font-mono text-slate-600">
                              {wo.tank}
                            </span>
                            <span className="text-slate-300">·</span>
                            <span className="font-mono text-slate-500">
                              {prog.checked}/{prog.total}
                            </span>
                          </div>
                          <div className="mt-0.5 truncate text-xs font-medium">
                            {wo.name}
                          </div>
                        </div>
                        <span className="mt-0.5 shrink-0">
                          {status === 'Completada' ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                          ) : status === 'En Ejecución' ? (
                            <Play className="h-3.5 w-3.5 text-sky-600" />
                          ) : (
                            <span className="font-mono text-[10px] font-semibold text-slate-400">
                              Prog.
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch justify-stretch bg-slate-900 p-0"
      role="dialog"
      aria-modal="true"
      aria-label="Ejecución Jerárquica Guiada de Actividades"
    >
      <div className="flex h-[100dvh] w-screen max-w-none min-w-0 flex-col overflow-hidden rounded-none border-0 bg-white shadow-none">
        {/* Top Modal Header */}
        <header className="flex shrink-0 flex-col gap-2 border-b-2 border-slate-900 bg-white px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-5 sm:py-3">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <OfficialLogo
              className="h-9 w-auto"
              frameClassName="px-1.5 py-0.5"
              heightPx={34}
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <span className="font-semibold text-sky-800">
                  Ejecución Guiada OT (ISO 9001 / API 653)
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {INSTITUTIONAL_META.empresa} · RIF {INSTITUTIONAL_META.rif}
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  Operador: <strong className="text-slate-900">{activeUserName}</strong>
                </span>
                {!isProgramStarted && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-amber-700">
                      Programa Base (sin iniciar fecha real)
                    </span>
                  </>
                )}
              </div>
              <h2 className="mt-1 truncate text-base font-bold text-slate-900 sm:text-lg">
                {activePhaseMeta.roman}: {activeWorkOrder.otCode} — {activeWorkOrder.name}
              </h2>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileTreeOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-sky-600 hover:text-sky-700 lg:hidden"
            >
              <ListChecks className="h-3.5 w-3.5" />
              <span>Jerarquía ({scopeStats.completed}/{scopeStats.total})</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenFullOrderDetail(activeWorkOrder)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-sky-600 hover:text-sky-700"
            >
              <ClipboardCheck className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Abrir Ficha Completa</span>
              <span className="sm:hidden">Ficha</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar ejecución guiada"
              className="sgm-close-btn"
            >
              <X className="h-5 w-5 sm:h-4 sm:w-4" />
            </button>
          </div>
        </header>

        {/* Body Split: Left Hierarchy Rail + Right Strict Stepper Stage */}
        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[330px_1fr]">
          {/* Mobile Collapsible Tree */}
          {mobileTreeOpen && (
            <div className="max-h-72 overflow-y-auto border-b border-slate-200 lg:hidden">
              {renderHierarchyTree()}
            </div>
          )}

          {/* Desktop Hierarchy Sidebar */}
          <aside className="hidden min-h-0 overflow-hidden border-r border-slate-200 lg:block">
            {renderHierarchyTree()}
          </aside>

          {/* Main Interactive Sequential Stage */}
          <div className="min-h-0 flex-1 overflow-y-auto bg-white p-4 sm:p-6">
            <div className="mx-auto max-w-3xl space-y-5">
              {/* Predecessor Integrity Notice (if any predecessor EDT is still pending) */}
              {predecessorCheck.pendingPredecessors.length > 0 && (
                <div className="rounded-lg border border-amber-300 bg-amber-50/70 p-3.5 text-xs text-amber-950">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-bold">
                      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
                      <span>
                        Secuencia recomendada: esta actividad depende de{' '}
                        {predecessorCheck.pendingPredecessors.length}{' '}
                        {predecessorCheck.pendingPredecessors.length === 1
                          ? 'predecesora pendiente'
                          : 'predecesoras pendientes'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleSelectOrderFromTree(
                          predecessorCheck.pendingPredecessors[0]
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-amber-400 bg-white px-2.5 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-100"
                    >
                      <span>
                        Ir a {predecessorCheck.pendingPredecessors[0].otCode} (EDT{' '}
                        {predecessorCheck.pendingPredecessors[0].edt})
                      </span>
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              )}

              {/* Hierarchical Level Progress Stepper (Niveles I–V + Cierre Final) */}
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2 text-slate-600 tabular-nums">
                    <span className="font-mono font-bold text-slate-900">
                      {activeWorkOrder.tank}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>EDT {activeWorkOrder.edt}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{activeWorkOrder.permisoSiaho}</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeWorkOrder.hh} HH programadas</span>
                  </div>
                  <span className="font-mono text-xs font-bold text-sky-800 tabular-nums">
                    {orderProgress.checked}/{orderProgress.total} pasos ·{' '}
                    {orderProgress.signatures}/4 firmas
                  </span>
                </div>

                {/* Level Stepper Row */}
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-6">
                  {levels.map((lvl, lIdx) => {
                    const totalInLvl = lvl.steps.length;
                    const doneInLvl = lvl.steps.filter((_, sIdx) =>
                      Boolean(activeOrderState.checkedSteps[`${lIdx}-${sIdx}`])
                    ).length;
                    const isLvlDone = doneInLvl === totalInLvl && totalInLvl > 0;
                    const isLvlCurrent =
                      currentStrictStep?.levelIndex === lIdx;

                    return (
                      <div
                        key={lvl.levelNum}
                        className={`rounded-md border px-2.5 py-2 text-[11px] transition-colors ${
                          isLvlCurrent
                            ? 'border-sky-600 bg-sky-50 text-sky-950'
                            : isLvlDone
                              ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                              : 'border-slate-200 bg-white text-slate-500'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 font-bold">
                          <span>Nivel {lIdx + 1}</span>
                          {isLvlDone ? (
                            <Check className="h-3 w-3 text-emerald-700" />
                          ) : (
                            <span className="font-mono tabular-nums">
                              {doneInLvl}/{totalInLvl}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 truncate text-[10px]">
                          {lvl.roleTitle}
                        </div>
                      </div>
                    );
                  })}

                  {/* Stage 6: Cierre y Registro Automático */}
                  <div
                    className={`rounded-md border px-2.5 py-2 text-[11px] transition-colors ${
                      isCompletedOt
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                        : allStepsDone
                          ? 'border-sky-600 bg-sky-50 text-sky-950'
                          : 'border-slate-200 bg-white text-slate-500'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 font-bold">
                      <span>Cierre</span>
                      {isCompletedOt ? (
                        <CheckCircle2 className="h-3 w-3 text-emerald-700" />
                      ) : (
                        <span className="font-mono tabular-nums">
                          {orderProgress.signatures}/4
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 truncate text-[10px]">
                      Firmas I–IV
                    </div>
                  </div>
                </div>
              </div>

              {/* CASE A: STRICT NEXT STEP TO EXECUTE (Niveles I–V) */}
              {currentStrictStep && (
                <section
                  aria-label="Paso estrictamente a seguir"
                  className="rounded-xl border border-sky-200 bg-white p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                      <div className="text-xs font-semibold text-sky-800 tabular-nums">
                        Paso Estrictamente a Seguir · Paso {currentStrictStep.globalIndex + 1} de{' '}
                        {flatSteps.length}
                      </div>
                      <h3 className="mt-0.5 text-base font-bold text-slate-900">
                        {currentStrictStep.levelNum} — {currentStrictStep.levelTitle}
                      </h3>
                      <p className="text-xs text-slate-600">
                        {currentStrictStep.scopeNote}
                      </p>
                    </div>

                    {linkedSop && (
                      <button
                        type="button"
                        onClick={() => setShowSopInline((prev) => !prev)}
                        className="inline-flex items-center gap-1.5 rounded-md border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-900 hover:bg-indigo-100"
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                        <span>
                          {showSopInline
                            ? 'Ocultar SOP MM-001'
                            : `Consultar SOP ${linkedSop.sectionNum}`}
                        </span>
                      </button>
                    )}
                  </div>

                  {/* Primary Step Instruction */}
                  <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
                    <div className="text-xs font-semibold text-slate-500">
                      Acción Requerida en Sitio
                    </div>
                    <p className="mt-1.5 text-sm font-semibold leading-relaxed text-slate-900 sm:text-base">
                      {currentStrictStep.instruction}
                    </p>
                  </div>

                  {/* Expandable Linked SOP Details */}
                  {showSopInline && linkedSop && (
                    <div className="mt-3 rounded-lg border border-indigo-200 bg-indigo-50/40 p-3.5 text-xs text-slate-800">
                      <div className="font-bold text-indigo-950">
                        SOP {linkedSop.sectionNum} ({linkedSop.programCodes}) · {linkedSop.title}
                      </div>
                      <div className="mt-1 text-slate-600">
                        Alcance: {linkedSop.systemScope}
                      </div>
                      <ol className="mt-2 list-decimal space-y-1 pl-4 text-slate-700">
                        {linkedSop.steps.slice(0, 5).map((st, idx) => (
                          <li key={idx}>
                            <strong className="text-slate-900">{st.stepTitle}:</strong>{' '}
                            {st.detail}
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}

                  {/* Technical Requirements Grid: Safety/EPP + Tools/Criteria */}
                  <div className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                    <div className="rounded-lg border border-slate-200 p-3">
                      <div className="flex items-center gap-1.5 font-bold text-slate-900">
                        <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
                        <span>Seguridad SIAHO y EPP del Nivel</span>
                      </div>
                      <p className="mt-1 leading-relaxed text-slate-600">
                        {currentStrictStep.epp}
                      </p>
                      <p className="mt-1.5 font-mono text-[11px] text-slate-700">
                        Límites: {activeArchetype.limitesSiaho}
                      </p>
                    </div>

                    <div className="rounded-lg border border-slate-200 p-3">
                      <div className="flex items-center gap-1.5 font-bold text-slate-900">
                        <Wrench className="h-3.5 w-3.5 text-sky-700" />
                        <span>Equipos, Instrumentos y Criterio QA</span>
                      </div>
                      <p className="mt-1 leading-relaxed text-slate-600">
                        {activeArchetype.equipos} · {activeArchetype.instrumentos}
                      </p>
                      <p className="mt-1.5 text-[11px] font-semibold text-slate-700">
                        Aceptación: {activeArchetype.criterioQaQc}
                      </p>
                    </div>
                  </div>

                  {/* Step Observation Note & Confirm Advance CTA */}
                  <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
                    <div>
                      <label
                        htmlFor="guided-step-obs"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        Observación técnica de este paso (opcional — se registra en bitácora)
                      </label>
                      <input
                        id="guided-step-obs"
                        type="text"
                        value={stepObservation}
                        onChange={(e) => setStepObservation(e.target.value)}
                        placeholder="Ej. Medición verificada: 0% LEL, espesor promedio 9.4 mm, torque validado..."
                        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="text-xs text-slate-500 tabular-nums">
                        Al confirmar, el avance se guarda en tiempo real y avanza al paso{' '}
                        {currentStrictStep.globalIndex + 2 <= flatSteps.length
                          ? `${currentStrictStep.globalIndex + 2} de ${flatSteps.length}`
                          : 'de Cierre y Firmas I–IV'}
                        .
                      </span>

                      <button
                        type="button"
                        onClick={handleConfirmCurrentStep}
                        className="inline-flex items-center gap-2 rounded-lg bg-sky-700 px-5 py-2.5 text-xs font-bold text-white transition-colors hover:bg-sky-800 sm:text-sm"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Confirmar Paso y Avanzar</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </section>
              )}

              {/* Upcoming Strict Queue (Next Steps Locked Until Current Step is Confirmed) */}
              {currentStrictStep && upcomingStepsList.length > 0 && (
                <section className="rounded-lg border border-slate-200 bg-slate-50/50 p-4">
                  <div className="text-xs font-bold text-slate-700">
                    Próximos Pasos en Secuencia Estricta
                  </div>
                  <div className="mt-2.5 divide-y divide-slate-200 rounded-md border border-slate-200 bg-white">
                    {upcomingStepsList.map((up) => (
                      <div
                        key={up.key}
                        className="flex items-start gap-2.5 px-3 py-2 text-xs text-slate-500"
                      >
                        <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-700 tabular-nums">
                            Paso {up.globalIndex + 1} · {up.levelNum}
                          </div>
                          <div className="truncate text-slate-500">
                            {up.instruction}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* CASE B: FINAL PHASE (ALL STEPS COMPLETED -> SIGNATURES I-IV & AUTO REGISTRATION) */}
              {allStepsDone && !isCompletedOt && (
                <section
                  aria-label="Última fase y registro automático"
                  className="rounded-xl border border-emerald-300 bg-emerald-50/40 p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-emerald-200/80 pb-3">
                    <div>
                      <div className="text-xs font-bold text-emerald-800">
                        Última Fase de la Actividad · 100% Pasos Niveles I–V Verificados
                      </div>
                      <h3 className="mt-0.5 text-base font-bold text-slate-900">
                        Liberación Final QA/QC (Niveles I–IV) y Registro Automático
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-600">
                        Criterio de aceptación: {activeArchetype.criterioQaQc}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="guided-closure-hh"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        Horas-Hombre Ejecutadas (HH) a Registrar
                      </label>
                      <input
                        id="guided-closure-hh"
                        type="number"
                        min={0}
                        step="0.5"
                        value={closureHhInput}
                        onChange={(e) => setClosureHhInput(e.target.value)}
                        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs font-bold text-slate-900 focus:border-emerald-600 focus:outline-none tabular-nums"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="guided-closure-note"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        Nota final de cierre (opcional)
                      </label>
                      <input
                        id="guided-closure-note"
                        type="text"
                        value={closureNote}
                        onChange={(e) => setClosureNote(e.target.value)}
                        placeholder="Ej. Dossier as-built y prueba conforme API 653."
                        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="guided-closure-consumable"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        Consumible Crítico Utilizado (opcional — descuenta en Procura)
                      </label>
                      <select
                        id="guided-closure-consumable"
                        value={closureConsumableId}
                        onChange={(e) => setClosureConsumableId(e.target.value)}
                        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                      >
                        <option value="">Cálculo automático por avance de fase</option>
                        {phaseConsumables.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.unit})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="guided-closure-qty"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        Cantidad Consumida (si especificó consumible)
                      </label>
                      <input
                        id="guided-closure-qty"
                        type="number"
                        min={0}
                        step="0.5"
                        disabled={!closureConsumableId}
                        value={closureConsumableQty}
                        onChange={(e) => setClosureConsumableQty(e.target.value)}
                        placeholder="Ej. 10"
                        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 disabled:bg-slate-100 focus:border-emerald-600 focus:outline-none tabular-nums"
                      />
                    </div>
                  </div>

                  {closureGate?.hasViolations && (
                    <div
                      className={`mt-4 rounded-lg border-2 p-3.5 text-xs ${
                        closureGate.isBlocked
                          ? 'border-rose-600 bg-rose-50'
                          : 'border-amber-400 bg-amber-50/80'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex items-start gap-2">
                          <AlertTriangle
                            className={`mt-0.5 h-4 w-4 shrink-0 ${
                              closureGate.isBlocked ? 'text-rose-700' : 'text-amber-700'
                            }`}
                          />
                          <div>
                            <div className="font-bold uppercase tracking-wide text-slate-900">
                              {closureGate.isBlocked
                                ? `Bloqueo Normativo API 653 (t_min): Cierre de ${activeWorkOrder.otCode} Restringido`
                                : `Excepción Técnica API 653 Validada para ${activeWorkOrder.otCode}`}
                            </div>
                            <p className="mt-0.5 text-[11.5px] text-slate-700">
                              {closureGate.isBlocked
                                ? 'Los valores críticos de espesor evaluados en este tanque están por debajo de t_min. Registre Justificación Técnica o Reparación Previa para habilitar el cierre.'
                                : `${
                                    activeOrderState.api653ClosureOverride?.mode === 'reparacion_previa'
                                      ? `Reparación Previa (${activeOrderState.api653ClosureOverride.repairRefOtOrCert ?? ''})`
                                      : 'Justificación Técnica'
                                  }: ${activeOrderState.api653ClosureOverride?.justification ?? ''}`}
                            </p>
                          </div>
                        </div>
                        {onOpenApi653Calculator && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenApi653Calculator({
                                tankId: activeWorkOrder.tank,
                                initialStep: closureGate.primaryStep,
                                otCode: activeWorkOrder.otCode,
                                archetypeCode: activeWorkOrder.archetypeCode,
                                formatCode: activeWorkOrder.formatoNormativo,
                                sourceLabel: `${activeWorkOrder.otCode} · Validación t_min`,
                              })
                            }
                            className="shrink-0 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-800 hover:border-sky-600 hover:text-sky-700"
                          >
                            Revisar en Calculadora API 653 →
                          </button>
                        )}
                      </div>

                      <ul className="mt-2 space-y-1 rounded border border-rose-200 bg-white p-2.5 font-mono text-[11px] text-rose-900">
                        {closureGate.violations.map((v) => (
                          <li key={v.id}>
                            • <strong>{v.componentLabel}:</strong> {v.detail} ({v.normativeRef})
                          </li>
                        ))}
                      </ul>

                      {closureBlockError && (
                        <div className="mt-2 rounded bg-rose-700 px-3 py-1.5 font-semibold text-white">
                          {closureBlockError}
                        </div>
                      )}

                      {closureGate.isBlocked && onSaveApi653ClosureOverride && (
                        <div className="mt-3 space-y-2.5 rounded-md border border-rose-300 bg-white p-3">
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setOverrideMode('justificacion_tecnica');
                                setOverrideFormError(null);
                              }}
                              className={`rounded border px-3 py-1 text-[11px] font-bold ${
                                overrideMode === 'justificacion_tecnica'
                                  ? 'border-sky-700 bg-sky-700 text-white'
                                  : 'border-slate-300 bg-slate-50 text-slate-700'
                              }`}
                            >
                              1. Justificación Técnica (FFS / API 579 / H_max)
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOverrideMode('reparacion_previa');
                                setOverrideFormError(null);
                              }}
                              className={`rounded border px-3 py-1 text-[11px] font-bold ${
                                overrideMode === 'reparacion_previa'
                                  ? 'border-sky-700 bg-sky-700 text-white'
                                  : 'border-slate-300 bg-slate-50 text-slate-700'
                              }`}
                            >
                              2. Programar o Referenciar Reparación Previa (
                              {closureGate.completedRepairOrders.length +
                                closureGate.scheduledRepairOrders.length}
                              )
                            </button>
                          </div>

                          {overrideMode === 'reparacion_previa' && (
                            <div className="space-y-2">
                              {closureGate.completedRepairOrders.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-[11px] font-semibold text-slate-600">
                                    Reparaciones completadas en {activeWorkOrder.tank}:
                                  </span>
                                  {closureGate.completedRepairOrders.map((rep) => (
                                    <button
                                      key={rep.otCode}
                                      type="button"
                                      onClick={() => {
                                        setOverrideRepairRef(rep.otCode);
                                        setRepairScheduledNotice(null);
                                        if (!overrideJustification.trim()) {
                                          setOverrideJustification(
                                            `Reparación mecánica previa ejecutada y liberada mediante ${rep.otCode} (${rep.name}).`
                                          );
                                        }
                                      }}
                                      className={`rounded border px-2 py-0.5 font-mono text-[10.5px] font-bold ${
                                        overrideRepairRef === rep.otCode
                                          ? 'border-emerald-700 bg-emerald-700 text-white'
                                          : 'border-emerald-300 bg-emerald-50 text-emerald-900'
                                      }`}
                                    >
                                      {rep.otCode} · {rep.name.slice(0, 26)} (Comp.)
                                    </button>
                                  ))}
                                </div>
                              )}

                              {closureGate.scheduledRepairOrders.length > 0 && (
                                <div className="space-y-1.5 rounded border border-amber-200 bg-amber-50/60 p-2.5">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-[11px] font-bold text-amber-950">
                                      Programar reparación previa en Plan Diario ({activeWorkOrder.tank}):
                                    </span>
                                    <label className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold text-slate-700">
                                      <span>Fecha ejecución:</span>
                                      <input
                                        type="date"
                                        value={repairScheduleDate}
                                        onChange={(e) => setRepairScheduleDate(e.target.value)}
                                        className="rounded border border-slate-300 bg-white px-2 py-0.5 font-mono text-[10.5px] text-slate-900"
                                      />
                                    </label>
                                  </div>
                                  <div className="flex flex-wrap gap-1.5">
                                    {closureGate.scheduledRepairOrders.map((rep) => {
                                      const plannedDate = fieldStateMap[rep.otCode]?.dailyPlanDate;
                                      const isSelected = overrideRepairRef.startsWith(rep.otCode);
                                      return (
                                        <button
                                          key={rep.otCode}
                                          type="button"
                                          onClick={() => {
                                            const targetDate =
                                              repairScheduleDate ||
                                              plannedDate ||
                                              new Date().toISOString().slice(0, 10);
                                            if (onScheduleRepairOrder) {
                                              onScheduleRepairOrder(rep.otCode, targetDate);
                                            }
                                            setOverrideRepairRef(
                                              `${rep.otCode} (Plan ${targetDate})`
                                            );
                                            setOverrideJustification(
                                              `Reparación previa programada mediante ${rep.otCode} (${rep.name}) para el ${targetDate} antes de la puesta en servicio definitiva.`
                                            );
                                            setRepairScheduledNotice(
                                              `Reparación ${rep.otCode} programada para ${targetDate}. Pulse "Registrar Validación" abajo para confirmar.`
                                            );
                                          }}
                                          className={`rounded border px-2 py-1 font-mono text-[10.5px] font-bold transition-colors ${
                                            isSelected
                                              ? 'border-amber-700 bg-amber-700 text-white'
                                              : 'border-amber-300 bg-white text-amber-950 hover:border-amber-600'
                                          }`}
                                        >
                                          + Programar {rep.otCode} · {rep.name.slice(0, 22)}
                                          {plannedDate ? ` [${plannedDate}]` : ''}
                                        </button>
                                      );
                                    })}
                                  </div>
                                  {repairScheduledNotice && (
                                    <div className="text-[10.5px] font-semibold text-emerald-800">
                                      {repairScheduledNotice}
                                    </div>
                                  )}
                                </div>
                              )}

                              <input
                                type="text"
                                value={overrideRepairRef}
                                onChange={(e) => setOverrideRepairRef(e.target.value)}
                                placeholder="Código OT de reparación previa/programada, certificado WPS/PQR o N° inserto..."
                                className="w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900"
                              />
                            </div>
                          )}

                          <textarea
                            rows={2}
                            value={overrideJustification}
                            onChange={(e) => setOverrideJustification(e.target.value)}
                            placeholder={
                              overrideMode === 'justificacion_tecnica'
                                ? 'Explique la justificación técnica normativa (FFS API 579-1, reducción operativa H_max, margen de corrosión)...'
                                : 'Describa la reparación mecánica ejecutada o programada (cambio de lámina, parche a tope, reevaluación UT)...'
                            }
                            className="w-full rounded border border-slate-300 p-2 text-xs text-slate-900"
                          />

                          {overrideFormError && (
                            <div className="text-[11px] font-semibold text-rose-700">
                              {overrideFormError}
                            </div>
                          )}

                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() => {
                                const cleanJust = overrideJustification.trim();
                                const cleanRef = overrideRepairRef.trim();
                                if (
                                  overrideMode === 'justificacion_tecnica' &&
                                  cleanJust.length < 10
                                ) {
                                  setOverrideFormError(
                                    'Ingrese una justificación técnica detallada (mínimo 10 caracteres).'
                                  );
                                  return;
                                }
                                if (
                                  overrideMode === 'reparacion_previa' &&
                                  !cleanRef &&
                                  cleanJust.length < 5
                                ) {
                                  setOverrideFormError(
                                    'Indique el código de OT / certificado de la reparación previa y una breve descripción.'
                                  );
                                  return;
                                }
                                onSaveApi653ClosureOverride(activeWorkOrder.otCode, {
                                  mode: overrideMode,
                                  justification:
                                    cleanJust || `Reparación previa validada: ${cleanRef}`,
                                  ...(cleanRef ? { repairRefOtOrCert: cleanRef } : {}),
                                  violationSummary: closureGate.violationSummaryText,
                                  approvedBy: resolveOrderAssignee(
                                    activeWorkOrder,
                                    activeOrderState
                                  ).userName,
                                  recordedAt: new Date().toISOString(),
                                });
                                setClosureBlockError(null);
                                setOverrideFormError(null);
                              }}
                              className="rounded bg-emerald-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-800"
                            >
                              Registrar Validación y Desbloquear Cierre
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Mandatory Level IV Camera Photo Evidence Section */}
                  <div
                    className={`mt-4 rounded-lg border p-3.5 text-xs ${
                      otPhotoWitnesses.length > 0
                        ? 'border-emerald-300 bg-white'
                        : 'border-amber-400 bg-amber-50/70'
                    }`}
                  >
                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 font-bold text-slate-900">
                          <Camera
                            className={`h-4 w-4 shrink-0 ${
                              otPhotoWitnesses.length > 0 ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          />
                          <span>
                            Evidencia Fotográfica Obligatoria de Cierre Técnico (Nivel IV) ·{' '}
                            {otPhotoWitnesses.length} foto{otPhotoWitnesses.length === 1 ? '' : 's'}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-600">
                          {otPhotoWitnesses.length > 0
                            ? 'Fotografía(s) de cierre capturada(s) y listas para vincularse al informe PDF QA/QC.'
                            : 'Requisito obligatorio para completar Nivel IV: tome al menos 1 fotografía con la cámara antes de firmar o cerrar la OT.'}
                        </p>
                      </div>

                      <CameraPhotoCaptureControl
                        otCode={activeWorkOrder.otCode}
                        tank={activeWorkOrder.tank}
                        modality={activeWorkOrder.modality}
                        compact
                        buttonLabel="Capturar Foto Nivel IV"
                        onPhotoSaved={handleGuidedPhotoSaved}
                      />
                    </div>

                    {photoClosureError && (
                      <div className="mt-2 rounded bg-rose-700 px-3 py-1.5 text-[11px] font-semibold text-white">
                        {photoClosureError}
                      </div>
                    )}

                    {otPhotoWitnesses.length > 0 && (
                      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {otPhotoWitnesses.map((photo) => {
                          const url = otPhotoUrls[photo.id];
                          return (
                            <div
                              key={photo.id}
                              className="overflow-hidden rounded border border-slate-200 bg-slate-50"
                            >
                              <div className="aspect-video w-full bg-slate-900">
                                {url && (
                                  <img
                                    src={url}
                                    alt={photo.title}
                                    className="h-full w-full object-cover"
                                  />
                                )}
                              </div>
                              <div className="flex items-center justify-between gap-1.5 px-2 py-1 text-[10px] text-slate-600">
                                <span className="truncate font-semibold text-slate-800">
                                  {formatBytes(photo.sizeBytes)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteGuidedPhoto(photo.id)}
                                  aria-label={`Eliminar fotografía ${photo.title}`}
                                  className="shrink-0 text-rose-700 hover:text-rose-900"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {SIGNATURE_META.map((sig) => {
                      const signed = Boolean(activeOrderState.signatures[sig.role]);
                      return (
                        <button
                          key={sig.role}
                          type="button"
                          onClick={() => {
                            const willCompleteAll4 = !signed && orderProgress.signatures === 3;
                            const requiresLevel4Photo =
                              !signed && (sig.role === 'frente' || willCompleteAll4);
                            if (requiresLevel4Photo && otPhotoWitnesses.length === 0) {
                              setPhotoClosureError(
                                `Firma ${sig.level} bloqueada: capture al menos 1 fotografía con la cámara como evidencia de cierre técnico.`
                              );
                              return;
                            }
                            if (willCompleteAll4 && closureGate?.isBlocked) {
                              setClosureBlockError(
                                `Cierre bloqueado por API 653 (t_min): registre Justificación Técnica o Reparación Previa antes de la 4ª firma.`
                              );
                              return;
                            }
                            setPhotoClosureError(null);
                            setClosureBlockError(null);
                            onToggleSignature(activeWorkOrder.otCode, sig.role);
                          }}
                          className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                            signed
                              ? 'border-emerald-500 bg-white text-emerald-900'
                              : 'border-slate-300 bg-white text-slate-700 hover:border-sky-600'
                          }`}
                        >
                          <div>
                            <div className="font-bold">
                              {sig.level} · {sig.title}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {signed ? 'Firmado' : 'Pendiente de firma'}
                            </div>
                          </div>
                          {signed ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                          ) : (
                            <span className="font-mono text-[11px] font-semibold text-sky-700">
                              Firmar
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-emerald-200/80 pt-4">
                    <span className="text-xs text-slate-600">
                      Actualiza automáticamente Campo, Seguimiento, KPIs Multi-Horizonte, SIAHO EPP, Procura, Presupuesto EV y PDF QA/QC.
                    </span>
                    <button
                      type="button"
                      onClick={handleAutoCompleteFinalPhase}
                      className={`inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-xs font-bold text-white transition-colors sm:text-sm ${
                        closureGate?.isBlocked || otPhotoWitnesses.length === 0
                          ? 'bg-rose-700 hover:bg-rose-800'
                          : 'bg-emerald-700 hover:bg-emerald-800'
                      }`}
                    >
                      {closureGate?.isBlocked || otPhotoWitnesses.length === 0 ? (
                        <Lock className="h-4 w-4" />
                      ) : (
                        <FileCheck2 className="h-4 w-4" />
                      )}
                      <span>
                        {closureGate?.isBlocked
                          ? 'Bloqueado por API 653 (t_min) — Validar Excepción'
                          : otPhotoWitnesses.length === 0
                            ? 'Capturar Foto Nivel IV para Completar'
                            : 'Completar Última Fase y Registrar Automáticamente'}
                      </span>
                    </button>
                  </div>
                </section>
              )}

              {/* CASE C: ACTIVITY COMPLETED & AUTOMATICALLY REGISTERED */}
              {isCompletedOt && (
                <section
                  aria-label="Actividad completada y registrada"
                  className="rounded-xl border border-emerald-300 bg-emerald-50/60 p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-700" />
                      <div>
                        <h3 className="text-base font-bold text-slate-900">
                          {justAutoRegisteredOt === activeWorkOrder.otCode
                            ? `Actividad ${activeWorkOrder.otCode} Registrada Automáticamente`
                            : `Actividad ${activeWorkOrder.otCode} Completada y Liberada (4/4 Firmas)`}
                        </h3>
                        <p className="mt-1 text-xs text-slate-700 tabular-nums">
                          {flatSteps.length}/{flatSteps.length} pasos verificados ·{' '}
                          {activeOrderState.executedHh ?? activeWorkOrder.hh} HH registradas ·{' '}
                          {otPhotoWitnesses.length} fotografía(s) Nivel IV vinculada(s) al PDF ·{' '}
                          {existingQaReport
                            ? `Reporte QA/QC ${existingQaReport.reportCode} emitido`
                            : 'Reporte QA/QC Niveles I–IV disponible en PDF'}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => onOpenQaReportPdf(activeWorkOrder.otCode)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-white px-4 py-2 text-xs font-bold text-emerald-900 transition-colors hover:bg-emerald-100"
                    >
                      <FileCheck2 className="h-4 w-4 text-emerald-700" />
                      <span>Ver / Descargar PDF QA/QC (Niveles I–IV)</span>
                    </button>

                    {nextPendingHierarchicalOrder ? (
                      <button
                        type="button"
                        onClick={handleAdvanceToNextActivity}
                        className="inline-flex items-center gap-2 rounded-lg bg-sky-700 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-sky-800"
                      >
                        <span>
                          Continuar con Siguiente Actividad ({nextPendingHierarchicalOrder.otCode} · EDT{' '}
                          {nextPendingHierarchicalOrder.edt})
                        </span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    ) : (
                      <span className="text-xs font-bold text-emerald-800">
                        Todas las actividades de este alcance están completadas y registradas.
                      </span>
                    )}
                  </div>
                </section>
              )}

              {/* Completed Steps Trail (Toggleable History for Current OT) */}
              {completedStepsList.length > 0 && (
                <div className="rounded-lg border border-slate-200 bg-white">
                  <button
                    type="button"
                    onClick={() => setShowCompletedTrail((prev) => !prev)}
                    className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <span className="tabular-nums">
                      Pasos ya completados en {activeWorkOrder.otCode} ({completedStepsList.length})
                    </span>
                    {showCompletedTrail ? (
                      <ChevronDown className="h-4 w-4 text-slate-400" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-slate-400" />
                    )}
                  </button>

                  {showCompletedTrail && (
                    <div className="divide-y divide-slate-100 border-t border-slate-100">
                      {completedStepsList.map((done) => (
                        <div
                          key={done.key}
                          className="flex items-start justify-between gap-3 px-4 py-2 text-xs"
                        >
                          <div className="flex min-w-0 items-start gap-2">
                            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                            <div className="min-w-0">
                              <span className="font-semibold text-slate-800 tabular-nums">
                                Paso {done.globalIndex + 1} · {done.levelNum}:{' '}
                              </span>
                              <span className="text-slate-600">{done.instruction}</span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              onToggleStep(activeWorkOrder.otCode, done.key)
                            }
                            className="shrink-0 text-[11px] font-semibold text-slate-400 hover:text-rose-700"
                          >
                            Revertir
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <DesignerCredit className="rounded-lg border border-slate-200" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
