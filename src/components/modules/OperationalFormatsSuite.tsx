import { ChangeEvent, ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  FileText,
  FolderKanban,
  MessageCircle,
  Plus,
  Save,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { INSTITUTIONAL_META, TankId, WorkOrder } from '../../data/activitiesData';
import {
  ALL_COMPUTOS_METRICOS_ITEMS,
  COMPUTOS_METRICOS_CHAPTERS,
} from '../../data/computosMetricosData';
import {
  NEW_PARTIDA_YELLOW_BADGE,
  useLivePartidasCatalog,
} from '../../utils/livePartidasCatalog';
import {
  GtecChapterProfile,
  buildAutoPopulatedPackageForGtec,
  buildGtecPartidaFormatPacketPdfBlob,
  getGtecProfileForChapter,
  getGtecProfileForPartida,
} from '../../data/gtecCorrectiveIntegration';
import type { GtecFormatLaunchTarget } from '../../context/SgmWorkspaceContext';
import { FieldStateMap, getOrderStatus } from '../../types/fieldState';
import {
  TankApi653EvaluationsMap,
  summarizeTankApi653Status,
} from '../../utils/api653SystemIntegration';
import {
  EvidenceRecord,
  deleteEvidence,
  listAllEvidences,
  optimizeCapturedImage,
  saveEvidence,
} from '../../utils/evidenceStorage';
import {
  ART_PREDEFINED_TEMPLATES,
  FORMAT_CATEGORIES,
  FormatCategoryId,
  OPERATIONAL_FORMATS_META,
  OperationalFormatId,
  OperationalFormatPackage,
  SectionIndicatorState,
  buildFormatWhatsAppUrl,
  buildOperationalFormatDocxBlob,
  buildOperationalFormatPdfBlob,
  computeAsentamientoCalculations,
  computeCoatingCalculations,
  computePackageStatus,
  computeUtCalculations,
  createDefaultPackage,
  evaluateFormatSections,
  getFormatOverallState,
  loadOperationalPackages,
  saveOperationalPackages,
} from '../../utils/operationalFormatsData';
import { formatControlledDateSlash } from '../../utils/controlledDocPdfHeader';
import { subscribeCloudStoreUpdated } from '../../utils/cloudSyncBus';
import { ControlledDocHeader, ControlledSignatureStrip } from '../ControlledDocHeader';
import { DesignerCredit } from '../DesignerCredit';

interface OperationalFormatsSuiteProps {
  workOrders?: WorkOrder[];
  fieldStateMap?: FieldStateMap;
  tankApi653Evaluations?: TankApi653EvaluationsMap;
  activeUserName?: string;
  onPhotoWitnessChanged?: (otCode: string, photoCount: number) => void;
  initialGtecTarget?: GtecFormatLaunchTarget | null;
  onConsumeGtecTarget?: () => void;
}

function StateIndicator({ state }: { state: SectionIndicatorState }) {
  if (state === 'completado') {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-bold text-emerald-700">
        <CheckCircle2 className="h-3.5 w-3.5" />
        Completado
      </span>
    );
  }
  if (state === 'alerta') {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-bold text-rose-700">
        <AlertTriangle className="h-3.5 w-3.5" />
        Alerta
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-amber-700">
      <Clock className="h-3.5 w-3.5" />
      Pendiente
    </span>
  );
}

interface AccordionSectionProps {
  title: string;
  summary: string;
  state: SectionIndicatorState;
  isOpen: boolean;
  onToggle: () => void;
  children: ReactNode;
}

function AccordionSection({
  title,
  summary,
  state,
  isOpen,
  onToggle,
  children,
}: AccordionSectionProps) {
  return (
    <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
      <button
        type="button"
        onClick={onToggle}
        className="flex min-h-[48px] w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left transition-colors hover:bg-slate-50"
      >
        <div className="flex min-w-0 items-center gap-2">
          {isOpen ? (
            <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
          ) : (
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
          )}
          <div className="min-w-0">
            <div className="truncate text-xs font-bold text-slate-900 sm:text-sm">{title}</div>
            <div className="truncate text-[11px] text-slate-500">{summary}</div>
          </div>
        </div>
        <StateIndicator state={state} />
      </button>

      {isOpen && <div className="border-t border-slate-200 bg-slate-50/40 p-3.5">{children}</div>}
    </section>
  );
}

function FieldInput({
  label,
  value,
  onChange,
  type = 'text',
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  type?: 'text' | 'number' | 'date' | 'time';
  placeholder?: string;
}) {
  return (
    <div>
      <label className="block text-[11px] font-semibold text-slate-700">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="mt-1 min-h-[38px] w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
      />
    </div>
  );
}

function FieldTextarea({
  label,
  value,
  onChange,
  rows = 2,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  rows?: number;
}) {
  return (
    <div className="sm:col-span-2">
      <label className="block text-[11px] font-semibold text-slate-700">{label}</label>
      <textarea
        rows={rows}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
      />
    </div>
  );
}

function FieldCheckbox({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}) {
  return (
    <label className="flex min-h-[38px] cursor-pointer items-center gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:border-sky-400">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 rounded border-slate-300 text-sky-700 focus:ring-sky-600"
      />
      <span>{label}</span>
    </label>
  );
}

export function OperationalFormatsSuite({
  workOrders = [],
  fieldStateMap,
  tankApi653Evaluations,
  activeUserName,
  onPhotoWitnessChanged,
  initialGtecTarget,
  onConsumeGtecTarget,
}: OperationalFormatsSuiteProps) {
  const [packages, setPackages] = useState<OperationalFormatPackage[]>(() =>
    loadOperationalPackages()
  );
  const [activeTank, setActiveTank] = useState<TankId>(
    initialGtecTarget?.tank || INSTITUTIONAL_META.tanques[0]
  );
  const [activePackageId, setActivePackageId] = useState<string>(() => {
    const initial = loadOperationalPackages();
    const targetTank = initialGtecTarget?.tank || INSTITUTIONAL_META.tanques[0];
    return initial.find((p) => p.tank === targetTank)?.id || initial[0]?.id || '';
  });
  const [activeCategory, setActiveCategory] = useState<FormatCategoryId>('seguridad');
  const [activeFormatId, setActiveFormatId] = useState<OperationalFormatId>('IR-S-04');
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({});
  const [showLinkedDocsDrawer, setShowLinkedDocsDrawer] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [pdfDownload, setPdfDownload] = useState<{ url: string; fileName: string } | null>(null);
  const [isBuildingPdf, setIsBuildingPdf] = useState(false);
  const [isBuildingDocx, setIsBuildingDocx] = useState(false);
  const [isBuildingPacketPdf, setIsBuildingPacketPdf] = useState(false);
  const [allEvidences, setAllEvidences] = useState<EvidenceRecord[]>([]);
  const [selectedGtecChapter, setSelectedGtecChapter] = useState<string>(
    () => initialGtecTarget?.chapterCode || '6.1'
  );
  const [selectedGtecPartida, setSelectedGtecPartida] = useState<string>(
    () => initialGtecTarget?.partidaCode || ''
  );
  const [lastAppliedGtecBanner, setLastAppliedGtecBanner] = useState<string | null>(null);
  const lastConsumedLaunchKeyRef = useRef<number>(0);

  const photoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    void listAllEvidences().then(setAllEvidences);
  }, []);

  useEffect(() => {
    return subscribeCloudStoreUpdated((keys) => {
      if (keys.includes('operational_formats')) {
        setPackages(loadOperationalPackages());
      }
      if (keys.includes('ot_evidences')) {
        void listAllEvidences().then(setAllEvidences);
      }
    });
  }, []);

  useEffect(() => {
    return () => {
      if (pdfDownload?.url) URL.revokeObjectURL(pdfDownload.url);
    };
  }, [pdfDownload]);

  const tankPackages = useMemo(
    () => packages.filter((p) => p.tank === activeTank),
    [packages, activeTank]
  );

  const activePackage = useMemo(
    () =>
      packages.find((p) => p.id === activePackageId && p.tank === activeTank) ||
      tankPackages[0] ||
      packages[0],
    [packages, activePackageId, activeTank, tankPackages]
  );

  const tankOrders = useMemo(
    () => workOrders.filter((wo) => wo.tank === activeTank),
    [workOrders, activeTank]
  );

  const currentCategory = useMemo(
    () => FORMAT_CATEGORIES.find((c) => c.id === activeCategory) || FORMAT_CATEGORIES[0],
    [activeCategory]
  );

  const sections = useMemo(
    () => (activePackage ? evaluateFormatSections(activePackage, activeFormatId) : []),
    [activePackage, activeFormatId]
  );

  useEffect(() => {
    if (sections.length === 0) return;
    setOpenSections((prev) => {
      const next: Record<string, boolean> = {};
      sections.forEach((sec, idx) => {
        const key = `${activeFormatId}_${sec.id}`;
        next[key] = prev[key] ?? idx === 0;
      });
      return { ...prev, ...next };
    });
  }, [activeFormatId, sections]);

  const formatEvidenceKey = activePackage
    ? `FMT-${activePackage.correlative}-${activeFormatId}`
    : '';

  const activeFormatPhotos = useMemo(() => {
    return allEvidences
      .filter((rec) => rec.otCode === formatEvidenceKey && rec.kind === 'image')
      .slice(0, 6);
  }, [allEvidences, formatEvidenceKey]);

  const showToast = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => {
      setFeedback((cur) => (cur === msg ? null : cur));
    }, 3400);
  };

  const handleSelectTank = (tank: TankId) => {
    setActiveTank(tank);
    const match = packages.find((p) => p.tank === tank);
    if (match) setActivePackageId(match.id);
  };

  const handleCreateNewPackage = () => {
    const nextNum = String(tankPackages.length + 1).padStart(3, '0');
    const corr = `PKG-${activeTank.replace('T-', '')}-${nextNum}`;
    const defaultOt = tankOrders[0]?.otCode;
    const created = createDefaultPackage(activeTank, corr, defaultOt);
    const updated = [created, ...packages];
    setPackages(updated);
    saveOperationalPackages(updated);
    setActivePackageId(created.id);
    showToast(`Nuevo paquete creado: ${corr}`);
  };

  const updateActivePackage = (
    updater: (prev: OperationalFormatPackage) => OperationalFormatPackage
  ) => {
    if (!activePackage) return;
    const updatedList = packages.map((p) => {
      if (p.id !== activePackage.id) return p;
      const nextPkg = updater(p);
      return { ...nextPkg, updatedAt: new Date().toISOString() };
    });
    setPackages(updatedList);
    saveOperationalPackages(updatedList);
  };

  const handleSaveLocal = () => {
    saveOperationalPackages(packages);
    showToast(
      `Guardado local confirmado (${activePackage?.tank} · ${activePackage?.correlative} · ${OPERATIONAL_FORMATS_META[activeFormatId].code})`
    );
  };

  const handleCapturePhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activePackage) return;
    try {
      const { blob, mimeType } = await optimizeCapturedImage(file);
      const record: EvidenceRecord = {
        id: `EV_FMT_${Date.now()}`,
        otCode: formatEvidenceKey,
        tank: activePackage.tank,
        modality: 'Preventivo',
        kind: 'image',
        title: `${OPERATIONAL_FORMATS_META[activeFormatId].code} · ${activePackage.tank}`,
        notes: `Capturado por ${activeUserName || 'Inspector de Campo'} en paquete ${activePackage.correlative}`,
        mimeType,
        sizeBytes: blob.size,
        createdAt: new Date().toISOString(),
        blob,
      };
      await saveEvidence(record);
      const refreshed = await listAllEvidences();
      setAllEvidences(refreshed);
      const fmtCount = refreshed.filter(
        (rec) => rec.otCode === formatEvidenceKey && rec.kind === 'image'
      ).length;
      onPhotoWitnessChanged?.(formatEvidenceKey, fmtCount);
      showToast(`Foto guardada en ${OPERATIONAL_FORMATS_META[activeFormatId].code}`);
    } catch {
      showToast('No se pudo almacenar la fotografía en este navegador.');
    }
  };

  const handleDeletePhoto = async (id: string) => {
    await deleteEvidence(id);
    const refreshed = await listAllEvidences();
    setAllEvidences(refreshed);
    const fmtCount = refreshed.filter(
      (rec) => rec.otCode === formatEvidenceKey && rec.kind === 'image'
    ).length;
    onPhotoWitnessChanged?.(formatEvidenceKey, fmtCount);
    showToast('Evidencia fotográfica eliminada.');
  };

  const handleGeneratePdvsaPdf = async () => {
    if (!activePackage || isBuildingPdf) return;
    setIsBuildingPdf(true);
    try {
      const { blob, fileName } = await buildOperationalFormatPdfBlob(activePackage, activeFormatId);
      const url = URL.createObjectURL(blob);
      setPdfDownload((prev) => {
        if (prev?.url) URL.revokeObjectURL(prev.url);
        return { url, fileName };
      });
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      showToast(`PDF PDVSA generado: ${fileName}`);
    } catch {
      showToast('Error al generar el PDF institucional.');
    } finally {
      setIsBuildingPdf(false);
    }
  };

  const handleGenerateWordDocx = async () => {
    if (!activePackage || isBuildingDocx) return;
    setIsBuildingDocx(true);
    try {
      const { blob, fileName } = await buildOperationalFormatDocxBlob(activePackage, activeFormatId);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      showToast(`Word (.docx) generado: ${fileName}`);
    } catch {
      showToast('Error al generar el documento Word (.docx).');
    } finally {
      setIsBuildingDocx(false);
    }
  };

  const livePartidasCatalog = useLivePartidasCatalog();

  const chapterItems = useMemo(
    () => livePartidasCatalog.items.filter((it) => it.capituloCodigo === selectedGtecChapter),
    [selectedGtecChapter, livePartidasCatalog.items]
  );

  const activeGtecProfile = useMemo<GtecChapterProfile>(
    () =>
      selectedGtecPartida
        ? getGtecProfileForPartida(selectedGtecPartida).profile
        : getGtecProfileForChapter(selectedGtecChapter),
    [selectedGtecChapter, selectedGtecPartida]
  );

  const jumpToFormatId = (fmtId: OperationalFormatId) => {
    const cat = FORMAT_CATEGORIES.find((c) => c.formatIds.includes(fmtId));
    if (cat) setActiveCategory(cat.id);
    setActiveFormatId(fmtId);
  };

  const applyGtecToPackage = (options: {
    chapterCode: string;
    partidaCode?: string;
    targetTank?: TankId;
    targetOtCode?: string;
  }) => {
    const tank = options.targetTank ?? activeTank;
    const prof = options.partidaCode
      ? getGtecProfileForPartida(options.partidaCode).profile
      : getGtecProfileForChapter(options.chapterCode);
    const resolvedChapter = prof?.capituloCodigo ?? options.chapterCode;
    const tankPkgs = packages.filter((p) => p.tank === tank);
    const currentPkg =
      (tank === activeTank ? activePackage : undefined) ||
      tankPkgs[0] ||
      createDefaultPackage(tank, `PKG-${tank.replace('T-', '')}-001`);
    const tankWos = workOrders.filter((wo) => wo.tank === tank);
    const preferredArchetype = prof?.linkedArchetypeCodes[0];
    const matchedWo =
      (options.targetOtCode
        ? tankWos.find((wo) => wo.otCode === options.targetOtCode)
        : undefined) ||
      (preferredArchetype
        ? tankWos.find((wo) => wo.archetypeCode === preferredArchetype)
        : undefined) ||
      tankWos.find((wo) => wo.otCode === currentPkg.linkedOtCode) ||
      tankWos[0];

    const populated = buildAutoPopulatedPackageForGtec({
      tank,
      correlative: currentPkg.correlative,
      chapterCode: resolvedChapter,
      partidaCode: options.partidaCode || undefined,
      workOrder: matchedWo,
      existingPackage: currentPkg,
      activeUserName,
    });

    const existsInList = packages.some((p) => p.id === populated.id);
    const updatedList = existsInList
      ? packages.map((p) => (p.id === populated.id ? populated : p))
      : [populated, ...packages];

    setPackages(updatedList);
    saveOperationalPackages(updatedList);
    setActiveTank(tank);
    setActivePackageId(populated.id);
    setSelectedGtecChapter(resolvedChapter);
    setSelectedGtecPartida(options.partidaCode || '');
    if (prof && prof.linkedFormatIds.length > 0) {
      jumpToFormatId(prof.linkedFormatIds[0]);
    }
    const label = options.partidaCode
      ? `Partida ${options.partidaCode} (Cap. ${resolvedChapter})`
      : `Capítulo ${resolvedChapter} · ${prof?.tituloCorto || ''}`;
    setLastAppliedGtecBanner(`${label} cargada automáticamente en los 10 formatos para ${tank}.`);
    showToast(`10 Formatos auto-llenados desde ${label} (${tank}).`);
  };

  useEffect(() => {
    if (!initialGtecTarget) return;
    if (lastConsumedLaunchKeyRef.current === initialGtecTarget.autoApplyKey) return;
    lastConsumedLaunchKeyRef.current = initialGtecTarget.autoApplyKey;
    const derivedChapter =
      initialGtecTarget.chapterCode ||
      (initialGtecTarget.partidaCode
        ? getGtecProfileForPartida(initialGtecTarget.partidaCode).profile.capituloCodigo
        : '6.1');
    applyGtecToPackage({
      chapterCode: derivedChapter,
      partidaCode: initialGtecTarget.partidaCode,
      targetTank: initialGtecTarget.tank,
      targetOtCode: initialGtecTarget.otCode,
    });
    onConsumeGtecTarget?.();
  }, [initialGtecTarget]);

  const handleDownloadGtecPacketPdf = async () => {
    if (!activePackage || isBuildingPacketPdf) return;
    setIsBuildingPacketPdf(true);
    try {
      const linkedWo = workOrders.find(
        (wo) => wo.tank === activeTank && wo.otCode === activePackage.linkedOtCode
      );
      const { blob, fileName } = await buildGtecPartidaFormatPacketPdfBlob({
        tank: activeTank,
        chapterCode: selectedGtecChapter,
        partidaCode: selectedGtecPartida || undefined,
        pkg: activePackage,
        workOrder: linkedWo,
      });
      const url = URL.createObjectURL(blob);
      setPdfDownload((prev) => {
        if (prev?.url) URL.revokeObjectURL(prev.url);
        return { url, fileName };
      });
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      showToast(`Paquete PDF GTEC + PIE + Formatos generado: ${fileName}`);
    } catch {
      showToast('Error al generar el paquete PDF GTEC + PIE.');
    } finally {
      setIsBuildingPacketPdf(false);
    }
  };

  const handleSelectCategory = (catId: FormatCategoryId) => {
    setActiveCategory(catId);
    const cat = FORMAT_CATEGORIES.find((c) => c.id === catId);
    if (cat && !cat.formatIds.includes(activeFormatId)) {
      setActiveFormatId(cat.formatIds[0]);
    }
  };

  const toggleAllSections = (expand: boolean) => {
    const next: Record<string, boolean> = { ...openSections };
    sections.forEach((sec) => {
      next[`${activeFormatId}_${sec.id}`] = expand;
    });
    setOpenSections(next);
  };

  if (!activePackage) return null;

  const packageStatus = computePackageStatus(activePackage);
  const formatState = getFormatOverallState(activePackage, activeFormatId);
  const whatsAppUrl = buildFormatWhatsAppUrl(activePackage, activeFormatId);
  const utCalc = computeUtCalculations(activePackage.pi020301);
  const asentCalc = computeAsentamientoCalculations(activePackage.api653Asent);
  const coatCalc = computeCoatingCalculations(activePackage.pdvsaO201);
  const tankApiSummary = tankApi653Evaluations
    ? summarizeTankApi653Status(tankApi653Evaluations[activeTank])
    : null;

  return (
    <div className="relative min-w-0 space-y-3 pb-20">
      {/* 1. COMPACT TOP CONTEXT BAR (Equipment Tag + Correlative + Status + Linked Docs) */}
      <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Equipo Activo
              </label>
              <select
                value={activeTank}
                onChange={(e) => handleSelectTank(e.target.value as TankId)}
                className="mt-0.5 rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1 font-mono text-xs font-bold text-slate-900 focus:border-sky-600 focus:outline-none"
              >
                {INSTITUTIONAL_META.tanques.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Correlativo Paquete
              </label>
              <div className="mt-0.5 flex items-center gap-1">
                <select
                  value={activePackage.id}
                  onChange={(e) => setActivePackageId(e.target.value)}
                  className="rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1 font-mono text-xs font-semibold text-slate-900 focus:border-sky-600 focus:outline-none"
                >
                  {tankPackages.map((pkg) => (
                    <option key={pkg.id} value={pkg.id}>
                      {pkg.correlative} ({computePackageStatus(pkg)})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleCreateNewPackage}
                  title="Crear nuevo paquete correlativo"
                  className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-sky-600 hover:text-sky-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Nuevo</span>
                </button>
              </div>
            </div>

            {tankOrders.length > 0 && (
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  OT Vinculada
                </label>
                <select
                  value={activePackage.linkedOtCode}
                  onChange={(e) =>
                    updateActivePackage((prev) => ({ ...prev, linkedOtCode: e.target.value }))
                  }
                  className="mt-0.5 max-w-[170px] rounded-md border border-slate-300 bg-slate-50 px-2 py-1 font-mono text-xs text-slate-800 focus:border-sky-600 focus:outline-none"
                >
                  {tankOrders.map((wo) => (
                    <option key={wo.otCode} value={wo.otCode}>
                      {wo.otCode} ({wo.edt})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <div className="text-right">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Estado Paquete
              </div>
              <div
                className={`text-xs font-bold ${
                  packageStatus === 'Con Alerta'
                    ? 'text-rose-700'
                    : packageStatus === 'Completado'
                    ? 'text-emerald-700'
                    : 'text-sky-700'
                }`}
              >
                {packageStatus}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowLinkedDocsDrawer(true)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-slate-300 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
            >
              <FolderKanban className="h-3.5 w-3.5 text-sky-300" />
              <span>Docs {activeTank}</span>
            </button>
          </div>
        </div>
      </div>

      {/* 1B. GTEC-IM-ET-2023-009 AUTO-GENERATOR BAR (20 CHAPTERS · 109 PARTIDAS) */}
      <div className="rounded-lg border border-sky-200 bg-sky-50/70 px-3.5 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 shrink-0 text-sky-700" />
            <div>
              <div className="text-xs font-bold text-slate-900">
                Generador Automático GTEC-IM-ET-2023-009 Rev. 4 (Cap. 6.1–6.20 · 109 Partidas)
              </div>
              <div className="text-[11px] text-slate-600">
                Seleccione un capítulo o partida para pre-llenar los 10 formatos de campo y generar su paquete PIE en PDF.
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                applyGtecToPackage({
                  chapterCode: selectedGtecChapter,
                  partidaCode: selectedGtecPartida || undefined,
                })
              }
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md bg-sky-700 px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-sky-800"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Auto-llenar 10 Formatos
            </button>
            <button
              type="button"
              disabled={isBuildingPacketPdf}
              onClick={() => void handleDownloadGtecPacketPdf()}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 transition-colors hover:border-sky-600 hover:text-sky-700 disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5 text-sky-700" />
              {isBuildingPacketPdf ? 'Generando...' : 'PDF PIE + Formatos'}
            </button>
          </div>
        </div>

        <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600">
              Capítulo GTEC (20 Capítulos)
            </label>
            <select
              value={selectedGtecChapter}
              onChange={(e) => {
                setSelectedGtecChapter(e.target.value);
                setSelectedGtecPartida('');
              }}
              className="mt-0.5 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-sky-600 focus:outline-none"
            >
              {livePartidasCatalog.chapters.map((ch) => (
                <option key={ch.codigo} value={ch.codigo}>
                  {ch.codigo} — {ch.titulo} ({ch.items.length} part.)
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600">
                Partida Específica ({chapterItems.length} en Cap. {selectedGtecChapter})
              </label>
              {selectedGtecPartida && livePartidasCatalog.isNewCode(selectedGtecPartida) && (
                <span className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${NEW_PARTIDA_YELLOW_BADGE}`}>
                  NUEVA EETT
                </span>
              )}
            </div>
            <select
              value={selectedGtecPartida}
              onChange={(e) => setSelectedGtecPartida(e.target.value)}
              className={`mt-0.5 w-full rounded-md border px-2.5 py-1.5 text-xs focus:outline-none ${
                selectedGtecPartida && livePartidasCatalog.isNewCode(selectedGtecPartida)
                  ? 'border-yellow-500 bg-yellow-100 font-semibold text-yellow-950 focus:border-yellow-600'
                  : 'border-slate-300 bg-white text-slate-900 focus:border-sky-600'
              }`}
            >
              <option value="">
                Todo el Capítulo {selectedGtecChapter} (Alcance integral)
              </option>
              {chapterItems.map((it) => (
                <option key={it.codigo} value={it.codigo}>
                  {it.codigo}
                  {livePartidasCatalog.isNewCode(it.codigo) ? ' [NUEVA]' : ''} —{' '}
                  {it.descripcion.slice(0, 88)} ({it.unidad})
                </option>
              ))}
            </select>
          </div>
        </div>

        {activeGtecProfile && (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-sky-200/80 pt-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-bold text-slate-700">Formatos prioritarios:</span>
              {activeGtecProfile.linkedFormatIds.map((fId) => (
                <button
                  key={fId}
                  type="button"
                  onClick={() => jumpToFormatId(fId)}
                  className={`rounded border px-2 py-0.5 font-mono text-[10px] font-bold transition-colors ${
                    activeFormatId === fId
                      ? 'border-sky-700 bg-sky-700 text-white'
                      : 'border-sky-300 bg-white text-sky-900 hover:bg-sky-100'
                  }`}
                >
                  {OPERATIONAL_FORMATS_META[fId].code}
                </button>
              ))}
              {activeGtecProfile.coatingSystem !== 'N/A' && (
                <span className="rounded border border-indigo-200 bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-800">
                  {activeGtecProfile.coatingSystem}
                </span>
              )}
              {activeGtecProfile.ndtMetodo && (
                <span className="rounded border border-amber-200 bg-amber-50 px-2 py-0.5 font-semibold text-amber-900">
                  NDT: {activeGtecProfile.ndtMetodo}
                </span>
              )}
            </div>
            <div className="font-mono text-[10px] font-semibold text-slate-600">
              {activeGtecProfile.linkedFmtSgmCodes.join(' · ')}
            </div>
          </div>
        )}

        {lastAppliedGtecBanner && (
          <div className="mt-2 rounded border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-900">
            {lastAppliedGtecBanner}
          </div>
        )}
      </div>

      {/* 2. FOUR MAIN CATEGORY TABS */}
      <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-slate-200 bg-slate-100 p-1 sm:grid-cols-4">
        {FORMAT_CATEGORIES.map((cat) => {
          const isActive = cat.id === activeCategory;
          const catAlerts = cat.formatIds.filter(
            (fId) => getFormatOverallState(activePackage, fId) === 'alerta'
          ).length;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => handleSelectCategory(cat.id)}
              className={`flex min-h-[42px] items-center justify-between gap-1.5 rounded-md px-3 py-2 text-left text-xs font-bold transition-colors ${
                isActive
                  ? 'bg-sky-700 text-white shadow-sm'
                  : 'bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span className="truncate">{cat.label}</span>
              <span
                className={`font-mono text-[10px] ${
                  catAlerts > 0
                    ? isActive
                      ? 'text-rose-200'
                      : 'text-rose-600'
                    : isActive
                    ? 'text-sky-100'
                    : 'text-slate-400'
                }`}
              >
                {cat.formatIds.length} fmt{catAlerts > 0 ? ` · ${catAlerts}!` : ''}
              </span>
            </button>
          );
        })}
      </div>

      {/* Format Tabs inside active category */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {currentCategory.formatIds.map((fId) => {
            const meta = OPERATIONAL_FORMATS_META[fId];
            const st = getFormatOverallState(activePackage, fId);
            const isActive = fId === activeFormatId;
            return (
              <button
                key={fId}
                type="button"
                onClick={() => setActiveFormatId(fId)}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors ${
                  isActive
                    ? 'border-sky-700 bg-sky-50 text-sky-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    st === 'completado'
                      ? 'bg-emerald-600'
                      : st === 'alerta'
                      ? 'bg-rose-600'
                      : 'bg-amber-500'
                  }`}
                />
                <span>{meta.shortTitle}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 text-[11px]">
          <button
            type="button"
            onClick={() => toggleAllSections(true)}
            className="font-semibold text-sky-700 hover:underline"
          >
            Expandir
          </button>
          <span className="text-slate-300">|</span>
          <button
            type="button"
            onClick={() => toggleAllSections(false)}
            className="font-semibold text-slate-600 hover:underline"
          >
            Contraer
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900">
          {feedback}
        </div>
      )}

      {/* Active Format Official Controlled Header (Matches Reports & Minutes) */}
      <div className="space-y-2">
        <ControlledDocHeader
          title={OPERATIONAL_FORMATS_META[activeFormatId].title}
          subtitle={
            <>
              Activo: <strong className="font-semibold text-slate-800">{activeTank}</strong> · OT:{' '}
              <strong className="font-mono font-semibold text-slate-800">
                {activePackage.linkedOtCode}
              </strong>{' '}
              · Norma: {OPERATIONAL_FORMATS_META[activeFormatId].norma} · Correlativo:{' '}
              <span className="font-mono font-semibold text-slate-800">
                {activePackage.correlative}
              </span>
            </>
          }
          documentCode={OPERATIONAL_FORMATS_META[activeFormatId].code}
          revision="04"
          issueDateLabel={formatControlledDateSlash(
            (activePackage.updatedAt || new Date().toISOString()).slice(0, 10)
          )}
        />
        <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px]">
          <span className="font-bold uppercase tracking-wider text-slate-700">
            1. DATOS GENERALES Y SECCIONES DEL FORMATO ({activeFormatId})
          </span>
          <StateIndicator state={formatState} />
        </div>
      </div>

      {/* 3. COLLAPSIBLE ACCORDION SECTIONS PER FORMAT */}
      <div className="space-y-2.5">
        {activeFormatId === 'IR-S-04' && (
          <>
            <AccordionSection
              title={sections[0].title}
              summary={sections[0].summary}
              state={sections[0].state}
              isOpen={Boolean(openSections[`IR-S-04_${sections[0].id}`])}
              onToggle={() =>
                setOpenSections((p) => ({
                  ...p,
                  [`IR-S-04_${sections[0].id}`]: !p[`IR-S-04_${sections[0].id}`],
                }))
              }
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FieldInput
                  label="Nro. Permiso IR-S-04"
                  value={activePackage.irS04.numeroPermiso}
                  onChange={(v) =>
                    updateActivePackage((p) => ({ ...p, irS04: { ...p.irS04, numeroPermiso: v } }))
                  }
                />
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700">
                    Clasificación del Permiso
                  </label>
                  <select
                    value={activePackage.irS04.tipoTrabajo}
                    onChange={(e) =>
                      updateActivePackage((p) => ({
                        ...p,
                        irS04: {
                          ...p.irS04,
                          tipoTrabajo: e.target.value as 'Frio' | 'Caliente' | 'Altura' | 'Excavacion',
                        },
                      }))
                    }
                    className="mt-1 min-h-[38px] w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  >
                    <option value="Frio">Trabajo en Frío</option>
                    <option value="Caliente">Trabajo en Caliente</option>
                    <option value="Altura">Trabajo en Altura</option>
                    <option value="Excavacion">Excavación / Subsuelo</option>
                  </select>
                </div>
                <FieldInput
                  label="Fecha de Emisión"
                  type="date"
                  value={activePackage.irS04.fechaEmision}
                  onChange={(v) =>
                    updateActivePackage((p) => ({ ...p, irS04: { ...p.irS04, fechaEmision: v } }))
                  }
                />
                <div className="grid grid-cols-2 gap-2">
                  <FieldInput
                    label="Hora Inicio"
                    type="time"
                    value={activePackage.irS04.horaInicio}
                    onChange={(v) =>
                      updateActivePackage((p) => ({ ...p, irS04: { ...p.irS04, horaInicio: v } }))
                    }
                  />
                  <FieldInput
                    label="Hora Cierre"
                    type="time"
                    value={activePackage.irS04.horaFin}
                    onChange={(v) =>
                      updateActivePackage((p) => ({ ...p, irS04: { ...p.irS04, horaFin: v } }))
                    }
                  />
                </div>
                <FieldInput
                  label="Ubicación Exacta"
                  value={activePackage.irS04.ubicacionExacta}
                  onChange={(v) =>
                    updateActivePackage((p) => ({ ...p, irS04: { ...p.irS04, ubicacionExacta: v } }))
                  }
                />
                <FieldTextarea
                  label="Descripción de Actividad"
                  value={activePackage.irS04.descripcionActividad}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      irS04: { ...p.irS04, descripcionActividad: v },
                    }))
                  }
                />
              </div>
            </AccordionSection>

            <AccordionSection
              title={sections[1].title}
              summary={sections[1].summary}
              state={sections[1].state}
              isOpen={Boolean(openSections[`IR-S-04_${sections[1].id}`])}
              onToggle={() =>
                setOpenSections((p) => ({
                  ...p,
                  [`IR-S-04_${sections[1].id}`]: !p[`IR-S-04_${sections[1].id}`],
                }))
              }
            >
              <div className="mb-3 rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-[11px] text-slate-700">
                Criterio Seguro: O2 entre 19.5 % y 23.5 % | LEL = 0 % | H2S &lt; 1 ppm
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <FieldInput
                  label="Oxígeno O2 (%)"
                  type="number"
                  value={activePackage.irS04.o2Pct}
                  onChange={(v) =>
                    updateActivePackage((p) => ({ ...p, irS04: { ...p.irS04, o2Pct: v } }))
                  }
                />
                <FieldInput
                  label="Explosividad LEL (%)"
                  type="number"
                  value={activePackage.irS04.lelPct}
                  onChange={(v) =>
                    updateActivePackage((p) => ({ ...p, irS04: { ...p.irS04, lelPct: v } }))
                  }
                />
                <FieldInput
                  label="Sulfuro H2S (ppm)"
                  type="number"
                  value={activePackage.irS04.h2sPpm}
                  onChange={(v) =>
                    updateActivePackage((p) => ({ ...p, irS04: { ...p.irS04, h2sPpm: v } }))
                  }
                />
              </div>
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <FieldCheckbox
                  label="Bloqueo SAS / Discos Ciegos Aplicado"
                  checked={activePackage.irS04.bloqueoSasAplicado}
                  onChange={(c) =>
                    updateActivePackage((p) => ({
                      ...p,
                      irS04: { ...p.irS04, bloqueoSasAplicado: c },
                    }))
                  }
                />
                <FieldCheckbox
                  label="Desgasificado y Drenado Verificado"
                  checked={activePackage.irS04.desgasificadoVerificado}
                  onChange={(c) =>
                    updateActivePackage((p) => ({
                      ...p,
                      irS04: { ...p.irS04, desgasificadoVerificado: c },
                    }))
                  }
                />
                <FieldCheckbox
                  label="Extintor PQS 20 lb Disponible en Sitio"
                  checked={activePackage.irS04.extintorDisponible}
                  onChange={(c) =>
                    updateActivePackage((p) => ({
                      ...p,
                      irS04: { ...p.irS04, extintorDisponible: c },
                    }))
                  }
                />
                <FieldCheckbox
                  label="Área Señalizada y Delimitada"
                  checked={activePackage.irS04.areaDelimitada}
                  onChange={(c) =>
                    updateActivePackage((p) => ({
                      ...p,
                      irS04: { ...p.irS04, areaDelimitada: c },
                    }))
                  }
                />
              </div>
            </AccordionSection>

            <AccordionSection
              title={sections[2].title}
              summary={sections[2].summary}
              state={sections[2].state}
              isOpen={Boolean(openSections[`IR-S-04_${sections[2].id}`])}
              onToggle={() =>
                setOpenSections((p) => ({
                  ...p,
                  [`IR-S-04_${sections[2].id}`]: !p[`IR-S-04_${sections[2].id}`],
                }))
              }
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <FieldInput
                  label="Emisor / Custodio Planta"
                  value={activePackage.irS04.emisorNombre}
                  onChange={(v) =>
                    updateActivePackage((p) => ({ ...p, irS04: { ...p.irS04, emisorNombre: v } }))
                  }
                />
                <FieldInput
                  label="Ejecutor / Ing. Residente"
                  value={activePackage.irS04.ejecutorNombre}
                  onChange={(v) =>
                    updateActivePackage((p) => ({ ...p, irS04: { ...p.irS04, ejecutorNombre: v } }))
                  }
                />
                <FieldInput
                  label="Inspector SIAHO"
                  value={activePackage.irS04.custodioSiahoNombre}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      irS04: { ...p.irS04, custodioSiahoNombre: v },
                    }))
                  }
                />
                <FieldTextarea
                  label="Observaciones y Condiciones de Revalidación"
                  value={activePackage.irS04.observaciones}
                  onChange={(v) =>
                    updateActivePackage((p) => ({ ...p, irS04: { ...p.irS04, observaciones: v } }))
                  }
                />
              </div>
            </AccordionSection>
          </>
        )}

        {activeFormatId === 'IR-S-17' && (
          <>
            <AccordionSection
              title={sections[0].title}
              summary={sections[0].summary}
              state={sections[0].state}
              isOpen={Boolean(openSections[`IR-S-17_${sections[0].id}`])}
              onToggle={() =>
                setOpenSections((p) => ({
                  ...p,
                  [`IR-S-17_${sections[0].id}`]: !p[`IR-S-17_${sections[0].id}`],
                }))
              }
            >
              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    5 Plantillas Predefinidas IR-S-17 (Carga Rápida en Campo)
                  </label>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {ART_PREDEFINED_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() =>
                          updateActivePackage((p) => ({
                            ...p,
                            irS17: {
                              ...p.irS17,
                              templateId: tpl.id,
                              actividad: tpl.actividad,
                              peligrosIdentificados: tpl.peligros,
                              medidasControl: tpl.controles,
                              eppRequerido: tpl.epp,
                            },
                          }))
                        }
                        className={`min-h-[34px] rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          activePackage.irS17.templateId === tpl.id
                            ? 'border-sky-700 bg-sky-700 text-white'
                            : 'border-slate-300 bg-white text-slate-700 hover:border-sky-500'
                        }`}
                      >
                        {tpl.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <FieldInput
                    label="Nro. ART (IR-S-17)"
                    value={activePackage.irS17.numeroArt}
                    onChange={(v) =>
                      updateActivePackage((p) => ({ ...p, irS17: { ...p.irS17, numeroArt: v } }))
                    }
                  />
                  <FieldInput
                    label="Actividad Analizada"
                    value={activePackage.irS17.actividad}
                    onChange={(v) =>
                      updateActivePackage((p) => ({ ...p, irS17: { ...p.irS17, actividad: v } }))
                    }
                  />
                  <FieldTextarea
                    label="Secuencia Básica de Pasos"
                    rows={3}
                    value={activePackage.irS17.secuenciaPasos}
                    onChange={(v) =>
                      updateActivePackage((p) => ({
                        ...p,
                        irS17: { ...p.irS17, secuenciaPasos: v },
                      }))
                    }
                  />
                </div>
              </div>
            </AccordionSection>

            <AccordionSection
              title={sections[1].title}
              summary={sections[1].summary}
              state={sections[1].state}
              isOpen={Boolean(openSections[`IR-S-17_${sections[1].id}`])}
              onToggle={() =>
                setOpenSections((p) => ({
                  ...p,
                  [`IR-S-17_${sections[1].id}`]: !p[`IR-S-17_${sections[1].id}`],
                }))
              }
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FieldTextarea
                  label="Peligros y Riesgos Identificados"
                  value={activePackage.irS17.peligrosIdentificados}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      irS17: { ...p.irS17, peligrosIdentificados: v },
                    }))
                  }
                />
                <FieldTextarea
                  label="Medidas Preventivas y Controles de Ingeniería"
                  value={activePackage.irS17.medidasControl}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      irS17: { ...p.irS17, medidasControl: v },
                    }))
                  }
                />
                <FieldTextarea
                  label="EPP Específico Obligatorio"
                  value={activePackage.irS17.eppRequerido}
                  onChange={(v) =>
                    updateActivePackage((p) => ({ ...p, irS17: { ...p.irS17, eppRequerido: v } }))
                  }
                />
              </div>
            </AccordionSection>

            <AccordionSection
              title={sections[2].title}
              summary={sections[2].summary}
              state={sections[2].state}
              isOpen={Boolean(openSections[`IR-S-17_${sections[2].id}`])}
              onToggle={() =>
                setOpenSections((p) => ({
                  ...p,
                  [`IR-S-17_${sections[2].id}`]: !p[`IR-S-17_${sections[2].id}`],
                }))
              }
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FieldTextarea
                  label="Personal Notificado en Charla Pre-Operacional"
                  value={activePackage.irS17.trabajadoresNotificados}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      irS17: { ...p.irS17, trabajadoresNotificados: v },
                    }))
                  }
                />
                <FieldInput
                  label="Supervisor Ejecutor"
                  value={activePackage.irS17.supervisorFirma}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      irS17: { ...p.irS17, supervisorFirma: v },
                    }))
                  }
                />
                <FieldInput
                  label="Validador SIAHO"
                  value={activePackage.irS17.siahoFirma}
                  onChange={(v) =>
                    updateActivePackage((p) => ({ ...p, irS17: { ...p.irS17, siahoFirma: v } }))
                  }
                />
              </div>
            </AccordionSection>
          </>
        )}

        {activeFormatId === 'CERT-EC' && (
          <>
            <AccordionSection
              title={sections[0].title}
              summary={sections[0].summary}
              state={sections[0].state}
              isOpen={Boolean(openSections[`CERT-EC_${sections[0].id}`])}
              onToggle={() =>
                setOpenSections((p) => ({
                  ...p,
                  [`CERT-EC_${sections[0].id}`]: !p[`CERT-EC_${sections[0].id}`],
                }))
              }
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FieldInput
                  label="Nro. Certificado Espacio Confinado"
                  value={activePackage.certEc.numeroCertificado}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      certEc: { ...p.certEc, numeroCertificado: v },
                    }))
                  }
                />
                <FieldInput
                  label="Espacio Confinado Designado"
                  value={activePackage.certEc.espacioDesignado}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      certEc: { ...p.certEc, espacioDesignado: v },
                    }))
                  }
                />
                <FieldInput
                  label="Vigía Permanente en Boca de Visita"
                  value={activePackage.certEc.vigiaAsignado}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      certEc: { ...p.certEc, vigiaAsignado: v },
                    }))
                  }
                />
                <div className="grid grid-cols-1 gap-2 sm:col-span-2 sm:grid-cols-3">
                  <FieldCheckbox
                    label="Ventilación Forzada Activa"
                    checked={activePackage.certEc.ventilacionActiva}
                    onChange={(c) =>
                      updateActivePackage((p) => ({
                        ...p,
                        certEc: { ...p.certEc, ventilacionActiva: c },
                      }))
                    }
                  />
                  <FieldCheckbox
                    label="Iluminación 24 V Anti-Explosiva"
                    checked={activePackage.certEc.iluminacion24V}
                    onChange={(c) =>
                      updateActivePackage((p) => ({
                        ...p,
                        certEc: { ...p.certEc, iluminacion24V: c },
                      }))
                    }
                  />
                  <FieldCheckbox
                    label="Equipo Rescate y Trípode Listo"
                    checked={activePackage.certEc.rescateDisponible}
                    onChange={(c) =>
                      updateActivePackage((p) => ({
                        ...p,
                        certEc: { ...p.certEc, rescateDisponible: c },
                      }))
                    }
                  />
                </div>
              </div>
            </AccordionSection>

            <AccordionSection
              title={sections[1].title}
              summary={sections[1].summary}
              state={sections[1].state}
              isOpen={Boolean(openSections[`CERT-EC_${sections[1].id}`])}
              onToggle={() =>
                setOpenSections((p) => ({
                  ...p,
                  [`CERT-EC_${sections[1].id}`]: !p[`CERT-EC_${sections[1].id}`],
                }))
              }
            >
              <div className="mb-3 rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-[11px] text-slate-700">
                O2: 19.5 % a 23.5 % | LEL: 0 % | H2S: &lt; 1 ppm | CO: &lt; 25 ppm
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                <FieldInput
                  label="O2 (%)"
                  type="number"
                  value={activePackage.certEc.o2Pct}
                  onChange={(v) =>
                    updateActivePackage((p) => ({ ...p, certEc: { ...p.certEc, o2Pct: v } }))
                  }
                />
                <FieldInput
                  label="LEL (%)"
                  type="number"
                  value={activePackage.certEc.lelPct}
                  onChange={(v) =>
                    updateActivePackage((p) => ({ ...p, certEc: { ...p.certEc, lelPct: v } }))
                  }
                />
                <FieldInput
                  label="H2S (ppm)"
                  type="number"
                  value={activePackage.certEc.h2sPpm}
                  onChange={(v) =>
                    updateActivePackage((p) => ({ ...p, certEc: { ...p.certEc, h2sPpm: v } }))
                  }
                />
                <FieldInput
                  label="CO (ppm)"
                  type="number"
                  value={activePackage.certEc.coPpm}
                  onChange={(v) =>
                    updateActivePackage((p) => ({ ...p, certEc: { ...p.certEc, coPpm: v } }))
                  }
                />
                <FieldInput
                  label="Hora Prueba"
                  type="time"
                  value={activePackage.certEc.horaMedicion}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      certEc: { ...p.certEc, horaMedicion: v },
                    }))
                  }
                />
              </div>
            </AccordionSection>

            <AccordionSection
              title={sections[2].title}
              summary={sections[2].summary}
              state={sections[2].state}
              isOpen={Boolean(openSections[`CERT-EC_${sections[2].id}`])}
              onToggle={() =>
                setOpenSections((p) => ({
                  ...p,
                  [`CERT-EC_${sections[2].id}`]: !p[`CERT-EC_${sections[2].id}`],
                }))
              }
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FieldTextarea
                  label="Listado de Entrantes Autorizados"
                  value={activePackage.certEc.entrantesAutorizados}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      certEc: { ...p.certEc, entrantesAutorizados: v },
                    }))
                  }
                />
                <FieldTextarea
                  label="Observaciones SIAHO"
                  value={activePackage.certEc.observaciones}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      certEc: { ...p.certEc, observaciones: v },
                    }))
                  }
                />
              </div>
            </AccordionSection>
          </>
        )}

        {activeFormatId === 'PI-02-09-01' && (
          <>
            <AccordionSection
              title={sections[0].title}
              summary={sections[0].summary}
              state={sections[0].state}
              isOpen={Boolean(openSections[`PI-02-09-01_${sections[0].id}`])}
              onToggle={() =>
                setOpenSections((p) => ({
                  ...p,
                  [`PI-02-09-01_${sections[0].id}`]: !p[`PI-02-09-01_${sections[0].id}`],
                }))
              }
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FieldInput
                  label="Nro. Inspección PI-02-09-01"
                  value={activePackage.pi020901.numeroInspeccion}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      pi020901: { ...p.pi020901, numeroInspeccion: v },
                    }))
                  }
                />
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700">
                    Condición del Equipo
                  </label>
                  <select
                    value={activePackage.pi020901.estadoOperativo}
                    onChange={(e) =>
                      updateActivePackage((p) => ({
                        ...p,
                        pi020901: {
                          ...p.pi020901,
                          estadoOperativo: e.target.value as
                            | 'En Servicio'
                            | 'Fuera de Servicio / Parada',
                        },
                      }))
                    }
                    className="mt-1 min-h-[38px] w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  >
                    <option value="En Servicio">En Servicio</option>
                    <option value="Fuera de Servicio / Parada">Fuera de Servicio / Parada</option>
                  </select>
                </div>
              </div>
            </AccordionSection>

            <AccordionSection
              title={sections[1].title}
              summary={sections[1].summary}
              state={sections[1].state}
              isOpen={Boolean(openSections[`PI-02-09-01_${sections[1].id}`])}
              onToggle={() =>
                setOpenSections((p) => ({
                  ...p,
                  [`PI-02-09-01_${sections[1].id}`]: !p[`PI-02-09-01_${sections[1].id}`],
                }))
              }
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {(
                  [
                    ['cimentacionAnillo', 'Cimentación y Anillo de Concreto'],
                    ['cuerpoEnvolvente', 'Cuerpo y Envolvente'],
                    ['techoDrenajes', 'Techo, Escaleras y Drenajes'],
                    ['boquillasValvulas', 'Boquillas, Bridas y Válvulas'],
                    ['sistemaPuestaTierra', 'Sistema de Puesta a Tierra'],
                  ] as const
                ).map(([field, label]) => (
                  <div key={field}>
                    <label className="block text-[11px] font-semibold text-slate-700">{label}</label>
                    <select
                      value={activePackage.pi020901[field]}
                      onChange={(e) =>
                        updateActivePackage((p) => ({
                          ...p,
                          pi020901: {
                            ...p.pi020901,
                            [field]: e.target.value as 'Conforme' | 'Con Observacion' | 'Critico',
                          },
                        }))
                      }
                      className="mt-1 min-h-[38px] w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    >
                      <option value="Conforme">Conforme</option>
                      <option value="Con Observacion">Con Observación</option>
                      <option value="Critico">Crítico</option>
                    </select>
                  </div>
                ))}
              </div>
            </AccordionSection>

            <AccordionSection
              title={sections[2].title}
              summary={sections[2].summary}
              state={sections[2].state}
              isOpen={Boolean(openSections[`PI-02-09-01_${sections[2].id}`])}
              onToggle={() =>
                setOpenSections((p) => ({
                  ...p,
                  [`PI-02-09-01_${sections[2].id}`]: !p[`PI-02-09-01_${sections[2].id}`],
                }))
              }
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FieldInput
                  label="Inspector API 653"
                  value={activePackage.pi020901.inspectorApiNombre}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      pi020901: { ...p.pi020901, inspectorApiNombre: v },
                    }))
                  }
                />
                <FieldTextarea
                  label="Observaciones y Hallazgos de Inspección"
                  value={activePackage.pi020901.observacionesHallazgos}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      pi020901: { ...p.pi020901, observacionesHallazgos: v },
                    }))
                  }
                />
              </div>
            </AccordionSection>
          </>
        )}

        {activeFormatId === 'PI-02-03-01' && (
          <>
            <AccordionSection
              title={sections[0].title}
              summary={sections[0].summary}
              state={sections[0].state}
              isOpen={Boolean(openSections[`PI-02-03-01_${sections[0].id}`])}
              onToggle={() =>
                setOpenSections((p) => ({
                  ...p,
                  [`PI-02-03-01_${sections[0].id}`]: !p[`PI-02-03-01_${sections[0].id}`],
                }))
              }
            >
              <div className="mb-3 rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-[11px] text-slate-700">
                {utCalc.formulaPlain}
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <FieldInput
                  label="Diámetro D (ft)"
                  type="number"
                  value={activePackage.pi020301.diametroFt}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      pi020301: { ...p.pi020301, diametroFt: v },
                    }))
                  }
                />
                <FieldInput
                  label="Altura Líquido H (ft)"
                  type="number"
                  value={activePackage.pi020301.alturaLiquidoFt}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      pi020301: { ...p.pi020301, alturaLiquidoFt: v },
                    }))
                  }
                />
                <FieldInput
                  label="Gravedad Específica G"
                  type="number"
                  value={activePackage.pi020301.gravedadEspecifica}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      pi020301: { ...p.pi020301, gravedadEspecifica: v },
                    }))
                  }
                />
                <FieldInput
                  label="Esfuerzo Admisible S (psi)"
                  type="number"
                  value={activePackage.pi020301.esfuerzoAdmisiblePsi}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      pi020301: { ...p.pi020301, esfuerzoAdmisiblePsi: v },
                    }))
                  }
                />
                <FieldInput
                  label="Eficiencia Junta E"
                  type="number"
                  value={activePackage.pi020301.eficienciaJunta}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      pi020301: { ...p.pi020301, eficienciaJunta: v },
                    }))
                  }
                />
                <FieldInput
                  label="Nro. Reporte UT"
                  value={activePackage.pi020301.numeroReporte}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      pi020301: { ...p.pi020301, numeroReporte: v },
                    }))
                  }
                />
              </div>
            </AccordionSection>

            <AccordionSection
              title={sections[1].title}
              summary={sections[1].summary}
              state={sections[1].state}
              isOpen={Boolean(openSections[`PI-02-03-01_${sections[1].id}`])}
              onToggle={() =>
                setOpenSections((p) => ({
                  ...p,
                  [`PI-02-03-01_${sections[1].id}`]: !p[`PI-02-03-01_${sections[1].id}`],
                }))
              }
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <FieldInput
                  label="Espesor Nominal (mm)"
                  type="number"
                  value={activePackage.pi020301.espesorNominalMm}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      pi020301: { ...p.pi020301, espesorNominalMm: v },
                    }))
                  }
                />
                <FieldInput
                  label="Espesor Mínimo Medido (mm)"
                  type="number"
                  value={activePackage.pi020301.espesorMedidoMinMm}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      pi020301: { ...p.pi020301, espesorMedidoMinMm: v },
                    }))
                  }
                />
                <FieldInput
                  label="Tasa Corrosión (mm/año)"
                  type="number"
                  value={activePackage.pi020301.tasaCorrosionMmAno}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      pi020301: { ...p.pi020301, tasaCorrosionMmAno: v },
                    }))
                  }
                />
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 rounded-md border border-slate-200 bg-white p-2.5 text-center text-xs">
                <div>
                  <div className="text-[10px] font-bold text-slate-500">t_min API 653</div>
                  <div className="font-mono font-bold text-slate-900">{utCalc.tMinMm} mm</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-slate-500">Vida Remanente</div>
                  <div className="font-mono font-bold text-sky-700">{utCalc.vidaRemanenteAnos} años</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-slate-500">Criterio</div>
                  <div
                    className={`font-bold ${
                      utCalc.cumpleEspesor ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {utCalc.cumpleEspesor ? 't_actual >= t_min' : 'POR DEBAJO t_min'}
                  </div>
                </div>
              </div>
            </AccordionSection>

            <AccordionSection
              title={sections[2].title}
              summary={sections[2].summary}
              state={sections[2].state}
              isOpen={Boolean(openSections[`PI-02-03-01_${sections[2].id}`])}
              onToggle={() =>
                setOpenSections((p) => ({
                  ...p,
                  [`PI-02-03-01_${sections[2].id}`]: !p[`PI-02-03-01_${sections[2].id}`],
                }))
              }
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FieldInput
                  label="Equipo UT y Palpador"
                  value={activePackage.pi020301.equipoUltrasonido}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      pi020301: { ...p.pi020301, equipoUltrasonido: v },
                    }))
                  }
                />
                <FieldInput
                  label="Inspector END Nivel II"
                  value={activePackage.pi020301.inspectorEndNombre}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      pi020301: { ...p.pi020301, inspectorEndNombre: v },
                    }))
                  }
                />
                <FieldTextarea
                  label="Zonas / Puntos Medidos"
                  value={activePackage.pi020301.puntosMedidos}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      pi020301: { ...p.pi020301, puntosMedidos: v },
                    }))
                  }
                />
              </div>
            </AccordionSection>
          </>
        )}

        {activeFormatId === 'PI-02-02-01' && (
          <>
            <AccordionSection
              title={sections[0].title}
              summary={sections[0].summary}
              state={sections[0].state}
              isOpen={Boolean(openSections[`PI-02-02-01_${sections[0].id}`])}
              onToggle={() =>
                setOpenSections((p) => ({
                  ...p,
                  [`PI-02-02-01_${sections[0].id}`]: !p[`PI-02-02-01_${sections[0].id}`],
                }))
              }
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FieldInput
                  label="Nro. Reporte END / Soldadura"
                  value={activePackage.pi020201.numeroReporte}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      pi020201: { ...p.pi020201, numeroReporte: v },
                    }))
                  }
                />
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700">
                    Método END Aplicado
                  </label>
                  <select
                    value={activePackage.pi020201.metodoEnd}
                    onChange={(e) =>
                      updateActivePackage((p) => ({
                        ...p,
                        pi020201: {
                          ...p.pi020201,
                          metodoEnd: e.target.value as typeof activePackage.pi020201.metodoEnd,
                        },
                      }))
                    }
                    className="mt-1 min-h-[38px] w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  >
                    <option value="Particulas Magneticas (MT)">Partículas Magnéticas (MT)</option>
                    <option value="Liquidos Penetrantes (PT)">Líquidos Penetrantes (PT)</option>
                    <option value="Caja de Vacio">Caja de Vacío (Fondo)</option>
                    <option value="Radiografia (RT)">Radiografía Industrial (RT)</option>
                  </select>
                </div>
                <FieldInput
                  label="WPS Aplicado"
                  value={activePackage.pi020201.wpsAplicado}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      pi020201: { ...p.pi020201, wpsAplicado: v },
                    }))
                  }
                />
                <FieldInput
                  label="Consumible / Electrodo"
                  value={activePackage.pi020201.consumibleSoldadura}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      pi020201: { ...p.pi020201, consumibleSoldadura: v },
                    }))
                  }
                />
              </div>
            </AccordionSection>

            <AccordionSection
              title={sections[1].title}
              summary={sections[1].summary}
              state={sections[1].state}
              isOpen={Boolean(openSections[`PI-02-02-01_${sections[1].id}`])}
              onToggle={() =>
                setOpenSections((p) => ({
                  ...p,
                  [`PI-02-02-01_${sections[1].id}`]: !p[`PI-02-02-01_${sections[1].id}`],
                }))
              }
            >
              <div className="grid grid-cols-3 gap-3">
                <FieldInput
                  label="Juntas Evaluadas"
                  type="number"
                  value={activePackage.pi020201.juntasEvaluadas}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      pi020201: { ...p.pi020201, juntasEvaluadas: v },
                    }))
                  }
                />
                <FieldInput
                  label="Juntas Aceptadas"
                  type="number"
                  value={activePackage.pi020201.juntasAceptadas}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      pi020201: { ...p.pi020201, juntasAceptadas: v },
                    }))
                  }
                />
                <FieldInput
                  label="Juntas Rechazadas"
                  type="number"
                  value={activePackage.pi020201.juntasRechazadas}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      pi020201: { ...p.pi020201, juntasRechazadas: v },
                    }))
                  }
                />
              </div>
            </AccordionSection>

            <AccordionSection
              title={sections[2].title}
              summary={sections[2].summary}
              state={sections[2].state}
              isOpen={Boolean(openSections[`PI-02-02-01_${sections[2].id}`])}
              onToggle={() =>
                setOpenSections((p) => ({
                  ...p,
                  [`PI-02-02-01_${sections[2].id}`]: !p[`PI-02-02-01_${sections[2].id}`],
                }))
              }
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FieldInput
                  label="Estampa Soldador ASME IX"
                  value={activePackage.pi020201.codigoSoldador}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      pi020201: { ...p.pi020201, codigoSoldador: v },
                    }))
                  }
                />
                <FieldInput
                  label="Inspector END Nivel II"
                  value={activePackage.pi020201.inspectorEndNombre}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      pi020201: { ...p.pi020201, inspectorEndNombre: v },
                    }))
                  }
                />
                <FieldInput
                  label="Criterio de Aceptación"
                  value={activePackage.pi020201.criterioAceptacion}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      pi020201: { ...p.pi020201, criterioAceptacion: v },
                    }))
                  }
                />
                <FieldTextarea
                  label="Observaciones de Ensayo"
                  value={activePackage.pi020201.observaciones}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      pi020201: { ...p.pi020201, observaciones: v },
                    }))
                  }
                />
              </div>
            </AccordionSection>
          </>
        )}

        {activeFormatId === 'API653-ASENT' && (
          <>
            <AccordionSection
              title={sections[0].title}
              summary={sections[0].summary}
              state={sections[0].state}
              isOpen={Boolean(openSections[`API653-ASENT_${sections[0].id}`])}
              onToggle={() =>
                setOpenSections((p) => ({
                  ...p,
                  [`API653-ASENT_${sections[0].id}`]: !p[`API653-ASENT_${sections[0].id}`],
                }))
              }
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <FieldInput
                  label="Nro. Estudio"
                  value={activePackage.api653Asent.numeroEstudio}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      api653Asent: { ...p.api653Asent, numeroEstudio: v },
                    }))
                  }
                />
                <FieldInput
                  label="Instrumento Topográfico"
                  value={activePackage.api653Asent.instrumentoTopografico}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      api653Asent: { ...p.api653Asent, instrumentoTopografico: v },
                    }))
                  }
                />
                <FieldInput
                  label="Nro. Estaciones Perimetrales"
                  type="number"
                  value={activePackage.api653Asent.numeroEstaciones}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      api653Asent: { ...p.api653Asent, numeroEstaciones: v },
                    }))
                  }
                />
              </div>
            </AccordionSection>

            <AccordionSection
              title={sections[1].title}
              summary={sections[1].summary}
              state={sections[1].state}
              isOpen={Boolean(openSections[`API653-ASENT_${sections[1].id}`])}
              onToggle={() =>
                setOpenSections((p) => ({
                  ...p,
                  [`API653-ASENT_${sections[1].id}`]: !p[`API653-ASENT_${sections[1].id}`],
                }))
              }
            >
              <div className="mb-3 rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-[11px] text-slate-700">
                {asentCalc.formulaPlain}
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <FieldInput
                  label="Altura Tanque H (mm)"
                  type="number"
                  value={activePackage.api653Asent.alturaTanqueMm}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      api653Asent: { ...p.api653Asent, alturaTanqueMm: v },
                    }))
                  }
                />
                <FieldInput
                  label="Longitud Arco L (ft)"
                  type="number"
                  value={activePackage.api653Asent.longitudArcoLFt}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      api653Asent: { ...p.api653Asent, longitudArcoLFt: v },
                    }))
                  }
                />
                <FieldInput
                  label="Asentamiento Medido (mm)"
                  type="number"
                  value={activePackage.api653Asent.asentamientoMedidoMm}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      api653Asent: { ...p.api653Asent, asentamientoMedidoMm: v },
                    }))
                  }
                />
                <FieldInput
                  label="Desviación Vertical (mm)"
                  type="number"
                  value={activePackage.api653Asent.desviacionVerticalMm}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      api653Asent: { ...p.api653Asent, desviacionVerticalMm: v },
                    }))
                  }
                />
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 rounded-md border border-slate-200 bg-white p-2.5 text-center text-xs">
                <div>
                  <div className="text-[10px] font-bold text-slate-500">S_max Admisible</div>
                  <div
                    className={`font-mono font-bold ${
                      asentCalc.cumpleAsentamiento ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {asentCalc.sMaxMm} mm ({asentCalc.cumpleAsentamiento ? 'CUMPLE' : 'EXCEDE'})
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-slate-500">Verticalidad Máx (H/100)</div>
                  <div
                    className={`font-mono font-bold ${
                      asentCalc.cumpleVerticalidad ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {asentCalc.maxVerticalMm} mm ({asentCalc.cumpleVerticalidad ? 'CUMPLE' : 'EXCEDE'})
                  </div>
                </div>
              </div>
            </AccordionSection>

            <AccordionSection
              title={sections[2].title}
              summary={sections[2].summary}
              state={sections[2].state}
              isOpen={Boolean(openSections[`API653-ASENT_${sections[2].id}`])}
              onToggle={() =>
                setOpenSections((p) => ({
                  ...p,
                  [`API653-ASENT_${sections[2].id}`]: !p[`API653-ASENT_${sections[2].id}`],
                }))
              }
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700">
                    Dictamen Estructural API 653
                  </label>
                  <select
                    value={activePackage.api653Asent.evaluacionPandeo}
                    onChange={(e) =>
                      updateActivePackage((p) => ({
                        ...p,
                        api653Asent: {
                          ...p.api653Asent,
                          evaluacionPandeo: e.target.value as
                            | 'Apto para Servicio'
                            | 'Requiere Renivelacion'
                            | 'Critico',
                        },
                      }))
                    }
                    className="mt-1 min-h-[38px] w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  >
                    <option value="Apto para Servicio">Apto para Servicio</option>
                    <option value="Requiere Renivelacion">Requiere Renivelación</option>
                    <option value="Critico">Crítico (Evaluación Fitness-for-Service)</option>
                  </select>
                </div>
                <FieldInput
                  label="Responsable Técnico / Topógrafo"
                  value={activePackage.api653Asent.responsableTecnico}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      api653Asent: { ...p.api653Asent, responsableTecnico: v },
                    }))
                  }
                />
                <FieldTextarea
                  label="Observaciones Topográficas"
                  value={activePackage.api653Asent.observaciones}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      api653Asent: { ...p.api653Asent, observaciones: v },
                    }))
                  }
                />
              </div>
            </AccordionSection>
          </>
        )}

        {activeFormatId === 'PDVSA-O201' && (
          <>
            <AccordionSection
              title={sections[0].title}
              summary={sections[0].summary}
              state={sections[0].state}
              isOpen={Boolean(openSections[`PDVSA-O201_${sections[0].id}`])}
              onToggle={() =>
                setOpenSections((p) => ({
                  ...p,
                  [`PDVSA-O201_${sections[0].id}`]: !p[`PDVSA-O201_${sections[0].id}`],
                }))
              }
            >
              <div className="mb-3 rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-[11px] text-slate-700">
                {coatCalc.formulaPlain}
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <FieldInput
                  label="Temp. Sustrato T_sustrato (C)"
                  type="number"
                  value={activePackage.pdvsaO201.tempSustratoC}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      pdvsaO201: { ...p.pdvsaO201, tempSustratoC: v },
                    }))
                  }
                />
                <FieldInput
                  label="Punto de Rocío T_rocio (C)"
                  type="number"
                  value={activePackage.pdvsaO201.tempRocioC}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      pdvsaO201: { ...p.pdvsaO201, tempRocioC: v },
                    }))
                  }
                />
                <FieldInput
                  label="Humedad Relativa HR (%)"
                  type="number"
                  value={activePackage.pdvsaO201.humedadRelativaPct}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      pdvsaO201: { ...p.pdvsaO201, humedadRelativaPct: v },
                    }))
                  }
                />
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs">
                <span className="font-mono font-bold text-slate-900">
                  Delta_T Calculado = {coatCalc.deltaT} C ({coatCalc.okDeltaT ? 'CUMPLE >= 3 C' : 'ALERTA < 3 C'})
                </span>
                <span
                  className={`font-bold ${coatCalc.okHr ? 'text-emerald-700' : 'text-rose-700'}`}
                >
                  {coatCalc.okHr ? 'HR <= 85 % CONFORME' : 'HR > 85 % DETENER APLICACION'}
                </span>
              </div>
            </AccordionSection>

            <AccordionSection
              title={sections[1].title}
              summary={sections[1].summary}
              state={sections[1].state}
              isOpen={Boolean(openSections[`PDVSA-O201_${sections[1].id}`])}
              onToggle={() =>
                setOpenSections((p) => ({
                  ...p,
                  [`PDVSA-O201_${sections[1].id}`]: !p[`PDVSA-O201_${sections[1].id}`],
                }))
              }
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FieldInput
                  label="Elemento Pintado"
                  value={activePackage.pdvsaO201.elementoPintado}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      pdvsaO201: { ...p.pdvsaO201, elementoPintado: v },
                    }))
                  }
                />
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700">
                    Grado de Preparación
                  </label>
                  <select
                    value={activePackage.pdvsaO201.gradoPreparacion}
                    onChange={(e) =>
                      updateActivePackage((p) => ({
                        ...p,
                        pdvsaO201: {
                          ...p.pdvsaO201,
                          gradoPreparacion: e.target.value as typeof activePackage.pdvsaO201.gradoPreparacion,
                        },
                      }))
                    }
                    className="mt-1 min-h-[38px] w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  >
                    <option value="SSPC-SP10 Metal Casi Blanco">SSPC-SP10 Metal Casi Blanco</option>
                    <option value="SSPC-SP6 Comercial">SSPC-SP6 Comercial</option>
                    <option value="SSPC-SP11 Herramienta Mecanica">SSPC-SP11 Herramienta Mecánica</option>
                  </select>
                </div>
                <FieldInput
                  label="Perfil Anclaje Testex (mils · 2.0 a 3.5)"
                  type="number"
                  value={activePackage.pdvsaO201.perfilAnclajeMils}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      pdvsaO201: { ...p.pdvsaO201, perfilAnclajeMils: v },
                    }))
                  }
                />
                <FieldInput
                  label="Sales Solubles Cloruros (ppm · < 25 ppm)"
                  type="number"
                  value={activePackage.pdvsaO201.clorurosPpm}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      pdvsaO201: { ...p.pdvsaO201, clorurosPpm: v },
                    }))
                  }
                />
              </div>
            </AccordionSection>

            <AccordionSection
              title={sections[2].title}
              summary={sections[2].summary}
              state={sections[2].state}
              isOpen={Boolean(openSections[`PDVSA-O201_${sections[2].id}`])}
              onToggle={() =>
                setOpenSections((p) => ({
                  ...p,
                  [`PDVSA-O201_${sections[2].id}`]: !p[`PDVSA-O201_${sections[2].id}`],
                }))
              }
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FieldInput
                  label="Sistema de Recubrimiento O-201"
                  value={activePackage.pdvsaO201.sistemaRecubrimiento}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      pdvsaO201: { ...p.pdvsaO201, sistemaRecubrimiento: v },
                    }))
                  }
                />
                <FieldInput
                  label="Espesor Película Seca DFT (mils)"
                  type="number"
                  value={activePackage.pdvsaO201.espesorSecoDftMils}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      pdvsaO201: { ...p.pdvsaO201, espesorSecoDftMils: v },
                    }))
                  }
                />
                <FieldInput
                  label="Inspector Recubrimientos NACE / O-201"
                  value={activePackage.pdvsaO201.inspectorNaceNombre}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      pdvsaO201: { ...p.pdvsaO201, inspectorNaceNombre: v },
                    }))
                  }
                />
                <div className="flex items-end">
                  <FieldCheckbox
                    label="Prueba Holiday Test (Chispa) Aprobada (0 poros)"
                    checked={activePackage.pdvsaO201.pruebaHolidayPass}
                    onChange={(c) =>
                      updateActivePackage((p) => ({
                        ...p,
                        pdvsaO201: { ...p.pdvsaO201, pruebaHolidayPass: c },
                      }))
                    }
                  />
                </div>
              </div>
            </AccordionSection>
          </>
        )}

        {activeFormatId === 'SAP-PM' && (
          <>
            <AccordionSection
              title={sections[0].title}
              summary={sections[0].summary}
              state={sections[0].state}
              isOpen={Boolean(openSections[`SAP-PM_${sections[0].id}`])}
              onToggle={() =>
                setOpenSections((p) => ({
                  ...p,
                  [`SAP-PM_${sections[0].id}`]: !p[`SAP-PM_${sections[0].id}`],
                }))
              }
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FieldInput
                  label="Nro. Aviso SAP PM"
                  value={activePackage.sapPm.numeroAviso}
                  onChange={(v) =>
                    updateActivePackage((p) => ({ ...p, sapPm: { ...p.sapPm, numeroAviso: v } }))
                  }
                />
                <FieldInput
                  label="Nro. Orden Trabajo SAP PM"
                  value={activePackage.sapPm.numeroOrdenSap}
                  onChange={(v) =>
                    updateActivePackage((p) => ({ ...p, sapPm: { ...p.sapPm, numeroOrdenSap: v } }))
                  }
                />
                <FieldInput
                  label="Ubicación Técnica"
                  value={activePackage.sapPm.ubicacionTecnica}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      sapPm: { ...p.sapPm, ubicacionTecnica: v },
                    }))
                  }
                />
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700">Clase Orden</label>
                  <select
                    value={activePackage.sapPm.claseOrden}
                    onChange={(e) =>
                      updateActivePackage((p) => ({
                        ...p,
                        sapPm: {
                          ...p.sapPm,
                          claseOrden: e.target.value as typeof activePackage.sapPm.claseOrden,
                        },
                      }))
                    }
                    className="mt-1 min-h-[38px] w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  >
                    <option value="PM02 Preventivo">PM02 Preventivo</option>
                    <option value="PM03 Parada Mayor">PM03 Parada Mayor</option>
                    <option value="PM01 Inspección">PM01 Inspección</option>
                  </select>
                </div>
              </div>
            </AccordionSection>

            <AccordionSection
              title={sections[1].title}
              summary={sections[1].summary}
              state={sections[1].state}
              isOpen={Boolean(openSections[`SAP-PM_${sections[1].id}`])}
              onToggle={() =>
                setOpenSections((p) => ({
                  ...p,
                  [`SAP-PM_${sections[1].id}`]: !p[`SAP-PM_${sections[1].id}`],
                }))
              }
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <FieldInput
                  label="Puesto de Trabajo"
                  value={activePackage.sapPm.puestoTrabajo}
                  onChange={(v) =>
                    updateActivePackage((p) => ({ ...p, sapPm: { ...p.sapPm, puestoTrabajo: v } }))
                  }
                />
                <FieldInput
                  label="HH Planificadas"
                  type="number"
                  value={activePackage.sapPm.hhPlanificadas}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      sapPm: { ...p.sapPm, hhPlanificadas: v },
                    }))
                  }
                />
                <FieldInput
                  label="HH Reales Notificadas"
                  type="number"
                  value={activePackage.sapPm.hhReales}
                  onChange={(v) =>
                    updateActivePackage((p) => ({ ...p, sapPm: { ...p.sapPm, hhReales: v } }))
                  }
                />
                <FieldTextarea
                  label="Materiales e Insumos Consumidos"
                  value={activePackage.sapPm.materialesConsumidos}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      sapPm: { ...p.sapPm, materialesConsumidos: v },
                    }))
                  }
                />
              </div>
            </AccordionSection>

            <AccordionSection
              title={sections[2].title}
              summary={sections[2].summary}
              state={sections[2].state}
              isOpen={Boolean(openSections[`SAP-PM_${sections[2].id}`])}
              onToggle={() =>
                setOpenSections((p) => ({
                  ...p,
                  [`SAP-PM_${sections[2].id}`]: !p[`SAP-PM_${sections[2].id}`],
                }))
              }
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FieldTextarea
                  label="Texto Breve y Notificación Técnica"
                  value={activePackage.sapPm.descripcionTrabajos}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      sapPm: { ...p.sapPm, descripcionTrabajos: v },
                    }))
                  }
                />
                <FieldInput
                  label="Planificador Responsable"
                  value={activePackage.sapPm.planificadorNombre}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      sapPm: { ...p.sapPm, planificadorNombre: v },
                    }))
                  }
                />
                <div className="flex items-end">
                  <FieldCheckbox
                    label="Cierre Técnico Aplicado (Estatus TECO)"
                    checked={activePackage.sapPm.cierreTecnicoTeco}
                    onChange={(c) =>
                      updateActivePackage((p) => ({
                        ...p,
                        sapPm: { ...p.sapPm, cierreTecnicoTeco: c },
                      }))
                    }
                  />
                </div>
              </div>
            </AccordionSection>
          </>
        )}

        {activeFormatId === 'PSSR' && (
          <>
            <AccordionSection
              title={sections[0].title}
              summary={sections[0].summary}
              state={sections[0].state}
              isOpen={Boolean(openSections[`PSSR_${sections[0].id}`])}
              onToggle={() =>
                setOpenSections((p) => ({
                  ...p,
                  [`PSSR_${sections[0].id}`]: !p[`PSSR_${sections[0].id}`],
                }))
              }
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FieldInput
                  label="Nro. Acta PSSR"
                  value={activePackage.pssr.numeroActa}
                  onChange={(v) =>
                    updateActivePackage((p) => ({ ...p, pssr: { ...p.pssr, numeroActa: v } }))
                  }
                />
                <FieldInput
                  label="Equipo / Sistema Verificado"
                  value={activePackage.pssr.equipoVerificado}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      pssr: { ...p.pssr, equipoVerificado: v },
                    }))
                  }
                />
              </div>
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <FieldCheckbox
                  label="1. Prueba Hidrostática API 653 Aprobada"
                  checked={activePackage.pssr.pruebaHidrostaticaOk}
                  onChange={(c) =>
                    updateActivePackage((p) => ({
                      ...p,
                      pssr: { ...p.pssr, pruebaHidrostaticaOk: c },
                    }))
                  }
                />
                <FieldCheckbox
                  label="2. Retiro Completo de Discos Ciegos SAS"
                  checked={activePackage.pssr.retiroDiscosCiegosOk}
                  onChange={(c) =>
                    updateActivePackage((p) => ({
                      ...p,
                      pssr: { ...p.pssr, retiroDiscosCiegosOk: c },
                    }))
                  }
                />
                <FieldCheckbox
                  label="3. Puesta a Tierra y Pararrayos Verificados"
                  checked={activePackage.pssr.puestaTierraSiahoOk}
                  onChange={(c) =>
                    updateActivePackage((p) => ({
                      ...p,
                      pssr: { ...p.pssr, puestaTierraSiahoOk: c },
                    }))
                  }
                />
                <FieldCheckbox
                  label="4. Válvulas P/V, Nivel e Instrumentación Calibradas"
                  checked={activePackage.pssr.instrumentacionValvulasOk}
                  onChange={(c) =>
                    updateActivePackage((p) => ({
                      ...p,
                      pssr: { ...p.pssr, instrumentacionValvulasOk: c },
                    }))
                  }
                />
                <FieldCheckbox
                  label="5. Dossier QA-QC y Planos As-Built Entregados"
                  checked={activePackage.pssr.dossierQaQcCompleto}
                  onChange={(c) =>
                    updateActivePackage((p) => ({
                      ...p,
                      pssr: { ...p.pssr, dossierQaQcCompleto: c },
                    }))
                  }
                />
                <FieldCheckbox
                  label="6. Personal de Operaciones Notificado"
                  checked={activePackage.pssr.capacitacionOperadoresOk}
                  onChange={(c) =>
                    updateActivePackage((p) => ({
                      ...p,
                      pssr: { ...p.pssr, capacitacionOperadoresOk: c },
                    }))
                  }
                />
              </div>
            </AccordionSection>

            <AccordionSection
              title={sections[1].title}
              summary={sections[1].summary}
              state={sections[1].state}
              isOpen={Boolean(openSections[`PSSR_${sections[1].id}`])}
              onToggle={() =>
                setOpenSections((p) => ({
                  ...p,
                  [`PSSR_${sections[1].id}`]: !p[`PSSR_${sections[1].id}`],
                }))
              }
            >
              <div className="grid grid-cols-1 gap-3">
                <FieldTextarea
                  label="Lista de Pendientes Menores (Punch List) antes de Puesta en Servicio"
                  value={activePackage.pssr.pendientesMenor}
                  onChange={(v) =>
                    updateActivePackage((p) => ({ ...p, pssr: { ...p.pssr, pendientesMenor: v } }))
                  }
                />
              </div>
            </AccordionSection>

            <AccordionSection
              title={sections[2].title}
              summary={sections[2].summary}
              state={sections[2].state}
              isOpen={Boolean(openSections[`PSSR_${sections[2].id}`])}
              onToggle={() =>
                setOpenSections((p) => ({
                  ...p,
                  [`PSSR_${sections[2].id}`]: !p[`PSSR_${sections[2].id}`],
                }))
              }
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <FieldInput
                  label="Custodio Operaciones"
                  value={activePackage.pssr.aprobadoOperaciones}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      pssr: { ...p.pssr, aprobadoOperaciones: v },
                    }))
                  }
                />
                <FieldInput
                  label="Coordinador SIAHO"
                  value={activePackage.pssr.aprobadoSiaho}
                  onChange={(v) =>
                    updateActivePackage((p) => ({ ...p, pssr: { ...p.pssr, aprobadoSiaho: v } }))
                  }
                />
                <FieldInput
                  label="Líder Mantenimiento"
                  value={activePackage.pssr.aprobadoMantenimiento}
                  onChange={(v) =>
                    updateActivePackage((p) => ({
                      ...p,
                      pssr: { ...p.pssr, aprobadoMantenimiento: v },
                    }))
                  }
                />
              </div>
            </AccordionSection>
          </>
        )}
      </div>

      {/* Captured Photos Strip for Active Format */}
      {activeFormatPhotos.length > 0 && (
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <div className="mb-2 flex items-center justify-between text-xs font-bold text-slate-800">
            <span>Testigos Fotográficos del Formato ({activeFormatPhotos.length})</span>
            <span className="font-mono text-[10px] text-slate-500">{formatEvidenceKey}</span>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {activeFormatPhotos.map((rec) => (
              <PhotoThumb key={rec.id} record={rec} onDelete={() => handleDeletePhoto(rec.id)} />
            ))}
          </div>
        </div>
      )}

      {pdfDownload && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs">
          <span className="font-semibold text-sky-950">
            PDF PDVSA listo: <span className="font-mono">{pdfDownload.fileName}</span>
          </span>
          <a
            href={pdfDownload.url}
            download={pdfDownload.fileName}
            className="inline-flex items-center gap-1.5 rounded-md bg-sky-700 px-3 py-1.5 font-semibold text-white hover:bg-sky-800"
          >
            <Download className="h-3.5 w-3.5" />
            Descargar Nuevamente
          </a>
        </div>
      )}

      {/* Hidden Mobile Camera Input */}
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleCapturePhoto}
        className="hidden"
      />

      {/* Official Controlled Signature Strip (Matches Reports & Minutes) */}
      <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3">
        <h4 className="border-b border-slate-300 pb-1 text-xs font-extrabold uppercase tracking-wider text-slate-900">
          FIRMAS DE APROBACIÓN Y CONTROL — {OPERATIONAL_FORMATS_META[activeFormatId].code}
        </h4>
        <ControlledSignatureStrip
          compact
          signatures={[
            {
              label: 'ELABORÓ / CAMPO',
              name: activePackage.irS04.ejecutorNombre || 'Supervisor de Frente',
              role: 'Supervisor Ejecutor',
              organization: INSTITUTIONAL_META.empresa,
            },
            {
              label: 'REVISÓ / SIHO-A',
              name: activePackage.irS04.custodioSiahoNombre || 'Inspector SIHO-A / QA-QC',
              role: 'Seguridad Industrial / Calidad',
              organization: INSTITUTIONAL_META.empresa,
            },
            {
              label: 'PLANIFICACIÓN',
              name: activePackage.sapPm.planificadorNombre || INSTITUTIONAL_META.planificador,
              role: 'Planificadora Principal',
              organization: INSTITUTIONAL_META.empresa,
            },
            {
              label: 'APROBÓ / CUSTODIO',
              name: INSTITUTIONAL_META.residente,
              role: 'Ingeniero Residente',
              organization: INSTITUTIONAL_META.empresa,
            },
          ]}
        />
      </div>

      {/* 4. FIXED BOTTOM QUICK-ACTION BAR */}
      <div className="sticky bottom-0 z-20 -mx-1 rounded-xl border border-slate-300 bg-slate-900/95 p-2 shadow-lg backdrop-blur">
        <div className="grid grid-cols-5 gap-1.5">
          <button
            type="button"
            onClick={handleSaveLocal}
            className="flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-lg bg-slate-800 px-1.5 py-1 text-[10px] font-bold text-white transition-colors hover:bg-slate-700 sm:flex-row sm:gap-1.5 sm:text-xs"
          >
            <Save className="h-4 w-4 text-sky-400" />
            <span>Guardar</span>
          </button>

          <button
            type="button"
            onClick={() => photoInputRef.current?.click()}
            className="flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-lg bg-slate-800 px-1.5 py-1 text-[10px] font-bold text-white transition-colors hover:bg-slate-700 sm:flex-row sm:gap-1.5 sm:text-xs"
          >
            <Camera className="h-4 w-4 text-amber-400" />
            <span>Foto</span>
          </button>

          <button
            type="button"
            onClick={handleGeneratePdvsaPdf}
            disabled={isBuildingPdf}
            className="flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-lg bg-rose-700 px-1.5 py-1 text-[10px] font-bold text-white transition-colors hover:bg-rose-800 disabled:opacity-60 sm:flex-row sm:gap-1.5 sm:text-xs"
          >
            <FileText className="h-4 w-4" />
            <span>{isBuildingPdf ? '...' : 'PDF'}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleGenerateWordDocx()}
            disabled={isBuildingDocx}
            className="flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-lg bg-blue-700 px-1.5 py-1 text-[10px] font-bold text-white transition-colors hover:bg-blue-800 disabled:opacity-60 sm:flex-row sm:gap-1.5 sm:text-xs"
          >
            <Download className="h-4 w-4" />
            <span>{isBuildingDocx ? '...' : 'Word'}</span>
          </button>

          <a
            href={whatsAppUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-lg bg-emerald-600 px-1.5 py-1 text-[10px] font-bold text-white transition-colors hover:bg-emerald-700 sm:flex-row sm:gap-1.5 sm:text-xs"
          >
            <MessageCircle className="h-4 w-4" />
            <span>WhatsApp</span>
          </a>
        </div>
      </div>

      {/* Attribution Footer */}
      <DesignerCredit />

      {/* Equipment Linked Documents Drawer Modal */}
      {showLinkedDocsDrawer && (
        <div
          className="sgm-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Documentos vinculados del equipo ${activeTank}`}
          onClick={() => setShowLinkedDocsDrawer(false)}
        >
          <div
            className="sgm-modal-panel"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sgm-modal-header items-center">
              <div className="min-w-0">
                <h3 className="truncate text-sm font-bold text-white sm:text-base">
                  Expediente Completo y Documentos Vinculados · {activeTank}
                </h3>
                <p className="truncate text-xs text-slate-300">
                  Paquete {activePackage.correlative} · 10 Formatos + Órdenes de Trabajo
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowLinkedDocsDrawer(false)}
                aria-label="Cerrar documentos vinculados"
                className="sgm-close-btn-dark"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="sgm-modal-body text-xs">
              {tankApiSummary && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                  <div className="flex items-center gap-1.5 font-bold text-slate-900">
                    <ShieldAlert className="h-4 w-4 text-sky-700" />
                    Integridad API 653 ({activeTank}): {tankApiSummary.evaluatedCount}/5 pasos ·{' '}
                    {tankApiSummary.status}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-600">
                    {tankApiSummary.mrtLabel} · {tankApiSummary.intervalsLabel}
                  </div>
                </div>
              )}

              <div>
                <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  Los 10 Formatos del Paquete ({activePackage.correlative})
                </h4>
                <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
                  {FORMAT_CATEGORIES.flatMap((cat) =>
                    cat.formatIds.map((fId) => {
                      const meta = OPERATIONAL_FORMATS_META[fId];
                      const st = getFormatOverallState(activePackage, fId);
                      return (
                        <button
                          key={fId}
                          type="button"
                          onClick={() => {
                            setActiveCategory(cat.id);
                            setActiveFormatId(fId);
                            setShowLinkedDocsDrawer(false);
                          }}
                          className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left hover:bg-slate-50"
                        >
                          <div className="min-w-0">
                            <div className="font-mono text-[11px] font-bold text-sky-700">
                              {meta.code} · {cat.shortLabel}
                            </div>
                            <div className="truncate font-semibold text-slate-900">
                              {meta.title}
                            </div>
                          </div>
                          <StateIndicator state={st} />
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {tankOrders.length > 0 && (
                <div>
                  <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    Órdenes de Trabajo del Equipo ({tankOrders.length})
                  </h4>
                  <div className="max-h-52 divide-y divide-slate-200 overflow-y-auto rounded-lg border border-slate-200 bg-white">
                    {tankOrders.map((wo) => {
                      const st = fieldStateMap ? getOrderStatus(fieldStateMap[wo.otCode]) : 'Pendiente';
                      return (
                        <button
                          key={wo.otCode}
                          type="button"
                          onClick={() => {
                            updateActivePackage((p) => ({ ...p, linkedOtCode: wo.otCode }));
                            setShowLinkedDocsDrawer(false);
                            showToast(`OT vinculada actualizada a ${wo.otCode}`);
                          }}
                          className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-slate-50"
                        >
                          <div className="min-w-0">
                            <span className="font-mono font-bold text-slate-900">{wo.otCode}</span>
                            <span className="ml-2 text-slate-600">{wo.name}</span>
                          </div>
                          <span className="shrink-0 font-mono text-[11px] font-semibold text-sky-700">
                            {st}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
            <DesignerCredit />
          </div>
        </div>
      )}
    </div>
  );
}

function PhotoThumb({
  record,
  onDelete,
}: {
  record: EvidenceRecord;
  onDelete: () => void;
}) {
  const [url, setUrl] = useState<string>('');
  useEffect(() => {
    const objUrl = URL.createObjectURL(record.blob);
    setUrl(objUrl);
    return () => URL.revokeObjectURL(objUrl);
  }, [record.blob]);

  return (
    <div className="group relative overflow-hidden rounded-md border border-slate-200 bg-slate-100">
      {url && (
        <img
          src={url}
          alt={record.title}
          className="h-20 w-full object-cover"
        />
      )}
      <button
        type="button"
        onClick={onDelete}
        aria-label="Eliminar foto"
        className="absolute right-1 top-1 inline-flex h-6 w-6 items-center justify-center rounded-full bg-slate-900/80 text-white hover:bg-rose-700"
      >
        <Trash2 className="h-3 w-3" />
      </button>
    </div>
  );
}
