import { ChangeEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Camera,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Download,
  FileCheck2,
  Flag,
  Layers,
  ListChecks,
  Printer,
  ShieldCheck,
  Sparkles,
  Trash2,
  Video,
  Wrench,
  X,
  Check,
  AlertTriangle,
} from 'lucide-react';
import {
  EvidenceRecord,
  deleteEvidence,
  formatBytes,
  listAllEvidences,
  loadOtPhotoEvidencesForPdf,
  optimizeCapturedImage,
  saveEvidence,
} from '../utils/evidenceStorage';
import { subscribeCloudStoreUpdated } from '../utils/cloudSyncBus';
import { CameraPhotoCaptureControl } from './CameraPhotoCaptureControl';
import {
  ActivityArchetype,
  INSTITUTIONAL_META,
  TANK_INFO,
  TankId,
  WORK_ORDERS,
  WorkOrder,
  buildLevelsForArchetype,
} from '../data/activitiesData';
import {
  Api653ClosureOverride,
  EMPTY_ORDER_STATE,
  FieldStateMap,
  SignatureRole,
  UserProfile,
  evaluateOrderHhDeviation,
  getOrderProgress,
  getOrderStatus,
  resolveOrderAssignee,
} from '../types/fieldState';
import { DevicePrintModal } from './DevicePrintModal';
import { DesignerCredit } from './DesignerCredit';
import { OfficialLogo } from './OfficialLogo';
import {
  generateWorkOrderPdfBlob,
  generateWorkOrderPrintHtml,
  isMobileOrEmbeddedDevice,
  tryNativeWindowPrint,
} from '../utils/mobilePrint';
import {
  CRITICAL_CONSUMABLES,
  DailyConsumptionLogEntry,
} from '../utils/consumablesInventory';
import { resolveMm001Binding } from '../data/mmMantApi001Catalog';
import { OPERATING_PROCEDURES_MM001 } from '../data/iso9001MaintenanceData';
import {
  QaQualityReportRecord,
  generateQaQualityReportPdfBlob,
  generateQaQualityReportPrintHtml,
} from '../utils/qaReportPdf';
import {
  Api653CalculatorContextTarget,
  TankApi653EvaluationsMap,
  buildOrderApi653SummaryText,
  evaluateApi653OtClosureGate,
  resolveApi653LinkForArchetype,
  summarizeTankApi653Status,
} from '../utils/api653SystemIntegration';
import {
  buildGtecPartidaFormatPacketPdfBlob,
  getGtecChaptersForArchetype,
} from '../data/gtecCorrectiveIntegration';
import { ALL_COMPUTOS_METRICOS_ITEMS } from '../data/computosMetricosData';
import {
  NEW_PARTIDA_YELLOW_BADGE,
  useLivePartidasCatalog,
} from '../utils/livePartidasCatalog';
import { createDefaultPackage, loadOperationalPackages } from '../utils/operationalFormatsData';

interface OrderDetailModalProps {
  archetype: ActivityArchetype | null;
  activeTank: TankId;
  workOrders?: WorkOrder[];
  onChangeTank: (tank: TankId) => void;
  fieldStateMap: FieldStateMap;
  onToggleStep: (otCode: string, stepKey: string) => void;
  onCheckAllSteps: (otCode: string, keys: string[], checked: boolean) => void;
  onToggleSignature: (otCode: string, role: SignatureRole) => void;
  onToggleNeedsReview?: (otCode: string) => void;
  onUpdateNotes: (otCode: string, notes: string) => void;
  onUpdateExecutedHh?: (otCode: string, executedHh?: number) => void;
  userProfiles?: UserProfile[];
  onAssignUser?: (otCode: string, userId: string, userName: string) => void;
  onLogConsumable?: (entry: Omit<DailyConsumptionLogEntry, 'id' | 'createdAt'>) => void;
  isProgramStarted?: boolean;
  qaReports?: QaQualityReportRecord[];
  tankApi653Evaluations?: TankApi653EvaluationsMap;
  onOpenApi653Calculator?: (target: Api653CalculatorContextTarget) => void;
  onSaveApi653ClosureOverride?: (otCode: string, override: Api653ClosureOverride) => void;
  onScheduleRepairOrder?: (repairOtCode: string, dateYmd: string) => void;
  onOpenGuidedRunner?: (otCode: string) => void;
  onPhotoWitnessChanged?: (otCode: string, photoCount: number) => void;
  onLaunchGtecFormats?: (target: { tank: TankId; chapterCode: string; otCode: string }) => void;
  initialFullView?: boolean;
  onClose: () => void;
}

type ModalTab = 'procedimiento' | 'recursos' | 'liberacion';

const SIGNATORY_ROLES: {
  role: SignatureRole;
  title: string;
  name: string;
  subtitle: string;
}[] = [
  {
    role: 'residente',
    title: 'Nivel I · Ingeniero Residente',
    name: INSTITUTIONAL_META.residente,
    subtitle: 'Dirección Técnica y Aprobación API 653',
  },
  {
    role: 'siaho',
    title: 'Nivel II · Supervisor SIAHO',
    name: 'Control Atmosférico / Permisología',
    subtitle: 'Permiso de Trabajo, ART y Monitoreo LEL/O₂',
  },
  {
    role: 'qaqc',
    title: 'Nivel III · Inspector QA/QC',
    name: 'Certificación API 653 / NDT II-III',
    subtitle: 'Testificación, Hold Points y Dossier',
  },
  {
    role: 'frente',
    title: 'Nivel IV · Supervisor de Frente',
    name: 'Líder de Cuadrilla Ejecutora',
    subtitle: 'Ejecución en Campo y Conteo FME',
  },
];

export function OrderDetailModal({
  archetype,
  activeTank,
  workOrders = WORK_ORDERS,
  onChangeTank,
  fieldStateMap,
  onToggleStep,
  onCheckAllSteps,
  onToggleSignature,
  onToggleNeedsReview,
  onUpdateNotes,
  onUpdateExecutedHh,
  userProfiles,
  onAssignUser,
  onLogConsumable,
  isProgramStarted = true,
  qaReports = [],
  tankApi653Evaluations,
  onOpenApi653Calculator,
  onSaveApi653ClosureOverride,
  onScheduleRepairOrder,
  onOpenGuidedRunner,
  onPhotoWitnessChanged,
  onLaunchGtecFormats,
  initialFullView = false,
  onClose,
}: OrderDetailModalProps) {
  const livePartidasCatalog = useLivePartidasCatalog();
  const [activeTab, setActiveTab] = useState<ModalTab>('procedimiento');
  const [viewAllSections, setViewAllSections] = useState<boolean>(Boolean(initialFullView));
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [isQaPrintModalOpen, setIsQaPrintModalOpen] = useState(false);
  const [autoOpenQaPdfOnComplete, setAutoOpenQaPdfOnComplete] = useState<boolean>(true);
  const [otWitnesses, setOtWitnesses] = useState<EvidenceRecord[]>([]);
  const [otWitnessUrls, setOtWitnessUrls] = useState<Record<string, string>>({});
  const [savingWitness, setSavingWitness] = useState(false);
  const [closureBlockError, setClosureBlockError] = useState<string | null>(null);
  const [photoClosureError, setPhotoClosureError] = useState<string | null>(null);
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
  const [pendingFinalSignRole, setPendingFinalSignRole] = useState<SignatureRole | null>(null);
  const [consumableId, setConsumableId] = useState<string>(CRITICAL_CONSUMABLES[0].id);
  const [consumableQty, setConsumableQty] = useState<string>('12');
  const [consumableSavedMsg, setConsumableSavedMsg] = useState<string>('');
  const [api653AttachedMsg, setApi653AttachedMsg] = useState<string>('');
  const [showMmSopDetails, setShowMmSopDetails] = useState<boolean>(false);
  const photoCaptureRef = useRef<HTMLInputElement>(null);
  const videoCaptureRef = useRef<HTMLInputElement>(null);

  const workOrder = useMemo(() => {
    if (!archetype) return null;
    return (
      workOrders.find(
        (wo) => wo.archetypeCode === archetype.code && wo.tank === activeTank
      ) ??
      workOrders.find((wo) => wo.archetypeCode === archetype.code) ??
      null
    );
  }, [archetype, activeTank, workOrders]);

  const levels = useMemo(
    () => (archetype ? buildLevelsForArchetype(archetype) : []),
    [archetype]
  );

  const mmBinding = useMemo(() => {
    if (!archetype) return null;
    return resolveMm001Binding(archetype.code, {
      phaseId: archetype.phaseId,
      modality: archetype.modality,
      name: archetype.name,
      mmSystemGroup: archetype.mmSystemGroup,
      mmProgramCodes: archetype.mmProgramCodes,
      mmFrequencyCode: archetype.mmFrequencyCode,
    });
  }, [archetype]);

  const linkedSop = useMemo(() => {
    if (!mmBinding) return null;
    return OPERATING_PROCEDURES_MM001.find((s) => s.id === mmBinding.mmSopId) ?? null;
  }, [mmBinding]);

  const api653Link = useMemo(
    () => (archetype ? resolveApi653LinkForArchetype(archetype) : null),
    [archetype]
  );

  const linkedGtecChapters = useMemo(
    () => (archetype ? getGtecChaptersForArchetype(archetype.code) : []),
    [archetype]
  );

  const activeTankApi653Record = useMemo(
    () => (workOrder && tankApi653Evaluations ? tankApi653Evaluations[workOrder.tank] : undefined),
    [workOrder, tankApi653Evaluations]
  );

  const activeTankApi653Summary = useMemo(
    () => (activeTankApi653Record ? summarizeTankApi653Status(activeTankApi653Record) : null),
    [activeTankApi653Record]
  );

  const closureGate = useMemo(() => {
    if (!workOrder || !archetype) return null;
    return evaluateApi653OtClosureGate({
      workOrder,
      archetype,
      tankRecord: activeTankApi653Record,
      orderState: fieldStateMap[workOrder.otCode],
      allWorkOrders: workOrders,
      fieldStateMap,
    });
  }, [workOrder, archetype, activeTankApi653Record, fieldStateMap, workOrders]);

  useEffect(() => {
    setClosureBlockError(null);
    setPhotoClosureError(null);
    setOverrideFormError(null);
    setRepairScheduledNotice(null);
    setPendingFinalSignRole(null);
    setViewAllSections(Boolean(initialFullView));
  }, [workOrder?.otCode, initialFullView]);

  useEffect(() => {
    if (!workOrder) return;
    let active = true;
    async function loadForOt() {
      const all = await listAllEvidences();
      if (!active) return;
      const filtered = all.filter((r) => r.otCode === workOrder!.otCode);
      setOtWitnesses(filtered);
      const imgCount = filtered.filter((r) => r.kind === 'image').length;
      onPhotoWitnessChanged?.(workOrder!.otCode, imgCount);
    }
    void loadForOt();
    const unsubCloud = subscribeCloudStoreUpdated((keys) => {
      if (keys.includes('ot_evidences')) {
        void loadForOt();
      }
    });
    return () => {
      active = false;
      unsubCloud();
    };
  }, [workOrder?.otCode]);

  useEffect(() => {
    const urls: Record<string, string> = {};
    otWitnesses.forEach((w) => {
      urls[w.id] = URL.createObjectURL(w.blob);
    });
    setOtWitnessUrls(urls);
    return () => {
      Object.values(urls).forEach((u) => URL.revokeObjectURL(u));
    };
  }, [otWitnesses]);

  if (!archetype || !workOrder) return null;

  const handleCaptureWitnessForOt = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setSavingWitness(true);
    try {
      const added: EvidenceRecord[] = [];
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        const isVideo = file.type.startsWith('video/');
        const kind: 'image' | 'video' = isVideo ? 'video' : 'image';
        const processed = isVideo
          ? { blob: file, mimeType: file.type || 'video/mp4' }
          : await optimizeCapturedImage(file);
        const rec: EvidenceRecord = {
          id: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          otCode: workOrder.otCode,
          tank: workOrder.tank,
          modality: workOrder.modality,
          kind,
          title: `${kind === 'video' ? 'Vídeo' : 'Foto'} ${workOrder.otCode}`,
          notes: `Capturado desde ficha ${workOrder.otCode} (${workOrder.tank})`,
          mimeType: processed.mimeType,
          sizeBytes: processed.blob.size,
          createdAt: new Date().toISOString(),
          blob: processed.blob,
        };
        await saveEvidence(rec);
        added.push(rec);
      }
      setOtWitnesses((prev) => {
        const next = [...added, ...prev];
        const imgCount = next.filter((w) => w.kind === 'image').length;
        if (imgCount > 0) setPhotoClosureError(null);
        onPhotoWitnessChanged?.(workOrder.otCode, imgCount);
        return next;
      });
    } finally {
      setSavingWitness(false);
      e.target.value = '';
    }
  };

  const handlePhotoSavedInline = (rec: EvidenceRecord) => {
    setOtWitnesses((prev) => {
      const next = [rec, ...prev];
      const imgCount = next.filter((w) => w.kind === 'image').length;
      setPhotoClosureError(null);
      onPhotoWitnessChanged?.(workOrder.otCode, imgCount);
      return next;
    });
  };

  const handleDeleteOtWitness = async (id: string) => {
    const target = otWitnesses.find((w) => w.id === id);
    const currentOrderState = fieldStateMap[workOrder.otCode] ?? EMPTY_ORDER_STATE;
    const currentImgCount = otWitnesses.filter((w) => w.kind === 'image').length;
    if (
      target?.kind === 'image' &&
      currentOrderState.signatures.frente &&
      currentImgCount <= 1
    ) {
      setPhotoClosureError(
        'No puede eliminar la única fotografía de cierre mientras la firma Nivel IV esté activa. Capture otra fotografía o revierta primero la firma Nivel IV.'
      );
      return;
    }
    await deleteEvidence(id);
    setOtWitnesses((prev) => {
      const next = prev.filter((w) => w.id !== id);
      const imgCount = next.filter((w) => w.kind === 'image').length;
      onPhotoWitnessChanged?.(workOrder.otCode, imgCount);
      return next;
    });
  };

  const imageWitnessCount = otWitnesses.filter((w) => w.kind === 'image').length;
  const orderState = fieldStateMap[workOrder.otCode] ?? EMPTY_ORDER_STATE;
  const status = getOrderStatus(orderState);
  const progress = getOrderProgress(archetype, orderState);
  const existingQaReport = qaReports.find((r) => r.otCode === workOrder.otCode) ?? null;

  const allStepKeys: string[] = [];
  levels.forEach((lvl, lIdx) => {
    lvl.steps.forEach((_, sIdx) => {
      allStepKeys.push(`${lIdx}-${sIdx}`);
    });
  });
  const allStepsChecked =
    allStepKeys.length > 0 && progress.checked === allStepKeys.length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch justify-stretch bg-slate-900 p-0 print:static print:inset-auto print:block print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
      aria-label={`Orden de Trabajo ${workOrder.otCode}`}
    >
      <div className="flex h-[100dvh] w-screen max-w-none min-w-0 flex-col overflow-hidden rounded-none border-0 bg-white shadow-none print:h-auto print:max-h-none print:max-w-none print:overflow-visible print:rounded-none print:border-0 print:shadow-none">
        {/* Top Modal Header — Cajetín Normativo OT */}
        <div className="flex shrink-0 flex-col gap-2 border-b-2 border-slate-900 bg-white px-3 py-2.5 sm:flex-row sm:items-start sm:justify-between sm:gap-3 sm:px-5 sm:py-3.5">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <OfficialLogo
              className="h-10 w-auto"
              frameClassName="px-1.5 py-1"
              heightPx={38}
            />
            <div className="min-w-0 flex-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-sky-800">
                ORDEN DE TRABAJO DE MANTENIMIENTO (OT) · {INSTITUTIONAL_META.empresa} · RIF{' '}
                {INSTITUTIONAL_META.rif}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs">
                <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono font-bold text-white">
                  {workOrder.otCode}
                </span>
                <span className="font-mono font-semibold text-slate-700">
                  {archetype.formatoNormativo}
                </span>
                <span className="text-slate-300">·</span>
                <span className="font-mono text-[11px] font-semibold text-slate-600">
                  REV-01 · {INSTITUTIONAL_META.selloCodigo}
                </span>
                <span className="text-slate-300">·</span>
                <span className="font-semibold text-slate-700">
                  {archetype.bannerTipo}
                </span>
                <span className="text-slate-300">·</span>
                <span
                  className={`font-semibold ${
                    status === 'Completada'
                      ? 'text-emerald-700'
                      : status === 'En Ejecución'
                        ? 'text-sky-700'
                        : 'text-slate-600'
                  }`}
                >
                  {status}
                </span>
              </div>

              <h2 className="mt-1.5 text-base font-bold leading-snug text-slate-900 sm:text-lg">
                {archetype.edt} · {archetype.name}
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                {archetype.formatoDescripcion} · Emisor: {INSTITUTIONAL_META.residente} ·{' '}
                Responsable: {resolveOrderAssignee(workOrder, orderState).userName}
              </p>
            </div>
          </div>

          <div className="no-print flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setViewAllSections((prev) => !prev)}
              title="Alternar entre pestañas o ver todo el contenido completo de la OT en una sola vista"
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${
                viewAllSections
                  ? 'border-indigo-700 bg-indigo-700 text-white hover:bg-indigo-800'
                  : 'border-indigo-300 bg-indigo-50 text-indigo-900 hover:bg-indigo-100'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              {viewAllSections ? 'Vista por Pestañas' : 'Ver Contenido Completo'}
            </button>
            {onOpenGuidedRunner && (
              <button
                type="button"
                onClick={() => onOpenGuidedRunner(workOrder.otCode)}
                className="inline-flex items-center gap-1.5 rounded-md bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-sky-800"
              >
                <ListChecks className="h-3.5 w-3.5" />
                Modo Guiado
              </button>
            )}
            {onToggleNeedsReview && (
              <button
                type="button"
                onClick={() => onToggleNeedsReview(workOrder.otCode)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  orderState.needsReview
                    ? 'border-amber-500 bg-amber-50 text-amber-900'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Flag className="h-3.5 w-3.5" />
                {orderState.needsReview ? 'En Revisión' : 'Marcar Revisión'}
              </button>
            )}
            {status === 'Completada' && (
              <button
                type="button"
                onClick={() => setIsQaPrintModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-800"
              >
                <FileCheck2 className="h-3.5 w-3.5" />
                PDF QA/QC I–IV
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (isMobileOrEmbeddedDevice()) {
                  setIsPrintModalOpen(true);
                } else {
                  tryNativeWindowPrint(() => setIsPrintModalOpen(true));
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
            >
              <Printer className="h-3.5 w-3.5" />
              Imprimir Ficha
            </button>
            <button
              type="button"
              onClick={onClose}
              className="sgm-close-btn"
              aria-label="Cerrar ficha de orden"
            >
              <X className="h-5 w-5 sm:h-4 sm:w-4" />
            </button>
          </div>
        </div>

        {/* Tank Switcher Bar (T-23-01 .. T-23-08) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-semibold text-slate-600">
              Tanque / Frente Activo:
            </span>
            {INSTITUTIONAL_META.tanques.map((tId) => {
              const otForTank = workOrders.find(
                (w) => w.archetypeCode === archetype.code && w.tank === tId
              );
              if (!otForTank) return null;
              const tankState = fieldStateMap[otForTank.otCode];
              const tankStatus = getOrderStatus(tankState);
              const isSelected = workOrder.tank === tId;

              return (
                <button
                  key={tId}
                  type="button"
                  onClick={() => onChangeTank(tId)}
                  className={`inline-flex items-center gap-2 rounded-md border px-3 py-1 text-xs font-semibold transition-colors tabular-nums ${
                    isSelected
                      ? 'border-sky-700 bg-sky-700 text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span>{tId}</span>
                  <span
                    className={`font-mono text-[11px] ${
                      isSelected ? 'text-sky-100' : 'text-slate-500'
                    }`}
                  >
                    {otForTank?.startDate}
                  </span>
                  {tankStatus === 'Completada' && (
                    <Check
                      className={`h-3.5 w-3.5 ${
                        isSelected ? 'text-emerald-200' : 'text-emerald-600'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="text-xs text-slate-600 tabular-nums">
            {TANK_INFO[activeTank].label}
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="min-w-0 flex-1 overflow-y-auto overflow-x-hidden print:overflow-visible">
          {/* Compact Specification Metadata Grid */}
          <div className="grid grid-cols-2 divide-x divide-y divide-slate-200 border-b border-slate-200 bg-white text-xs sm:grid-cols-3 lg:grid-cols-6">
            <div className="px-4 py-2.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Fase / EDT
              </div>
              <div className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                {workOrder.phaseLabel}
              </div>
            </div>
            <div className="px-4 py-2.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Norma Rectora
              </div>
              <div className="mt-0.5 font-semibold text-slate-900">
                {workOrder.norma}
              </div>
            </div>
            <div className="px-4 py-2.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Modalidad / Prioridad
              </div>
              <div className="mt-0.5 font-semibold text-slate-900">
                {workOrder.modality} ·{' '}
                <span
                  className={
                    workOrder.priority === 'Crítica'
                      ? 'text-red-700'
                      : workOrder.priority === 'Alta'
                        ? 'text-amber-700'
                        : 'text-slate-700'
                  }
                >
                  {workOrder.priority}
                </span>
              </div>
            </div>
            <div className="px-4 py-2.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Ventana Ejecución
              </div>
              <div className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                {workOrder.startDate === workOrder.endDate
                  ? workOrder.startDate
                  : `${workOrder.startDate} → ${workOrder.endDate}`}
              </div>
              <div className="text-[11px] text-slate-500 tabular-nums">
                Día {workOrder.startDay}
                {workOrder.endDay !== workOrder.startDay ? `–${workOrder.endDay}` : ''} ({workOrder.days}{' '}
                {workOrder.days === 1 ? 'día' : 'días'})
              </div>
            </div>
            <div className="px-4 py-2.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Carga HH / Turno
              </div>
              <div className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                {workOrder.hh} HH ({workOrder.headcount} pers.)
              </div>
              <div className="text-[11px] text-slate-500">{workOrder.turno}</div>
            </div>
            <div className="px-4 py-2.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Permiso SIAHO
              </div>
              <div className="mt-0.5 font-mono font-semibold text-slate-900">
                {workOrder.permisoSiaho}
              </div>
              <div className="text-[11px] font-medium text-amber-800">
                {workOrder.permitType}
              </div>
            </div>
          </div>

          {mmBinding && (
            <div className="border-b border-indigo-200 bg-indigo-50/70 px-5 py-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold text-indigo-900">
                    <BookOpen className="h-3.5 w-3.5 text-indigo-700" />
                    MM-MANT-API-001
                  </span>
                  <span className="rounded bg-indigo-700 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                    {mmBinding.mmProgramCodes.join(' / ')}
                  </span>
                  <span className="font-semibold text-slate-800">{mmBinding.mmSystemLabel}</span>
                  <span className="text-slate-300">·</span>
                  <span className="font-mono text-[11px] font-semibold text-indigo-800">
                    {mmBinding.mmSopSection}
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className="text-[11px] text-slate-700">
                    Frecuencia: <strong className="font-mono text-slate-900">{mmBinding.mmFrequencyCode}</strong> ({mmBinding.mmFrequencyLabel})
                  </span>
                </div>

                {linkedSop && (
                  <button
                    type="button"
                    onClick={() => setShowMmSopDetails((prev) => !prev)}
                    className="no-print inline-flex items-center gap-1 rounded border border-indigo-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-indigo-800 transition-colors hover:bg-indigo-100"
                  >
                    {showMmSopDetails ? (
                      <>
                        <ChevronUp className="h-3.5 w-3.5" />
                        Ocultar SOP {linkedSop.sectionNum} y Umbrales
                      </>
                    ) : (
                      <>
                        <ChevronDown className="h-3.5 w-3.5" />
                        Ver SOP {linkedSop.sectionNum} y Umbrales MPD
                      </>
                    )}
                  </button>
                )}
              </div>

              {(viewAllSections || showMmSopDetails) && (
                <div className="mt-2.5 grid grid-cols-1 gap-3 border-t border-indigo-200/80 pt-2.5 lg:grid-cols-2">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-900">
                      Umbrales Técnicos / Criterios Predictivos (MM-001)
                    </div>
                    <ul className="mt-1 space-y-1 text-[11px] text-slate-800">
                      {mmBinding.mpdThresholds.map((th, i) => (
                        <li key={i} className="flex items-start gap-1.5">
                          <span className="font-mono font-bold text-indigo-700">•</span>
                          <span>{th}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {linkedSop && (
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-900">
                        {linkedSop.sectionNum} · {linkedSop.title}
                      </div>
                      <ol className="mt-1 space-y-1 text-[11px] text-slate-800">
                        {linkedSop.steps.map((st, idx) => (
                          <li key={idx}>
                            <strong className="text-slate-900">{st.stepTitle}:</strong> {st.detail}
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {api653Link?.isApplicable && (
            <div className="no-print border-b border-sky-200 bg-sky-50/75 px-5 py-3 text-xs">
              <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] font-bold text-sky-900">
                      CALCULADORA API 653 · {workOrder.tank}
                    </span>
                    <span
                      className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                        !activeTankApi653Summary || activeTankApi653Summary.status === 'PENDIENTE'
                          ? 'bg-slate-200 text-slate-700'
                          : activeTankApi653Summary.status === 'CUMPLE'
                            ? 'bg-emerald-700 text-white'
                            : activeTankApi653Summary.status === 'ADVERTENCIA'
                              ? 'bg-amber-600 text-white'
                              : 'bg-rose-700 text-white'
                      }`}
                    >
                      {activeTankApi653Summary ? activeTankApi653Summary.status : 'PENDIENTE'}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-700">
                      {api653Link.normativeClause}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-700">{api653Link.scopeNote}</p>
                  {activeTankApi653Summary && (
                    <div className="font-mono text-[11px] text-slate-600 tabular-nums">
                      {activeTankApi653Summary.summaryLine} · Intervalos:{' '}
                      {activeTankApi653Summary.intervalsLabel}
                    </div>
                  )}
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {onOpenApi653Calculator && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenApi653Calculator({
                          tankId: workOrder.tank,
                          initialStep: api653Link.primaryStep,
                          otCode: workOrder.otCode,
                          archetypeCode: archetype.code,
                          formatCode: archetype.formatoNormativo,
                          sourceLabel: `OT ${workOrder.otCode}`,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-slate-800"
                    >
                      Abrir Calculadora (Paso {api653Link.primaryStep})
                    </button>
                  )}
                  {activeTankApi653Record && (
                    <button
                      type="button"
                      onClick={() => {
                        const summaryText = buildOrderApi653SummaryText(
                          activeTankApi653Record,
                          api653Link
                        );
                        const prevNotes = orderState.notes.trim();
                        onUpdateNotes(
                          workOrder.otCode,
                          prevNotes ? `${prevNotes}\n\n${summaryText}` : summaryText
                        );
                        setApi653AttachedMsg('Dictamen anexado a bitácora');
                        window.setTimeout(() => setApi653AttachedMsg(''), 2800);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-md border border-sky-400 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-sky-900 transition-colors hover:bg-sky-100"
                    >
                      <Check className="h-3.5 w-3.5 text-sky-700" />
                      <span>Anexar Dictamen a Bitácora</span>
                    </button>
                  )}
                  {api653AttachedMsg && (
                    <span className="text-[11px] font-bold text-emerald-700">
                      {api653AttachedMsg}
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-2 text-xs text-slate-700">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              <div>
                <span className="font-semibold text-slate-900">Cuadrilla Asignada:</span>{' '}
                {workOrder.cuadrilla}
              </div>

              {(() => {
                const resolved = resolveOrderAssignee(workOrder, orderState);
                if (!onAssignUser || !userProfiles || userProfiles.length === 0) {
                  return (
                    <div>
                      <span className="font-semibold text-slate-900">Responsable OT:</span>{' '}
                      <span className="font-semibold text-sky-800">{resolved.userName}</span>
                    </div>
                  );
                }
                return (
                  <label className="no-print inline-flex items-center gap-1.5">
                    <span className="font-semibold text-slate-900">Usuario Asignado:</span>
                    <select
                      aria-label="Usuario asignado a esta orden de trabajo"
                      value={resolved.userId}
                      onChange={(e) => {
                        const chosen = userProfiles.find((u) => u.id === e.target.value);
                        if (chosen) {
                          onAssignUser(workOrder.otCode, chosen.id, chosen.name);
                        }
                      }}
                      className="rounded border border-slate-300 bg-white px-2 py-0.5 text-xs font-semibold text-sky-800 focus:border-sky-600 focus:outline-none"
                    >
                      {userProfiles.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name}
                        </option>
                      ))}
                    </select>
                  </label>
                );
              })()}
            </div>
            <div className="font-mono text-[11px] text-slate-600 tabular-nums">
              Precedencias EDT: {archetype.predecessors}
            </div>
          </div>

          {/* Control de HH Reales vs. Avance Real Registrado */}
          {(() => {
            const hhDev = evaluateOrderHhDeviation(
              workOrder,
              archetype,
              orderState,
              new Date(),
              isProgramStarted
            );
            const alertBg =
              hhDev.severity === 'critical'
                ? 'bg-rose-50 text-rose-950 border-rose-200'
                : hhDev.severity === 'warning'
                  ? 'bg-amber-50 text-amber-950 border-amber-200'
                  : 'bg-white text-slate-700 border-slate-200';
            return (
              <div
                className={`no-print flex flex-wrap items-center justify-between gap-3 border-b px-5 py-2.5 text-xs ${alertBg}`}
              >
                <div className="flex min-w-0 items-start gap-2">
                  {hhDev.severity !== 'none' && (
                    <AlertTriangle
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        hhDev.severity === 'critical' ? 'text-rose-700' : 'text-amber-700'
                      }`}
                    />
                  )}
                  <div className="min-w-0">
                    <div className="font-semibold">
                      Control HH vs. Avance ({hhDev.actualProgressPct}% avance ·{' '}
                      <span className="font-mono tabular-nums">{hhDev.earnedHh} HH</span> ganadas /{' '}
                      <span className="font-mono tabular-nums">{hhDev.estimatedHh} HH</span> est.)
                    </div>
                    <div className="text-[11px] opacity-90">{hhDev.reasonLabel}</div>
                  </div>
                </div>

                {onUpdateExecutedHh && (
                  <label className="flex shrink-0 items-center gap-2 text-xs font-semibold">
                    <span>HH Reales:</span>
                    <input
                      type="number"
                      min={0}
                      step="0.5"
                      value={
                        typeof orderState.executedHh === 'number' ? orderState.executedHh : ''
                      }
                      placeholder={String(hhDev.scheduledElapsedHh || workOrder.hh)}
                      onChange={(e) => {
                        const raw = e.target.value.trim();
                        if (raw === '') {
                          onUpdateExecutedHh(workOrder.otCode, undefined);
                        } else {
                          const parsed = Number(raw);
                          if (Number.isFinite(parsed) && parsed >= 0) {
                            onUpdateExecutedHh(workOrder.otCode, parsed);
                          }
                        }
                      }}
                      className="w-24 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-right font-mono text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                    />
                  </label>
                )}
              </div>
            );
          })()}

          {/* 3 Clean Underline Sub-Tabs (hidden when Ver Contenido Completo is active) */}
          {!viewAllSections && (
            <div className="no-print flex flex-wrap items-center gap-x-5 gap-y-1 border-b border-slate-200 px-5">
              <button
                type="button"
                onClick={() => setActiveTab('procedimiento')}
                className={`inline-flex items-center gap-1.5 border-b-2 py-3 text-xs font-semibold transition-colors ${
                  activeTab === 'procedimiento'
                    ? 'border-sky-700 text-sky-700'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <CheckSquare className="h-3.5 w-3.5" />
                Procedimiento Niveles I–V ({progress.checked}/{progress.total})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('recursos')}
                className={`inline-flex items-center gap-1.5 border-b-2 py-3 text-xs font-semibold transition-colors ${
                  activeTab === 'recursos'
                    ? 'border-sky-700 text-sky-700'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <Wrench className="h-3.5 w-3.5" />
                Recursos y Seguridad SIAHO
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('liberacion')}
                className={`inline-flex items-center gap-1.5 border-b-2 py-3 text-xs font-semibold transition-colors ${
                  activeTab === 'liberacion'
                    ? 'border-sky-700 text-sky-700'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <ClipboardCheck className="h-3.5 w-3.5" />
                Criterio QA/QC y Liberación ({progress.signatures}/4)
              </button>
            </div>
          )}

          {/* Tab 1: Procedimiento Niveles I-V */}
          <div className={viewAllSections || activeTab === 'procedimiento' ? 'block' : 'hidden print:block'}>
            <div
              className={`${
                viewAllSections ? 'block' : 'hidden print:block'
              } border-b border-slate-300 bg-slate-100 px-5 py-2 text-xs font-bold uppercase tracking-wider text-slate-800`}
            >
              Sección A · Procedimiento Operativo Normativo (Niveles I–V) — {progress.checked}/
              {progress.total} Pasos Verificados
            </div>
            <div>
              <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-5 py-2.5 text-xs">
                <div className="text-slate-700 tabular-nums">
                  Verificación en campo para{' '}
                  <span className="font-mono font-semibold text-slate-900">
                    {workOrder.otCode}
                  </span>
                  : <span className="font-bold text-sky-700">{progress.checked}</span> de{' '}
                  <span className="font-semibold text-slate-900">{progress.total}</span> pasos
                  completados
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onCheckAllSteps(workOrder.otCode, allStepKeys, !allStepsChecked)
                  }
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:border-sky-600 hover:text-sky-700"
                >
                  {allStepsChecked ? 'Desmarcar todos los pasos' : 'Marcar todos los pasos'}
                </button>
              </div>

              <div className="divide-y divide-slate-200">
                {levels.map((lvl, lIdx) => (
                  <div
                    key={lvl.levelNum}
                    className="grid grid-cols-1 gap-4 px-5 py-4 lg:grid-cols-[1fr_290px]"
                  >
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-sky-700">
                        {lvl.levelNum}
                      </div>
                      <h3 className="mt-0.5 text-sm font-bold text-slate-900">
                        {lvl.levelTitle}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-600">{lvl.scopeNote}</p>

                      <div className="mt-3 space-y-2">
                        {lvl.steps.map((stepText, sIdx) => {
                          const key = `${lIdx}-${sIdx}`;
                          const isChecked = Boolean(orderState.checkedSteps[key]);
                          return (
                            <label
                              key={key}
                              className={`flex cursor-pointer items-start gap-2.5 rounded-md px-2.5 py-2 text-xs leading-relaxed transition-colors ${
                                isChecked
                                  ? 'bg-emerald-50/70 text-slate-700'
                                  : 'bg-slate-50 text-slate-800 hover:bg-slate-100'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => onToggleStep(workOrder.otCode, key)}
                                className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-sky-700 focus:ring-sky-600"
                              />
                              <span className={isChecked ? 'line-through decoration-slate-400' : ''}>
                                <span className="mr-1.5 font-mono font-semibold text-slate-500 tabular-nums">
                                  {sIdx + 1}.
                                </span>
                                {stepText}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    <div className="rounded-md bg-slate-50 p-3.5 text-xs">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                        EPP Obligatorio del Nivel
                      </div>
                      <p className="mt-1.5 leading-relaxed text-slate-700">{lvl.epp}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Tab 2: Recursos y Seguridad SIAHO */}
          <div
            className={`${
              viewAllSections
                ? 'block border-t border-slate-300'
                : activeTab === 'recursos'
                  ? 'block'
                  : 'hidden print:block'
            } print:border-t print:border-slate-300`}
          >
            <div
              className={`${
                viewAllSections ? 'block' : 'hidden print:block'
              } border-b border-slate-300 bg-slate-100 px-5 py-2 text-xs font-bold uppercase tracking-wider text-slate-800`}
            >
              Sección B · Recursos Certificados, Límites SIAHO y EPP Especializado
            </div>
            <div className="divide-y divide-slate-200">
              <div className="grid grid-cols-1 divide-y divide-slate-200 md:grid-cols-2 md:divide-x md:divide-y-0">
                <div className="p-5">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Equipos Mayores y Certificados
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-800">
                    {archetype.equipos}
                  </p>
                </div>
                <div className="p-5">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Herramientas Especiales
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-800">
                    {archetype.herramientas}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 divide-y divide-slate-200 md:grid-cols-2 md:divide-x md:divide-y-0">
                <div className="p-5">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Instrumentos de Medición y Control
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-800">
                    {archetype.instrumentos}
                  </p>
                </div>
                <div className="p-5">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Materiales y Consumibles
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-800">
                    {archetype.materiales}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 divide-y divide-slate-200 md:grid-cols-2 md:divide-x md:divide-y-0">
                <div className="bg-amber-50/70 p-5">
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-900">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Límites Atmosféricos y Control SIAHO
                  </div>
                  <p className="mt-2 text-xs font-medium leading-relaxed text-amber-950">
                    {archetype.limitesSiaho}
                  </p>
                  <div className="mt-3 text-[11px] text-amber-900">
                    Permiso asignado:{' '}
                    <span className="font-mono font-bold">{workOrder.permisoSiaho}</span> (
                    {workOrder.permitType})
                  </div>
                  {mmBinding && (
                    <div className="mt-2 border-t border-amber-200 pt-2 text-[11px] text-amber-950">
                      <span className="font-bold">Regla MM-MANT-API-001:</span>{' '}
                      {mmBinding.siahoMmRule}
                    </div>
                  )}
                </div>
                <div className="p-5">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    EPP Especializado Exigido en Frente
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-800">
                    {archetype.eppEspecializado}
                  </p>
                </div>
              </div>

              {linkedGtecChapters.length > 0 && (
                <div className="no-print bg-sky-50/60 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wider text-sky-900">
                        Partidas Contractuales GTEC-IM-ET-2023-009 (Rev. 4) Vinculadas ({linkedGtecChapters.length})
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-600">
                        Genere automáticamente los 10 formatos de campo o el paquete PIE en PDF para estas partidas.
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 space-y-2">
                    {linkedGtecChapters.map(({ chapter, profile }) => {
                      const chItems = livePartidasCatalog.items.filter(
                        (i) => i.capituloCodigo === chapter.codigo
                      );
                      const partCount = chItems.length;
                      const newInChapter = chItems.filter((i) =>
                        livePartidasCatalog.isNewCode(i.codigo)
                      ).length;
                      return (
                        <div
                          key={chapter.codigo}
                          className={`flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs ${
                            newInChapter > 0
                              ? 'border-yellow-400 border-l-4 border-l-yellow-500 bg-yellow-50/90'
                              : 'border-sky-200 bg-white'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5 font-bold text-slate-900">
                              <span className="font-mono text-sky-700">Cap. {chapter.codigo}</span> —{' '}
                              {profile.tituloCorto}{' '}
                              <span className="font-mono text-[11px] font-normal text-slate-500">
                                ({partCount} partidas)
                              </span>
                              {newInChapter > 0 && (
                                <span
                                  className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${NEW_PARTIDA_YELLOW_BADGE}`}
                                >
                                  +{newInChapter} nueva{newInChapter === 1 ? '' : 's'}
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-600">
                              PIE: {profile.criteriosQcPie.join(' · ')}
                            </div>
                          </div>
                          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                            {onLaunchGtecFormats && (
                              <button
                                type="button"
                                onClick={() =>
                                  onLaunchGtecFormats({
                                    tank: workOrder.tank,
                                    chapterCode: chapter.codigo,
                                    otCode: workOrder.otCode,
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded bg-sky-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-sky-800"
                              >
                                <Sparkles className="h-3 w-3" />
                                Auto-generar en 10 Formatos
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                const pkgs = loadOperationalPackages();
                                const pkg =
                                  pkgs.find((p) => p.tank === workOrder.tank) ??
                                  createDefaultPackage(
                                    workOrder.tank,
                                    `PKG-${workOrder.tank.replace('T-', '')}-001`,
                                    workOrder.otCode
                                  );
                                const { blob, fileName } = buildGtecPartidaFormatPacketPdfBlob({
                                  tank: workOrder.tank,
                                  chapterCode: chapter.codigo,
                                  pkg,
                                  workOrder,
                                });
                                const url = URL.createObjectURL(blob);
                                const a = document.createElement('a');
                                a.href = url;
                                a.download = fileName;
                                document.body.appendChild(a);
                                a.click();
                                document.body.removeChild(a);
                                window.setTimeout(() => URL.revokeObjectURL(url), 1800);
                              }}
                              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-800 hover:border-sky-600 hover:text-sky-700"
                            >
                              <Download className="h-3 w-3" />
                              PDF PIE
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Tab 3: Criterio QA/QC y Liberacion */}
          <div
            className={`${
              viewAllSections
                ? 'block border-t border-slate-300'
                : activeTab === 'liberacion'
                  ? 'block'
                  : 'hidden print:block'
            } print:border-t print:border-slate-300`}
          >
            <div
              className={`${
                viewAllSections ? 'block' : 'hidden print:block'
              } border-b border-slate-300 bg-slate-100 px-5 py-2 text-xs font-bold uppercase tracking-wider text-slate-800`}
            >
              Sección C · Criterio QA/QC y Firmas de Liberación ({progress.signatures}/4)
            </div>
            <div className="divide-y divide-slate-200">
              <div className="bg-sky-50/60 p-5">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-900">
                  <ShieldCheck className="h-4 w-4 text-sky-700" />
                  Criterio de Aceptación y Liberación QA/QC ({archetype.norma})
                </div>
                <p className="mt-2 text-sm font-medium leading-relaxed text-slate-900">
                  {archetype.criterioQaQc}
                </p>
              </div>

              <div className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                      Validación Jerárquica y Firmas de Liberación Niveles I–IV ({workOrder.otCode})
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-600">
                      Al completarse las 4 firmas de control (Niveles I–IV), la orden pasa a
                      Completada y genera automáticamente el Reporte QA/QC en PDF.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="no-print inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={autoOpenQaPdfOnComplete}
                        onChange={(e) => setAutoOpenQaPdfOnComplete(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-700"
                      />
                      Auto-abrir PDF QA al firmar 4/4
                    </label>
                    {orderState.signatures.residente && (
                      <div className="rounded-md border border-emerald-600 bg-emerald-50 px-3 py-1.5 font-mono text-[11px] font-bold text-emerald-800">
                        {INSTITUTIONAL_META.selloCodigo} · VALIDADO
                      </div>
                    )}
                  </div>
                </div>

                {status === 'Completada' && (
                  <div className="no-print mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-500 bg-emerald-50 px-4 py-3 text-xs">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 font-bold text-emerald-950">
                        <FileCheck2 className="h-4 w-4 shrink-0 text-emerald-700" />
                        <span>
                          Flujo Automático QA/QC Completado · 4/4 Firmas Niveles I–IV Integradas
                        </span>
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-emerald-800 tabular-nums">
                        {existingQaReport
                          ? `Código: ${existingQaReport.reportCode} · Generado: ${new Date(
                              existingQaReport.generatedAt
                            ).toLocaleString('es-VE')}`
                          : `Reporte estructurado QA/QC listo para ${workOrder.otCode}`}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsQaPrintModalOpen(true)}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-emerald-800"
                    >
                      <FileCheck2 className="h-3.5 w-3.5" />
                      Descargar / Imprimir PDF QA/QC
                    </button>
                  </div>
                )}

                {/* API 653 t_min Blocking Gate / Validation Status Banner */}
                {closureGate?.hasViolations && (
                  <div
                    className={`no-print mt-3 rounded-lg border-2 p-4 text-xs ${
                      closureGate.isBlocked
                        ? 'border-rose-600 bg-rose-50'
                        : 'border-amber-400 bg-amber-50/70'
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
                              ? `Bloqueo Normativo API 653 (t_min): Cierre de ${workOrder.otCode} Restringido`
                              : `Excepción Técnica API 653 Registrada para Cierre de ${workOrder.otCode}`}
                          </div>
                          <p className="mt-0.5 text-[11.5px] text-slate-700">
                            {closureGate.isBlocked
                              ? 'Los valores críticos de espesor evaluados para este tanque están por debajo de los límites normativos (t_min). Para cerrar la OT registre una Justificación Técnica o una Reparación Previa.'
                              : `Validación activa (${
                                  orderState.api653ClosureOverride?.mode === 'reparacion_previa'
                                    ? `Reparación Previa: ${orderState.api653ClosureOverride.repairRefOtOrCert ?? ''}`
                                    : 'Justificación Técnica de Ingeniería'
                                }): ${orderState.api653ClosureOverride?.justification ?? ''}`}
                          </p>
                        </div>
                      </div>
                      {onOpenApi653Calculator && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenApi653Calculator({
                              tankId: workOrder.tank,
                              initialStep: closureGate.primaryStep,
                              otCode: workOrder.otCode,
                              archetypeCode: workOrder.archetypeCode,
                              formatCode: workOrder.formatoNormativo,
                              sourceLabel: `${workOrder.otCode} · Validación t_min`,
                            })
                          }
                          className="shrink-0 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-800 hover:border-sky-600 hover:text-sky-700"
                        >
                          Revisar en Calculadora API 653 →
                        </button>
                      )}
                    </div>

                    <ul className="mt-2.5 space-y-1 rounded border border-rose-200 bg-white p-2.5 font-mono text-[11px] text-rose-900">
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
                                  Reparaciones completadas en {workOrder.tank}:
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
                                    Programar reparación previa en Plan Diario ({workOrder.tank}):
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
                              ? 'Explique la justificación técnica normativa (ej. Evaluación FFS API 579-1 Nivel 2 aprobada, reducción operativa H_max, margen de corrosión)...'
                              : 'Describa la reparación mecánica ejecutada o programada (cambio de lámina, parche a tope, reevaluación UT post-reparación)...'
                          }
                          className="w-full rounded border border-slate-300 p-2 text-xs text-slate-900"
                        />

                        {overrideFormError && (
                          <div className="text-[11px] font-semibold text-rose-700">
                            {overrideFormError}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-end gap-2">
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
                              onSaveApi653ClosureOverride(workOrder.otCode, {
                                mode: overrideMode,
                                justification:
                                  cleanJust ||
                                  `Reparación previa validada: ${cleanRef}`,
                                ...(cleanRef ? { repairRefOtOrCert: cleanRef } : {}),
                                violationSummary: closureGate.violationSummaryText,
                                approvedBy: resolveOrderAssignee(workOrder, orderState).userName,
                                recordedAt: new Date().toISOString(),
                              });
                              setClosureBlockError(null);
                              setOverrideFormError(null);
                              if (pendingFinalSignRole) {
                                const roleToSign = pendingFinalSignRole;
                                setPendingFinalSignRole(null);
                                if (
                                  (roleToSign === 'frente' || progress.signatures === 3) &&
                                  imageWitnessCount === 0
                                ) {
                                  setPhotoClosureError(
                                    `Evidencia fotográfica obligatoria para cierre técnico Nivel IV: capture al menos 1 fotografía con la cámara antes de firmar.`
                                  );
                                  return;
                                }
                                window.setTimeout(() => {
                                  onToggleSignature(workOrder.otCode, roleToSign);
                                  if (autoOpenQaPdfOnComplete) {
                                    window.setTimeout(() => {
                                      setIsQaPrintModalOpen(true);
                                    }, 80);
                                  }
                                }, 30);
                              }
                            }}
                            className="rounded bg-emerald-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-800"
                          >
                            {pendingFinalSignRole
                              ? 'Validar Excepción y Completar Firma 4/4'
                              : 'Registrar Validación y Desbloquear Cierre'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Mandatory Level IV Camera Photo Evidence Gate */}
                <div
                  className={`no-print mt-3 rounded-lg border p-3.5 text-xs ${
                    imageWitnessCount > 0
                      ? 'border-emerald-300 bg-emerald-50/50'
                      : 'border-amber-300 bg-amber-50/60'
                  }`}
                >
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 font-bold text-slate-900">
                        <Camera
                          className={`h-4 w-4 shrink-0 ${
                            imageWitnessCount > 0 ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        />
                        <span>
                          Evidencia Fotográfica Obligatoria · Cierre Técnico Nivel IV (
                          {imageWitnessCount} foto{imageWitnessCount === 1 ? '' : 's'})
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-600">
                        {imageWitnessCount > 0
                          ? `Requisito Nivel IV cumplido (${imageWitnessCount} fotografía(s) lista(s) para vincular al informe PDF QA/QC).`
                          : 'Para firmar el Nivel IV (Supervisor de Frente) y cerrar la OT debe capturar al menos 1 fotografía vía cámara; se adjuntará automáticamente al PDF QA/QC.'}
                      </p>
                    </div>

                    <CameraPhotoCaptureControl
                      otCode={workOrder.otCode}
                      tank={workOrder.tank}
                      modality={workOrder.modality}
                      compact
                      buttonLabel="Capturar Foto Nivel IV"
                      onPhotoSaved={handlePhotoSavedInline}
                    />
                  </div>

                  {photoClosureError && (
                    <div className="mt-2 rounded bg-rose-700 px-3 py-1.5 text-[11px] font-semibold text-white">
                      {photoClosureError}
                    </div>
                  )}
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {SIGNATORY_ROLES.map((sig) => {
                    const signed = orderState.signatures[sig.role];
                    const detail = orderState.signatureDetails?.[sig.role];
                    return (
                      <button
                        key={sig.role}
                        type="button"
                        onClick={() => {
                          const willCompleteAll4 = !signed && progress.signatures === 3;
                          const requiresLevel4Photo =
                            !signed && (sig.role === 'frente' || willCompleteAll4);
                          if (requiresLevel4Photo && imageWitnessCount === 0) {
                            setPhotoClosureError(
                              `Cierre Técnico Nivel IV bloqueado: capture al menos 1 fotografía de campo vía cámara antes de registrar la firma de ${sig.title}.`
                            );
                            return;
                          }
                          if (willCompleteAll4 && closureGate?.isBlocked) {
                            setPendingFinalSignRole(sig.role);
                            setClosureBlockError(
                              `Cierre bloqueado por API 653: existen ${closureGate.violations.length} espesor(es) por debajo de t_min. Complete la Justificación Técnica o Reparación Previa arriba.`
                            );
                            return;
                          }
                          setPhotoClosureError(null);
                          setClosureBlockError(null);
                          onToggleSignature(workOrder.otCode, sig.role);
                          if (willCompleteAll4 && autoOpenQaPdfOnComplete) {
                            window.setTimeout(() => {
                              setIsQaPrintModalOpen(true);
                            }, 80);
                          }
                        }}
                        className={`flex items-start justify-between gap-3 rounded-lg border p-3.5 text-left transition-colors ${
                          signed
                            ? 'border-emerald-500 bg-emerald-50/70'
                            : 'border-slate-200 bg-white hover:border-sky-600'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                            {sig.title}
                          </div>
                          <div className="mt-0.5 text-xs font-bold text-slate-900">
                            {detail?.signerName ?? sig.name}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-600">{sig.subtitle}</div>
                          {signed && detail && (
                            <div className="mt-1.5 font-mono text-[10px] font-semibold text-emerald-800 tabular-nums">
                              {detail.certId} · {detail.verificationCode} ·{' '}
                              {new Date(detail.signedAt).toLocaleString('es-VE', {
                                day: '2-digit',
                                month: '2-digit',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </div>
                          )}
                        </div>
                        <span
                          className={`shrink-0 rounded-md border px-2.5 py-1 text-[11px] font-bold ${
                            signed
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-slate-300 bg-slate-50 text-slate-700'
                          }`}
                        >
                          {signed ? 'Firmado' : 'Firmar'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="p-5">
                <label
                  htmlFor={`notes-${workOrder.otCode}`}
                  className="block text-xs font-bold uppercase tracking-wider text-slate-700"
                >
                  Observaciones de Campo y Bitácora Técnica ({workOrder.otCode})
                </label>
                <textarea
                  id={`notes-${workOrder.otCode}`}
                  rows={3}
                  value={orderState.notes}
                  onChange={(e) => onUpdateNotes(workOrder.otCode, e.target.value)}
                  placeholder="Registre lecturas atmosféricas (LEL/O₂), resultados NDT/DFT, número de certificado o novedades del frente..."
                  className="no-print mt-2 w-full rounded-md border border-slate-300 bg-white p-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
                />
                <div className="print-only mt-2 whitespace-pre-wrap rounded border border-slate-300 bg-slate-50 p-3 text-xs text-slate-800">
                  {orderState.notes.trim() || 'Sin observaciones registradas en bitácora.'}
                </div>

                {onLogConsumable && (
                  <div className="no-print mt-3 rounded-md border border-slate-200 bg-slate-50 p-3">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-1 text-[11px]">
                      <span className="font-bold text-slate-800">
                        Consumo Diario de Consumibles Críticos (Descuenta Stock en Órdenes de Compra)
                      </span>
                      {consumableSavedMsg && (
                        <span className="font-semibold text-emerald-700">{consumableSavedMsg}</span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label="Seleccionar consumible crítico en bitácora"
                        value={consumableId}
                        onChange={(e) => setConsumableId(e.target.value)}
                        className="min-w-[200px] flex-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
                      >
                        {CRITICAL_CONSUMABLES.map((c) => (
                          <option key={c.id} value={c.id}>
                            [{c.category}] {c.name} ({c.unit})
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={0.5}
                        step="0.5"
                        value={consumableQty}
                        onChange={(e) => setConsumableQty(e.target.value)}
                        aria-label="Cantidad consumida"
                        className="w-24 rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-slate-900 tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const qty = Number(consumableQty);
                          if (!Number.isFinite(qty) || qty <= 0) return;
                          const def = CRITICAL_CONSUMABLES.find((c) => c.id === consumableId);
                          const now = new Date();
                          const todayStr = `${now.getFullYear()}-${String(
                            now.getMonth() + 1
                          ).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
                          onLogConsumable({
                            dateYmd: todayStr,
                            tank: workOrder.tank,
                            otCode: workOrder.otCode,
                            consumableId,
                            quantity: qty,
                            operator: resolveOrderAssignee(workOrder, orderState).userName,
                            note: `Consumo en bitácora ${workOrder.otCode}: ${qty} ${def?.unit ?? 'u'} de ${def?.name ?? consumableId}`,
                          });
                          const line = `[${todayStr}] Consumo registrado: ${qty} ${def?.unit ?? 'u'} de ${def?.name ?? consumableId}`;
                          const prevNotes = orderState.notes.trim();
                          onUpdateNotes(
                            workOrder.otCode,
                            prevNotes ? `${prevNotes}\n${line}` : line
                          );
                          setConsumableSavedMsg(`Descontado: ${qty} ${def?.unit ?? 'u'}`);
                          window.setTimeout(() => setConsumableSavedMsg(''), 3000);
                        }}
                        className="rounded bg-sky-700 px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-sky-800"
                      >
                        Registrar en Bitácora
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* OT Witness Camera Capture & Stored Evidence */}
              <div className="no-print p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-700">
                      Testigos Fotográficos y Vídeos ({otWitnesses.length})
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-600">
                      Tome fotos o grabe vídeos con el móvil para anexarlos y guardarlos en esta OT.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={photoCaptureRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handleCaptureWitnessForOt}
                      className="hidden"
                    />
                    <input
                      ref={videoCaptureRef}
                      type="file"
                      accept="video/*"
                      capture="environment"
                      onChange={handleCaptureWitnessForOt}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={savingWitness}
                      onClick={() => photoCaptureRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-md bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-800 disabled:opacity-60"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      Foto (Cámara)
                    </button>
                    <button
                      type="button"
                      disabled={savingWitness}
                      onClick={() => videoCaptureRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-sky-600 hover:text-sky-700 disabled:opacity-60"
                    >
                      <Video className="h-3.5 w-3.5" />
                      Vídeo (Cámara)
                    </button>
                  </div>
                </div>

                {otWitnesses.length > 0 && (
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {otWitnesses.map((w) => {
                      const u = otWitnessUrls[w.id];
                      return (
                        <div
                          key={w.id}
                          className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50"
                        >
                          <div className="aspect-video w-full bg-slate-950">
                            {u && w.kind === 'image' && (
                              <img src={u} alt={w.title} className="h-full w-full object-cover" />
                            )}
                            {u && w.kind === 'video' && (
                              <video
                                src={u}
                                controls
                                playsInline
                                preload="metadata"
                                className="h-full w-full object-contain"
                              />
                            )}
                          </div>
                          <div className="flex items-center justify-between gap-2 px-2.5 py-2 text-[11px] text-slate-600">
                            <span className="truncate font-semibold text-slate-800">
                              {w.title} · {formatBytes(w.sizeBytes)}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleDeleteOtWitness(w.id)}
                              aria-label={`Eliminar ${w.title}`}
                              className="shrink-0 text-red-700 hover:text-red-900"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
        <DesignerCredit />
      </div>

      <DevicePrintModal
        isOpen={isPrintModalOpen}
        title={`${workOrder.otCode} — ${archetype.edt} · ${archetype.shortName}`}
        subtitle={`Ficha Técnica ${workOrder.otCode} (${workOrder.tank})`}
        documentName={`Ficha_${workOrder.otCode}_${workOrder.tank}`}
        buildPdfBlob={() =>
          generateWorkOrderPdfBlob({
            archetype,
            workOrder,
            orderState,
            tankApi653Record: activeTankApi653Record,
          })
        }
        buildPrintHtml={() =>
          generateWorkOrderPrintHtml({
            archetype,
            workOrder,
            orderState,
            tankApi653Record: activeTankApi653Record,
          })
        }
        onClose={() => setIsPrintModalOpen(false)}
      />

      <DevicePrintModal
        isOpen={isQaPrintModalOpen}
        title={`Reporte QA/QC Niveles I–IV — ${workOrder.otCode}`}
        subtitle={`Control de Calidad ${workOrder.otCode} (${workOrder.tank}) · ${progress.signatures}/4 Firmas`}
        documentName={`Reporte_QA_${workOrder.otCode}_${workOrder.tank}`}
        buildPdfBlob={async () => {
          const photoEvidences = await loadOtPhotoEvidencesForPdf(workOrder.otCode);
          return generateQaQualityReportPdfBlob({
            workOrder,
            archetype,
            orderState,
            reportRecord: existingQaReport,
            witnessCount: Math.max(imageWitnessCount, photoEvidences.length),
            photoEvidences,
            tankApi653Record: activeTankApi653Record,
          });
        }}
        buildPrintHtml={async () => {
          const photoEvidences = await loadOtPhotoEvidencesForPdf(workOrder.otCode);
          return generateQaQualityReportPrintHtml({
            workOrder,
            archetype,
            orderState,
            reportRecord: existingQaReport,
            witnessCount: Math.max(imageWitnessCount, photoEvidences.length),
            photoEvidences,
            tankApi653Record: activeTankApi653Record,
          });
        }}
        onClose={() => setIsQaPrintModalOpen(false)}
      />
    </div>
  );
}
