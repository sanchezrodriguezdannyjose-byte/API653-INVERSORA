import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  Calculator,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Info,
  Plus,
  RotateCcw,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import {
  ALL_STEPS_EVALUATED,
  Api653CalculatorInput,
  Api653NumericRange,
  BrittleToughnessGroup,
  CHECKLIST_BLOCK_1_ITEMS,
  CHECKLIST_BLOCK_2_ITEMS,
  CHECKLIST_BLOCK_3_ITEMS,
  ComplianceStatus,
  ConstructionStandard,
  EvaluatedStepsMap,
  NO_STEPS_EVALUATED,
  RoofStructureType,
  ShellCourseInput,
  StepId,
  UnitSystem,
  buildPlainTextFullReport,
  clampToRange,
  convertInputUnits,
  createDefaultApi653Input,
  evaluateApi653Integrity,
  getApi653InputLimits,
} from '../utils/api653CalculatorEngine';
import { DesignerCredit } from './DesignerCredit';
import { Api653MeasurementDiagram } from './Api653MeasurementDiagram';
import {
  INSTITUTIONAL_META,
  TankId,
  WorkOrder,
} from '../data/activitiesData';
import {
  Api653CalculatorContextTarget,
  TankApi653EvaluationRecord,
  TankApi653EvaluationsMap,
  buildOrderApi653SummaryText,
  createDefaultTankApi653Input,
  createDefaultTankEvaluationsMap,
  resolveApi653LinkForArchetype,
  summarizeTankApi653Status,
} from '../utils/api653SystemIntegration';

interface Api653CalculatorModalProps {
  isOpen: boolean;
  initialTarget?: Api653CalculatorContextTarget;
  evaluationsMap?: TankApi653EvaluationsMap;
  activeUserName?: string;
  workOrders?: WorkOrder[];
  onUpdateTankEvaluation?: (tankId: TankId, next: TankApi653EvaluationRecord) => void;
  onSyncToWorkOrderNotes?: (otCode: string, text: string) => void;
  onOpenWorkOrderByCode?: (otCode: string) => void;
  onClose: () => void;
}

const STEP_DEFINITIONS = [
  {
    id: 1,
    short: 'Paso 1',
    title: 'Datos, UT y Cargas Externas',
    subtitle: 'Geometria, correccion termica UT, Tabla 4-1, viento, sismo y hot tapping.',
  },
  {
    id: 2,
    short: 'Paso 2',
    title: 'Envolvente y Picaduras',
    subtitle: 'Evaluacion anillo por anillo, H_max, vida remanente RL, grafico y picaduras.',
  },
  {
    id: 3,
    short: 'Paso 3',
    title: 'Fondo, Anular y Techo',
    subtitle: 'Espesor minimo remanente MRT, zona critica 3 in, placa anular y techo.',
  },
  {
    id: 4,
    short: 'Paso 4',
    title: 'Asentamientos y Verticalidad',
    subtitle: 'Malla N, ajuste coseno R2, borde, internos del fondo y verticalidad Secc. 10.5.',
  },
  {
    id: 5,
    short: 'Paso 5',
    title: 'Intervalos, Secc. 9 y 13',
    subtitle: 'Intervalos Secc. 6, soldaduras Secc. 9, matriz 3 rutas y placa Seccion 13.',
  },
] as const;

function statusBoxClass(status: ComplianceStatus): string {
  switch (status) {
    case 'CUMPLE':
      return 'border-emerald-300 bg-emerald-50 text-emerald-900';
    case 'ADVERTENCIA':
      return 'border-amber-300 bg-amber-50 text-amber-950';
    case 'NO CUMPLE':
      return 'border-rose-300 bg-rose-50 text-rose-950';
  }
}

function statusTextClass(status: ComplianceStatus): string {
  switch (status) {
    case 'CUMPLE':
      return 'text-emerald-700';
    case 'ADVERTENCIA':
      return 'text-amber-700';
    case 'NO CUMPLE':
      return 'text-rose-700';
  }
}

function safeNum(raw: string, fallback = 0): number {
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

function isOutOfRange(val: number, range: Api653NumericRange): boolean {
  return !Number.isFinite(val) || val < range.min || val > range.max;
}

function rangeBorderClass(
  val: number,
  range: Api653NumericRange,
  extraError = false
): string {
  return isOutOfRange(val, range) || extraError
    ? 'border-rose-500 bg-rose-50/70 text-rose-950 focus:border-rose-600'
    : 'border-slate-300 focus:border-sky-600';
}

function badgeBoxClass(isEvaluated: boolean, status: ComplianceStatus): string {
  return isEvaluated ? statusBoxClass(status) : 'border-slate-300 bg-slate-100 text-slate-600';
}

function badgeTextClass(isEvaluated: boolean, status: ComplianceStatus): string {
  return isEvaluated ? statusTextClass(status) : 'text-slate-500';
}

export function Api653CalculatorModal({
  isOpen,
  initialTarget,
  evaluationsMap,
  activeUserName = INSTITUTIONAL_META.residente,
  workOrders = [],
  onUpdateTankEvaluation,
  onSyncToWorkOrderNotes,
  onOpenWorkOrderByCode,
  onClose,
}: Api653CalculatorModalProps) {
  const [fallbackMap, setFallbackMap] = useState<TankApi653EvaluationsMap>(
    createDefaultTankEvaluationsMap
  );
  const effectiveMap = evaluationsMap ?? fallbackMap;

  const [activeTank, setActiveTank] = useState<TankId>(initialTarget?.tankId ?? 'T-2303');
  const activeRecord = effectiveMap[activeTank];
  const input = activeRecord.input;
  const evaluatedSteps = activeRecord.evaluatedSteps;

  const [openStepWindow, setOpenStepWindow] = useState<StepId | null>(null);
  const [sampleThicknessUt, setSampleThicknessUt] = useState<number>(0.5);
  const [copiedReport, setCopiedReport] = useState<boolean>(false);
  const [copiedPlate, setCopiedPlate] = useState<boolean>(false);
  const [selectedSyncOtCode, setSelectedSyncOtCode] = useState<string>(
    initialTarget?.otCode ?? ''
  );
  const [syncedFlashMsg, setSyncedFlashMsg] = useState<string>('');

  // Sync active tank, initial step, and target OT whenever the modal opens with a context target
  useEffect(() => {
    if (!isOpen) {
      setOpenStepWindow(null);
      setSyncedFlashMsg('');
      return;
    }
    const targetTank = initialTarget?.tankId ?? 'T-2303';
    setActiveTank(targetTank);
    setOpenStepWindow(initialTarget?.initialStep ?? null);
    if (initialTarget?.otCode) {
      setSelectedSyncOtCode(initialTarget.otCode);
    }
  }, [isOpen, initialTarget]);

  const tankApplicableOrders = useMemo(
    () =>
      workOrders.filter(
        (wo) =>
          wo.tank === activeTank &&
          resolveApi653LinkForArchetype({
            code: wo.archetypeCode,
            edt: wo.edt,
            norma: wo.norma,
            formatoNormativo: '',
            name: wo.name,
          }).isApplicable
      ),
    [workOrders, activeTank]
  );

  // Ensure selectedSyncOtCode stays valid for activeTank
  useEffect(() => {
    if (initialTarget?.otCode && tankApplicableOrders.some((w) => w.otCode === initialTarget.otCode)) {
      setSelectedSyncOtCode(initialTarget.otCode);
      return;
    }
    if (!tankApplicableOrders.some((w) => w.otCode === selectedSyncOtCode)) {
      setSelectedSyncOtCode(tankApplicableOrders[0]?.otCode ?? '');
    }
  }, [activeTank, initialTarget?.otCode, tankApplicableOrders, selectedSyncOtCode]);

  const commitTankRecord = (
    updater: (prev: TankApi653EvaluationRecord) => TankApi653EvaluationRecord
  ) => {
    const nextRec = updater(effectiveMap[activeTank]);
    if (onUpdateTankEvaluation) {
      onUpdateTankEvaluation(activeTank, nextRec);
    } else {
      setFallbackMap((prev) => ({ ...prev, [activeTank]: nextRec }));
    }
  };

  const setInput = (
    updater:
      | Api653CalculatorInput
      | ((prev: Api653CalculatorInput) => Api653CalculatorInput)
  ) => {
    commitTankRecord((prevRec) => ({
      ...prevRec,
      input: typeof updater === 'function' ? updater(prevRec.input) : updater,
      updatedAt: new Date().toISOString(),
      updatedBy: activeUserName,
    }));
  };

  const setEvaluatedSteps = (
    updater:
      | EvaluatedStepsMap
      | ((prev: EvaluatedStepsMap) => EvaluatedStepsMap)
  ) => {
    commitTankRecord((prevRec) => ({
      ...prevRec,
      evaluatedSteps:
        typeof updater === 'function' ? updater(prevRec.evaluatedSteps) : updater,
      updatedAt: new Date().toISOString(),
      updatedBy: activeUserName,
    }));
  };

  // Layered Escape close: first closes active step window, then closes calculator
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (openStepWindow !== null) {
        setOpenStepWindow(null);
      } else {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, openStepWindow, onClose]);

  const limits = useMemo(() => getApi653InputLimits(input.unitSystem), [input.unitSystem]);
  const evalResult = useMemo(() => evaluateApi653Integrity(input), [input]);
  const stepValidationIssues = useMemo(
    () =>
      openStepWindow
        ? evalResult.validationIssues.filter((v) => v.step === openStepWindow)
        : [],
    [evalResult.validationIssues, openStepWindow]
  );

  const evaluatedStepCount = useMemo(
    () => ([1, 2, 3, 4, 5] as StepId[]).filter((id) => evaluatedSteps[id]).length,
    [evaluatedSteps]
  );

  const pendingStepNumbers = useMemo(
    () => ([1, 2, 3, 4, 5] as StepId[]).filter((id) => !evaluatedSteps[id]),
    [evaluatedSteps]
  );

  const activeComplianceSummary = useMemo(() => {
    const activeStatuses: ComplianceStatus[] = [];
    if (evaluatedSteps[1]) {
      activeStatuses.push(
        evalResult.windStatus,
        evalResult.seismicStatus,
        evalResult.hotTapStatus,
        evalResult.brittleStatus
      );
    }
    if (evaluatedSteps[2]) {
      activeStatuses.push(
        evalResult.shellStatus,
        evalResult.pittingStatus,
        evalResult.shellDistortionStatus
      );
    }
    if (evaluatedSteps[3]) {
      activeStatuses.push(
        evalResult.bottomMrtStatus,
        evalResult.cpStatus,
        evalResult.criticalZoneStatus,
        evalResult.annularRoofStatus
      );
    }
    if (evaluatedSteps[4]) {
      activeStatuses.push(evalResult.settlementStatus);
    }
    if (evaluatedSteps[5]) {
      activeStatuses.push(evalResult.nozzleRepairStatus);
    }

    const nonCompliant = activeStatuses.filter((s) => s === 'NO CUMPLE').length;
    const warning = activeStatuses.filter((s) => s === 'ADVERTENCIA').length;
    const compliant = activeStatuses.filter((s) => s === 'CUMPLE').length;
    const status: ComplianceStatus | 'PENDIENTE' =
      activeStatuses.length === 0
        ? 'PENDIENTE'
        : nonCompliant > 0
          ? 'NO CUMPLE'
          : warning > 0
            ? 'ADVERTENCIA'
            : 'CUMPLE';

    return {
      status,
      nonCompliant,
      warning,
      compliant,
      hasChecks: activeStatuses.length > 0,
    };
  }, [evaluatedSteps, evalResult]);

  const shellChartData = useMemo(
    () =>
      evalResult.courseResults.map((c) => ({
        name: `Anillo ${c.courseNumber}`,
        t1_corr: Number(c.t1Corr.toFixed(3)),
        t_min: Number(c.tMin.toFixed(3)),
        ...(c.tMinHydro !== null ? { t_min_hidro: Number(c.tMinHydro.toFixed(3)) } : {}),
      })),
    [evalResult.courseResults]
  );

  const stepStatuses = useMemo<Record<number, ComplianceStatus>>(() => {
    const s1 = [evalResult.windStatus, evalResult.seismicStatus, evalResult.hotTapStatus, evalResult.brittleStatus];
    const step1: ComplianceStatus = s1.includes('NO CUMPLE')
      ? 'NO CUMPLE'
      : s1.includes('ADVERTENCIA')
        ? 'ADVERTENCIA'
        : 'CUMPLE';

    const s2 = [evalResult.shellStatus, evalResult.pittingStatus, evalResult.shellDistortionStatus];
    const step2: ComplianceStatus = s2.includes('NO CUMPLE')
      ? 'NO CUMPLE'
      : s2.includes('ADVERTENCIA')
        ? 'ADVERTENCIA'
        : 'CUMPLE';

    const s3 = [
      evalResult.bottomMrtStatus,
      evalResult.cpStatus,
      evalResult.criticalZoneStatus,
      evalResult.annularRoofStatus,
    ];
    const step3: ComplianceStatus = s3.includes('NO CUMPLE')
      ? 'NO CUMPLE'
      : s3.includes('ADVERTENCIA')
        ? 'ADVERTENCIA'
        : 'CUMPLE';

    const step4 = evalResult.settlementStatus;
    const step5 =
      evalResult.nozzleRepairStatus === 'NO CUMPLE'
        ? 'NO CUMPLE'
        : evalResult.overallStatus;

    return { 1: step1, 2: step2, 3: step3, 4: step4, 5: step5 };
  }, [evalResult]);

  if (!isOpen) return null;

  const isUs = input.unitSystem === 'US';
  const u = evalResult.unitLabels;

  const handleUnitChange = (nextUnit: UnitSystem) => {
    if (nextUnit === input.unitSystem) return;
    setSampleThicknessUt((prev) =>
      nextUnit === 'SI' ? Math.round(prev * 25.4 * 100) / 100 : Math.round((prev / 25.4) * 1000) / 1000
    );
    setInput((prev) => convertInputUnits(prev, nextUnit));
  };

  const markStepEvaluated = (stepId: StepId | null) => {
    if (!stepId) return;
    setEvaluatedSteps((prev) => (prev[stepId] ? prev : { ...prev, [stepId]: true }));
  };

  const handleEvaluateAllSteps = () => {
    setEvaluatedSteps({ ...ALL_STEPS_EVALUATED });
  };

  const handleResetDefaults = () => {
    const fresh = createDefaultTankApi653Input(activeTank, input.unitSystem);
    commitTankRecord((prevRec) => ({
      ...prevRec,
      input: fresh,
      evaluatedSteps: { ...NO_STEPS_EVALUATED },
      updatedAt: null,
      updatedBy: activeUserName,
      syncedOtCodes: [],
    }));
    setSampleThicknessUt(input.unitSystem === 'US' ? 0.5 : 12.7);
  };

  const handleSyncToOrder = (targetOtCode: string) => {
    if (!targetOtCode || !onSyncToWorkOrderNotes) return;
    const wo = workOrders.find((w) => w.otCode === targetOtCode);
    const link = resolveApi653LinkForArchetype({
      code: wo?.archetypeCode ?? initialTarget?.archetypeCode ?? 'P08',
      edt: wo?.edt ?? '2.3',
      norma: wo?.norma ?? 'API 653',
      formatoNormativo: initialTarget?.formatCode ?? 'FMT-SGM-NDT-653',
      name: wo?.name ?? 'Evaluación API 653',
    });
    const text = buildOrderApi653SummaryText(activeRecord, link);
    onSyncToWorkOrderNotes(targetOtCode, text);
    commitTankRecord((prevRec) => ({
      ...prevRec,
      syncedOtCodes: prevRec.syncedOtCodes.includes(targetOtCode)
        ? prevRec.syncedOtCodes
        : [...prevRec.syncedOtCodes, targetOtCode],
    }));
    setSyncedFlashMsg(`Dictamen anexado a bitácora de ${targetOtCode}`);
    window.setTimeout(() => setSyncedFlashMsg(''), 3200);
  };

  const updateField = <K extends keyof Api653CalculatorInput>(
    key: K,
    value: Api653CalculatorInput[K]
  ) => {
    markStepEvaluated(openStepWindow);
    setInput((prev) => ({ ...prev, [key]: value }));
  };

  const updateCourse = (id: string, patch: Partial<ShellCourseInput>) => {
    markStepEvaluated(openStepWindow ?? 2);
    setInput((prev) => ({
      ...prev,
      courses: prev.courses.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
  };

  const handleAddCourse = () => {
    markStepEvaluated(openStepWindow ?? 2);
    setInput((prev) => {
      const last = prev.courses[prev.courses.length - 1];
      const nextNum = prev.courses.length + 1;
      const nextCourse: ShellCourseInput = {
        id: `c-${Date.now().toString(36)}`,
        courseNumber: nextNum,
        height: last ? last.height : prev.unitSystem === 'US' ? 8.0 : 2.44,
        jointEfficiency: last ? last.jointEfficiency : 0.85,
        tNom: last ? last.tNom : prev.unitSystem === 'US' ? 0.25 : 6.35,
        tPrev: last ? last.tPrev : prev.unitSystem === 'US' ? 0.24 : 6.1,
        t1: last ? last.t1 : prev.unitSystem === 'US' ? 0.235 : 5.97,
        t2: last ? last.t2 : prev.unitSystem === 'US' ? 0.21 : 5.33,
        isLocalCorrosion: false,
      };
      return {
        ...prev,
        courses: [...prev.courses, nextCourse],
      };
    });
  };

  const handleDeleteCourse = (id: string) => {
    markStepEvaluated(openStepWindow ?? 2);
    setInput((prev) => {
      if (prev.courses.length <= 1) return prev;
      const filtered = prev.courses
        .filter((c) => c.id !== id)
        .map((c, idx) => ({ ...c, courseNumber: idx + 1 }));
      const firstId = filtered[0].id;
      return {
        ...prev,
        courses: filtered,
        pittingCourseId: filtered.some((c) => c.id === prev.pittingCourseId)
          ? prev.pittingCourseId
          : firstId,
        repairRefCourseId: filtered.some((c) => c.id === prev.repairRefCourseId)
          ? prev.repairRefCourseId
          : firstId,
      };
    });
  };

  const handleCopyFullReport = async () => {
    const plainReport = buildPlainTextFullReport(input, evalResult, evaluatedSteps);
    try {
      await navigator.clipboard.writeText(plainReport);
      setCopiedReport(true);
      window.setTimeout(() => setCopiedReport(false), 2600);
    } catch {
      // Fallback download if clipboard is blocked
      handleDownloadTxtReport();
    }
  };

  const handleDownloadTxtReport = () => {
    const plainReport = buildPlainTextFullReport(input, evalResult, evaluatedSteps);
    const blob = new Blob([plainReport], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Informe-API653-${input.tag || 'Tanque'}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleCopyNameplate = async () => {
    try {
      await navigator.clipboard.writeText(evalResult.nameplatePlainText);
      setCopiedPlate(true);
      window.setTimeout(() => setCopiedPlate(false), 2400);
    } catch {
      // Ignore clipboard restriction
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex flex-col bg-slate-100 text-slate-900"
      role="dialog"
      aria-modal="true"
      aria-label="Calculadora Integral API 653 - Evaluacion de Integridad de Tanques Atmosfericos"
    >
      {/* Compact Single-Bar Industrial Navy Header with Active Tank Switcher */}
      <header className="shrink-0 border-b border-slate-800 bg-slate-900 text-white">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-2.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Calculator className="h-5 w-5 shrink-0 text-sky-400" aria-hidden="true" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-sm font-bold tracking-tight text-white sm:text-base">
                  Calculadora Integral API 653
                </h1>
                {initialTarget?.otCode && (
                  <span className="rounded border border-sky-500/40 bg-sky-900/60 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-200">
                    OT {initialTarget.otCode}
                  </span>
                )}
              </div>
              <p className="mt-0.5 truncate text-[11px] text-slate-300 tabular-nums">
                Activo {activeTank} ({input.tag || activeTank}) · D {input.diameter.toFixed(1)} {u.lenLarge} x H{' '}
                {input.totalHeight.toFixed(1)} {u.lenLarge} · G = {input.specificGravity.toFixed(2)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
            {/* Tank Selector (T-2303 / T-2208 / T-2209) */}
            <div
              className="flex items-center rounded-lg border border-slate-700 bg-slate-800 p-0.5"
              role="group"
              aria-label="Selector de tanque activo del sistema"
            >
              {INSTITUTIONAL_META.tanques.map((tId) => {
                const tankSummary = summarizeTankApi653Status(effectiveMap[tId]);
                const isSel = activeTank === tId;
                const dotClass =
                  tankSummary.status === 'PENDIENTE'
                    ? 'bg-slate-400'
                    : tankSummary.status === 'CUMPLE'
                      ? 'bg-emerald-400'
                      : tankSummary.status === 'ADVERTENCIA'
                        ? 'bg-amber-400'
                        : 'bg-rose-400';
                return (
                  <button
                    key={tId}
                    type="button"
                    onClick={() => {
                      setActiveTank(tId);
                      setSyncedFlashMsg('');
                    }}
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 font-mono text-[11px] font-bold transition-colors ${
                      isSel
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
                    <span>{tId}</span>
                  </button>
                );
              })}
            </div>

            {/* Compact Unit Selector */}
            <div
              className="flex items-center rounded-lg border border-slate-700 bg-slate-800 p-0.5"
              role="group"
              aria-label="Selector global de sistema de unidades"
            >
              <button
                type="button"
                onClick={() => handleUnitChange('US')}
                title="US Customary (in, ft, psi, deg F)"
                className={`whitespace-nowrap rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                  isUs
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <span className="sm:hidden">US (in, ft, psi)</span>
                <span className="hidden sm:inline">US Customary (in, ft, psi, deg F)</span>
              </button>
              <button
                type="button"
                onClick={() => handleUnitChange('SI')}
                title="Sistema Internacional (mm, m, MPa, deg C)"
                className={`whitespace-nowrap rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                  !isUs
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <span className="sm:hidden">SI (mm, m, MPa)</span>
                <span className="hidden sm:inline">Sistema Internacional (mm, m, MPa, deg C)</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleResetDefaults}
                title={`Restablecer valores por defecto de ${activeTank}`}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Restablecer</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-600 bg-slate-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-600"
              >
                <X className="h-3.5 w-3.5" />
                <span>Cerrar</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Executive Overview Hub */}
      <main className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-6">
        <div className="mx-auto max-w-[1440px] space-y-5">
          {/* System & Work Order Integration Strip */}
          {(initialTarget || tankApplicableOrders.length > 0) && (
            <section
              aria-label="Integracion con Ordenes de Trabajo y Formatos"
              className="flex flex-col gap-2.5 rounded-xl border border-sky-200 bg-sky-50/80 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2 font-bold text-slate-900">
                  <span className="text-sky-800">Enlace SGM API 653 · {activeTank}</span>
                  {initialTarget?.sourceLabel && (
                    <span className="rounded border border-sky-300 bg-white px-2 py-0.5 font-mono text-[10px] text-sky-900">
                      Origen: {initialTarget.sourceLabel}
                    </span>
                  )}
                  {initialTarget?.formatCode && (
                    <span className="rounded border border-slate-300 bg-white px-2 py-0.5 font-mono text-[10px] text-slate-700">
                      {initialTarget.formatCode}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-700">
                  Los datos confirmados de {activeTank} se reflejan automaticamente en Programa, Planificacion, Formatos, Ordenes de Trabajo y Anexos PDF.
                </p>
              </div>

              {onSyncToWorkOrderNotes && tankApplicableOrders.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <select
                    aria-label="Orden de trabajo vinculada para bitacora"
                    value={selectedSyncOtCode}
                    onChange={(e) => setSelectedSyncOtCode(e.target.value)}
                    className="max-w-[230px] rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-[11px] font-semibold text-slate-900"
                  >
                    {tankApplicableOrders.map((wo) => (
                      <option key={wo.otCode} value={wo.otCode}>
                        {wo.otCode} ({wo.edt}) · {wo.name.slice(0, 28)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!selectedSyncOtCode}
                    onClick={() => handleSyncToOrder(selectedSyncOtCode)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-sky-700 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-sky-800 disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>Registrar en Bitacora OT</span>
                  </button>
                  {onOpenWorkOrderByCode && selectedSyncOtCode && (
                    <button
                      type="button"
                      onClick={() => onOpenWorkOrderByCode(selectedSyncOtCode)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 hover:border-sky-600 hover:text-sky-700"
                    >
                      <span>Abrir OT</span>
                      <ExternalLink className="h-3 w-3" />
                    </button>
                  )}
                  {syncedFlashMsg && (
                    <span className="font-semibold text-emerald-700">{syncedFlashMsg}</span>
                  )}
                </div>
              )}
            </section>
          )}

          {/* Unified Dictamen Banner + 4 KPI Grid */}
          <section
            aria-label="Resumen ejecutivo de integridad"
            className="overflow-hidden rounded-xl border border-slate-200 bg-white"
          >
            <div
              className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 ${
                activeComplianceSummary.status === 'PENDIENTE'
                  ? 'border-slate-200 bg-slate-100 text-slate-800'
                  : statusBoxClass(activeComplianceSummary.status)
              }`}
            >
              <div className="flex items-center gap-2 text-sm font-bold">
                {activeComplianceSummary.status === 'PENDIENTE' ? (
                  <Info className="h-4 w-4 text-sky-700" />
                ) : activeComplianceSummary.status === 'CUMPLE' ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                ) : activeComplianceSummary.status === 'ADVERTENCIA' ? (
                  <AlertTriangle className="h-4 w-4 text-amber-700" />
                ) : (
                  <ShieldAlert className="h-4 w-4 text-rose-700" />
                )}
                <span>
                  {evaluatedStepCount === 0
                    ? 'Dictamen Global: PENDIENTE DE INGRESO DE DATOS'
                    : evaluatedStepCount < 5
                      ? `Dictamen Parcial (${evaluatedStepCount} de 5 pasos): ${activeComplianceSummary.status}`
                      : `Dictamen Global: ${activeComplianceSummary.status}`}
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs font-semibold tabular-nums">
                {activeComplianceSummary.hasChecks ? (
                  <>
                    <span>Cumple: {activeComplianceSummary.compliant}</span>
                    <span aria-hidden="true">·</span>
                    <span>Advertencia: {activeComplianceSummary.warning}</span>
                    <span aria-hidden="true">·</span>
                    <span>No Cumple: {activeComplianceSummary.nonCompliant}</span>
                  </>
                ) : (
                  <span className="text-slate-600">0 de 5 pasos ingresados</span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 divide-x divide-y divide-slate-200 lg:grid-cols-4 lg:divide-y-0 tabular-nums">
              <div className="p-3.5 sm:p-4">
                <div className="text-[11px] font-semibold text-slate-500">Nivel Max. H_max</div>
                <div className="mt-1 font-mono text-lg font-bold text-slate-900 sm:text-xl">
                  {evaluatedSteps[1] || evaluatedSteps[2]
                    ? `${evalResult.tankMaxFillHeightHmax.toFixed(2)} ${u.lenLarge}`
                    : 'Pendiente'}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-600">
                  {evaluatedSteps[1] || evaluatedSteps[2] ? (
                    <>
                      Operativo: {input.liquidHeight.toFixed(1)} {u.lenLarge} · Anillo{' '}
                      {evalResult.bottleneckCourseByHmax?.courseNumber ?? 1}
                      {evalResult.tankMaxHydroHeightHt !== null
                        ? ` · H_t Hidro: ${evalResult.tankMaxHydroHeightHt.toFixed(2)} ${u.lenLarge}`
                        : ''}
                    </>
                  ) : (
                    'Ingrese Paso 1 y Paso 2 para calcular'
                  )}
                </div>
              </div>

              <div className="p-3.5 sm:p-4">
                <div className="text-[11px] font-semibold text-slate-500">Correccion UT y Acero</div>
                <div className="mt-1 font-mono text-lg font-bold text-sky-800 sm:text-xl">
                  {evaluatedSteps[1] ? evalResult.factorUt.toFixed(4) : 'Pendiente'}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-600">
                  {evaluatedSteps[1]
                    ? `S_inf ${evalResult.sInf.toFixed(0)} · S_sup ${evalResult.sSup.toFixed(0)} ${u.stress}`
                    : 'Ingrese temperatura y acero en Paso 1'}
                </div>
              </div>

              <div className="p-3.5 sm:p-4">
                <div className="text-[11px] font-semibold text-slate-500">Fondo MRT y Asentamiento</div>
                <div className="mt-1 font-mono text-lg font-bold text-slate-900 sm:text-xl">
                  {evaluatedSteps[3]
                    ? `${evalResult.mrtProjected.toFixed(3)} ${u.lenSmall}`
                    : 'Pendiente'}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-600">
                  {evaluatedSteps[3] || evaluatedSteps[4]
                    ? `Min ${evalResult.mrtMinRequired.toFixed(3)} · S_med ${input.outOfPlaneMeasuredS.toFixed(2)}/${evalResult.outOfPlaneMaxS.toFixed(2)} ${u.lenSmall}`
                    : 'Ingrese mediciones de Pasos 3 y 4'}
                </div>
              </div>

              <div className="p-3.5 sm:p-4">
                <div className="text-[11px] font-semibold text-slate-500">Intervalos Seccion 6</div>
                <div className="mt-1 font-mono text-lg font-bold text-emerald-700 sm:text-xl">
                  {evaluatedSteps[2] && evaluatedSteps[3]
                    ? `${evalResult.externalFormalIntervalYears.toFixed(1)} / ${evalResult.internalBottomIntervalYears.toFixed(1)} anios`
                    : 'Pendiente'}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-600">
                  {evaluatedSteps[2] && evaluatedSteps[3]
                    ? `Ext. Formal / Int. Fondo (UT ${evalResult.externalUtIntervalYears.toFixed(1)} a)`
                    : 'Requiere espesores de Pasos 2 y 3'}
                </div>
              </div>
            </div>

            {/* Explanatory Notice for Preloaded Data & Compliance Badges */}
            <div className="flex flex-col gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 text-[11px] leading-relaxed text-slate-700 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" aria-hidden="true" />
                <div className="space-y-0.5">
                  <p>
                    <span className="font-bold text-slate-900">
                      {evaluatedStepCount === 0
                        ? 'Esperando ingreso de datos: '
                        : evaluatedStepCount < 5
                          ? `Evaluacion parcial (${evaluatedStepCount} de 5 pasos confirmados): `
                          : 'Evaluacion completa guardada: '}
                    </span>
                    {evaluatedStepCount === 0
                      ? 'Los estados CUMPLE y NO CUMPLE no se activan hasta que usted ingrese o confirme sus mediciones en cada paso (se muestran valores base de referencia TK-101 al abrir).'
                      : evaluatedStepCount < 5
                        ? `Faltan por ingresar/confirmar los pasos ${pendingStepNumbers.join(', ')}. Los pasos pendientes no emiten CUMPLE ni NO CUMPLE.`
                        : 'Todos los pasos cuentan con datos ingresados y guardados automaticamente; el dictamen global es definitivo para revision del inspector.'}
                  </p>
                  <p className="text-slate-600">
                    <span className="font-semibold text-emerald-700">CUMPLE</span> = dentro de API 653 ·{' '}
                    <span className="font-semibold text-amber-700">ADVERTENCIA</span> = margen reducido o analisis adicional ·{' '}
                    <span className="font-semibold text-rose-700">NO CUMPLE</span> = fuera de norma.
                  </p>
                </div>
              </div>
              {evaluatedStepCount < 5 && (
                <div className="flex shrink-0 flex-wrap items-center gap-2 pl-6 sm:pl-0">
                  <button
                    type="button"
                    onClick={() => setOpenStepWindow(pendingStepNumbers[0] ?? 1)}
                    className="rounded-md bg-sky-700 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-sky-800"
                  >
                    Ingresar Paso {pendingStepNumbers[0] ?? 1}
                  </button>
                  <button
                    type="button"
                    onClick={handleEvaluateAllSteps}
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-sky-600 hover:text-sky-700"
                  >
                    {evaluatedStepCount === 0 ? 'Probar Ejemplo TK-101' : 'Confirmar Restantes'}
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* 5 Step Cards + 1 Consolidated Export Card (Balanced 3x2 Grid) */}
          <section aria-label="Modulos de evaluacion API 653" className="space-y-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 sm:text-base">
                Modulos de Evaluacion API 653
              </h2>
              <p className="text-xs text-slate-600">
                Seleccione un paso para ingresar o confirmar sus variables y visualizar el dictamen normativo en ventana independiente.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {STEP_DEFINITIONS.map((step) => {
                const isDone = evaluatedSteps[step.id];
                const st = stepStatuses[step.id];
                const stepPreview = !isDone
                  ? 'Sin datos ingresados — Haga clic para ingresar'
                  : step.id === 1
                    ? `Viento: ${evalResult.windStatus} · Sismo: ${evalResult.seismicStatus} · Hot Tap: ${evalResult.hotTapStatus}`
                    : step.id === 2
                      ? `${evalResult.courseResults.length} anillos · RL min: ${(
                          evalResult.bottleneckCourseByRl?.remainingLife ?? 0
                        ).toFixed(1)} anios · Picaduras: ${evalResult.pittingStatus}`
                      : step.id === 3
                        ? `MRT: ${evalResult.mrtProjected.toFixed(3)} ${u.lenSmall} · Zona 3 in: ${evalResult.criticalZoneStatus}`
                        : step.id === 4
                          ? `N = ${evalResult.minPerimeterPointsN} pts · R2 = ${input.cosineR2.toFixed(2)} · Verticalidad: ${evalResult.plumbnessPass ? 'CUMPLE' : 'NO CUMPLE'}`
                          : `Ruta 1: ${evaluatedStepCount === 5 ? evalResult.route1Operative.status : 'PARCIAL'} · Expediente Secc. 13.2`;

                return (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => setOpenStepWindow(step.id)}
                    className="group flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-sky-600"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono font-bold text-sky-800">{step.short}</span>
                        <span className={`font-bold ${badgeTextClass(isDone, st)}`}>
                          {isDone ? st : 'PENDIENTE'}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 group-hover:text-sky-800">
                        {step.title}
                      </h3>
                      <p className="text-xs leading-relaxed text-slate-600">{step.subtitle}</p>
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                      <span className="truncate font-mono text-[11px] text-slate-700 tabular-nums">
                        {stepPreview}
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-sky-700 group-hover:text-sky-800">
                        <span>{isDone ? 'Editar' : 'Ingresar'}</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </button>
                );
              })}

              {/* 6th Symmetrical Card: Consolidated Plain-Text Export */}
              <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900 p-4 text-white">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-bold text-sky-300">Informe Completo</span>
                    <span className="text-[11px] text-slate-400">Texto Plano Limpio</span>
                  </div>
                  <h3 className="text-sm font-bold text-white">
                    Reporte Integral y Placa Secc. 13.1
                  </h3>
                  <p className="text-xs leading-relaxed text-slate-300">
                    Copie o descargue los resultados consolidados de los 5 pasos, formulas y recomendaciones en texto plano.
                  </p>
                </div>

                <div className="flex items-center gap-2 border-t border-slate-800 pt-2.5">
                  <button
                    type="button"
                    onClick={() => void handleCopyFullReport()}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-500"
                  >
                    {copiedReport ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedReport ? 'Copiado' : 'Copiar Informe'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadTxtReport}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>TXT</span>
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Compact Decision Matrix Summary */}
          <section className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
              <h2 className="text-sm font-bold text-slate-900">
                Matriz de Decision en Vivo (API 653 / API 579-1)
              </h2>
              {evaluatedStepCount < 5 && (
                <span className="text-[11px] font-semibold text-slate-500">
                  {evaluatedStepCount === 0
                    ? 'Se habilitara al ingresar datos'
                    : `Parcial (${evaluatedStepCount}/5 pasos)`}
                </span>
              )}
            </div>
            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3 text-xs">
              {[
                { num: '1. Ruta Operativa', data: evalResult.route1Operative },
                { num: '2. Ruta API 579-1 FFS', data: evalResult.route2EngineeringFfs },
                { num: '3. Ruta Reparacion Mecanica', data: evalResult.route3MechanicalRepair },
              ].map((route) => {
                const isMatrixReady = evaluatedStepCount === 5;
                return (
                  <div
                    key={route.num}
                    className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 font-bold">
                      <span className="text-slate-900">{route.num}</span>
                      <span className={badgeTextClass(isMatrixReady, route.data.status)}>
                        {isMatrixReady ? route.data.status : 'PENDIENTE'}
                      </span>
                    </div>
                    <div className="text-slate-700">
                      {isMatrixReady
                        ? route.data.headline
                        : 'Complete los 5 pasos para emitir la recomendacion definitiva de esta ruta.'}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Pertinent Engineering Advisories & Technical Sign-off */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
              <h2 className="text-sm font-bold text-slate-900">
                Avisos Normativos y Validaciones Pertinentes (API 653)
              </h2>
              <span className="text-[11px] font-semibold text-slate-500">
                {evalResult.advisories.length} aviso(s) activo(s)
              </span>
            </div>

            {evalResult.advisories.length > 0 && (
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 text-xs">
                {evalResult.advisories.map((adv) => (
                  <div
                    key={adv.id}
                    className={`rounded-lg border p-3 ${
                      adv.severity === 'ADVERTENCIA'
                        ? 'border-amber-300 bg-amber-50 text-amber-950'
                        : 'border-sky-200 bg-sky-50 text-slate-800'
                    }`}
                  >
                    <div className="font-bold">{adv.title}</div>
                    <p className="mt-1 leading-relaxed">{adv.detail}</p>
                  </div>
                ))}
              </div>
            )}

            <p className="text-[11px] leading-relaxed text-slate-600">
              Nota tecnica: Los calculos y dictamenes constituyen una herramienta de soporte ingenieril. Toda autorizacion de nivel de llenado, extension de intervalo, reparacion o exencion de prueba hidrostatica debe ser validada y firmada por un Inspector Certificado API 653 (y un ingeniero especialista cuando aplique Seccion 4.3.3.2 o API 579-1).
            </p>
          </section>

          <DesignerCredit />
        </div>
      </main>

      {/* External Floating Window for Selected Step */}
      {openStepWindow !== null && (() => {
        const currentStepDef =
          STEP_DEFINITIONS.find((s) => s.id === openStepWindow) ?? STEP_DEFINITIONS[0];
        const isCurrentStepDone = evaluatedSteps[openStepWindow];
        const currentStepStatus = stepStatuses[openStepWindow] ?? 'CUMPLE';
        return (
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/75 p-2 backdrop-blur-xs sm:p-5"
            role="dialog"
            aria-modal="true"
            aria-label={`${currentStepDef.short}: ${currentStepDef.title}`}
            onClick={() => setOpenStepWindow(null)}
          >
            <div
              className="flex max-h-[92vh] w-full max-w-6xl min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-300 bg-slate-100 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* External Window Header */}
              <div className="flex items-center justify-between gap-3 border-b border-slate-800 bg-slate-900 px-4 py-3 text-white sm:px-6">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-sky-300">
                    <span className="font-mono font-bold">
                      {currentStepDef.short} de 5
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Tanque {input.tag || 'SIN TAG'}</span>
                    <span aria-hidden="true">·</span>
                    <span className={
                      !isCurrentStepDone
                        ? 'font-bold text-slate-300'
                        : currentStepStatus === 'CUMPLE'
                          ? 'font-bold text-emerald-400'
                          : currentStepStatus === 'ADVERTENCIA'
                            ? 'font-bold text-amber-300'
                            : 'font-bold text-rose-400'
                    }>
                      {isCurrentStepDone ? currentStepStatus : 'PENDIENTE DE DATOS'}
                    </span>
                  </div>
                  <h2 className="mt-0.5 truncate text-sm font-bold text-white sm:text-base">
                    {currentStepDef.title}
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => setOpenStepWindow(null)}
                  aria-label="Cerrar ventana del paso"
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-slate-600 bg-slate-800 px-3 py-1.5 text-xs font-bold text-white hover:border-rose-600 hover:bg-rose-700 transition-colors"
                >
                  <X className="h-4 w-4" />
                  <span>Cerrar</span>
                </button>
              </div>

              {/* External Window Scrollable Interactive Body */}
              <div className="min-w-0 flex-1 overflow-y-auto p-4 sm:p-6">
                <div className="space-y-6">
                  {stepValidationIssues.length > 0 && (
                    <div
                      className={`rounded-xl border p-3.5 text-xs ${
                        stepValidationIssues.some((v) => v.severity === 'ERROR')
                          ? 'border-rose-300 bg-rose-50 text-rose-950'
                          : 'border-amber-300 bg-amber-50 text-amber-950'
                      }`}
                    >
                      <div className="flex items-center gap-2 font-bold">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        <span>
                          Validacion de Rangos e Invariantes Normativos (Paso {openStepWindow}):{' '}
                          {stepValidationIssues.length}{' '}
                          {stepValidationIssues.length === 1 ? 'observacion' : 'observaciones'}
                        </span>
                      </div>
                      <ul className="mt-1.5 list-disc space-y-1 pl-5">
                        {stepValidationIssues.map((issue) => (
                          <li key={issue.id}>
                            <span className="font-bold">[{issue.severity}]</span> {issue.message}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
          {/* ================================================================= */}
          {/* PASO 1: DATOS GENERALES, CORRECCION TERMICA UT Y CARGAS EXTERNAS  */}
          {/* ================================================================= */}
          {openStepWindow === 1 && (
            <div className="space-y-6">
              {/* 1.1 General Tank Data, UT Thermal & Steel */}
              <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      1.1 Datos Generales del Tanque, Correccion Termica UT y Propiedades del Acero
                    </h2>
                    <p className="text-xs text-slate-600">
                      Parametros geometricos, nivel operativo, correccion por temperatura en servicio y esfuerzos admisibles segun Tabla 4-1 de API 653.
                    </p>
                  </div>
                  <span className="font-mono text-xs font-bold text-sky-800 tabular-nums">
                    Factor_UT = {evalResult.factorUt.toFixed(5)}
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="block text-xs">
                    <span className="font-semibold text-slate-700">Tag del Tanque</span>
                    <input
                      type="text"
                      value={input.tag}
                      onChange={(e) => updateField('tag', e.target.value)}
                      className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm font-bold text-slate-900 focus:border-sky-600 focus:outline-none"
                    />
                  </label>

                  <label className="block text-xs">
                    <span className="font-semibold text-slate-700">
                      Diametro Nominal D ({u.lenLarge})
                    </span>
                    <input
                      type="number"
                      step={limits.diameter.step}
                      min={limits.diameter.min}
                      max={limits.diameter.max}
                      value={input.diameter}
                      onChange={(e) => updateField('diameter', safeNum(e.target.value, limits.diameter.min))}
                      onBlur={() =>
                        updateField('diameter', clampToRange(input.diameter, limits.diameter.min, limits.diameter.max))
                      }
                      className={`mt-1 w-full rounded-md border px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:outline-none ${rangeBorderClass(
                        input.diameter,
                        limits.diameter
                      )}`}
                    />
                    <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                      Rango: {limits.diameter.label}
                    </span>
                  </label>

                  <label className="block text-xs">
                    <span className="font-semibold text-slate-700">
                      Altura Maxima de Liquido H ({u.lenLarge})
                    </span>
                    <input
                      type="number"
                      step={limits.liquidHeight.step}
                      min={limits.liquidHeight.min}
                      max={limits.liquidHeight.max}
                      value={input.liquidHeight}
                      onChange={(e) => updateField('liquidHeight', safeNum(e.target.value, 0))}
                      onBlur={() =>
                        updateField(
                          'liquidHeight',
                          clampToRange(input.liquidHeight, limits.liquidHeight.min, limits.liquidHeight.max)
                        )
                      }
                      className={`mt-1 w-full rounded-md border px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:outline-none ${rangeBorderClass(
                        input.liquidHeight,
                        limits.liquidHeight,
                        input.liquidHeight > input.totalHeight
                      )}`}
                    />
                    <span
                      className={`mt-0.5 block font-mono text-[10px] ${
                        input.liquidHeight > input.totalHeight
                          ? 'font-bold text-rose-700'
                          : 'text-slate-500'
                      }`}
                    >
                      {input.liquidHeight > input.totalHeight
                        ? `Excede H_tot (${input.totalHeight.toFixed(1)} ${u.lenLarge})`
                        : `Rango: ${limits.liquidHeight.label}`}
                    </span>
                  </label>

                  <label className="block text-xs">
                    <span className="font-semibold text-slate-700">
                      Altura Total Envolvente H_tot ({u.lenLarge})
                    </span>
                    <input
                      type="number"
                      step={limits.totalHeight.step}
                      min={limits.totalHeight.min}
                      max={limits.totalHeight.max}
                      value={input.totalHeight}
                      onChange={(e) => updateField('totalHeight', safeNum(e.target.value, limits.totalHeight.min))}
                      onBlur={() =>
                        updateField(
                          'totalHeight',
                          clampToRange(input.totalHeight, limits.totalHeight.min, limits.totalHeight.max)
                        )
                      }
                      className={`mt-1 w-full rounded-md border px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:outline-none ${rangeBorderClass(
                        input.totalHeight,
                        limits.totalHeight
                      )}`}
                    />
                    <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                      Rango: {limits.totalHeight.label}
                    </span>
                  </label>

                  <label className="block text-xs">
                    <span className="font-semibold text-slate-700">
                      Gravedad Especifica Max. G
                    </span>
                    <input
                      type="number"
                      step={limits.specificGravity.step}
                      min={limits.specificGravity.min}
                      max={limits.specificGravity.max}
                      value={input.specificGravity}
                      onChange={(e) => updateField('specificGravity', safeNum(e.target.value, 0.88))}
                      onBlur={() =>
                        updateField(
                          'specificGravity',
                          clampToRange(input.specificGravity, limits.specificGravity.min, limits.specificGravity.max)
                        )
                      }
                      className={`mt-1 w-full rounded-md border px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:outline-none ${rangeBorderClass(
                        input.specificGravity,
                        limits.specificGravity
                      )}`}
                    />
                    <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                      Rango: {limits.specificGravity.label}
                    </span>
                  </label>

                  <label className="block text-xs">
                    <span className="font-semibold text-slate-700">
                      Temperatura Metal T_metal ({u.temp})
                    </span>
                    <input
                      type="number"
                      step={limits.metalTemp.step}
                      min={limits.metalTemp.min}
                      max={limits.metalTemp.max}
                      value={input.metalTemp}
                      onChange={(e) => updateField('metalTemp', safeNum(e.target.value, isUs ? 70 : 21))}
                      onBlur={() =>
                        updateField(
                          'metalTemp',
                          clampToRange(input.metalTemp, limits.metalTemp.min, limits.metalTemp.max)
                        )
                      }
                      className={`mt-1 w-full rounded-md border px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:outline-none ${rangeBorderClass(
                        input.metalTemp,
                        limits.metalTemp
                      )}`}
                    />
                    <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                      Rango UT: {limits.metalTemp.label}
                    </span>
                  </label>

                  <label className="block text-xs">
                    <span className="font-semibold text-slate-700">
                      Anios desde Ultima Inspeccion (CR_ST)
                    </span>
                    <input
                      type="number"
                      step={limits.yearsSinceLastInspection.step}
                      min={limits.yearsSinceLastInspection.min}
                      max={limits.yearsSinceLastInspection.max}
                      value={input.yearsSinceLastInspection}
                      onChange={(e) =>
                        updateField('yearsSinceLastInspection', safeNum(e.target.value, 5))
                      }
                      onBlur={() =>
                        updateField(
                          'yearsSinceLastInspection',
                          clampToRange(
                            input.yearsSinceLastInspection,
                            limits.yearsSinceLastInspection.min,
                            limits.yearsSinceLastInspection.max
                          )
                        )
                      }
                      className={`mt-1 w-full rounded-md border px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:outline-none ${rangeBorderClass(
                        input.yearsSinceLastInspection,
                        limits.yearsSinceLastInspection
                      )}`}
                    />
                    <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                      Rango: {limits.yearsSinceLastInspection.label}
                    </span>
                  </label>

                  <label className="block text-xs">
                    <span className="font-semibold text-slate-700">
                      Anios desde Construccion Original (CR_LT)
                    </span>
                    <input
                      type="number"
                      step={limits.yearsSinceConstruction.step}
                      min={limits.yearsSinceConstruction.min}
                      max={limits.yearsSinceConstruction.max}
                      value={input.yearsSinceConstruction}
                      onChange={(e) =>
                        updateField('yearsSinceConstruction', safeNum(e.target.value, 22))
                      }
                      onBlur={() =>
                        updateField(
                          'yearsSinceConstruction',
                          clampToRange(
                            input.yearsSinceConstruction,
                            Math.max(limits.yearsSinceConstruction.min, input.yearsSinceLastInspection),
                            limits.yearsSinceConstruction.max
                          )
                        )
                      }
                      className={`mt-1 w-full rounded-md border px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:outline-none ${rangeBorderClass(
                        input.yearsSinceConstruction,
                        limits.yearsSinceConstruction,
                        input.yearsSinceConstruction < input.yearsSinceLastInspection
                      )}`}
                    />
                    <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                      Rango: {limits.yearsSinceConstruction.label}
                    </span>
                  </label>
                    <label className="block text-xs">
                      <span className="font-semibold text-slate-700">
                        Codigo de Construccion (Tabla 4-2 / 4-3)
                      </span>
                      <select
                        value={input.constructionStandard}
                        onChange={(e) =>
                          updateField('constructionStandard', e.target.value as ConstructionStandard)
                        }
                        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900 focus:border-sky-600 focus:outline-none"
                      >
                        <option value="API650_STD">API 650 (E ref = 0.85 - 1.00)</option>
                        <option value="API12C">API 12C (E ref = 0.85)</option>
                        <option value="RIVETED_BUTT">Remachado a Tope (Secc. 4.3.4, E ref = 0.75)</option>
                        <option value="RIVETED_LAP">Remachado Traslapado (Secc. 4.3.4, E ref = 0.60)</option>
                        <option value="UNKNOWN">Desconocido (E ref = 0.70)</option>
                      </select>
                    </label>
                </div>

                {/* Hydrostatic Evaluation Toggle & Thermal UT Comparison */}
                <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-2.5">
                    <label className="flex cursor-pointer items-center gap-2.5 font-semibold text-slate-900">
                      <input
                        type="checkbox"
                        checked={input.evalHydroTest}
                        onChange={(e) => updateField('evalHydroTest', e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-sky-700"
                      />
                      <span>Evaluar tambien prueba hidrostatica futura (G = 1.00)</span>
                    </label>
                    <label className="flex cursor-pointer items-center gap-2.5 font-semibold text-slate-900">
                      <input
                        type="checkbox"
                        disabled={evalResult.isRivetedShell}
                        checked={!evalResult.isRivetedShell && input.useVariableDesignPoint}
                        onChange={(e) => updateField('useVariableDesignPoint', e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-sky-700 disabled:opacity-50"
                      />
                      <span className={evalResult.isRivetedShell ? 'text-slate-500' : ''}>
                        {evalResult.isRivetedShell
                          ? 'Punto de Diseno Variable deshabilitado en tanque remachado (aplica Secc. 4.3.4)'
                          : `Usar Punto de Diseno Variable (Secc. 4.3.3.2 / API 650 5.6.4, E Tabla 4-2 ref = ${evalResult.recommendedJointEfficiency.toFixed(2)})`}
                      </span>
                    </label>

                    <div className="border-t border-slate-200 pt-2.5">
                      <div className="font-bold text-slate-800">
                        Comparativa Correccion Termica UT (Base: {isUs ? '70 deg F' : '21.1 deg C / 70 deg F'})
                      </div>
                      <p className="mt-1 font-mono text-[11px] text-slate-700">
                        {isUs
                          ? 'Formula: Factor_UT = 1 - 0.0001 x (T_metal_F - 70)'
                          : 'Formula: Factor_UT = 1 - 0.00018 x (T_metal_C - 21.11)'}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-3 tabular-nums">
                        <label className="inline-flex items-center gap-1.5">
                          <span className="text-slate-600">Espesor leido ({u.lenSmall}):</span>
                          <input
                            type="number"
                            step={limits.plateThickness.step}
                            min={limits.plateThickness.min}
                            max={limits.plateThickness.max}
                            value={sampleThicknessUt}
                            onChange={(e) =>
                              setSampleThicknessUt(
                                clampToRange(
                                  safeNum(e.target.value, limits.plateThickness.min),
                                  limits.plateThickness.min,
                                  limits.plateThickness.max
                                )
                              )
                            }
                            className="w-24 rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs font-bold text-slate-900"
                          />
                        </label>
                        <span className="font-mono font-bold text-sky-800">
                          Espesor corregido = {(sampleThicknessUt * evalResult.factorUt).toFixed(4)} {u.lenSmall}
                        </span>
                      </div>
                      <p className="mt-2 text-[11px] text-slate-600">
                        Instrumentos: medidor ultrasonico de espesores UT calibrado en bloque escalonado a temperatura real + termometro de contacto o pirometro infrarrojo.
                      </p>
                    </div>
                  </div>

                  {/* Steel Properties Box */}
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">
                        Propiedades Mecanicas del Acero (Tabla 4-1 / Secc. 4.3.4)
                      </span>
                      <label className="flex cursor-pointer items-center gap-2 font-semibold text-slate-800">
                        <input
                          type="checkbox"
                          checked={input.unknownMaterial || evalResult.isRivetedShell}
                          disabled={evalResult.isRivetedShell}
                          onChange={(e) => updateField('unknownMaterial', e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 text-sky-700 disabled:opacity-60"
                        />
                        <span>
                          {evalResult.isRivetedShell
                            ? 'Remachado (S = 21,000 psi / 145 MPa)'
                            : 'Material Desconocido'}
                        </span>
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <label className="block">
                        <span className="font-semibold text-slate-700">
                          Limite Elastico Y ({u.stress})
                        </span>
                        <input
                          type="number"
                          step={limits.yieldStrength.step}
                          min={limits.yieldStrength.min}
                          max={limits.yieldStrength.max}
                          disabled={input.unknownMaterial || evalResult.isRivetedShell}
                          value={
                            input.unknownMaterial || evalResult.isRivetedShell
                              ? evalResult.effectiveY
                              : input.yieldStrength
                          }
                          onChange={(e) =>
                            updateField('yieldStrength', safeNum(e.target.value, limits.yieldStrength.min))
                          }
                          onBlur={() =>
                            updateField(
                              'yieldStrength',
                              clampToRange(
                                input.yieldStrength,
                                limits.yieldStrength.min,
                                limits.yieldStrength.max
                              )
                            )
                          }
                          className={`mt-1 w-full rounded-md border bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-slate-900 tabular-nums disabled:bg-slate-200 disabled:text-slate-600 ${
                            input.unknownMaterial || evalResult.isRivetedShell
                              ? 'border-slate-300'
                              : rangeBorderClass(input.yieldStrength, limits.yieldStrength)
                          }`}
                        />
                        <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                          Rango: {limits.yieldStrength.label}
                        </span>
                      </label>
                      <label className="block">
                        <span className="font-semibold text-slate-700">
                          Resistencia Ultima T_uts ({u.stress})
                        </span>
                        <input
                          type="number"
                          step={limits.tensileStrength.step}
                          min={limits.tensileStrength.min}
                          max={limits.tensileStrength.max}
                          disabled={input.unknownMaterial || evalResult.isRivetedShell}
                          value={
                            input.unknownMaterial || evalResult.isRivetedShell
                              ? evalResult.effectiveTuts
                              : input.tensileStrength
                          }
                          onChange={(e) =>
                            updateField(
                              'tensileStrength',
                              safeNum(e.target.value, limits.tensileStrength.min)
                            )
                          }
                          onBlur={() =>
                            updateField(
                              'tensileStrength',
                              clampToRange(
                                input.tensileStrength,
                                Math.max(limits.tensileStrength.min, input.yieldStrength),
                                limits.tensileStrength.max
                              )
                            )
                          }
                          className={`mt-1 w-full rounded-md border bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-slate-900 tabular-nums disabled:bg-slate-200 disabled:text-slate-600 ${
                            input.unknownMaterial || evalResult.isRivetedShell
                              ? 'border-slate-300'
                              : rangeBorderClass(
                                  input.tensileStrength,
                                  limits.tensileStrength,
                                  input.tensileStrength < input.yieldStrength
                                )
                          }`}
                        />
                        <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                          Rango: {limits.tensileStrength.label}
                        </span>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 gap-2 rounded-md border border-slate-200 bg-white p-2.5 font-mono text-[11px] tabular-nums sm:grid-cols-2">
                      <div>
                        <div className="text-slate-500">Producto S_inf (Anillos 1 y 2)</div>
                        <div className="font-bold text-slate-900">
                          {evalResult.sInf.toFixed(1)} {u.stress}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {evalResult.isRivetedShell
                            ? 'Secc. 4.3.4.1 Remachado'
                            : input.unknownMaterial
                              ? 'Tabla 4-1 Desconocido'
                              : 'minimo(0.80 x Y, 0.429 x T_uts)'}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">Producto S_sup (Anillos 3+)</div>
                        <div className="font-bold text-slate-900">
                          {evalResult.sSup.toFixed(1)} {u.stress}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {evalResult.isRivetedShell
                            ? 'Secc. 4.3.4.1 Remachado'
                            : input.unknownMaterial
                              ? 'Tabla 4-1 Desconocido'
                              : 'minimo(0.88 x Y, 0.472 x T_uts)'}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">Hidrostatico St_inf (Anillos 1 y 2)</div>
                        <div className="font-bold text-sky-800">
                          {evalResult.sTInf.toFixed(1)} {u.stress}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {evalResult.isRivetedShell || input.unknownMaterial
                            ? 'Valor conservador Secc. 4.3'
                            : 'minimo(0.88 x Y, 0.472 x T_uts)'}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">Hidrostatico St_sup (Anillos 3+)</div>
                        <div className="font-bold text-sky-800">
                          {evalResult.sTSup.toFixed(1)} {u.stress}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {evalResult.isRivetedShell || input.unknownMaterial
                            ? 'Valor conservador Secc. 4.3'
                            : 'minimo(0.90 x Y, 0.519 x T_uts)'}
                        </div>
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-600">
                      Instrumentos: certificado MTR, analizador XRF/PMI y durometro portatil.
                    </p>
                  </div>
                </div>

                <div className="mt-4">
                  <Api653MeasurementDiagram
                    variant="general-geometry"
                    unitSystem={input.unitSystem}
                    tankTag={input.tag}
                    diameter={input.diameter}
                    liquidHeight={input.liquidHeight}
                    totalHeight={input.totalHeight}
                    metalTemp={input.metalTemp}
                  />
                </div>
              </section>

              {/* 1.2 Wind Stability & Stiffener Ring */}
              <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      1.2 Estabilidad contra Viento y Anillo Rigidizador (Seccion 4.3.7 y API 650 Seccion 5.9.7)
                    </h2>
                    <p className="text-xs text-slate-600">
                      Evaluacion de pandeo por presion de viento en envolvente superior (t_sup_corr ={' '}
                      {evalResult.tSupCorr.toFixed(3)} {u.lenSmall}).
                    </p>
                  </div>
                  <span
                    className={`rounded-md border px-2.5 py-1 text-xs font-bold ${badgeBoxClass(
                      evaluatedSteps[1],
                      evalResult.windStatus
                    )}`}
                  >
                    {evaluatedSteps[1] ? evalResult.windStatus : 'PENDIENTE'}
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <label className="block text-xs">
                    <span className="font-semibold text-slate-700">
                      Velocidad de Diseno del Viento V ({u.wind})
                    </span>
                    <input
                      type="number"
                      step={limits.windSpeed.step}
                      min={limits.windSpeed.min}
                      max={limits.windSpeed.max}
                      value={input.windSpeed}
                      onChange={(e) => updateField('windSpeed', safeNum(e.target.value, limits.windSpeed.min))}
                      onBlur={() =>
                        updateField(
                          'windSpeed',
                          clampToRange(input.windSpeed, limits.windSpeed.min, limits.windSpeed.max)
                        )
                      }
                      className={`mt-1 w-full rounded-md border px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:outline-none ${rangeBorderClass(
                        input.windSpeed,
                        limits.windSpeed
                      )}`}
                    />
                    <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                      Rango: {limits.windSpeed.label}
                    </span>
                  </label>
                  <label className="block text-xs">
                    <span className="font-semibold text-slate-700">
                      Altura Libre sin Rigidizar H_sin_rig ({u.lenLarge})
                    </span>
                    <input
                      type="number"
                      step={limits.unstiffenedHeight.step}
                      min={limits.unstiffenedHeight.min}
                      max={limits.unstiffenedHeight.max}
                      value={input.unstiffenedHeight}
                      onChange={(e) =>
                        updateField('unstiffenedHeight', safeNum(e.target.value, limits.unstiffenedHeight.min))
                      }
                      onBlur={() =>
                        updateField(
                          'unstiffenedHeight',
                          clampToRange(
                            input.unstiffenedHeight,
                            limits.unstiffenedHeight.min,
                            limits.unstiffenedHeight.max
                          )
                        )
                      }
                      className={`mt-1 w-full rounded-md border px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:outline-none ${rangeBorderClass(
                        input.unstiffenedHeight,
                        limits.unstiffenedHeight
                      )}`}
                    />
                    <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                      Rango: {limits.unstiffenedHeight.label}
                    </span>
                  </label>
                  <label className="block text-xs">
                    <span className="font-semibold text-slate-700">
                      Modulo de Seccion Real Rigidizador Z_real ({u.secMod})
                    </span>
                    <input
                      type="number"
                      step={limits.stiffenerZReal.step}
                      min={limits.stiffenerZReal.min}
                      max={limits.stiffenerZReal.max}
                      value={input.stiffenerZReal}
                      onChange={(e) => updateField('stiffenerZReal', safeNum(e.target.value, 0))}
                      onBlur={() =>
                        updateField(
                          'stiffenerZReal',
                          clampToRange(
                            input.stiffenerZReal,
                            limits.stiffenerZReal.min,
                            limits.stiffenerZReal.max
                          )
                        )
                      }
                      className={`mt-1 w-full rounded-md border px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:outline-none ${rangeBorderClass(
                        input.stiffenerZReal,
                        limits.stiffenerZReal
                      )}`}
                    />
                    <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                      Rango: {limits.stiffenerZReal.label}
                    </span>
                  </label>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs sm:grid-cols-2 lg:grid-cols-4 tabular-nums">
                  <div>
                    <div className="text-slate-500">Altura Transformada H_tr</div>
                    <div className="font-mono text-sm font-bold text-slate-900">
                      {evalResult.transformedHeightHtr.toFixed(2)} {u.lenLarge}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      Base fisica H_sin_rig = {input.unstiffenedHeight.toFixed(2)} {u.lenLarge}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Altura Max. Base H1</div>
                    <div className="font-mono text-sm font-bold text-slate-900">
                      {evalResult.h1Base.toFixed(2)} {u.lenLarge}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Altura Max. Ajustada Viento H1_adj</div>
                    <div
                      className={`font-mono text-sm font-bold ${
                        !evaluatedSteps[1]
                          ? 'text-slate-800'
                          : evalResult.windHeightPass
                            ? 'text-emerald-700'
                            : 'text-amber-700'
                      }`}
                    >
                      {evalResult.h1Adjusted.toFixed(2)} {u.lenLarge} (H_tr{' '}
                      {evalResult.windHeightPass ? '<=' : '>'} H1_adj)
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Modulo Requerido Rigidizador Z_req</div>
                    <div
                      className={`font-mono text-sm font-bold ${
                        !evaluatedSteps[1]
                          ? 'text-slate-800'
                          : evalResult.windZPass
                            ? 'text-emerald-700'
                            : 'text-rose-700'
                      }`}
                    >
                      {evalResult.zRequired.toFixed(2)} {u.secMod} (Z_real:{' '}
                      {input.stiffenerZReal.toFixed(2)} {u.secMod})
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {evalResult.windHeightPass
                        ? 'No requiere rigidizador intermedio (H_tr <= H1_adj)'
                        : 'Requiere rigidizador intermedio con Z_real >= Z_req'}
                    </div>
                  </div>
                </div>

                <div className="mt-3 space-y-1 text-xs text-slate-600">
                  <p className="font-mono text-[11px] text-slate-700">
                    {isUs
                      ? 'Formulas US: H_tr = suma(h_i x raiz_cuadrada((t_sup / t_i)^5)) | H1 = 947,000 x t_sup x raiz_cuadrada((t_sup / D)^3) | H1_adj = H1 x (120 / V)^2 | Z_req = 0.0001 x D^2 x H_sin_rig x (V / 120)^2'
                      : 'Formulas SI: H_tr = suma(h_i x raiz_cuadrada((t_sup / t_i)^5)) | H1 = 14.94 x t_sup x raiz_cuadrada((t_sup / D)^3) (t_sup en mm, D en m) | H1_adj = H1 x (193 / V)^2 | Z_req = 0.0579 x D^2 x H_sin_rig x (V / 193)^2 (cm3)'}
                  </p>
                  <p>
                    Instrumentos: anemometro o datos meteorologicos de sitio, medidor UT en anillos superiores y rigidizador, cinta metrica y galgas de soldadura.
                  </p>
                  <p className="font-semibold text-slate-800">
                    Criterio y solucion: H_tr &lt;= H1_adj o Z_real &gt;= Z_req; si falla, instalar o reforzar anillo rigidizador superior/intermedio o limitar nivel operativo bajo con vientos fuertes.
                  </p>
                </div>

                <div className="mt-4">
                  <Api653MeasurementDiagram
                    variant="wind-stiffener"
                    unitSystem={input.unitSystem}
                    tankTag={input.tag}
                  />
                </div>
              </section>

              {/* 1.3 Seismic & 1.4 Hot Tapping */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                    <h2 className="text-base font-bold text-slate-900">
                      1.3 Evaluacion Sismica y Anclajes (Anexo B / API 650 Anexo E)
                    </h2>
                    <span
                      className={`rounded-md border px-2.5 py-1 text-xs font-bold ${badgeBoxClass(
                        evaluatedSteps[1],
                        evalResult.seismicStatus
                      )}`}
                    >
                      {evaluatedSteps[1] ? evalResult.seismicStatus : 'PENDIENTE'}
                    </span>
                  </div>

                  <div className="mt-4 space-y-3 text-xs">
                    <label className="flex cursor-pointer items-center gap-2.5 font-semibold text-slate-900">
                      <input
                        type="checkbox"
                        checked={input.evalSeismic}
                        onChange={(e) => updateField('evalSeismic', e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-sky-700"
                      />
                      <span>Evaluar sismo / anclajes</span>
                    </label>

                    <label className="flex cursor-pointer items-center gap-2.5 font-semibold text-slate-900">
                      <input
                        type="checkbox"
                        disabled={!input.evalSeismic}
                        checked={input.anchorsGoodCondition}
                        onChange={(e) => updateField('anchorsGoodCondition', e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-sky-700 disabled:opacity-50"
                      />
                      <span>Pernos y sillas de anclaje en buen estado</span>
                    </label>

                    <div className="grid grid-cols-2 gap-3">
                      <label className="block">
                        <span className="font-semibold text-slate-700">Aceleracion S_DS (g)</span>
                        <input
                          type="number"
                          step={limits.seismicSds.step}
                          min={limits.seismicSds.min}
                          max={limits.seismicSds.max}
                          disabled={!input.evalSeismic}
                          value={input.seismicSds}
                          onChange={(e) => updateField('seismicSds', safeNum(e.target.value, 0))}
                          onBlur={() =>
                            updateField(
                              'seismicSds',
                              clampToRange(input.seismicSds, limits.seismicSds.min, limits.seismicSds.max)
                            )
                          }
                          className={`mt-1 w-full rounded-md border px-2.5 py-1.5 font-mono text-xs text-slate-900 tabular-nums focus:outline-none disabled:bg-slate-100 ${rangeBorderClass(
                            input.seismicSds,
                            limits.seismicSds
                          )}`}
                        />
                        <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                          Rango: {limits.seismicSds.label}
                        </span>
                      </label>
                      <label className="block">
                        <span className="font-semibold text-slate-700">Aceleracion S_D1 (g)</span>
                        <input
                          type="number"
                          step={limits.seismicSd1.step}
                          min={limits.seismicSd1.min}
                          max={limits.seismicSd1.max}
                          disabled={!input.evalSeismic}
                          value={input.seismicSd1}
                          onChange={(e) => updateField('seismicSd1', safeNum(e.target.value, 0))}
                          onBlur={() =>
                            updateField(
                              'seismicSd1',
                              clampToRange(input.seismicSd1, limits.seismicSd1.min, limits.seismicSd1.max)
                            )
                          }
                          className={`mt-1 w-full rounded-md border px-2.5 py-1.5 font-mono text-xs text-slate-900 tabular-nums focus:outline-none disabled:bg-slate-100 ${rangeBorderClass(
                            input.seismicSd1,
                            limits.seismicSd1
                          )}`}
                        />
                        <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                          Rango: {limits.seismicSd1.label}
                        </span>
                      </label>
                    </div>

                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1.5 tabular-nums">
                      <div className="font-mono font-bold text-slate-900">
                        H/D = {evalResult.seismicAspectRatioHD.toFixed(2)} | Factor Anclaje J = {evalResult.seismicAnchorageRatioJ.toFixed(2)} (Limite &lt;= 1.54)
                      </div>
                      <div className="font-mono text-slate-800">
                        Ola sloshing delta_s = {evalResult.seismicSloshingWave.toFixed(2)} {u.lenLarge} vs Borde libre = {evalResult.seismicFreeboardAvailable.toFixed(2)} {u.lenLarge} ({!evaluatedSteps[1] ? 'PENDIENTE' : evalResult.seismicFreeboardPass ? 'CUMPLE' : 'BORDE LIBRE INSUFICIENTE'})
                      </div>
                      <p className="text-slate-700">
                        Instrumentos: estacion total, nivel topografico, MT/PT en pernos, arandelas, tuercas y sillas de anclaje.
                      </p>
                      <p className="font-semibold text-slate-900">
                        Criterio y solucion: J &lt;= 0.785 estable sin anclaje, 0.785 &lt; J &lt;= 1.54 requiere verificar anclajes/juntas flexibles; si delta_s supera el borde libre, reducir nivel operativo.
                      </p>
                    </div>

                    <Api653MeasurementDiagram
                      variant="seismic-anchors"
                      unitSystem={input.unitSystem}
                      tankTag={input.tag}
                      compact
                    />
                  </div>
                </section>

                <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                    <h2 className="text-base font-bold text-slate-900">
                      1.4 Hot Tapping y Carbono Equivalente CE (Seccion 9.14 / Tabla 9-2)
                    </h2>
                    <span
                      className={`rounded-md border px-2.5 py-1 text-xs font-bold ${badgeBoxClass(
                        evaluatedSteps[1],
                        evalResult.hotTapStatus
                      )}`}
                    >
                      {evaluatedSteps[1] ? evalResult.hotTapStatus : 'PENDIENTE'}
                    </span>
                  </div>

                  <div className="mt-4 space-y-3 text-xs">
                    <label className="flex cursor-pointer items-center gap-2.5 font-semibold text-slate-900">
                      <input
                        type="checkbox"
                        checked={input.evalHotTap}
                        onChange={(e) => updateField('evalHotTap', e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-sky-700"
                      />
                      <span>Evaluar Hot Tapping en servicio</span>
                    </label>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <label className="block">
                        <span className="font-semibold text-slate-700">
                          Espesor Leido en Punto de Corte ({u.lenSmall})
                        </span>
                        <input
                          type="number"
                          step={limits.hotTapThicknessRead.step}
                          min={limits.hotTapThicknessRead.min}
                          max={limits.hotTapThicknessRead.max}
                          disabled={!input.evalHotTap}
                          value={input.hotTapThicknessRead}
                          onChange={(e) =>
                            updateField('hotTapThicknessRead', safeNum(e.target.value, limits.hotTapThicknessRead.min))
                          }
                          onBlur={() =>
                            updateField(
                              'hotTapThicknessRead',
                              clampToRange(
                                input.hotTapThicknessRead,
                                limits.hotTapThicknessRead.min,
                                limits.hotTapThicknessRead.max
                              )
                            )
                          }
                          className={`mt-1 w-full rounded-md border px-3 py-1.5 font-mono text-sm text-slate-900 tabular-nums focus:outline-none disabled:bg-slate-100 ${rangeBorderClass(
                            input.hotTapThicknessRead,
                            limits.hotTapThicknessRead
                          )}`}
                        />
                        <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                          Rango: {limits.hotTapThicknessRead.label}
                        </span>
                      </label>
                      <label className="block">
                        <span className="font-semibold text-slate-700">
                          Columna de Liquido sobre Boquilla ({u.lenLarge})
                        </span>
                        <input
                          type="number"
                          step={limits.hotTapLiquidHead.step}
                          min={limits.hotTapLiquidHead.min}
                          max={limits.hotTapLiquidHead.max}
                          disabled={!input.evalHotTap}
                          value={input.hotTapLiquidHead}
                          onChange={(e) =>
                            updateField('hotTapLiquidHead', safeNum(e.target.value, 0))
                          }
                          onBlur={() =>
                            updateField(
                              'hotTapLiquidHead',
                              clampToRange(
                                input.hotTapLiquidHead,
                                limits.hotTapLiquidHead.min,
                                limits.hotTapLiquidHead.max
                              )
                            )
                          }
                          className={`mt-1 w-full rounded-md border px-3 py-1.5 font-mono text-sm text-slate-900 tabular-nums focus:outline-none disabled:bg-slate-100 ${rangeBorderClass(
                            input.hotTapLiquidHead,
                            limits.hotTapLiquidHead
                          )}`}
                        />
                        <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                          Rango: {limits.hotTapLiquidHead.label}
                        </span>
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <label className="block">
                        <span className="font-semibold text-slate-700">% C</span>
                        <input
                          type="number"
                          step={limits.steelCarbonPct.step}
                          min={limits.steelCarbonPct.min}
                          max={limits.steelCarbonPct.max}
                          value={input.steelCarbonPct}
                          onChange={(e) => updateField('steelCarbonPct', safeNum(e.target.value, 0))}
                          onBlur={() =>
                            updateField(
                              'steelCarbonPct',
                              clampToRange(
                                input.steelCarbonPct,
                                limits.steelCarbonPct.min,
                                limits.steelCarbonPct.max
                              )
                            )
                          }
                          className={`mt-1 w-full rounded border px-2 py-1 font-mono text-xs tabular-nums focus:outline-none ${rangeBorderClass(
                            input.steelCarbonPct,
                            limits.steelCarbonPct
                          )}`}
                        />
                      </label>
                      <label className="block">
                        <span className="font-semibold text-slate-700">% Mn</span>
                        <input
                          type="number"
                          step={limits.steelManganesePct.step}
                          min={limits.steelManganesePct.min}
                          max={limits.steelManganesePct.max}
                          value={input.steelManganesePct}
                          onChange={(e) => updateField('steelManganesePct', safeNum(e.target.value, 0))}
                          onBlur={() =>
                            updateField(
                              'steelManganesePct',
                              clampToRange(
                                input.steelManganesePct,
                                limits.steelManganesePct.min,
                                limits.steelManganesePct.max
                              )
                            )
                          }
                          className={`mt-1 w-full rounded border px-2 py-1 font-mono text-xs tabular-nums focus:outline-none ${rangeBorderClass(
                            input.steelManganesePct,
                            limits.steelManganesePct
                          )}`}
                        />
                      </label>
                      <label className="block">
                        <span className="font-semibold text-slate-700">% Cr+Mo+V</span>
                        <input
                          type="number"
                          step={limits.steelCrMoVPct.step}
                          min={limits.steelCrMoVPct.min}
                          max={limits.steelCrMoVPct.max}
                          value={input.steelCrMoVPct}
                          onChange={(e) => updateField('steelCrMoVPct', safeNum(e.target.value, 0))}
                          onBlur={() =>
                            updateField(
                              'steelCrMoVPct',
                              clampToRange(
                                input.steelCrMoVPct,
                                limits.steelCrMoVPct.min,
                                limits.steelCrMoVPct.max
                              )
                            )
                          }
                          className={`mt-1 w-full rounded border px-2 py-1 font-mono text-xs tabular-nums focus:outline-none ${rangeBorderClass(
                            input.steelCrMoVPct,
                            limits.steelCrMoVPct
                          )}`}
                        />
                      </label>
                      <label className="block">
                        <span className="font-semibold text-slate-700">% Ni+Cu</span>
                        <input
                          type="number"
                          step={limits.steelNiCuPct.step}
                          min={limits.steelNiCuPct.min}
                          max={limits.steelNiCuPct.max}
                          value={input.steelNiCuPct}
                          onChange={(e) => updateField('steelNiCuPct', safeNum(e.target.value, 0))}
                          onBlur={() =>
                            updateField(
                              'steelNiCuPct',
                              clampToRange(
                                input.steelNiCuPct,
                                limits.steelNiCuPct.min,
                                limits.steelNiCuPct.max
                              )
                            )
                          }
                          className={`mt-1 w-full rounded border px-2 py-1 font-mono text-xs tabular-nums focus:outline-none ${rangeBorderClass(
                            input.steelNiCuPct,
                            limits.steelNiCuPct
                          )}`}
                        />
                      </label>
                    </div>

                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1 tabular-nums">
                      <div className="font-mono font-bold text-slate-900">
                        Espesor corr = {evalResult.hotTapThicknessCorr.toFixed(3)} {u.lenSmall} (&gt;= {evalResult.hotTapMinThickReq.toFixed(4)}) | Nivel &gt;= {evalResult.hotTapMinHeadReq.toFixed(1)} {u.lenLarge} | CE = {evalResult.carbonEquivalentPct.toFixed(3)}% ({evalResult.ceWithinStandardLimit ? '<= 0.45% OK' : '> 0.45% Requiere precalentamiento'})
                      </div>
                      <p className="text-slate-600">
                        Formula: CE = C + Mn/6 + (Cr+Mo+V)/5 + (Ni+Cu)/15. Instrumentos: UT, detector laminaciones, PMI/OES y cinta de aforo.
                      </p>
                    </div>

                    <Api653MeasurementDiagram
                      variant="hot-tapping"
                      unitSystem={input.unitSystem}
                      tankTag={input.tag}
                      compact
                    />
                  </div>
                </section>
              </div>

              {/* 1.5 Brittle Fracture Consideration (API 653 Sec. 5 / Fig. 5-1 & Fig. 5-2) */}
              <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      1.5 Evaluacion de Fractura Fragil (Seccion 5, Fig. 5-1 y Fig. 5-2)
                    </h2>
                    <p className="text-xs text-slate-600">
                      Verifica esfuerzo de membrana (&lt;= 7,000 psi / 48.3 MPa), historial de prueba hidrostatica y curva MDMT vs temperatura minima ambiental (L1DMAT).
                    </p>
                  </div>
                  <span
                    className={`rounded-md border px-2.5 py-1 text-xs font-bold ${badgeBoxClass(
                      evaluatedSteps[1],
                      evalResult.brittleStatus
                    )}`}
                  >
                    {evaluatedSteps[1] ? evalResult.brittleStatus : 'PENDIENTE'}
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 text-xs">
                  <label className="flex cursor-pointer items-center gap-2 font-semibold text-slate-900">
                    <input
                      type="checkbox"
                      checked={input.evalBrittleFracture}
                      onChange={(e) => updateField('evalBrittleFracture', e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-sky-700"
                    />
                    <span>Evaluar Fractura Fragil</span>
                  </label>

                  <label className="block">
                    <span className="font-semibold text-slate-700">
                      Temp. Minima Media Diaria L1DMAT ({u.temp})
                    </span>
                    <input
                      type="number"
                      step={limits.lowestOneDayMeanTemp.step}
                      min={limits.lowestOneDayMeanTemp.min}
                      max={limits.lowestOneDayMeanTemp.max}
                      disabled={!input.evalBrittleFracture}
                      value={input.lowestOneDayMeanTemp}
                      onChange={(e) =>
                        updateField('lowestOneDayMeanTemp', safeNum(e.target.value, 65))
                      }
                      onBlur={() =>
                        updateField(
                          'lowestOneDayMeanTemp',
                          clampToRange(
                            input.lowestOneDayMeanTemp,
                            limits.lowestOneDayMeanTemp.min,
                            limits.lowestOneDayMeanTemp.max
                          )
                        )
                      }
                      className={`mt-1 w-full rounded-md border px-3 py-1.5 font-mono text-sm tabular-nums focus:outline-none disabled:bg-slate-100 ${rangeBorderClass(
                        input.lowestOneDayMeanTemp,
                        limits.lowestOneDayMeanTemp
                      )}`}
                    />
                    <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                      Rango: {limits.lowestOneDayMeanTemp.label}
                    </span>
                  </label>

                  <label className="block">
                    <span className="font-semibold text-slate-700">Grupo de Tenacidad Fig. 5-2</span>
                    <select
                      disabled={!input.evalBrittleFracture}
                      value={input.brittleToughnessGroup}
                      onChange={(e) =>
                        updateField('brittleToughnessGroup', e.target.value as BrittleToughnessGroup)
                      }
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs disabled:bg-slate-100"
                    >
                      <option value="DESCONOCIDO_PRE1960">Desconocido / Pre-1960 (Curva A)</option>
                      <option value="A283C_A36">ASTM A283 Gr C / A36 (Curva B)</option>
                      <option value="A516_NORMALIZADO">ASTM A516 Normalizado / Impacto (Curva C)</option>
                    </select>
                  </label>

                  <label className="flex cursor-pointer items-center gap-2 font-semibold text-slate-900">
                    <input
                      type="checkbox"
                      disabled={!input.evalBrittleFracture}
                      checked={input.hasHydrotestOrServiceExempt}
                      onChange={(e) => updateField('hasHydrotestOrServiceExempt', e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-sky-700 disabled:opacity-50"
                    />
                    <span>Exencion por servicio &gt;= 100% o hidro &gt; 36 h (Secc. 5.3.5)</span>
                  </label>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs sm:grid-cols-3 tabular-nums font-mono">
                  <div>
                    Esfuerzo Membrana Anillo 1: <span className="font-bold text-slate-900">{evalResult.brittleMembraneStress.toFixed(0)} {u.stress}</span> ({evalResult.brittleExemption7000Pass ? 'Exento <= 7,000 psi' : '> 7,000 psi'})
                  </div>
                  <div>
                    MDMT Limite Fig. 5-2: <span className="font-bold text-slate-900">{evalResult.brittleMdmtRequired.toFixed(1)} {u.temp}</span> vs L1DMAT {input.lowestOneDayMeanTemp.toFixed(1)} {u.temp}
                  </div>
                  <div className="font-bold text-slate-900">
                    Resultado Secc. 5: {evaluatedSteps[1] ? evalResult.brittleStatus : 'PENDIENTE'}
                  </div>
                </div>
              </section>
            </div>
          )}

          {/* ================================================================= */}
          {/* PASO 2: EVALUACION ANILLO POR ANILLO Y PICADURAS DISPERSAS        */}
          {/* ================================================================= */}
          {openStepWindow === 2 && (
            <div className="space-y-6">
              {/* 2.1 Dynamic Course-by-Course Table + Recharts BarChart */}
              <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      2.1 Evaluacion Anillo por Anillo de la Envolvente (Seccion 4.3)
                    </h2>
                    <p className="text-xs text-slate-600">
                      Calculo de t_min, H_max, longitud critica L, tasas CR_ST / CR_LT, RCA y vida remanente RL de abajo hacia arriba.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-md border px-2.5 py-1 text-xs font-bold ${badgeBoxClass(
                        evaluatedSteps[2],
                        evalResult.shellStatus
                      )}`}
                    >
                      Envolvente: {evaluatedSteps[2] ? evalResult.shellStatus : 'PENDIENTE'}
                    </span>
                    <button
                      type="button"
                      onClick={handleAddCourse}
                      className="inline-flex items-center gap-1.5 rounded-md bg-sky-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-800"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Agregar Anillo
                    </button>
                  </div>
                </div>

                {evalResult.diameterExceedsOneFootLimit && !evalResult.isRivetedShell && (
                  <div className="mt-4 rounded-lg border border-sky-300 bg-sky-50 p-3 text-xs text-sky-950">
                    <span className="font-bold">METODO NORMATIVO ACTIVO (Seccion 4.3.3.2 / API 650 Secc. 5.6.4): </span>
                    El diametro D supera 200 ft (61 m); t_min, t_min hidrostatico y H_max se calculan automaticamente mediante el Metodo de Punto de Diseno Variable (VDP).
                  </div>
                )}

                {evalResult.isRivetedShell && (
                  <div className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
                    <span className="font-bold">TANQUE REMACHADO (Seccion 4.3.4.1 / Tabla 4-3): </span>
                    Aplica esfuerzo admisible S = {evalResult.sInf.toFixed(0)} {u.stress} ({isUs ? '21,000 psi' : '145 MPa'}). Seleccione en la columna E la eficiencia de junta correspondiente de Tabla 4-3 (1.00 si la zona esta a &gt;= 6 in de los remaches).
                  </div>
                )}

                {/* Bottleneck Summary Banner */}
                <div className="mt-4 grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs sm:grid-cols-3 tabular-nums">
                  <div>
                    <div className="text-slate-500">Cuello de Botella por Nivel Maximo</div>
                    <div className="font-mono text-sm font-bold text-slate-900">
                      Anillo {evalResult.bottleneckCourseByHmax?.courseNumber ?? 1} (H_max ={' '}
                      {evalResult.tankMaxFillHeightHmax.toFixed(2)} {u.lenLarge}
                      {evalResult.tankMaxHydroHeightHt !== null
                        ? ` | H_t Hidro = ${evalResult.tankMaxHydroHeightHt.toFixed(2)} ${u.lenLarge}`
                        : ''}
                      )
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Menor Vida Remanente (RL)</div>
                    <div className="font-mono text-sm font-bold text-slate-900">
                      Anillo {evalResult.bottleneckCourseByRl?.courseNumber ?? 1} (
                      {(evalResult.bottleneckCourseByRl?.remainingLife ?? 0).toFixed(1)} anios)
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Doble Criterio Secc. 4.3.2.1 y 4.3.3.1</div>
                    <div className="font-mono text-xs font-semibold text-slate-800">
                      1) t1_corr &gt;= t_min, 2) t2_corr &gt;= 0.60 x t_min, 3) t2 &lt;= t1 y t_min &gt;= {isUs ? '0.10 in' : '2.5 mm'}
                    </div>
                  </div>
                </div>

                {/* Responsive Table */}
                <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200">
                  <table className="min-w-full divide-y divide-slate-200 text-xs tabular-nums">
                    <thead className="bg-slate-900 text-white">
                      <tr>
                        <th className="px-2.5 py-2 text-left font-semibold">Anillo</th>
                        <th className="px-2.5 py-2 text-left font-semibold">Altura ({u.lenLarge})</th>
                        <th className="px-2.5 py-2 text-left font-semibold">H_anillo</th>
                        <th className="px-2.5 py-2 text-left font-semibold">E</th>
                        <th className="px-2.5 py-2 text-left font-semibold">S ({u.stress})</th>
                        <th className="px-2.5 py-2 text-left font-semibold">t_nom</th>
                        <th className="px-2.5 py-2 text-left font-semibold">t_prev</th>
                        <th className="px-2.5 py-2 text-left font-semibold">t1 leido</th>
                        <th className="px-2.5 py-2 text-left font-semibold">t2 leido</th>
                        <th className="px-2.5 py-2 text-center font-semibold">Local (1)</th>
                        <th className="px-2.5 py-2 text-right font-semibold">t1_corr / t2_corr</th>
                        <th className="px-2.5 py-2 text-right font-semibold">t_min (0.6x)</th>
                        <th className="px-2.5 py-2 text-right font-semibold">L ({u.lenSmall})</th>
                        <th className="px-2.5 py-2 text-right font-semibold">H_max ({u.lenLarge})</th>
                        <th className="px-2.5 py-2 text-right font-semibold">CR</th>
                        <th className="px-2.5 py-2 text-right font-semibold">RL (anios)</th>
                        <th className="px-2.5 py-2 text-center font-semibold">Estado</th>
                        <th className="px-2 py-2 text-center font-semibold">Accion</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 bg-white">
                      {input.courses.map((raw, idx) => {
                        const calc = evalResult.courseResults[idx];
                        const t2ExceedsT1 = raw.t2 > raw.t1;
                        return (
                          <tr key={raw.id} className="hover:bg-slate-50">
                            <td className="px-2.5 py-2 font-mono font-bold text-slate-900">
                              #{calc.courseNumber}
                            </td>
                            <td className="px-2 py-1.5">
                              <input
                                type="number"
                                step={limits.courseHeight.step}
                                min={limits.courseHeight.min}
                                max={limits.courseHeight.max}
                                value={raw.height}
                                onChange={(e) =>
                                  updateCourse(raw.id, {
                                    height: safeNum(e.target.value, limits.courseHeight.min),
                                  })
                                }
                                onBlur={() =>
                                  updateCourse(raw.id, {
                                    height: clampToRange(
                                      raw.height,
                                      limits.courseHeight.min,
                                      limits.courseHeight.max
                                    ),
                                  })
                                }
                                className={`w-16 rounded border px-1.5 py-1 font-mono text-xs ${rangeBorderClass(
                                  raw.height,
                                  limits.courseHeight
                                )}`}
                              />
                            </td>
                            <td className="px-2.5 py-2 font-mono text-slate-700">
                              {calc.liquidHeightAtBottom.toFixed(1)}
                            </td>
                            <td className="px-2 py-1.5">
                              <select
                                value={raw.jointEfficiency}
                                onChange={(e) =>
                                  updateCourse(raw.id, {
                                    jointEfficiency: clampToRange(
                                      safeNum(e.target.value, 0.85),
                                      limits.jointEfficiency.min,
                                      limits.jointEfficiency.max
                                    ),
                                  })
                                }
                                className="rounded border border-slate-300 bg-white px-1.5 py-1 font-mono text-xs"
                              >
                                <option value={1.0}>1.00</option>
                                <option value={0.9}>0.90</option>
                                <option value={0.85}>0.85</option>
                                <option value={0.75}>0.75</option>
                                <option value={0.7}>0.70</option>
                                <option value={0.6}>0.60</option>
                                <option value={0.45}>0.45</option>
                                <option value={0.35}>0.35</option>
                              </select>
                            </td>
                            <td className="px-2.5 py-2 font-mono text-slate-700">
                              {calc.allowableStressS.toFixed(0)}
                            </td>
                            <td className="px-2 py-1.5">
                              <input
                                type="number"
                                step={limits.plateThickness.step}
                                min={limits.plateThickness.min}
                                max={limits.plateThickness.max}
                                value={raw.tNom}
                                onChange={(e) =>
                                  updateCourse(raw.id, {
                                    tNom: safeNum(e.target.value, limits.plateThickness.min),
                                  })
                                }
                                onBlur={() =>
                                  updateCourse(raw.id, {
                                    tNom: clampToRange(
                                      raw.tNom,
                                      limits.plateThickness.min,
                                      limits.plateThickness.max
                                    ),
                                  })
                                }
                                className={`w-18 rounded border px-1.5 py-1 font-mono text-xs ${rangeBorderClass(
                                  raw.tNom,
                                  limits.plateThickness
                                )}`}
                              />
                            </td>
                            <td className="px-2 py-1.5">
                              <input
                                type="number"
                                step={limits.plateThickness.step}
                                min={limits.plateThickness.min}
                                max={limits.plateThickness.max}
                                value={raw.tPrev}
                                onChange={(e) =>
                                  updateCourse(raw.id, {
                                    tPrev: safeNum(e.target.value, limits.plateThickness.min),
                                  })
                                }
                                onBlur={() =>
                                  updateCourse(raw.id, {
                                    tPrev: clampToRange(
                                      raw.tPrev,
                                      limits.plateThickness.min,
                                      limits.plateThickness.max
                                    ),
                                  })
                                }
                                className={`w-18 rounded border px-1.5 py-1 font-mono text-xs ${rangeBorderClass(
                                  raw.tPrev,
                                  limits.plateThickness
                                )}`}
                              />
                            </td>
                            <td className="px-2 py-1.5">
                              <input
                                type="number"
                                step={limits.plateThickness.step}
                                min={limits.plateThickness.min}
                                max={limits.plateThickness.max}
                                value={raw.t1}
                                onChange={(e) =>
                                  updateCourse(raw.id, {
                                    t1: safeNum(e.target.value, limits.plateThickness.min),
                                  })
                                }
                                onBlur={() =>
                                  updateCourse(raw.id, {
                                    t1: clampToRange(
                                      raw.t1,
                                      limits.plateThickness.min,
                                      limits.plateThickness.max
                                    ),
                                  })
                                }
                                className={`w-18 rounded border px-1.5 py-1 font-mono text-xs font-bold ${rangeBorderClass(
                                  raw.t1,
                                  limits.plateThickness,
                                  t2ExceedsT1
                                )}`}
                              />
                            </td>
                            <td className="px-2 py-1.5">
                              <input
                                type="number"
                                step={limits.plateThickness.step}
                                min={limits.plateThickness.min}
                                max={Math.min(limits.plateThickness.max, raw.t1)}
                                value={raw.t2}
                                onChange={(e) =>
                                  updateCourse(raw.id, {
                                    t2: safeNum(e.target.value, limits.plateThickness.min),
                                  })
                                }
                                onBlur={() =>
                                  updateCourse(raw.id, {
                                    t2: clampToRange(
                                      raw.t2,
                                      limits.plateThickness.min,
                                      Math.max(
                                        limits.plateThickness.min,
                                        Math.min(limits.plateThickness.max, raw.t1)
                                      )
                                    ),
                                  })
                                }
                                className={`w-18 rounded border px-1.5 py-1 font-mono text-xs ${rangeBorderClass(
                                  raw.t2,
                                  limits.plateThickness,
                                  t2ExceedsT1
                                )}`}
                              />
                              {t2ExceedsT1 && (
                                <div className="mt-0.5 font-mono text-[10px] font-bold text-rose-700">
                                  t2 &gt; t1
                                </div>
                              )}
                            </td>
                            <td className="px-2 py-1.5 text-center">
                              <input
                                type="checkbox"
                                checked={raw.isLocalCorrosion}
                                aria-label={`Area localmente corroida anillo ${calc.courseNumber}`}
                                onChange={(e) =>
                                  updateCourse(raw.id, { isLocalCorrosion: e.target.checked })
                                }
                                className="h-4 w-4 rounded border-slate-300 text-sky-700"
                              />
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono font-bold text-slate-900">
                              <div>{calc.t1Corr.toFixed(3)}</div>
                              <div className="text-[10px] font-normal text-slate-500">
                                t2: {calc.t2Corr.toFixed(3)}
                              </div>
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono font-semibold text-sky-800">
                              <div>{calc.tMin.toFixed(3)}</div>
                              <div className="text-[10px] font-normal text-slate-500">
                                0.6x: {(0.6 * calc.tMin).toFixed(3)}
                              </div>
                              {calc.tMinVdp !== null && (
                                <div className="text-[10px] text-slate-500">
                                  VDP: {calc.tMinVdp.toFixed(3)} / 1ft: {calc.tMinOneFoot.toFixed(3)}
                                </div>
                              )}
                              {calc.tMinHydro !== null && (
                                <div className="text-[10px] text-slate-500">
                                  Hidro: {calc.tMinHydro.toFixed(3)}
                                </div>
                              )}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono text-slate-700">
                              {calc.criticalLengthL.toFixed(1)}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono text-slate-800">
                              {calc.hMaxTotalTank.toFixed(2)}
                              {calc.hMaxHydroTank !== null && (
                                <div className="text-[10px] text-slate-500">
                                  Hidro: {calc.hMaxHydroTank.toFixed(2)}
                                </div>
                              )}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono text-slate-700">
                              {calc.crCritical.toFixed(4)}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono font-bold text-slate-900">
                              {calc.remainingLife.toFixed(1)}
                            </td>
                            <td className="px-2.5 py-2 text-center font-bold">
                              <span className={badgeTextClass(evaluatedSteps[2], calc.status)}>
                                {evaluatedSteps[2] ? calc.status : 'PENDIENTE'}
                              </span>
                            </td>
                            <td className="px-2 py-1.5 text-center">
                              <button
                                type="button"
                                disabled={input.courses.length <= 1}
                                onClick={() => handleDeleteCourse(raw.id)}
                                title="Eliminar anillo"
                                className="rounded p-1 text-slate-500 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-30"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Recharts BarChart: t1_corr vs t_min per Shell Course */}
                <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50/70 p-4">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-slate-900">
                      Comparativa Grafica por Anillo: Espesor Corregido t1_corr vs Minimo Requerido t_min ({u.lenSmall})
                    </h3>
                    <span className="text-[11px] text-slate-600">
                      Actualizacion reactiva en tiempo real
                    </span>
                  </div>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={shellChartData} margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" />
                        <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#334155' }} />
                        <YAxis tick={{ fontSize: 11, fill: '#334155' }} />
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: '12px' }} />
                        <Bar dataKey="t1_corr" name={`t1_corr (${u.lenSmall})`} fill="#0f766e" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="t_min" name={`t_min (${u.lenSmall})`} fill="#0369a1" radius={[4, 4, 0, 0]} />
                        {input.evalHydroTest && (
                          <Bar
                            dataKey="t_min_hidro"
                            name={`t_min Hidro G=1.00 (${u.lenSmall})`}
                            fill="#b45309"
                            radius={[4, 4, 0, 0]}
                          />
                        )}
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="mt-4 space-y-1 text-xs text-slate-600">
                  <p className="font-mono text-[11px] text-slate-700">
                    {isUs
                      ? 'Formulas US (Secc. 4.3): L = minimo(40 in, 3.7 x raiz_cuadrada(D x t2_corr)) | 1-Pie (4.3.3.1): t_min = maximo(0.10 in, (2.6 x D x (H_anillo - 1) x G) / (S x E)) [Local sin -1; Hidro usa St y G=1.00] | t_eff = minimo(t1_corr, t2_corr / 0.60) | H_max = ((S x E x t_eff) / (2.6 x D x G)) + 1 | VDP (4.3.3.2 / API 650 5.6.4): t_1d = (1.06 - (0.463 x D / H) x raiz_cuadrada(H x G / S)) x (2.6 x H x D x G / (S x E)), superiores iterativos con x = minimo(x1, x2, x3).'
                      : 'Formulas SI (Secc. 4.3): L = minimo(1000 mm, 33.78 x raiz_cuadrada(D_m x t2_mm)) | 1-Pie (4.3.3.1): t_min = maximo(2.5 mm, (4.9 x D x (H_anillo - 0.3) x G) / (S x E)) [Local sin -0.3; Hidro usa St y G=1.00] | t_eff = minimo(t1_corr, t2_corr / 0.60) | H_max = ((S x E x t_eff) / (4.9 x D x G)) + 0.3 | VDP (4.3.3.2 / API 650 5.6.4): t_1d = (1.06 - (0.0696 x D / H) x raiz_cuadrada(H x G / S)) x (4.9 x H x D x G / (S x E)), superiores iterativos con x = minimo(x1, x2, x3).'}
                  </p>
                  <p>
                    Instrumentos: cinta de acero, medidor UT con palpador de 1/4 in o contacto, pit gauge, RT/PAUT, XRF.
                  </p>
                </div>

                <div className="mt-4">
                  <Api653MeasurementDiagram
                    variant="shell-courses"
                    unitSystem={input.unitSystem}
                    tankTag={input.tag}
                    courseCount={input.courses.length}
                  />
                </div>
              </section>

              {/* 2.2 Scattered Pitting & Interaction */}
              <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      2.2 Evaluacion de Picaduras Dispersas (Seccion 4.3.2.2) e Interaccion
                    </h2>
                    <p className="text-xs text-slate-600">
                      Verificacion de espesor remanente bajo picadura, acumulacion vertical en 8 in (200 mm) y separacion entre picaduras.
                    </p>
                  </div>
                  <span
                    className={`rounded-md border px-2.5 py-1 text-xs font-bold ${badgeBoxClass(
                      evaluatedSteps[2],
                      evalResult.pittingStatus
                    )}`}
                  >
                    {evaluatedSteps[2] ? evalResult.pittingStatus : 'PENDIENTE'}
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="block text-xs">
                    <span className="font-semibold text-slate-700">Anillo de Referencia</span>
                    <select
                      value={input.pittingCourseId}
                      onChange={(e) => updateField('pittingCourseId', e.target.value)}
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm font-bold text-slate-900"
                    >
                      {evalResult.courseResults.map((c) => (
                        <option key={c.id} value={c.id}>
                          Anillo {c.courseNumber} (t_min = {c.tMin.toFixed(3)} {u.lenSmall})
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block text-xs">
                    <span className="font-semibold text-slate-700">
                      Espesor Remanente Bajo Picadura Leido ({u.lenSmall})
                    </span>
                    <input
                      type="number"
                      step={limits.pitRemainingRead.step}
                      min={limits.pitRemainingRead.min}
                      max={limits.pitRemainingRead.max}
                      value={input.pitRemainingRead}
                      onChange={(e) =>
                        updateField(
                          'pitRemainingRead',
                          safeNum(e.target.value, limits.pitRemainingRead.min)
                        )
                      }
                      onBlur={() =>
                        updateField(
                          'pitRemainingRead',
                          clampToRange(
                            input.pitRemainingRead,
                            limits.pitRemainingRead.min,
                            limits.pitRemainingRead.max
                          )
                        )
                      }
                      className={`mt-1 w-full rounded-md border px-3 py-2 font-mono text-sm text-slate-900 tabular-nums ${rangeBorderClass(
                        input.pitRemainingRead,
                        limits.pitRemainingRead
                      )}`}
                    />
                    <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                      Rango: {limits.pitRemainingRead.label}
                    </span>
                  </label>

                  <label className="block text-xs">
                    <span className="font-semibold text-slate-700">
                      Suma Vertical en Linea de 8 in / 200 mm ({u.lenSmall})
                    </span>
                    <input
                      type="number"
                      step={limits.pitVerticalSum8in.step}
                      min={limits.pitVerticalSum8in.min}
                      max={limits.pitVerticalSum8in.max}
                      value={input.pitVerticalSum8in}
                      onChange={(e) =>
                        updateField('pitVerticalSum8in', safeNum(e.target.value, 0))
                      }
                      onBlur={() =>
                        updateField(
                          'pitVerticalSum8in',
                          clampToRange(
                            input.pitVerticalSum8in,
                            limits.pitVerticalSum8in.min,
                            limits.pitVerticalSum8in.max
                          )
                        )
                      }
                      className={`mt-1 w-full rounded-md border px-3 py-2 font-mono text-sm text-slate-900 tabular-nums ${rangeBorderClass(
                        input.pitVerticalSum8in,
                        limits.pitVerticalSum8in
                      )}`}
                    />
                    <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                      Rango fisico max 8 in / 200 mm: {limits.pitVerticalSum8in.label}
                    </span>
                  </label>

                  <label className="block text-xs">
                    <span className="font-semibold text-slate-700">
                      Separacion entre Picaduras Adyacentes ({u.lenSmall})
                    </span>
                    <input
                      type="number"
                      step={limits.pitSpacing.step}
                      min={limits.pitSpacing.min}
                      max={limits.pitSpacing.max}
                      value={input.pitSpacing}
                      onChange={(e) => updateField('pitSpacing', safeNum(e.target.value, 0))}
                      onBlur={() =>
                        updateField(
                          'pitSpacing',
                          clampToRange(
                            input.pitSpacing,
                            limits.pitSpacing.min,
                            limits.pitSpacing.max
                          )
                        )
                      }
                      className={`mt-1 w-full rounded-md border px-3 py-2 font-mono text-sm text-slate-900 tabular-nums ${rangeBorderClass(
                        input.pitSpacing,
                        limits.pitSpacing
                      )}`}
                    />
                    <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                      Rango: {limits.pitSpacing.label}
                    </span>
                  </label>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs sm:grid-cols-3 tabular-nums">
                  <div>
                    <div className="text-slate-500">1) t_rem_corr &gt;= 0.50 x t_min</div>
                    <div
                      className={`font-mono font-bold ${
                        !evaluatedSteps[2]
                          ? 'text-slate-700'
                          : evalResult.pitPassThickness
                            ? 'text-emerald-700'
                            : 'text-rose-700'
                      }`}
                    >
                      {evalResult.pitRemCorr.toFixed(3)} {u.lenSmall} vs Min{' '}
                      {evalResult.pitMinReq.toFixed(3)} {u.lenSmall}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">2) Suma Vertical &lt;= {evalResult.pitMaxSumReq.toFixed(2)} {u.lenSmall}</div>
                    <div
                      className={`font-mono font-bold ${
                        !evaluatedSteps[2]
                          ? 'text-slate-700'
                          : evalResult.pitPassSum
                            ? 'text-emerald-700'
                            : 'text-rose-700'
                      }`}
                    >
                      {input.pitVerticalSum8in.toFixed(2)} {u.lenSmall} (
                      {!evaluatedSteps[2]
                        ? 'PENDIENTE'
                        : evalResult.pitPassSum
                          ? 'CUMPLE'
                          : 'EXCEDE'})
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">3) Interaccion (&lt; 2 x t1_corr)</div>
                    <div
                      className={`font-mono font-bold ${
                        !evaluatedSteps[2]
                          ? 'text-slate-700'
                          : evalResult.pitHasInteraction
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                      }`}
                    >
                      {!evaluatedSteps[2]
                        ? `PENDIENTE (Sep ${input.pitSpacing.toFixed(2)} ${u.lenSmall} vs umbral ${evalResult.pitInteractionThreshold.toFixed(3)} ${u.lenSmall})`
                        : evalResult.pitHasInteraction
                          ? `ALERTA: Sep ${input.pitSpacing.toFixed(2)} < ${evalResult.pitInteractionThreshold.toFixed(3)} ${u.lenSmall} (Evaluar como defecto continuo)`
                          : `Sin interaccion (>= ${evalResult.pitInteractionThreshold.toFixed(3)} ${u.lenSmall})`}
                    </div>
                  </div>
                </div>
                <p className="mt-3 text-xs text-slate-600">
                  Instrumentos: pit gauge, regla de 8 in (200 mm), plantilla de cuadricula, calibrador Vernier y UT desde el lado opuesto.
                </p>

                <div className="mt-4">
                  <Api653MeasurementDiagram
                    variant="scattered-pitting"
                    unitSystem={input.unitSystem}
                    tankTag={input.tag}
                  />
                </div>
              </section>

              {/* 2.3 Shell Distortions: Peaking, Banding & Out-of-Roundness */}
              <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      2.3 Distorsiones de Envolvente: Peaking, Banding y Ovalidad (Seccion 10.5.3 - 10.5.5)
                    </h2>
                    <p className="text-xs text-slate-600">
                      Control de crestas en juntas verticales (peaking), bandeo horizontal (banding) con regla de 36 in (900 mm) y tolerancia radial de ovalidad.
                    </p>
                  </div>
                  <span
                    className={`rounded-md border px-2.5 py-1 text-xs font-bold ${badgeBoxClass(
                      evaluatedSteps[2],
                      evalResult.shellDistortionStatus
                    )}`}
                  >
                    {evaluatedSteps[2] ? evalResult.shellDistortionStatus : 'PENDIENTE'}
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3 text-xs">
                  <label className="block">
                    <span className="font-semibold text-slate-700">
                      Peaking en Juntas Verticales ({u.lenSmall})
                    </span>
                    <input
                      type="number"
                      step={limits.distortion.step}
                      min={limits.distortion.min}
                      max={limits.distortion.max}
                      value={input.peakingMeasured}
                      onChange={(e) => updateField('peakingMeasured', safeNum(e.target.value, 0))}
                      onBlur={() =>
                        updateField(
                          'peakingMeasured',
                          clampToRange(input.peakingMeasured, limits.distortion.min, limits.distortion.max)
                        )
                      }
                      className={`mt-1 w-full rounded-md border px-3 py-2 font-mono text-sm tabular-nums focus:outline-none ${rangeBorderClass(
                        input.peakingMeasured,
                        limits.distortion
                      )}`}
                    />
                    <span className="mt-1 block font-mono text-[11px] text-slate-600">
                      Limite &lt;= {evalResult.peakingLimit.toFixed(2)} {u.lenSmall} ({!evaluatedSteps[2] ? 'PENDIENTE' : evalResult.peakingPass ? 'CUMPLE' : 'EXCEDE'}) · Rango: {limits.distortion.label}
                    </span>
                  </label>
                  <label className="block">
                    <span className="font-semibold text-slate-700">
                      Banding en Juntas Horizontales ({u.lenSmall})
                    </span>
                    <input
                      type="number"
                      step={limits.distortion.step}
                      min={limits.distortion.min}
                      max={limits.distortion.max}
                      value={input.bandingMeasured}
                      onChange={(e) => updateField('bandingMeasured', safeNum(e.target.value, 0))}
                      onBlur={() =>
                        updateField(
                          'bandingMeasured',
                          clampToRange(input.bandingMeasured, limits.distortion.min, limits.distortion.max)
                        )
                      }
                      className={`mt-1 w-full rounded-md border px-3 py-2 font-mono text-sm tabular-nums focus:outline-none ${rangeBorderClass(
                        input.bandingMeasured,
                        limits.distortion
                      )}`}
                    />
                    <span className="mt-1 block font-mono text-[11px] text-slate-600">
                      Limite &lt;= {evalResult.bandingLimit.toFixed(2)} {u.lenSmall} ({!evaluatedSteps[2] ? 'PENDIENTE' : evalResult.bandingPass ? 'CUMPLE' : 'EXCEDE'}) · Rango: {limits.distortion.label}
                    </span>
                  </label>
                  <label className="block">
                    <span className="font-semibold text-slate-700">
                      Desviacion Radial / Ovalidad ({u.lenSmall})
                    </span>
                    <input
                      type="number"
                      step={limits.distortion.step}
                      min={limits.distortion.min}
                      max={limits.distortion.max}
                      value={input.outOfRoundnessMeasured}
                      onChange={(e) =>
                        updateField('outOfRoundnessMeasured', safeNum(e.target.value, 0))
                      }
                      onBlur={() =>
                        updateField(
                          'outOfRoundnessMeasured',
                          clampToRange(
                            input.outOfRoundnessMeasured,
                            limits.distortion.min,
                            limits.distortion.max
                          )
                        )
                      }
                      className={`mt-1 w-full rounded-md border px-3 py-2 font-mono text-sm tabular-nums focus:outline-none ${rangeBorderClass(
                        input.outOfRoundnessMeasured,
                        limits.distortion
                      )}`}
                    />
                    <span className="mt-1 block font-mono text-[11px] text-slate-600">
                      Limite segun D &lt;= {evalResult.outOfRoundnessLimit.toFixed(2)} {u.lenSmall} ({!evaluatedSteps[2] ? 'PENDIENTE' : evalResult.outOfRoundnessPass ? 'CUMPLE' : 'EXCEDE'}) · Rango: {limits.distortion.label}
                    </span>
                  </label>
                </div>
              </section>
            </div>
          )}

          {/* ================================================================= */}
          {/* PASO 3: FONDO (MRT Y ZONA CRITICA), PLACA ANULAR Y TECHO          */}
          {/* ================================================================= */}
          {openStepWindow === 3 && (
            <div className="space-y-6">
              {/* 3.1 Bottom & MRT */}
              <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      3.1 Fondo del Tanque y Espesor Minimo Remanente MRT (Seccion 4.4.5)
                    </h2>
                    <p className="text-xs text-slate-600">
                      Proyeccion al final del intervalo operativo Or considerando corrosion superior (StPr) e inferior (UPr).
                    </p>
                  </div>
                  <span
                    className={`rounded-md border px-2.5 py-1 text-xs font-bold ${badgeBoxClass(
                      evaluatedSteps[3],
                      evalResult.bottomMrtStatus
                    )}`}
                  >
                    {evaluatedSteps[3] ? evalResult.bottomMrtStatus : 'PENDIENTE'}
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <label className="block text-xs">
                    <span className="font-semibold text-slate-700">
                      Espesor Min. Lado Suelo Leido RT_bc ({u.lenSmall})
                    </span>
                    <input
                      type="number"
                      step={limits.bottomThickness.step}
                      min={limits.bottomThickness.min}
                      max={limits.bottomThickness.max}
                      value={input.rtBcRead}
                      onChange={(e) => updateField('rtBcRead', safeNum(e.target.value, limits.bottomThickness.min))}
                      onBlur={() =>
                        updateField(
                          'rtBcRead',
                          clampToRange(input.rtBcRead, limits.bottomThickness.min, limits.bottomThickness.max)
                        )
                      }
                      className={`mt-1 w-full rounded-md border px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:outline-none ${rangeBorderClass(
                        input.rtBcRead,
                        limits.bottomThickness
                      )}`}
                    />
                    <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                      Rango: {limits.bottomThickness.label}
                    </span>
                  </label>
                  <label className="block text-xs">
                    <span className="font-semibold text-slate-700">
                      Espesor Min. Lado Producto Leido RT_ip ({u.lenSmall})
                    </span>
                    <input
                      type="number"
                      step={limits.bottomThickness.step}
                      min={limits.bottomThickness.min}
                      max={limits.bottomThickness.max}
                      value={input.rtIpRead}
                      onChange={(e) => updateField('rtIpRead', safeNum(e.target.value, limits.bottomThickness.min))}
                      onBlur={() =>
                        updateField(
                          'rtIpRead',
                          clampToRange(input.rtIpRead, limits.bottomThickness.min, limits.bottomThickness.max)
                        )
                      }
                      className={`mt-1 w-full rounded-md border px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:outline-none ${rangeBorderClass(
                        input.rtIpRead,
                        limits.bottomThickness
                      )}`}
                    />
                    <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                      Rango: {limits.bottomThickness.label}
                    </span>
                  </label>
                  <label className="block text-xs">
                    <span className="font-semibold text-slate-700">
                      Intervalo Operativo Proyectado Or (anios)
                    </span>
                    <input
                      type="number"
                      step={limits.operatingIntervalOr.step}
                      min={limits.operatingIntervalOr.min}
                      max={limits.operatingIntervalOr.max}
                      value={input.operatingIntervalOr}
                      onChange={(e) =>
                        updateField('operatingIntervalOr', safeNum(e.target.value, limits.operatingIntervalOr.min))
                      }
                      onBlur={() =>
                        updateField(
                          'operatingIntervalOr',
                          clampToRange(
                            input.operatingIntervalOr,
                            limits.operatingIntervalOr.min,
                            limits.operatingIntervalOr.max
                          )
                        )
                      }
                      className={`mt-1 w-full rounded-md border px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:outline-none ${rangeBorderClass(
                        input.operatingIntervalOr,
                        limits.operatingIntervalOr
                      )}`}
                    />
                    <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                      Rango: {limits.operatingIntervalOr.label}
                    </span>
                  </label>
                  <label className="block text-xs">
                    <span className="font-semibold text-slate-700">
                      Tasa Corrosion Superior StPr ({u.rate})
                    </span>
                    <input
                      type="number"
                      step={limits.corrosionRate.step}
                      min={limits.corrosionRate.min}
                      max={limits.corrosionRate.max}
                      value={input.topCorrosionRateStPr}
                      onChange={(e) =>
                        updateField('topCorrosionRateStPr', safeNum(e.target.value, 0))
                      }
                      onBlur={() =>
                        updateField(
                          'topCorrosionRateStPr',
                          clampToRange(
                            input.topCorrosionRateStPr,
                            limits.corrosionRate.min,
                            limits.corrosionRate.max
                          )
                        )
                      }
                      className={`mt-1 w-full rounded-md border px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:outline-none ${rangeBorderClass(
                        input.topCorrosionRateStPr,
                        limits.corrosionRate
                      )}`}
                    />
                    <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                      Rango: {limits.corrosionRate.label}
                    </span>
                  </label>
                  <label className="block text-xs">
                    <span className="font-semibold text-slate-700">
                      Tasa Corrosion Inferior UPr ({u.rate})
                    </span>
                    <input
                      type="number"
                      step={limits.corrosionRate.step}
                      min={limits.corrosionRate.min}
                      max={limits.corrosionRate.max}
                      value={input.bottomCorrosionRateUPr}
                      onChange={(e) =>
                        updateField('bottomCorrosionRateUPr', safeNum(e.target.value, 0))
                      }
                      onBlur={() =>
                        updateField(
                          'bottomCorrosionRateUPr',
                          clampToRange(
                            input.bottomCorrosionRateUPr,
                            limits.corrosionRate.min,
                            limits.corrosionRate.max
                          )
                        )
                      }
                      className={`mt-1 w-full rounded-md border px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:outline-none ${rangeBorderClass(
                        input.bottomCorrosionRateUPr,
                        limits.corrosionRate
                      )}`}
                    />
                    <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                      Rango: {limits.corrosionRate.label}
                    </span>
                  </label>
                  <div className="flex items-end pb-1.5 text-xs">
                    <label className="flex cursor-pointer items-center gap-2.5 font-semibold text-slate-900">
                      <input
                        type="checkbox"
                        checked={input.hasRpbOrCoating}
                        onChange={(e) => updateField('hasRpbOrCoating', e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-sky-700"
                      />
                      <span>Barrera RPB o Recubrimiento Reforzado API RP 652</span>
                    </label>
                  </div>
                </div>

                <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-2 tabular-nums">
                  <div className="font-mono text-[11px] text-slate-700">
                    Formula: MRT = minimo(RT_bc_corr, RT_ip_corr) - Or x (StPr + UPr)
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <span className="text-slate-500">RT_bc_corr / RT_ip_corr: </span>
                      <span className="font-mono font-bold text-slate-900">
                        {evalResult.rtBcCorr.toFixed(3)} / {evalResult.rtIpCorr.toFixed(3)} {u.lenSmall}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">MRT Proyectado: </span>
                      <span
                        className={`font-mono font-bold ${badgeTextClass(
                          evaluatedSteps[3],
                          evalResult.bottomMrtStatus
                        )}`}
                      >
                        {evalResult.mrtProjected.toFixed(3)} {u.lenSmall}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">Criterio Tabla 4-4: </span>
                      <span className="font-mono font-bold text-slate-900">
                        &gt;= {evalResult.mrtMinRequired.toFixed(3)} {u.lenSmall}
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-3 border-t border-slate-200 pt-2.5 sm:grid-cols-3">
                    <label className="flex cursor-pointer items-center gap-2 font-semibold text-slate-900">
                      <input
                        type="checkbox"
                        checked={input.evalCathodicProtection}
                        onChange={(e) => updateField('evalCathodicProtection', e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-sky-700"
                      />
                      <span>Evaluar Proteccion Catodica (Secc. 4.4.3)</span>
                    </label>
                    <label className="block">
                      <span className="font-semibold text-slate-700">
                        Potencial PC Medido (mV Cu/CuSO4 CSE)
                      </span>
                      <input
                        type="number"
                        step={limits.cpPotentialMv.step}
                        min={limits.cpPotentialMv.min}
                        max={limits.cpPotentialMv.max}
                        disabled={!input.evalCathodicProtection}
                        value={input.cpPotentialMv}
                        onChange={(e) => updateField('cpPotentialMv', safeNum(e.target.value, -920))}
                        onBlur={() =>
                          updateField(
                            'cpPotentialMv',
                            clampToRange(
                              input.cpPotentialMv,
                              limits.cpPotentialMv.min,
                              limits.cpPotentialMv.max
                            )
                          )
                        }
                        className={`mt-1 w-full rounded border bg-white px-2.5 py-1 font-mono text-xs tabular-nums focus:outline-none disabled:bg-slate-100 ${rangeBorderClass(
                          input.cpPotentialMv,
                          limits.cpPotentialMv
                        )}`}
                      />
                      <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                        Rango: {limits.cpPotentialMv.label}
                      </span>
                    </label>
                    <div className="flex items-center font-mono">
                      <span>
                        Criterio API RP 651 (&lt;= -850 mV):{' '}
                        <strong className={badgeTextClass(evaluatedSteps[3], evalResult.cpStatus)}>
                          {evaluatedSteps[3] ? evalResult.cpStatus : 'PENDIENTE'}
                        </strong>
                      </span>
                    </div>
                  </div>
                  <p className="text-slate-600">
                    Instrumentos: escaner MFL, UT A-Scan/B-Scan, pit gauge, escaner laser 3D, multimetro y electrodo Cu/CuSO4 para proteccion catodica.
                  </p>
                </div>

                <div className="mt-4">
                  <Api653MeasurementDiagram
                    variant="bottom-mrt"
                    unitSystem={input.unitSystem}
                    tankTag={input.tag}
                  />
                </div>
              </section>

              {/* 3.2 Critical Zone & 3.3 Annular + Roof */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                    <h2 className="text-base font-bold text-slate-900">
                      3.2 Zona Critica del Fondo (Seccion 9.10.1.2)
                    </h2>
                    <span
                      className={`rounded-md border px-2.5 py-1 text-xs font-bold ${badgeBoxClass(
                        evaluatedSteps[3],
                        evalResult.criticalZoneStatus
                      )}`}
                    >
                      {evaluatedSteps[3] ? evalResult.criticalZoneStatus : 'PENDIENTE'}
                    </span>
                  </div>

                  <div className="mt-4 space-y-3 text-xs">
                    <label className="flex cursor-pointer items-start gap-2.5 font-semibold text-slate-900">
                      <input
                        type="checkbox"
                        checked={input.hasCriticalZoneDefect}
                        onChange={(e) => updateField('hasCriticalZoneDefect', e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-rose-700"
                      />
                      <span>
                        Existe defecto dentro de la franja critica de 3 in (75 mm) desde el borde interior de la envolvente
                      </span>
                    </label>

                    <div
                      className={`rounded-lg border p-3.5 ${
                        !evaluatedSteps[3]
                          ? 'border-slate-200 bg-slate-50 text-slate-700'
                          : input.hasCriticalZoneDefect
                            ? 'border-rose-300 bg-rose-50 text-rose-950'
                            : 'border-slate-200 bg-slate-50 text-slate-700'
                      }`}
                    >
                      <p className="font-bold">
                        {!evaluatedSteps[3]
                          ? 'Pendiente de confirmar condicion de la franja critica del fondo.'
                          : input.hasCriticalZoneDefect
                            ? 'ALERTA ZONA CRITICA: No se permiten parches traslapados convencionales sin criterio especial.'
                            : 'Zona critica libre de defectos reportados.'}
                      </p>
                      <p className="mt-1">
                        Solucion normativa: realizar reemplazo de placa o soldadura calificada en ambos lados segun Seccion 9.10.1.2.
                      </p>
                    </div>

                    <Api653MeasurementDiagram
                      variant="critical-zone"
                      unitSystem={input.unitSystem}
                      tankTag={input.tag}
                      compact
                    />
                  </div>
                </section>

                <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                    <h2 className="text-base font-bold text-slate-900">
                      3.3 Placa Anular (Seccion 4.4.6) y Techo (Seccion 4.2.1.2)
                    </h2>
                    <span
                      className={`rounded-md border px-2.5 py-1 text-xs font-bold ${badgeBoxClass(
                        evaluatedSteps[3],
                        evalResult.annularRoofStatus
                      )}`}
                    >
                      {evaluatedSteps[3] ? evalResult.annularRoofStatus : 'PENDIENTE'}
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
                    <label className="block">
                      <span className="font-semibold text-slate-700">
                        Placa Anular Leida ({u.lenSmall})
                      </span>
                      <input
                        type="number"
                        step={limits.annularThickness.step}
                        min={limits.annularThickness.min}
                        max={limits.annularThickness.max}
                        value={input.annularThicknessRead}
                        onChange={(e) =>
                          updateField('annularThicknessRead', safeNum(e.target.value, limits.annularThickness.min))
                        }
                        onBlur={() =>
                          updateField(
                            'annularThicknessRead',
                            clampToRange(
                              input.annularThicknessRead,
                              limits.annularThickness.min,
                              limits.annularThickness.max
                            )
                          )
                        }
                        className={`mt-1 w-full rounded-md border px-2.5 py-1.5 font-mono text-sm tabular-nums focus:outline-none ${rangeBorderClass(
                          input.annularThicknessRead,
                          limits.annularThickness
                        )}`}
                      />
                      <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                        Rango: {limits.annularThickness.label}
                      </span>
                    </label>
                    <label className="block">
                      <span className="font-semibold text-slate-700">
                        Proyeccion Chime ({u.lenSmall})
                      </span>
                      <input
                        type="number"
                        step={limits.chimeProjection.step}
                        min={limits.chimeProjection.min}
                        max={limits.chimeProjection.max}
                        value={input.chimeProjection}
                        onChange={(e) =>
                          updateField('chimeProjection', safeNum(e.target.value, 0))
                        }
                        onBlur={() =>
                          updateField(
                            'chimeProjection',
                            clampToRange(
                              input.chimeProjection,
                              limits.chimeProjection.min,
                              limits.chimeProjection.max
                            )
                          )
                        }
                        className={`mt-1 w-full rounded-md border px-2.5 py-1.5 font-mono text-sm tabular-nums focus:outline-none ${rangeBorderClass(
                          input.chimeProjection,
                          limits.chimeProjection
                        )}`}
                      />
                      <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                        Rango: {limits.chimeProjection.label}
                      </span>
                    </label>
                    <label className="block">
                      <span className="font-semibold text-slate-700">
                        Techo Prom. Leido ({u.lenSmall})
                      </span>
                      <input
                        type="number"
                        step={limits.roofThickness.step}
                        min={limits.roofThickness.min}
                        max={limits.roofThickness.max}
                        value={input.roofAvgThicknessRead}
                        onChange={(e) =>
                          updateField('roofAvgThicknessRead', safeNum(e.target.value, limits.roofThickness.min))
                        }
                        onBlur={() =>
                          updateField(
                            'roofAvgThicknessRead',
                            clampToRange(
                              input.roofAvgThicknessRead,
                              limits.roofThickness.min,
                              limits.roofThickness.max
                            )
                          )
                        }
                        className={`mt-1 w-full rounded-md border px-2.5 py-1.5 font-mono text-sm tabular-nums focus:outline-none ${rangeBorderClass(
                          input.roofAvgThicknessRead,
                          limits.roofThickness
                        )}`}
                      />
                      <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                        Rango: {limits.roofThickness.label}
                      </span>
                    </label>
                  </div>

                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
                    <label className="block">
                      <span className="font-semibold text-slate-700">Tipo de Techo (4.2 / Anx. C-H)</span>
                      <select
                        value={input.roofType}
                        onChange={(e) => updateField('roofType', e.target.value as RoofStructureType)}
                        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs"
                      >
                        <option value="FIJO_CONICO">Techo Fijo Conico / Domo</option>
                        <option value="FLOTANTE_EXTERNO">Techo Flotante Externo (Anx. C)</option>
                        <option value="FLOTANTE_INTERNO">Techo Flotante Interno (Anx. H)</option>
                      </select>
                    </label>
                    <label className="block">
                      <span className="font-semibold text-slate-700">
                        Perdida Vigas/Columnas (%)
                      </span>
                      <input
                        type="number"
                        step={limits.roofFramingLossPct.step}
                        min={limits.roofFramingLossPct.min}
                        max={limits.roofFramingLossPct.max}
                        value={input.roofFramingLossPct}
                        onChange={(e) => updateField('roofFramingLossPct', safeNum(e.target.value, 0))}
                        onBlur={() =>
                          updateField(
                            'roofFramingLossPct',
                            clampToRange(
                              input.roofFramingLossPct,
                              limits.roofFramingLossPct.min,
                              limits.roofFramingLossPct.max
                            )
                          )
                        }
                        className={`mt-1 w-full rounded-md border px-2.5 py-1.5 font-mono text-sm tabular-nums focus:outline-none ${rangeBorderClass(
                          input.roofFramingLossPct,
                          limits.roofFramingLossPct
                        )}`}
                      />
                      <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                        Rango: {limits.roofFramingLossPct.label}
                      </span>
                    </label>
                    <label className="block">
                      <span className="font-semibold text-slate-700">
                        Brecha Sello Flotante ({u.lenSmall})
                      </span>
                      <input
                        type="number"
                        step={limits.floatingSealGapMax.step}
                        min={limits.floatingSealGapMax.min}
                        max={limits.floatingSealGapMax.max}
                        disabled={input.roofType === 'FIJO_CONICO'}
                        value={input.floatingSealGapMax}
                        onChange={(e) => updateField('floatingSealGapMax', safeNum(e.target.value, 0))}
                        onBlur={() =>
                          updateField(
                            'floatingSealGapMax',
                            clampToRange(
                              input.floatingSealGapMax,
                              limits.floatingSealGapMax.min,
                              limits.floatingSealGapMax.max
                            )
                          )
                        }
                        className={`mt-1 w-full rounded-md border px-2.5 py-1.5 font-mono text-sm tabular-nums focus:outline-none disabled:bg-slate-100 ${rangeBorderClass(
                          input.floatingSealGapMax,
                          limits.floatingSealGapMax
                        )}`}
                      />
                      <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                        Rango: {limits.floatingSealGapMax.label}
                      </span>
                    </label>
                  </div>

                  <label className="mt-3 flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-900">
                    <input
                      type="checkbox"
                      checked={input.roofHasPerforations}
                      onChange={(e) => updateField('roofHasPerforations', e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-rose-700"
                    />
                    <span>Existen perforaciones pasantes en laminas de techo</span>
                  </label>

                  <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1 tabular-nums">
                    <div className="font-mono">
                      Anular corr = {evalResult.annularCorr.toFixed(3)} {u.lenSmall} (&gt;= {evalResult.annularMinReq.toFixed(3)} {u.lenSmall} segun {evalResult.annularTableRef}, S_1 = {evalResult.annularCourse1Stress.toFixed(1)} {u.stress}) · Chime = {input.chimeProjection.toFixed(2)} {u.lenSmall} (&gt;= {evalResult.chimeMinReq.toFixed(3)})
                    </div>
                    <div className="font-mono">
                      Techo corr = {evalResult.roofAvgCorr.toFixed(3)} {u.lenSmall} (&gt;= {evalResult.roofMinReq.toFixed(3)} en 100 in2 / 650 cm2, sin perforaciones) · Estructura (&lt;= 25%): {input.roofFramingLossPct.toFixed(0)}% {input.roofType !== 'FIJO_CONICO' ? `· Sello <= ${evalResult.floatingSealLimit.toFixed(2)} ${u.lenSmall}` : ''}
                    </div>
                    <p className="text-slate-600">
                      Instrumentos: UT / PAUT en placa anular, regla/calibrador Vernier para chime, UT con palpador de linea de retardo / MFL de techo e inspeccion de vigas/columnas/sellos.
                    </p>
                  </div>

                  <div className="mt-3">
                    <Api653MeasurementDiagram
                      variant="annular-roof"
                      unitSystem={input.unitSystem}
                      tankTag={input.tag}
                      compact
                    />
                  </div>
                </section>
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* PASO 4: ASENTAMIENTOS (ANEXO B) Y TOLERANCIAS GEOMETRICAS         */}
          {/* ================================================================= */}
          {openStepWindow === 4 && (
            <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Paso 4: Evaluacion de Asentamientos (Anexo B) y Tolerancias Geometricas (Seccion 10.5)
                  </h2>
                  <p className="text-xs text-slate-600">
                    Malla perimetral N, ajuste coseno R2, asentamiento fuera del plano, de borde, interno del fondo y verticalidad.
                  </p>
                </div>
                <span
                  className={`rounded-md border px-2.5 py-1 text-xs font-bold ${badgeBoxClass(
                    evaluatedSteps[4],
                    evalResult.settlementStatus
                  )}`}
                >
                  {evaluatedSteps[4] ? evalResult.settlementStatus : 'PENDIENTE'}
                </span>
              </div>

              {/* Perimeter Points & Arc */}
              <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs sm:grid-cols-3 tabular-nums">
                <div>
                  <div className="text-slate-500">Puntos Perimetrales Minimos N</div>
                  <div className="font-mono text-sm font-bold text-slate-900">
                    {evalResult.minPerimeterPointsN} puntos (min. 8, par)
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Longitud de Arco L = (Pi x D) / N</div>
                  <div className="font-mono text-sm font-bold text-sky-800">
                    {evalResult.arcSpacingL.toFixed(2)} {u.lenLarge} (max 32 ft / 10 m)
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Modulo Elasticidad E_acero</div>
                  <div className="font-mono text-sm font-bold text-slate-900">
                    {evalResult.steelModulusE.toLocaleString('en-US')} {u.stress}
                  </div>
                </div>
              </div>

              {/* 4 Sub-Evaluations */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {/* Out-of-plane */}
                <div className="rounded-lg border border-slate-200 p-4 text-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-slate-900">
                      4.1 Asentamiento Fuera del Plano (Anexo B.2.2)
                    </h3>
                    <span
                      className={`font-bold ${
                        !evaluatedSteps[4]
                          ? 'text-slate-500'
                          : evalResult.outOfPlaneDeflectionPass && evalResult.outOfPlaneR2Pass
                            ? 'text-emerald-700'
                            : 'text-rose-700'
                      }`}
                    >
                      {!evaluatedSteps[4]
                        ? 'PENDIENTE'
                        : evalResult.outOfPlaneDeflectionPass && evalResult.outOfPlaneR2Pass
                          ? 'CUMPLE'
                          : 'REVISAR'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block">
                      <span className="font-semibold text-slate-700">
                        Coeficiente Ajuste Coseno R2 (&gt;= 0.90)
                      </span>
                      <input
                        type="number"
                        step={limits.cosineR2.step}
                        min={limits.cosineR2.min}
                        max={limits.cosineR2.max}
                        value={input.cosineR2}
                        onChange={(e) => updateField('cosineR2', safeNum(e.target.value, 0))}
                        onBlur={() =>
                          updateField(
                            'cosineR2',
                            clampToRange(input.cosineR2, limits.cosineR2.min, limits.cosineR2.max)
                          )
                        }
                        className={`mt-1 w-full rounded border px-2.5 py-1.5 font-mono text-sm tabular-nums focus:outline-none ${rangeBorderClass(
                          input.cosineR2,
                          limits.cosineR2
                        )}`}
                      />
                      <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                        Rango: {limits.cosineR2.label}
                      </span>
                    </label>
                    <label className="block">
                      <span className="font-semibold text-slate-700">
                        Deflexion Medida S_med ({u.lenSmall})
                      </span>
                      <input
                        type="number"
                        step={limits.settlementMeasured.step}
                        min={limits.settlementMeasured.min}
                        max={limits.settlementMeasured.max}
                        value={input.outOfPlaneMeasuredS}
                        onChange={(e) =>
                          updateField('outOfPlaneMeasuredS', safeNum(e.target.value, 0))
                        }
                        onBlur={() =>
                          updateField(
                            'outOfPlaneMeasuredS',
                            clampToRange(
                              input.outOfPlaneMeasuredS,
                              limits.settlementMeasured.min,
                              limits.settlementMeasured.max
                            )
                          )
                        }
                        className={`mt-1 w-full rounded border px-2.5 py-1.5 font-mono text-sm tabular-nums focus:outline-none ${rangeBorderClass(
                          input.outOfPlaneMeasuredS,
                          limits.settlementMeasured
                        )}`}
                      />
                      <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                        Rango: {limits.settlementMeasured.label}
                      </span>
                    </label>
                  </div>
                  <div className="rounded bg-slate-50 p-2.5 font-mono text-[11px] tabular-nums">
                    <div>
                      S_max admisible = {evalResult.outOfPlaneMaxS.toFixed(3)} {u.lenSmall}
                      {evaluatedSteps[4]
                        ? ` (${evalResult.outOfPlaneDeflectionPass ? 'CUMPLE' : 'NO CUMPLE'})`
                        : ' (PENDIENTE)'}
                    </div>
                    <div className="text-slate-500">
                      Formula: S_max = (11 x L^2 x Y) / (2 x E_acero x H_tot) [ft o m, convertido a {u.lenSmall}]
                    </div>
                  </div>
                  <Api653MeasurementDiagram
                    variant="settlement-out-of-plane"
                    unitSystem={input.unitSystem}
                    tankTag={input.tag}
                    compact
                  />
                </div>

                {/* Edge Settlement */}
                <div className="rounded-lg border border-slate-200 p-4 text-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-slate-900">
                      4.2 Asentamiento de Borde (Anexo B.2.3)
                    </h3>
                    <span
                      className={`font-bold ${
                        !evaluatedSteps[4]
                          ? 'text-slate-500'
                          : evalResult.edgePass
                            ? 'text-emerald-700'
                            : 'text-rose-700'
                      }`}
                    >
                      {!evaluatedSteps[4] ? 'PENDIENTE' : evalResult.edgePass ? 'CUMPLE' : 'NO CUMPLE'}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2.5">
                    <label className="block">
                      <span className="font-semibold text-slate-700">
                        Radio R_borde ({u.lenLarge})
                      </span>
                      <input
                        type="number"
                        step={limits.settlementRadius.step}
                        min={limits.settlementRadius.min}
                        max={limits.settlementRadius.max}
                        value={input.edgeRadius}
                        onChange={(e) => updateField('edgeRadius', safeNum(e.target.value, limits.settlementRadius.min))}
                        onBlur={() =>
                          updateField(
                            'edgeRadius',
                            clampToRange(
                              input.edgeRadius,
                              limits.settlementRadius.min,
                              limits.settlementRadius.max
                            )
                          )
                        }
                        className={`mt-1 w-full rounded border px-2 py-1.5 font-mono text-sm tabular-nums focus:outline-none ${rangeBorderClass(
                          input.edgeRadius,
                          limits.settlementRadius
                        )}`}
                      />
                      <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                        Rango: {limits.settlementRadius.label}
                      </span>
                    </label>
                    <label className="block">
                      <span className="font-semibold text-slate-700">Soldaduras</span>
                      <select
                        value={input.edgeWeldOrientation}
                        onChange={(e) =>
                          updateField(
                            'edgeWeldOrientation',
                            e.target.value as 'perpendicular' | 'parallel'
                          )
                        }
                        className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                      >
                        <option value="perpendicular">Perpendiculares</option>
                        <option value="parallel">Paralelas</option>
                      </select>
                    </label>
                    <label className="block">
                      <span className="font-semibold text-slate-700">
                        Bew_med ({u.lenSmall})
                      </span>
                      <input
                        type="number"
                        step={limits.settlementMeasured.step}
                        min={limits.settlementMeasured.min}
                        max={limits.settlementMeasured.max}
                        value={input.edgeSettlementMeasured}
                        onChange={(e) =>
                          updateField('edgeSettlementMeasured', safeNum(e.target.value, 0))
                        }
                        onBlur={() =>
                          updateField(
                            'edgeSettlementMeasured',
                            clampToRange(
                              input.edgeSettlementMeasured,
                              limits.settlementMeasured.min,
                              limits.settlementMeasured.max
                            )
                          )
                        }
                        className={`mt-1 w-full rounded border px-2 py-1.5 font-mono text-sm tabular-nums focus:outline-none ${rangeBorderClass(
                          input.edgeSettlementMeasured,
                          limits.settlementMeasured
                        )}`}
                      />
                      <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                        Rango: {limits.settlementMeasured.label}
                      </span>
                    </label>
                  </div>
                  <div className="rounded bg-slate-50 p-2.5 font-mono text-[11px] tabular-nums">
                    <div>
                      Bew_max aprox = {evalResult.edgeMaxBew.toFixed(3)} {u.lenSmall}
                    </div>
                    <div className="text-slate-500">
                      Verificar curvas Fig. B-10 y B-11 segun orientacion de soldaduras respecto a la envolvente.
                    </div>
                  </div>
                  <Api653MeasurementDiagram
                    variant="settlement-edge"
                    unitSystem={input.unitSystem}
                    tankTag={input.tag}
                    compact
                  />
                </div>

                {/* Internal Bottom Settlement */}
                <div className="rounded-lg border border-slate-200 p-4 text-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-slate-900">
                      4.3 Asentamientos Internos del Fondo (Anexo B.2.4)
                    </h3>
                    <span
                      className={`font-bold ${
                        !evaluatedSteps[4]
                          ? 'text-slate-500'
                          : evalResult.internalPass
                            ? 'text-emerald-700'
                            : 'text-rose-700'
                      }`}
                    >
                      {!evaluatedSteps[4] ? 'PENDIENTE' : evalResult.internalPass ? 'CUMPLE' : 'NO CUMPLE'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block">
                      <span className="font-semibold text-slate-700">
                        Radio R_int ({u.lenLarge})
                      </span>
                      <input
                        type="number"
                        step={limits.settlementRadius.step}
                        min={limits.settlementRadius.min}
                        max={limits.settlementRadius.max}
                        value={input.internalRadius}
                        onChange={(e) => updateField('internalRadius', safeNum(e.target.value, limits.settlementRadius.min))}
                        onBlur={() =>
                          updateField(
                            'internalRadius',
                            clampToRange(
                              input.internalRadius,
                              limits.settlementRadius.min,
                              limits.settlementRadius.max
                            )
                          )
                        }
                        className={`mt-1 w-full rounded border px-2.5 py-1.5 font-mono text-sm tabular-nums focus:outline-none ${rangeBorderClass(
                          input.internalRadius,
                          limits.settlementRadius
                        )}`}
                      />
                      <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                        Rango: {limits.settlementRadius.label}
                      </span>
                    </label>
                    <label className="block">
                      <span className="font-semibold text-slate-700">
                        BB_med ({u.lenSmall})
                      </span>
                      <input
                        type="number"
                        step={limits.settlementMeasured.step}
                        min={limits.settlementMeasured.min}
                        max={limits.settlementMeasured.max}
                        value={input.internalSettlementMeasured}
                        onChange={(e) =>
                          updateField('internalSettlementMeasured', safeNum(e.target.value, 0))
                        }
                        onBlur={() =>
                          updateField(
                            'internalSettlementMeasured',
                            clampToRange(
                              input.internalSettlementMeasured,
                              limits.settlementMeasured.min,
                              limits.settlementMeasured.max
                            )
                          )
                        }
                        className={`mt-1 w-full rounded border px-2.5 py-1.5 font-mono text-sm tabular-nums focus:outline-none ${rangeBorderClass(
                          input.internalSettlementMeasured,
                          limits.settlementMeasured
                        )}`}
                      />
                      <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                        Rango: {limits.settlementMeasured.label}
                      </span>
                    </label>
                  </div>
                  <div className="rounded bg-slate-50 p-2.5 font-mono text-[11px] tabular-nums">
                    BB_max = {evalResult.internalMaxBB.toFixed(3)} {u.lenSmall} (
                    {isUs ? '0.37 x R_int' : '31 x R_int'})
                  </div>
                  <Api653MeasurementDiagram
                    variant="settlement-internal"
                    unitSystem={input.unitSystem}
                    tankTag={input.tag}
                    compact
                  />
                </div>

                {/* Plumbness */}
                <div className="rounded-lg border border-slate-200 p-4 text-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-slate-900">
                      4.4 Verticalidad / Plomada (Seccion 10.5)
                    </h3>
                    <span
                      className={`font-bold ${
                        !evaluatedSteps[4]
                          ? 'text-slate-500'
                          : evalResult.plumbnessPass
                            ? 'text-emerald-700'
                            : 'text-rose-700'
                      }`}
                    >
                      {!evaluatedSteps[4]
                        ? 'PENDIENTE'
                        : evalResult.plumbnessPass
                          ? 'CUMPLE'
                          : 'NO CUMPLE'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 items-end">
                    <label className="block">
                      <span className="font-semibold text-slate-700">
                        Desviacion Medida ({u.lenSmall})
                      </span>
                      <input
                        type="number"
                        step={limits.settlementMeasured.step}
                        min={limits.settlementMeasured.min}
                        max={limits.settlementMeasured.max}
                        value={input.plumbnessMeasured}
                        onChange={(e) =>
                          updateField('plumbnessMeasured', safeNum(e.target.value, 0))
                        }
                        onBlur={() =>
                          updateField(
                            'plumbnessMeasured',
                            clampToRange(
                              input.plumbnessMeasured,
                              limits.settlementMeasured.min,
                              limits.settlementMeasured.max
                            )
                          )
                        }
                        className={`mt-1 w-full rounded border px-2.5 py-1.5 font-mono text-sm tabular-nums focus:outline-none ${rangeBorderClass(
                          input.plumbnessMeasured,
                          limits.settlementMeasured
                        )}`}
                      />
                      <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                        Rango: {limits.settlementMeasured.label}
                      </span>
                    </label>
                    <div className="rounded bg-slate-50 p-2.5 font-mono text-[11px] tabular-nums">
                      Limite = {evalResult.plumbnessMax.toFixed(3)} {u.lenSmall}
                    </div>
                  </div>
                  <div className="font-mono text-[11px] text-slate-500">
                    Formula: limite = minimo(5.0 in [125 mm], H_tot_en_pulgadas / 100)
                  </div>
                  <Api653MeasurementDiagram
                    variant="plumbness"
                    unitSystem={input.unitSystem}
                    tankTag={input.tag}
                    compact
                  />
                </div>
              </div>

              <p className="text-xs text-slate-600">
                Instrumentos: nivel optico/digital con mira, estacion total, escaner LiDAR, teodolito/plomada optica, regla recta y cinta metrica.
              </p>
            </section>
          )}

          {/* ================================================================= */}
          {/* PASO 5: INTERVALOS, REPARACIONES, MATRIZ API 579-1 Y SECCION 13   */}
          {/* ================================================================= */}
          {openStepWindow === 5 && (
            <div className="space-y-6">
              {/* 5.1 Inspection Intervals */}
              <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
                <h2 className="border-b border-slate-200 pb-3 text-base font-bold text-slate-900">
                  5.1 Intervalos Maximos de Inspeccion (Seccion 6 - Anillo Gobernante #{evalResult.governingIntervalCourseNumber})
                </h2>
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs tabular-nums">
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                    <div className="text-slate-500">Rutinaria en Servicio</div>
                    <div className="mt-1 font-mono text-base font-bold text-slate-900">1 mes</div>
                    <div className="mt-1 text-[11px] text-slate-600">Inspeccion visual</div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                    <div className="text-slate-500">Externa Formal</div>
                    <div className="mt-1 font-mono text-base font-bold text-sky-800">
                      {evalResult.externalFormalIntervalYears.toFixed(2)} anios
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-slate-600">
                      minimo(5.0, RCA / (4 x CR)) en todos los anillos
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                    <div className="text-slate-500">Medicion UT Externa</div>
                    <div className="mt-1 font-mono text-base font-bold text-sky-800">
                      {evalResult.externalUtIntervalYears.toFixed(2)} anios
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-slate-600">
                      minimo(15.0, RCA / (2 x CR)) [5.0 a si CR &lt;= 0]
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                    <div className="text-slate-500">Interna Subsecuente Fondo</div>
                    <div className="mt-1 font-mono text-base font-bold text-emerald-700">
                      {evalResult.internalBottomIntervalYears.toFixed(2)} anios
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-slate-600">
                      Tope {evalResult.internalBottomCapYears.toFixed(0)} anios ({input.topCorrosionRateStPr + input.bottomCorrosionRateUPr <= 0 ? 'CR desconocida: 10 a' : input.hasRpbOrCoating ? 'con RPB' : 'sin RPB'})
                    </div>
                  </div>
                </div>
              </section>

              {/* 5.2 Repair & Weld Criteria */}
              <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      5.2 Criterios Dimensionales de Reparaciones y Soldaduras (Seccion 9 y Figura 9-1)
                    </h2>
                    <p className="text-xs text-slate-600">
                      Espaciamientos minimos entre soldaduras y requisitos para parches traslapados en envolvente (Secc. 9.3) y fondo (Secc. 9.10).
                    </p>
                  </div>
                  <label className="flex items-center gap-2 text-xs">
                    <span className="font-semibold text-slate-700">Anillo de referencia:</span>
                    <select
                      value={input.repairRefCourseId}
                      onChange={(e) => updateField('repairRefCourseId', e.target.value)}
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-slate-900"
                    >
                      {evalResult.courseResults.map((c) => (
                        <option key={c.id} value={c.id}>
                          Anillo {c.courseNumber} (t = {c.t1Corr.toFixed(3)} {u.lenSmall})
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2 text-xs tabular-nums">
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                    <div className="font-bold text-slate-900">
                      Espaciamientos Minimos Figura 9-1 (t_ref = {evalResult.repairRefT.toFixed(3)} {u.lenSmall}{' '}
                      {evalResult.repairRefT > evalResult.repairThickThreshold
                        ? '> 0.50 in / 12.7 mm'
                        : '<= 0.50 in / 12.7 mm'}
                      )
                    </div>
                    <div className="font-mono">
                      Cuerpo a fondo / parche a soldadura: &gt;= {evalResult.weldSpacingPatchToExisting.toFixed(2)} {u.lenSmall} (
                      {evalResult.repairRefT > evalResult.repairThickThreshold
                        ? 'maximo(10 in [250 mm], 8 x t)'
                        : '6 in [150 mm]'}
                      )
                    </div>
                    <div className="font-mono">
                      Entre soldaduras verticales: &gt;= {evalResult.weldSpacingVertical.toFixed(2)} {u.lenSmall} (
                      {evalResult.repairRefT > evalResult.repairThickThreshold
                        ? 'maximo(10 in [250 mm], 8 x t)'
                        : '6 in [150 mm]'}
                      )
                    </div>
                    <div className="font-mono">
                      Entre soldaduras horizontales: &gt;= {evalResult.weldSpacingHorizontal.toFixed(2)} {u.lenSmall} (
                      {evalResult.repairRefT > evalResult.repairThickThreshold
                        ? 'maximo(10 in [250 mm], 8 x t)'
                        : '3 in [75 mm]'}
                      )
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                    <div className="flex items-center justify-between font-bold text-slate-900">
                      <span>Parches en Envolvente (9.3) y Fondo (9.10)</span>
                      <span className={evalResult.lapPatchAllowed ? 'text-emerald-700' : 'text-amber-700'}>
                        {evalResult.lapPatchAllowed
                          ? 'Parche traslapado cuerpo PERMITIDO'
                          : 'Requiere inserto a tope (t > 0.50 in)'}
                      </span>
                    </div>
                    <div className="font-mono">
                      Parche traslapado cuerpo (solo t &lt;= {evalResult.repairThickThreshold.toFixed(2)} {u.lenSmall}): t entre {evalResult.lapPatchMinThickness.toFixed(3)} y {evalResult.lapPatchMaxThickness.toFixed(3)} {u.lenSmall}, dim. {evalResult.lapPatchMinDim} a {evalResult.lapPatchMaxVertDim} x {evalResult.lapPatchMaxHorizDim} {u.lenSmall}, R &gt;= {evalResult.lapPatchCornerRadius} {u.lenSmall}, traslape {evalResult.lapPatchMinOverlap} a {evalResult.lapPatchMaxOverlap.toFixed(2)} {u.lenSmall}.
                    </div>
                    <div className="font-mono">
                      Parche de fondo: &gt;= {evalResult.bottomPatchMinDim} {u.lenSmall} (&gt;= {evalResult.bottomPatchCrossWeldDim} {u.lenSmall} si cruza soldadura), dist. &gt;= {evalResult.bottomPatchMinDistToShell} {u.lenSmall} a union cuerpo-fondo, caja de vacio a 3-5 psi o 8-10 psi.
                    </div>
                  </div>
                </div>

                {/* Nozzle Spacing Sec. 9.9 / Fig. 9-1 & Section 12 Hydrotest Validation */}
                <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-3 tabular-nums">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">
                      Boquillas, Placa de Refuerzo (Seccion 9.9 / Fig. 9-1) y Parametros Seccion 12
                    </span>
                    <span
                      className={`rounded border px-2 py-0.5 text-[11px] font-bold ${badgeBoxClass(
                        evaluatedSteps[5],
                        evalResult.nozzleRepairStatus
                      )}`}
                    >
                      {evaluatedSteps[5] ? evalResult.nozzleRepairStatus : 'PENDIENTE'}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                    <label className="block">
                      <span className="font-semibold text-slate-700">
                        Dist. Boquilla a Sold. Fondo ({u.lenSmall})
                      </span>
                      <input
                        type="number"
                        step={limits.nozzleDistToBottomWeld.step}
                        min={limits.nozzleDistToBottomWeld.min}
                        max={limits.nozzleDistToBottomWeld.max}
                        value={input.nozzleDistToBottomWeld}
                        onChange={(e) =>
                          updateField('nozzleDistToBottomWeld', safeNum(e.target.value, 0))
                        }
                        onBlur={() =>
                          updateField(
                            'nozzleDistToBottomWeld',
                            clampToRange(
                              input.nozzleDistToBottomWeld,
                              limits.nozzleDistToBottomWeld.min,
                              limits.nozzleDistToBottomWeld.max
                            )
                          )
                        }
                        className={`mt-1 w-full rounded border bg-white px-2.5 py-1.5 font-mono text-xs focus:outline-none ${rangeBorderClass(
                          input.nozzleDistToBottomWeld,
                          limits.nozzleDistToBottomWeld
                        )}`}
                      />
                      <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                        Min &gt;= max(3 in, 2.5 x t) = {evalResult.nozzleMinToBottomReq.toFixed(2)} {u.lenSmall} · Rango: {limits.nozzleDistToBottomWeld.label}
                      </span>
                    </label>
                    <label className="block">
                      <span className="font-semibold text-slate-700">
                        Espesor Placa Refuerzo ({u.lenSmall})
                      </span>
                      <input
                        type="number"
                        step={limits.nozzleRepadThickness.step}
                        min={limits.nozzleRepadThickness.min}
                        max={limits.nozzleRepadThickness.max}
                        value={input.nozzleRepadThickness}
                        onChange={(e) =>
                          updateField('nozzleRepadThickness', safeNum(e.target.value, 0))
                        }
                        onBlur={() =>
                          updateField(
                            'nozzleRepadThickness',
                            clampToRange(
                              input.nozzleRepadThickness,
                              limits.nozzleRepadThickness.min,
                              limits.nozzleRepadThickness.max
                            )
                          )
                        }
                        className={`mt-1 w-full rounded border bg-white px-2.5 py-1.5 font-mono text-xs focus:outline-none ${rangeBorderClass(
                          input.nozzleRepadThickness,
                          limits.nozzleRepadThickness
                        )}`}
                      />
                      <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                        {evalResult.nozzleRepadPass ? 'Espesor adecuado' : 'Refuerzo subdimensionado'} · Rango: {limits.nozzleRepadThickness.label}
                      </span>
                    </label>
                    <label className="block">
                      <span className="font-semibold text-slate-700">Duracion Hidrostatica (h)</span>
                      <input
                        type="number"
                        step={limits.hydroTestDurationHours.step}
                        min={limits.hydroTestDurationHours.min}
                        max={limits.hydroTestDurationHours.max}
                        value={input.hydroTestDurationHours}
                        onChange={(e) =>
                          updateField('hydroTestDurationHours', safeNum(e.target.value, 0))
                        }
                        onBlur={() =>
                          updateField(
                            'hydroTestDurationHours',
                            clampToRange(
                              input.hydroTestDurationHours,
                              limits.hydroTestDurationHours.min,
                              limits.hydroTestDurationHours.max
                            )
                          )
                        }
                        className={`mt-1 w-full rounded border bg-white px-2.5 py-1.5 font-mono text-xs focus:outline-none ${rangeBorderClass(
                          input.hydroTestDurationHours,
                          limits.hydroTestDurationHours
                        )}`}
                      />
                      <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                        Requisito Secc. 12.3: &gt;= 24 h · Rango: {limits.hydroTestDurationHours.label}
                      </span>
                    </label>
                    <label className="block">
                      <span className="font-semibold text-slate-700">Presion Caja Vacio (psi)</span>
                      <input
                        type="number"
                        step={limits.vacuumBoxPressurePsi.step}
                        min={limits.vacuumBoxPressurePsi.min}
                        max={limits.vacuumBoxPressurePsi.max}
                        value={input.vacuumBoxPressurePsi}
                        onChange={(e) =>
                          updateField('vacuumBoxPressurePsi', safeNum(e.target.value, 0))
                        }
                        onBlur={() =>
                          updateField(
                            'vacuumBoxPressurePsi',
                            clampToRange(
                              input.vacuumBoxPressurePsi,
                              limits.vacuumBoxPressurePsi.min,
                              limits.vacuumBoxPressurePsi.max
                            )
                          )
                        }
                        className={`mt-1 w-full rounded border bg-white px-2.5 py-1.5 font-mono text-xs focus:outline-none ${rangeBorderClass(
                          input.vacuumBoxPressurePsi,
                          limits.vacuumBoxPressurePsi
                        )}`}
                      />
                      <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                        Rango API 650: 3.0 a 10.0 psi · Limite: {limits.vacuumBoxPressurePsi.label}
                      </span>
                    </label>
                    <label className="flex cursor-pointer items-center gap-2 font-semibold text-slate-900 pt-4">
                      <input
                        type="checkbox"
                        checked={input.hydroExemptReviewedByEng}
                        onChange={(e) =>
                          updateField('hydroExemptReviewedByEng', e.target.checked)
                        }
                        className="h-4 w-4 rounded border-slate-300 text-sky-700"
                      />
                      <span>Exencion 12.3.2 validada</span>
                    </label>
                  </div>
                </div>

                <div className="mt-4">
                  <Api653MeasurementDiagram
                    variant="repairs-welds"
                    unitSystem={input.unitSystem}
                    tankTag={input.tag}
                  />
                </div>
              </section>

              {/* 5.3 3-Route Decision Matrix */}
              <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
                <h2 className="border-b border-slate-200 pb-3 text-base font-bold text-slate-900">
                  5.3 Matriz de Decision de 3 Rutas (API 653 / API 579-1)
                </h2>
                <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3 text-xs">
                  {[
                    {
                      num: '1. Ruta Operativa',
                      data: evalResult.route1Operative,
                    },
                    {
                      num: '2. Ruta de Ingenieria Avanzada (API 579-1 / ASME FFS-1)',
                      data: evalResult.route2EngineeringFfs,
                    },
                    {
                      num: '3. Ruta de Reparacion Mecanica (Secciones 9 y 12)',
                      data: evalResult.route3MechanicalRepair,
                    },
                  ].map((route) => {
                    const isMatrixReady = evaluatedStepCount === 5;
                    return (
                      <div
                        key={route.num}
                        className={`rounded-lg border p-4 space-y-2 ${
                          isMatrixReady
                            ? statusBoxClass(route.data.status)
                            : 'border-slate-300 bg-slate-50 text-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 font-bold">
                          <span>{route.num}</span>
                          <span>{isMatrixReady ? route.data.status : 'PENDIENTE'}</span>
                        </div>
                        <div className="font-semibold text-slate-900">
                          {isMatrixReady
                            ? route.data.headline
                            : `Faltan datos (${evaluatedStepCount} de 5 pasos confirmados)`}
                        </div>
                        <p className="leading-relaxed text-slate-700">
                          {isMatrixReady
                            ? route.data.detail
                            : `Complete o confirme los pasos pendientes (${pendingStepNumbers.join(', ')}) para emitir la recomendacion definitiva de esta ruta.`}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* 5.4 Section 13 Nameplate, Historical Checklist & Plain Text Report Export */}
              <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      5.4 Seccion 13 - Placa de Identificacion (13.1), Expediente (13.2) y Reporte en Texto Plano
                    </h2>
                    <p className="text-xs text-slate-600">
                      Edite los datos de cierre para generar la placa en vivo y copiar el informe completo 100% en texto plano limpio.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyFullReport()}
                      className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800"
                    >
                      {copiedReport ? (
                        <>
                          <Check className="h-4 w-4" />
                          <span>Informe Copiado en Texto Plano</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-4 w-4" />
                          <span>Copiar Informe Completo en Texto Plano</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadTxtReport}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:border-sky-600 hover:text-sky-700"
                    >
                      <Download className="h-3.5 w-3.5 text-sky-700" />
                      <span>Descargar TXT</span>
                    </button>
                  </div>
                </div>

                {/* Editable Section 13.1 Fields */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
                  <label className="block">
                    <span className="font-semibold text-slate-700">Edicion de API 653</span>
                    <input
                      type="text"
                      value={input.api653Edition}
                      onChange={(e) => updateField('api653Edition', e.target.value)}
                      className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                    />
                  </label>
                  <label className="block">
                    <span className="font-semibold text-slate-700">Tipo de Intervencion</span>
                    <select
                      value={input.interventionType}
                      onChange={(e) =>
                        updateField(
                          'interventionType',
                          e.target.value as 'Reconstruccion' | 'Alteracion' | 'Reubicacion'
                        )
                      }
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                    >
                      <option value="Reconstruccion">Reconstruccion</option>
                      <option value="Alteracion">Alteracion</option>
                      <option value="Reubicacion">Reubicacion</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="font-semibold text-slate-700">Fecha de Terminacion</span>
                    <input
                      type="date"
                      value={input.completionDate}
                      onChange={(e) => updateField('completionDate', e.target.value)}
                      className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs text-slate-900"
                    />
                  </label>
                  <label className="block">
                    <span className="font-semibold text-slate-700">Empresa Ejecutora</span>
                    <input
                      type="text"
                      value={input.contractorName}
                      onChange={(e) => updateField('contractorName', e.target.value)}
                      className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                    />
                  </label>
                  <label className="block">
                    <span className="font-semibold text-slate-700">
                      Temp. Maxima de Diseno ({u.temp})
                    </span>
                    <input
                      type="number"
                      step={limits.maxDesignTemp.step}
                      min={limits.maxDesignTemp.min}
                      max={limits.maxDesignTemp.max}
                      value={input.maxDesignTemp}
                      onChange={(e) => updateField('maxDesignTemp', safeNum(e.target.value, 200))}
                      onBlur={() =>
                        updateField(
                          'maxDesignTemp',
                          clampToRange(
                            input.maxDesignTemp,
                            limits.maxDesignTemp.min,
                            limits.maxDesignTemp.max
                          )
                        )
                      }
                      className={`mt-1 w-full rounded-md border px-3 py-1.5 font-mono text-xs text-slate-900 tabular-nums focus:outline-none ${rangeBorderClass(
                        input.maxDesignTemp,
                        limits.maxDesignTemp
                      )}`}
                    />
                    <span className="mt-0.5 block font-mono text-[10px] text-slate-500">
                      Rango: {limits.maxDesignTemp.label}
                    </span>
                  </label>
                  <label className="block">
                    <span className="font-semibold text-slate-700">
                      Estado de Prueba Hidrostatica
                    </span>
                    <input
                      type="text"
                      value={input.hydroTestStatus}
                      onChange={(e) => updateField('hydroTestStatus', e.target.value)}
                      className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                    />
                  </label>
                </div>

                {/* Live Plain Text Nameplate */}
                <div className="rounded-lg border border-slate-300 bg-slate-900 p-4 text-slate-100">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-sky-300">
                      Vista Previa Placa de Estampado Seccion 13.1 (Texto Plano)
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyNameplate()}
                      className="inline-flex items-center gap-1 rounded border border-slate-600 bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
                    >
                      {copiedPlate ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                      <span>{copiedPlate ? 'Placa Copiada' : 'Copiar Placa'}</span>
                    </button>
                  </div>
                  <pre className="overflow-x-auto whitespace-pre font-mono text-[11px] leading-relaxed text-slate-100">
                    {evalResult.nameplatePlainText}
                  </pre>
                </div>

                {/* Interactive 3-Block Checklist Section 13.2 */}
                <div>
                  <h3 className="mb-3 text-sm font-bold text-slate-900">
                    Checklist Interactivo del Expediente Historico (Seccion 13.2)
                  </h3>
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 text-xs">
                    {[
                      {
                        title: 'Bloque 1: Construccion Original',
                        items: CHECKLIST_BLOCK_1_ITEMS,
                        values: input.checklistBlock1,
                        key: 'checklistBlock1' as const,
                      },
                      {
                        title: 'Bloque 2: Historial de Inspecciones',
                        items: CHECKLIST_BLOCK_2_ITEMS,
                        values: input.checklistBlock2,
                        key: 'checklistBlock2' as const,
                      },
                      {
                        title: 'Bloque 3: Reparaciones y Alteraciones',
                        items: CHECKLIST_BLOCK_3_ITEMS,
                        values: input.checklistBlock3,
                        key: 'checklistBlock3' as const,
                      },
                    ].map((block) => (
                      <div
                        key={block.key}
                        className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-2.5"
                      >
                        <div className="font-bold text-slate-900">{block.title}</div>
                        {block.items.map((label, idx) => (
                          <label key={label} className="flex cursor-pointer items-start gap-2">
                            <input
                              type="checkbox"
                              checked={Boolean(block.values[idx])}
                              onChange={(e) => {
                                const next = [...block.values];
                                next[idx] = e.target.checked;
                                updateField(block.key, next);
                              }}
                              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-sky-700"
                            />
                            <span className="leading-snug text-slate-700">{label}</span>
                          </label>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            </div>
          )}
                </div>
              </div>

              {/* External Window Footer */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-4 py-3 sm:px-6">
                <button
                  type="button"
                  disabled={openStepWindow <= 1}
                  onClick={() =>
                    setOpenStepWindow((s) => (s !== null ? (Math.max(1, s - 1) as StepId) : 1))
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:border-sky-600 hover:text-sky-700 disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>Anterior</span>
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  {!evaluatedSteps[openStepWindow] ? (
                    <button
                      type="button"
                      onClick={() => markStepEvaluated(openStepWindow)}
                      className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Confirmar Datos del Paso {openStepWindow}</span>
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-bold text-emerald-800">
                      <Check className="h-3.5 w-3.5" />
                      <span>Paso {openStepWindow} confirmado</span>
                    </span>
                  )}

                  {onSyncToWorkOrderNotes && selectedSyncOtCode && (
                    <button
                      type="button"
                      onClick={() => handleSyncToOrder(selectedSyncOtCode)}
                      className="inline-flex items-center gap-1 rounded-md border border-sky-300 bg-sky-50 px-2.5 py-2 text-xs font-semibold text-sky-900 hover:bg-sky-100"
                    >
                      <Check className="h-3.5 w-3.5 text-sky-700" />
                      <span>Anexar a {selectedSyncOtCode}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={openStepWindow >= 5}
                    onClick={() =>
                      setOpenStepWindow((s) => (s !== null ? (Math.min(5, s + 1) as StepId) : 5))
                    }
                    className="inline-flex items-center gap-1 rounded-md bg-sky-700 px-3 py-2 text-xs font-bold text-white hover:bg-sky-800 disabled:opacity-40"
                  >
                    <span>Siguiente</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setOpenStepWindow(null)}
                    className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Cerrar</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
