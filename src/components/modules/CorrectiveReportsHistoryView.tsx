import { ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  AlertCircle,
  Camera,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Download,
  Droplets,
  ExternalLink,
  FileCheck2,
  FilePlus2,
  FileText,
  History,
  Loader2,
  Lock,
  Maximize2,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  TrendingUp,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  ACTIVITY_ARCHETYPES,
  ActivityArchetype,
  INSTITUTIONAL_META,
  TankId,
  WORK_ORDERS,
  WorkOrder,
  normalizeAssetMediaUrl,
} from '../../data/activitiesData';
import {
  ALL_COMPUTOS_METRICOS_ITEMS,
  COMPUTOS_METRICOS_CHAPTERS,
} from '../../data/computosMetricosData';
import { buildCorrectiveReportPresetFromGtec } from '../../data/gtecCorrectiveIntegration';
import { FieldStateMap } from '../../types/fieldState';
import {
  ChronologicalDailyActivityRow,
  CorrectiveActivityItem,
  CorrectiveMaintenanceReportRecord,
  CorrectivePhotoWitness,
  DailyKpiHighlightCard,
  SludgeMovementRow,
  formatM3,
  formatPctVe,
  formatYmdToSlashDate,
  formatYmdToSpanishLong,
  formatYmdToSpanishWithWeekday,
  generateCorrectiveReportPdfBlob,
  getResolvedChronologicalRows,
  getResolvedKpiHighlights,
  getSeedPhotoDataUrl,
  loadCorrectiveReportsHistory,
  saveCorrectiveReportsHistory,
} from '../../utils/correctiveReportsHistory';
import {
  ConsolidatedCorrectivePhoto,
  extractCanonicalTankCodes,
  fileToCorrectivePhotoWitness,
  gatherCorrectivePhotoWitnesses,
  generateConsolidatedCorrectiveDocxBlob,
  generateConsolidatedCorrectivePdfBlob,
  generateCorrectiveSingleDocxBlob,
} from '../../utils/correctiveConsolidatedExport';
import { fetchPdfWithOfflineCache, openPdfWithSession } from '../../utils/offlineCache';
import { OfficialLogo } from '../OfficialLogo';
import { ControlledDocHeader } from '../ControlledDocHeader';
import { HydrostaticPtsReportsPanel } from './HydrostaticPtsReportsPanel';
import { ConsolidatedTraceabilityReportPanel } from './ConsolidatedTraceabilityReportPanel';
import { DailyReportsAccessGate } from './DailyReportsAccessGate';
import { subscribeCloudStoreUpdated } from '../../utils/cloudSyncBus';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

function WitnessPhotoImg({
  photoId,
  src,
  alt,
  className,
}: {
  photoId?: string;
  src: string;
  alt: string;
  className: string;
}) {
  const primarySrc = useMemo(() => {
    const normalized = normalizeAssetMediaUrl(src);
    if (normalized) return normalized;
    return getSeedPhotoDataUrl(photoId) || '';
  }, [photoId, src]);

  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setAttempt(0);
    setFailed(false);
  }, [primarySrc]);

  const activeSrc = useMemo(() => {
    if (!primarySrc) return '';
    if (primarySrc.startsWith('data:') || primarySrc.startsWith('blob:')) {
      return primarySrc;
    }
    if (attempt === 0) return primarySrc;
    const seedSrc = getSeedPhotoDataUrl(photoId);
    if (attempt === 1 && seedSrc && seedSrc !== primarySrc) {
      return seedSrc;
    }
    const base = seedSrc || primarySrc;
    const sep = base.includes('?') ? '&' : '?';
    return `${base}${sep}cb=${attempt}`;
  }, [attempt, photoId, primarySrc]);

  if (!activeSrc || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-1.5 border border-dashed border-slate-300 px-3 text-center text-[11px] text-slate-500 ${className}`}
      >
        <Camera className="h-5 w-5 text-slate-400" />
        <span className="line-clamp-2 font-semibold text-slate-600">{alt || 'Foto testigo'}</span>
        {primarySrc && (
          <button
            type="button"
            onClick={() => {
              setFailed(false);
              setAttempt((prev) => prev + 1);
            }}
            className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-bold text-sky-700 hover:bg-sky-50"
          >
            Reintentar carga
          </button>
        )}
      </div>
    );
  }

  return (
    <img
      src={activeSrc}
      alt={alt}
      loading="lazy"
      decoding="async"
      className={className}
      onError={() => {
        if (primarySrc.startsWith('data:') || primarySrc.startsWith('blob:')) {
          const seedSrc = getSeedPhotoDataUrl(photoId);
          if (seedSrc && attempt < 1) {
            setAttempt(1);
            return;
          }
          setFailed(true);
          return;
        }
        if (attempt < 2) {
          setAttempt((prev) => prev + 1);
        } else {
          setFailed(true);
        }
      }}
    />
  );
}

interface CorrectiveReportsHistoryViewProps {
  activeUserName?: string;
  initialSection?: 'correctivo' | 'hidrostatica';
  workOrders?: WorkOrder[];
  archetypes?: ActivityArchetype[];
  fieldStateMap?: FieldStateMap;
  accessToken?: string | null;
  onAccessTokenChange?: (token: string | null) => void;
  onReportsCountChange?: (count: number) => void;
  onPopupOpenChange?: (isOpen: boolean) => void;
}

type DetailDisplayTab = 'resumen' | 'visor_pdf';

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const parts = dataUrl.split(',');
  const base64 = parts[1] ?? '';
  const binary = window.atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function CorrectiveReportsHistoryView({
  activeUserName = INSTITUTIONAL_META.residente,
  initialSection = 'correctivo',
  workOrders = WORK_ORDERS,
  archetypes = ACTIVITY_ARCHETYPES,
  fieldStateMap = {},
  accessToken: externalAccessToken,
  onAccessTokenChange,
  onReportsCountChange,
  onPopupOpenChange,
}: CorrectiveReportsHistoryViewProps) {
  const [internalAccessToken, setInternalAccessToken] = useState<string | null>(null);
  const accessToken =
    externalAccessToken !== undefined ? externalAccessToken : internalAccessToken;
  const setAccessToken = useCallback(
    (next: string | null) => {
      if (onAccessTokenChange) {
        onAccessTokenChange(next);
      }
      if (externalAccessToken === undefined) {
        setInternalAccessToken(next);
      }
    },
    [externalAccessToken, onAccessTokenChange]
  );

  const [activeSection, setActiveSection] = useState<'correctivo' | 'consolidado' | 'hidrostatica'>(initialSection);
  const [hydrostaticCount, setHydrostaticCount] = useState<number>(5);
  const [reports, setReports] = useState<CorrectiveMaintenanceReportRecord[]>(
    loadCorrectiveReportsHistory
  );

  useEffect(() => {
    setActiveSection(initialSection);
  }, [initialSection]);

  useEffect(() => {
    return subscribeCloudStoreUpdated((keys) => {
      if (keys.includes('corrective_reports')) {
        const next = loadCorrectiveReportsHistory();
        setReports(next);
        onReportsCountChange?.(next.length);
      }
    });
  }, [onReportsCountChange]);
  const [selectedId, setSelectedId] = useState<string>(
    () => loadCorrectiveReportsHistory()[0]?.id ?? ''
  );
  const [assetFilter, setAssetFilter] = useState<string>('Todos');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [detailTab, setDetailTab] = useState<DetailDisplayTab>('resumen');
  const [isNewModalOpen, setIsNewModalOpen] = useState<boolean>(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  // Consolidated Corrective Export (PDF / Word + Photographic Witnesses)
  const [consolidatedScope, setConsolidatedScope] = useState<'Todos' | TankId>('Todos');
  const [consolidatedNotes, setConsolidatedNotes] = useState<string>('');
  const [consolidatedPhotos, setConsolidatedPhotos] = useState<ConsolidatedCorrectivePhoto[]>([]);
  const [loadingPhotos, setLoadingPhotos] = useState<boolean>(false);
  const [exportingFormat, setExportingFormat] = useState<'pdf' | 'docx' | 'single_docx' | null>(null);

  // PDF viewer states
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [pdfNumPages, setPdfNumPages] = useState<number>(0);
  const [pdfCurrentPage, setPdfCurrentPage] = useState<number>(1);
  const [pdfZoomScale, setPdfZoomScale] = useState<number | 'fit'>('fit');
  const [pdfEffectiveScale, setPdfEffectiveScale] = useState<number>(1);
  const [pdfLoading, setPdfLoading] = useState<boolean>(false);
  const [pdfRendering, setPdfRendering] = useState<boolean>(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [stageWidth, setStageWidth] = useState<number>(0);

  // Official Daily Activity Report Form States (Create / Edit)
  const [editingReportId, setEditingReportId] = useState<string | null>(null);
  const [formCode, setFormCode] = useState<string>('REP-DIARIO-20261209');
  const [formRevision, setFormRevision] = useState<string>('01');
  const [formDateYmd, setFormDateYmd] = useState<string>(
    () => new Date().toISOString().slice(0, 10)
  );
  const [formContractor, setFormContractor] = useState<string>('Inversora La Experta B.G., C.A.');
  const [formAsset, setFormAsset] = useState<string>('Tanque T23-01 y Tanque T23-07');
  const [formInstallationArea, setFormInstallationArea] = useState<string>(
    'Patio de Tanques (T23-01 / T23-07)'
  );
  const [formActivityMain, setFormActivityMain] = useState<string>(
    'Mantenimiento Preventivo (Limpieza e Inspección) y Actividades Diarias'
  );
  const [formResidency, setFormResidency] = useState<string>('Ing. Danny Sánchez');
  const [formCoord, setFormCoord] = useState<string>('Ing. Samuel Gill');
  const [formPlanningSiho, setFormPlanningSiho] = useState<string>(
    'Ing. Yrania Blanco / Juan Álvarez'
  );
  const [formWeather, setFormWeather] = useState<string>('Despejado / Operativo');
  const [formKeyProgLabel, setFormKeyProgLabel] = useState<string>('Avance Clave:');
  const [formKeyProgValue, setFormKeyProgValue] = useState<string>('En ejecución');
  const [formSynthesis, setFormSynthesis] = useState<string>('');
  const [formKpiCards, setFormKpiCards] = useState<DailyKpiHighlightCard[]>([
    { value: '100%', title: 'Permisología y Charla SIHO', subtitle: 'Apertura segura de frentes', tone: 'ok' },
    { value: 'En Progreso', title: 'Actividad Principal', subtitle: 'Ejecución en frente operativo', tone: 'neutral' },
    { value: '0 m³', title: 'Control Ambiental / Lodos', subtitle: 'Disposición y acopio en orden', tone: 'neutral' },
  ]);
  const [formChronoRows, setFormChronoRows] = useState<ChronologicalDailyActivityRow[]>([]);
  const [formEnvironmentalNote, setFormEnvironmentalNote] = useState<string>('');
  const [formExtractedM3, setFormExtractedM3] = useState<string>('0');
  const [formDisposedM3, setFormDisposedM3] = useState<string>('0');
  const [formDestination, setFormDestination] = useState<string>('Palmoriche (Evacuado)');
  const [formPhotoWitnesses, setFormPhotoWitnesses] = useState<CorrectivePhotoWitness[]>([]);
  const [formAttachedPdfName, setFormAttachedPdfName] = useState<string>('');
  const [formAttachedPdfDataUrl, setFormAttachedPdfDataUrl] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [gtecPresetChapter, setGtecPresetChapter] = useState<string>('6.2');
  const [gtecPresetPartida, setGtecPresetPartida] = useState<string>('');

  const gtecPresetItems = useMemo(
    () => ALL_COMPUTOS_METRICOS_ITEMS.filter((it) => it.capituloCodigo === gtecPresetChapter),
    [gtecPresetChapter]
  );

  const handleApplyGtecPresetToReport = () => {
    const preset = buildCorrectiveReportPresetFromGtec(
      gtecPresetChapter,
      gtecPresetPartida || undefined,
      formAsset
    );
    setFormActivityMain(preset.activityMain);
    if (!formSynthesis.trim()) {
      setFormSynthesis(preset.objective);
    }
    const newRow: ChronologicalDailyActivityRow = {
      id: `chr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timeRange: new Date().toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' }),
      frontEquipment: `${formAsset.trim() || 'Tanque'}\n${preset.activityTitle}`,
      description: preset.activityDesc,
      statusAdvance: 'En proceso',
      statusTone: 'progress',
    };
    setFormChronoRows((prev) => [...prev, newRow]);
  };

  useEffect(() => {
    onReportsCountChange?.(reports.length);
  }, [reports.length, onReportsCountChange]);

  useEffect(() => {
    onPopupOpenChange?.(isNewModalOpen);
  }, [isNewModalOpen, onPopupOpenChange]);

  const assetOptions = useMemo(() => {
    const unique = new Set<string>();
    reports.forEach((r) => unique.add(r.asset));
    return ['Todos', ...Array.from(unique)];
  }, [reports]);

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return reports.filter((rep) => {
      if (assetFilter !== 'Todos' && rep.asset !== assetFilter) return false;
      if (!q) return true;
      return (
        rep.code.toLowerCase().includes(q) ||
        rep.asset.toLowerCase().includes(q) ||
        (rep.activeFrontsLabel ?? '').toLowerCase().includes(q) ||
        rep.activityMain.toLowerCase().includes(q) ||
        rep.technicalResidency.toLowerCase().includes(q) ||
        rep.managementCoord.toLowerCase().includes(q) ||
        rep.dateLabel.toLowerCase().includes(q) ||
        (rep.operationalSynthesis ?? rep.objective).toLowerCase().includes(q) ||
        (rep.chronologicalActivities ?? []).some(
          (c) =>
            c.frontEquipment.toLowerCase().includes(q) ||
            c.description.toLowerCase().includes(q) ||
            c.statusAdvance.toLowerCase().includes(q)
        ) ||
        rep.activities.some(
          (a) =>
            a.activity.toLowerCase().includes(q) || a.description.toLowerCase().includes(q)
        ) ||
        rep.sludgeMovements.some((s) => s.destination.toLowerCase().includes(q))
      );
    });
  }, [reports, assetFilter, searchQuery]);

  const selectedReport = useMemo(() => {
    const direct = filteredReports.find((r) => r.id === selectedId);
    return direct ?? filteredReports[0] ?? reports[0] ?? null;
  }, [filteredReports, reports, selectedId]);

  const totalsSummary = useMemo(() => {
    let extractedM3 = 0;
    let disposedM3 = 0;
    let remainingM3 = 0;
    let totalActivities = 0;

    reports.forEach((rep) => {
      totalActivities += rep.chronologicalActivities?.length ?? rep.activities.length;
      rep.sludgeMovements.forEach((s) => {
        if (s.kind === 'extracted') extractedM3 += s.volumeM3;
        else if (s.kind === 'disposed') disposedM3 += s.volumeM3;
        else if (s.kind === 'remaining') remainingM3 += s.volumeM3;
      });
    });

    const disposedRatioPct =
      extractedM3 > 0 ? Math.round((disposedM3 / extractedM3) * 10000) / 100 : 0;

    return {
      totalReports: reports.length,
      totalActivities,
      extractedM3,
      disposedM3,
      remainingM3,
      disposedRatioPct,
    };
  }, [reports]);

  // Automatic gathering of photographic witnesses for corrective maintenance (IndexedDB + report attachments)
  useEffect(() => {
    if (activeSection !== 'correctivo' || !accessToken) {
      setConsolidatedPhotos([]);
      setLoadingPhotos(false);
      return;
    }
    let cancelled = false;
    setLoadingPhotos(true);
    void gatherCorrectivePhotoWitnesses({
      scopeAsset: consolidatedScope,
      reports,
      workOrders,
    })
      .then((list) => {
        if (!cancelled) setConsolidatedPhotos(list);
      })
      .finally(() => {
        if (!cancelled) setLoadingPhotos(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeSection, accessToken, consolidatedScope, reports, workOrders]);

  const scopedCorrectiveOrders = useMemo(
    () =>
      workOrders.filter(
        (wo) => wo.modality === 'Preventivo' && (consolidatedScope === 'Todos' || wo.tank === consolidatedScope)
      ),
    [workOrders, consolidatedScope]
  );

  const scopedReportsCount = useMemo(() => {
    if (consolidatedScope === 'Todos') return reports.length;
    const normTarget = consolidatedScope.toUpperCase();
    const numericSuffix = normTarget.replace(/^T-/, '').toLowerCase();
    return reports.filter((r) => {
      const codes = extractCanonicalTankCodes(
        `${r.asset} ${r.activeFrontsLabel ?? ''} ${r.installationArea ?? ''}`
      );
      if (codes.includes(normTarget)) return true;
      return r.asset.toLowerCase().includes(numericSuffix);
    }).length;
  }, [reports, consolidatedScope]);

  // Measure PDF stage container width
  useEffect(() => {
    if (detailTab !== 'visor_pdf') return;
    const el = stageRef.current;
    if (!el) return;
    const updateSize = () => setStageWidth(el.clientWidth);
    updateSize();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateSize);
      return () => window.removeEventListener('resize', updateSize);
    }
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [detailTab, selectedReport?.id]);

  // Load PDF document when selectedReport changes or viewer tab opens
  useEffect(() => {
    if (activeSection !== 'correctivo' || !accessToken || !selectedReport) return;

    let cancelled = false;
    let objectUrl: string | null = null;
    let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;

    async function loadSelectedPdf() {
      if (!selectedReport) return;
      setPdfLoading(true);
      setPdfError(null);
      setPdfDoc(null);
      setPdfNumPages(0);
      setPdfCurrentPage(1);
      setPdfZoomScale('fit');

      try {
        let bytes: Uint8Array;
        let blob: Blob;

        if (selectedReport.pdfDataUrl) {
          bytes = dataUrlToUint8Array(selectedReport.pdfDataUrl);
          blob = new Blob([bytes.buffer.slice(0) as ArrayBuffer], { type: 'application/pdf' });
        } else if (selectedReport.pdfPath) {
          const { buffer } = await fetchPdfWithOfflineCache(selectedReport.pdfPath);
          blob = new Blob([buffer], { type: 'application/pdf' });
          bytes = new Uint8Array(buffer.slice(0));
        } else {
          blob = await generateCorrectiveReportPdfBlob(selectedReport);
          const arrBuf = await blob.arrayBuffer();
          bytes = new Uint8Array(arrBuf);
        }

        objectUrl = URL.createObjectURL(blob);
        loadingTask = pdfjsLib.getDocument({ data: bytes });
        const loadedDoc = await loadingTask.promise;

        if (cancelled) {
          void loadingTask.destroy();
          URL.revokeObjectURL(objectUrl);
          return;
        }

        setPdfBlobUrl(objectUrl);
        setPdfDoc(loadedDoc);
        setPdfNumPages(loadedDoc.numPages);
      } catch {
        if (!cancelled) {
          setPdfError(
            'No se pudo renderizar el archivo PDF embebido. Puede generar o descargar la copia PDF con el botón superior.'
          );
        }
      } finally {
        if (!cancelled) setPdfLoading(false);
      }
    }

    void loadSelectedPdf();

    return () => {
      cancelled = true;
      if (loadingTask) void loadingTask.destroy();
      if (objectUrl) {
        const toRevoke = objectUrl;
        window.setTimeout(() => URL.revokeObjectURL(toRevoke), 4000);
      }
    };
  }, [activeSection, accessToken, selectedReport]);

  // Render active PDF page on canvas
  useEffect(() => {
    if (detailTab !== 'visor_pdf' || !pdfDoc || !canvasRef.current) return;

    let cancelled = false;
    let renderTask: pdfjsLib.RenderTask | null = null;

    async function renderPage() {
      if (!pdfDoc || !canvasRef.current) return;
      setPdfRendering(true);
      try {
        const page = await pdfDoc.getPage(pdfCurrentPage);
        if (cancelled) return;

        const baseVp = page.getViewport({ scale: 1 });
        const availW = Math.max((stageWidth || 540) - 24, 240);
        const computedScale =
          pdfZoomScale === 'fit'
            ? Math.min(Math.max(availW / baseVp.width, 0.45), 2.1)
            : pdfZoomScale;

        setPdfEffectiveScale(computedScale);

        const viewport = page.getViewport({ scale: computedScale });
        const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, viewport.width, viewport.height);

        renderTask = page.render({ canvasContext: ctx, canvas, viewport });
        await renderTask.promise;
      } catch (err) {
        if (
          err &&
          typeof err === 'object' &&
          'name' in err &&
          (err as { name: string }).name === 'RenderingCancelledException'
        ) {
          return;
        }
      } finally {
        if (!cancelled) setPdfRendering(false);
      }
    }

    void renderPage();

    return () => {
      cancelled = true;
      if (renderTask) renderTask.cancel();
    };
  }, [detailTab, pdfDoc, pdfCurrentPage, pdfZoomScale, stageWidth]);

  const handleDownloadReportPdf = useCallback(async (report: CorrectiveMaintenanceReportRecord) => {
    const filename =
      report.pdfFilename || `${report.code}-${report.asset.replace(/\s+/g, '_')}.pdf`;

    if (report.pdfDataUrl) {
      const bytes = dataUrlToUint8Array(report.pdfDataUrl);
      const blob = new Blob([bytes.buffer.slice(0) as ArrayBuffer], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      return;
    }

    if (report.pdfPath) {
      try {
        const { buffer } = await fetchPdfWithOfflineCache(report.pdfPath);
        const blob = new Blob([buffer], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.setTimeout(() => URL.revokeObjectURL(url), 1500);
        return;
      } catch {
        // Fallback to generated official PDF below
      }
    }

    const generated = await generateCorrectiveReportPdfBlob(report);
    const url = URL.createObjectURL(generated);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  }, []);

  const handleAttachPdfFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setFormError('Seleccione un archivo en formato PDF válido.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setFormError('El archivo PDF supera el límite de 4 MB para respaldo local directo.');
      return;
    }
    setFormError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setFormAttachedPdfDataUrl(reader.result);
        setFormAttachedPdfName(file.name);
      }
    };
    reader.readAsDataURL(file);
  };

    const triggerBlobDownload = (blob: Blob, filename: string) => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1800);
    };

    const handleDownloadReportWord = useCallback(
      async (report: CorrectiveMaintenanceReportRecord) => {
        setExportingFormat('single_docx');
        try {
          const availablePhotos =
            consolidatedPhotos.length > 0
              ? consolidatedPhotos
              : await gatherCorrectivePhotoWitnesses({
                  scopeAsset: 'Todos',
                  reports,
                  workOrders,
                });
          const reportTanks = extractCanonicalTankCodes(
            `${report.asset} ${report.activeFrontsLabel ?? ''} ${report.installationArea ?? ''}`
          );
          const matchingOtPhotos = availablePhotos.filter((p) => {
            if (p.source !== 'ot_evidence') return false;
            const photoTanks = extractCanonicalTankCodes(`${p.tank} ${p.location}`);
            if (reportTanks.length > 0 && photoTanks.length > 0) {
              return photoTanks.some((pt) => reportTanks.includes(pt));
            }
            const rLower = report.asset.toLowerCase();
            const pLower = p.tank.toLowerCase();
            return pLower.includes(rLower) || rLower.includes(pLower);
          });
          const blob = await generateCorrectiveSingleDocxBlob(report, matchingOtPhotos);
          triggerBlobDownload(
            blob,
            `${report.code}-${report.asset.replace(/\s+/g, '_')}.docx`
          );
          setFeedbackMsg(`Reporte ${report.code} exportado en formato Word (.docx).`);
        } finally {
          setExportingFormat(null);
        }
      },
      [consolidatedPhotos, reports, workOrders]
    );

    const handleExportConsolidated = useCallback(
      async (format: 'pdf' | 'docx') => {
        setExportingFormat(format);
        try {
          const photos = await gatherCorrectivePhotoWitnesses({
            scopeAsset: consolidatedScope,
            reports,
            workOrders,
          });
          setConsolidatedPhotos(photos);

          const payload = {
            scopeAsset: consolidatedScope,
            reports,
            workOrders,
            archetypes,
            fieldStateMap,
            photos,
            generatedByName: INSTITUTIONAL_META.planificador,
            notesSummary: consolidatedNotes,
          };

          const dateTag = new Date().toISOString().slice(0, 10);
          const scopeTag = consolidatedScope === 'Todos' ? 'Campana_T23' : consolidatedScope;
          if (format === 'pdf') {
            const blob = await generateConsolidatedCorrectivePdfBlob(payload);
            triggerBlobDownload(blob, `Informe-Consolidado-Preventivo-${scopeTag}-${dateTag}.pdf`);
            setFeedbackMsg(
              `Informe consolidado preventivo PDF generado (${photos.length} testigos fotográficos incluidos).`
            );
          } else {
            const blob = await generateConsolidatedCorrectiveDocxBlob(payload);
            triggerBlobDownload(blob, `Informe-Consolidado-Preventivo-${scopeTag}-${dateTag}.docx`);
            setFeedbackMsg(
              `Informe consolidado preventivo Word (.docx) generado (${photos.length} testigos fotográficos incluidos).`
            );
          }
        } finally {
          setExportingFormat(null);
        }
      },
      [consolidatedScope, reports, workOrders, archetypes, fieldStateMap, consolidatedNotes]
    );

    const handleAttachPhotoToSelectedReport = useCallback(
      async (e: ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(e.target.files ?? []);
        e.target.value = '';
        if (files.length === 0) return;
        const target = selectedReport ?? reports[0];
        if (!target) return;

        const added: CorrectivePhotoWitness[] = [];
        for (const file of files) {
          const converted = await fileToCorrectivePhotoWitness(file, {
            title: file.name.replace(/\.[^.]+$/, ''),
            description: `Testigo fotográfico de mantenimiento preventivo (limpieza e inspección) en ${target.asset}.`,
            location: target.fieldEvidence.front || target.asset,
          });
          if (converted) added.push(converted);
        }

        if (added.length === 0) return;

        const next = reports.map((r) =>
          r.id === target.id
            ? {
                ...r,
                photoWitnesses: [...(r.photoWitnesses ?? []), ...added],
                updatedAt: new Date().toISOString(),
              }
            : r
        );
        setReports(next);
        saveCorrectiveReportsHistory(next);
        setFeedbackMsg(
          `Se anexaron ${added.length} testigo(s) fotográfico(s) al reporte ${target.code}.`
        );
      },
      [reports, selectedReport]
    );

    const handleRemovePhotoFromReport = useCallback(
      (reportId: string, witnessId: string) => {
        const next = reports.map((r) =>
          r.id === reportId
            ? {
                ...r,
                photoWitnesses: (r.photoWitnesses ?? []).filter((w) => w.id !== witnessId),
                updatedAt: new Date().toISOString(),
              }
            : r
        );
        setReports(next);
        saveCorrectiveReportsHistory(next);
      },
      [reports]
    );

    const handleAttachFormPhotos = async (e: ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(e.target.files ?? []);
      e.target.value = '';
      if (files.length === 0) return;
      const convertedList: CorrectivePhotoWitness[] = [];
      for (const file of files) {
        const w = await fileToCorrectivePhotoWitness(file, {
          title: file.name.replace(/\.[^.]+$/, ''),
          description: 'Registro fotográfico de actividad ejecutada en frente de obra.',
          location: formAsset.trim() || 'Tanque T23-01',
        });
        if (w) convertedList.push(w);
      }
      if (convertedList.length > 0) {
        setFormPhotoWitnesses((prev) => [...prev, ...convertedList]);
      }
    };

    const handleOpenNewModal = () => {
    const today = new Date().toISOString().slice(0, 10);
    const compactDate = today.replace(/-/g, '');
    setEditingReportId(null);
    setFormCode(`REP-DIARIO-${compactDate}`);
    setFormRevision('01');
    setFormDateYmd(today);
    setFormContractor('Inversora La Experta B.G., C.A.');
    setFormAsset('Tanque T23-01 y Tanque T23-07');
    setFormInstallationArea('Patio de Tanques (T23-01 / T23-07)');
    setFormActivityMain('Mantenimiento Preventivo (Limpieza e Inspección) y Actividades Diarias');
    setFormResidency('Ing. Danny Sánchez');
    setFormCoord('Ing. Samuel Gill');
    setFormPlanningSiho('Ing. Yrania Blanco / Juan Álvarez');
    setFormWeather('Despejado / Operativo');
    setFormKeyProgLabel('Avance Clave:');
    setFormKeyProgValue('En ejecución');
    setFormSynthesis(
      `Durante la jornada del ${formatYmdToSpanishWithWeekday(today).toLowerCase()} se ejecutaron actividades de mantenimiento e inspección en los frentes operativos activos bajo control SIHO.`
    );
    setFormKpiCards([
      {
        value: '100%',
        title: 'Permisología y Charla SIHO',
        subtitle: 'Apertura de jornada y EPP completo',
        tone: 'ok',
      },
      {
        value: 'En Proceso',
        title: 'Ejecución Mecánica / Saneamiento',
        subtitle: 'Frentes de trabajo activos',
        tone: 'neutral',
      },
      {
        value: '0 m³ / 0 m³',
        title: 'Control de Lodos y Ambiente',
        subtitle: 'Disposición y acopio verificado',
        tone: 'neutral',
      },
    ]);
    setFormChronoRows([
      {
        id: `chr-${Date.now()}-1`,
        timeRange: '07:40 a. m.',
        frontEquipment: 'General / SIHO',
        description:
          'Apertura de permisos de trabajo y charla diaria de Seguridad y Salud Laboral enfocada en prevención de accidentes en obra y condiciones seguras de trabajo.',
        statusAdvance: 'Completado',
        statusTone: 'ok',
      },
      {
        id: `chr-${Date.now()}-2`,
        timeRange: '09:00 a. m.\n11:30 a. m.',
        frontEquipment: 'Tanque T23-01\nFrente Operativo',
        description:
          'Ejecución de actividades programadas en frente de obra con verificación de supervisión técnica.',
        statusAdvance: 'En proceso',
        statusTone: 'progress',
      },
    ]);
    setFormEnvironmentalNote(
      'Se mantiene el acopio ordenado de materiales y residuos, cumpliendo los lineamientos de Ambiente y SIHO para la continuidad operativa de la próxima jornada.'
    );
    setFormExtractedM3('0');
    setFormDisposedM3('0');
    setFormDestination('Palmoriche (Evacuado)');
    setFormPhotoWitnesses([]);
    setFormAttachedPdfName('');
    setFormAttachedPdfDataUrl('');
    setFormError(null);
    setIsNewModalOpen(true);
  };

  const handleOpenEditModal = (report: CorrectiveMaintenanceReportRecord) => {
    setEditingReportId(report.id);
    setFormCode(report.code);
    setFormRevision(report.revision);
    setFormDateYmd(report.dateYmd);
    setFormContractor(report.contractor || 'Inversora La Experta B.G., C.A.');
    setFormAsset(report.activeFrontsLabel || report.asset);
    setFormInstallationArea(report.installationArea || report.fieldEvidence.front || report.asset);
    setFormActivityMain(report.activityMain);
    setFormResidency(report.technicalResidency);
    setFormCoord(report.managementCoord);
    setFormPlanningSiho(report.planningSihoLabel || report.plannerCoord || 'Ing. Yrania Blanco / Juan Álvarez');
    setFormWeather(report.weatherCondition || 'Despejado / Operativo');
    setFormKeyProgLabel(report.keyProgressLabel || 'Avance Clave:');
    setFormKeyProgValue(report.keyProgressValue || report.activityMain);
    setFormSynthesis(report.operationalSynthesis || report.objective);
    const resolvedKpis = getResolvedKpiHighlights(report);
    setFormKpiCards([
      resolvedKpis[0] ?? { value: '-', title: 'Indicador 1', subtitle: '', tone: 'neutral' },
      resolvedKpis[1] ?? { value: '-', title: 'Indicador 2', subtitle: '', tone: 'neutral' },
      resolvedKpis[2] ?? { value: '-', title: 'Indicador 3', subtitle: '', tone: 'neutral' },
    ]);
    setFormChronoRows(getResolvedChronologicalRows(report));
    setFormEnvironmentalNote(
      report.environmentalContinuityNote || report.fieldEvidence.sihoConditions || ''
    );
    const ext = report.sludgeMovements.find((s) => s.kind === 'extracted')?.volumeM3 ?? 0;
    const disp = report.sludgeMovements.find((s) => s.kind === 'disposed')?.volumeM3 ?? 0;
    const dest = report.sludgeMovements.find((s) => s.kind === 'disposed')?.destination ?? 'Palmoriche (Evacuado)';
    setFormExtractedM3(String(ext));
    setFormDisposedM3(String(disp));
    setFormDestination(dest);
    setFormPhotoWitnesses(report.photoWitnesses ?? []);
    setFormAttachedPdfName(report.pdfDataUrl ? report.pdfFilename ?? '' : '');
    setFormAttachedPdfDataUrl(report.pdfDataUrl ?? '');
    setFormError(null);
    setIsNewModalOpen(true);
  };

  const handleAddChronoRow = () => {
    setFormChronoRows((prev) => [
      ...prev,
      {
        id: `chr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timeRange: '08:00 a. m.',
        frontEquipment: formAsset.trim() || 'Tanque T23-01',
        description: '',
        statusAdvance: 'Completado',
        statusTone: 'ok',
      },
    ]);
  };

  const handleUpdateChronoRow = (
    rowId: string,
    patch: Partial<ChronologicalDailyActivityRow>
  ) => {
    setFormChronoRows((prev) =>
      prev.map((row) => (row.id === rowId ? { ...row, ...patch } : row))
    );
  };

  const handleRemoveChronoRow = (rowId: string) => {
    setFormChronoRows((prev) => prev.filter((row) => row.id !== rowId));
  };

  const buildReportFromForm = (): CorrectiveMaintenanceReportRecord | null => {
    if (!formCode.trim() || !formAsset.trim()) {
      setFormError('Ingrese al menos el código del reporte y los frentes activos.');
      return null;
    }
    const cleanChronoRows = formChronoRows.filter(
      (r) => r.timeRange.trim() || r.frontEquipment.trim() || r.description.trim()
    );
    if (cleanChronoRows.length === 0) {
      setFormError('Agregue al menos una fila en el desglose cronológico de actividades.');
      return null;
    }

    const ext = Math.max(0, Number.parseFloat(formExtractedM3) || 0);
    const disp = Math.max(
      0,
      Math.min(ext > 0 ? ext : Number.MAX_SAFE_INTEGER, Number.parseFloat(formDisposedM3) || 0)
    );
    const rem = Math.max(0, Math.round((ext - disp) * 100) / 100);
    const dispPct = ext > 0 ? Math.round((disp / ext) * 10000) / 100 : 0;
    const remPct = ext > 0 ? Math.round((rem / ext) * 10000) / 100 : 0;

    const derivedActivities: CorrectiveActivityItem[] = cleanChronoRows.map((row, idx) => {
      const pctMatch = row.statusAdvance.match(/(\d{1,3})\s*%/);
      const parsedPct = pctMatch ? Math.min(100, Number.parseInt(pctMatch[1], 10)) : null;
      const isComplete = row.statusAdvance.toLowerCase().includes('complet');
      return {
        item: String(idx + 1).padStart(2, '0'),
        activity: `${row.frontEquipment.replace(/\n/g, ' · ')} (${row.timeRange.replace(/\n/g, ' - ')})`,
        description: row.description,
        statusLabel: row.statusAdvance,
        progressPct: parsedPct ?? (isComplete ? 100 : 75),
      };
    });

    const sludgeMovements: SludgeMovementRow[] =
      ext > 0 || disp > 0
        ? [
            {
              concept: `Total de lodos extraídos de ${formAsset.trim()} y drenados a la fosa`,
              volumeM3: ext,
              percentagePct: ext > 0 ? 100 : 0,
              destination: 'Fosa de Contención (Total Extraído)',
              kind: 'extracted',
            },
            {
              concept: 'Total de lodos enviados a disposición final',
              volumeM3: disp,
              percentagePct: dispPct,
              destination: formDestination.trim() || 'Palmoriche (Evacuado)',
              kind: 'disposed',
            },
            {
              concept: 'Total de lodos remanentes por transportar a disposición final',
              volumeM3: rem,
              percentagePct: remPct,
              destination: 'En Fosa (Pendiente de Traslado)',
              kind: 'remaining',
            },
          ]
        : [];

    const slashDate = formatYmdToSlashDate(formDateYmd);
    const longDate = formatYmdToSpanishLong(formDateYmd);
    const nowIso = new Date().toISOString();
    const existing = editingReportId ? reports.find((r) => r.id === editingReportId) : undefined;

    return {
      id: existing?.id ?? `rep-daily-${Date.now()}`,
      code: formCode.trim().toUpperCase(),
      revision: formRevision.trim() || '01',
      dateYmd: formDateYmd,
      dateLabel: slashDate,
      executionDateLong: longDate,
      asset: formAsset.trim(),
      contractor: formContractor.trim() || 'Inversora La Experta B.G., C.A.',
      activityMain: formActivityMain.trim() || 'Mantenimiento Preventivo (Limpieza e Inspección) y Actividades Diarias',
      technicalResidency: formResidency.trim() || activeUserName,
      managementCoord: formCoord.trim() || 'Ing. Samuel Gill',
      plannerCoord: INSTITUTIONAL_META.planificador,
      objective: formSynthesis.trim() || 'Reporte diario de actividades de mantenimiento.',
      useOfficialDailyFormat: true,
      reportTitle: 'REPORTE DIARIO DE ACTIVIDADES DE MANTENIMIENTO',
      activeFrontsLabel: formAsset.trim(),
      installationArea: formInstallationArea.trim() || formAsset.trim(),
      planningSihoLabel: formPlanningSiho.trim() || INSTITUTIONAL_META.planificador,
      weatherCondition: formWeather.trim() || 'Operación en sitio',
      keyProgressLabel: formKeyProgLabel.trim() || 'Avance Clave:',
      keyProgressValue: formKeyProgValue.trim() || 'En ejecución',
      operationalSynthesis: formSynthesis.trim(),
      kpiHighlights: formKpiCards.slice(0, 3),
      chronologicalActivities: cleanChronoRows,
      environmentalContinuityNote: formEnvironmentalNote.trim(),
      technicalInventory: existing?.technicalInventory,
      includeApprovalSignatures: existing?.includeApprovalSignatures,
      referencePdfPath: existing?.referencePdfPath,
      activities: derivedActivities,
      sludgeMovements,
      fieldEvidence: {
        front: formInstallationArea.trim() || formAsset.trim(),
        observedActivity:
          cleanChronoRows[cleanChronoRows.length - 1]?.description || formSynthesis.trim(),
        sihoConditions: formEnvironmentalNote.trim() || 'Permisos de trabajo y charla SIHO vigentes.',
        recordDateLabel: slashDate,
        caption: `Reporte Diario — ${formAsset.trim()} (${slashDate})`,
      },
      photoWitnesses: formPhotoWitnesses,
      pdfDataUrl: formAttachedPdfDataUrl || undefined,
      pdfFilename:
        formAttachedPdfName ||
        `${formCode.trim()}-${formAsset.trim().replace(/[^A-Za-z0-9_-]+/g, '_')}.pdf`,
      isOfficialSeed: existing?.isOfficialSeed ?? false,
      seedVersion: existing?.seedVersion,
      createdAt: existing?.createdAt ?? nowIso,
      updatedAt: nowIso,
    };
  };

  const handleSaveReportRecord = async (afterSave?: 'pdf' | 'docx') => {
    const built = buildReportFromForm();
    if (!built) return;

    const next = editingReportId
      ? reports.map((r) => (r.id === built.id ? built : r))
      : [built, ...reports];
    setReports(next);
    saveCorrectiveReportsHistory(next);
    setSelectedId(built.id);
    setIsNewModalOpen(false);
    setFeedbackMsg(
      editingReportId
        ? `Reporte diario ${built.code} actualizado en el historial.`
        : `Reporte diario ${built.code} registrado y guardado en el historial oficial.`
    );

    if (afterSave === 'pdf') {
      await handleDownloadReportPdf(built);
    } else if (afterSave === 'docx') {
      await handleDownloadReportWord(built);
    }
  };

  const handleCreateReportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void handleSaveReportRecord();
  };

  const handleDeleteCustomReport = (id: string) => {
    const target = reports.find((r) => r.id === id);
    if (!target || target.isOfficialSeed) return;
    const next = reports.filter((r) => r.id !== id);
    setReports(next);
    saveCorrectiveReportsHistory(next);
    if (selectedId === id) {
      setSelectedId(next[0]?.id ?? '');
    }
    setFeedbackMsg(`Reporte ${target.code} eliminado del historial local.`);
  };

  return (
    <div className="min-w-0 space-y-5">
      {/* Top Reports Sub-Module Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-2.5 sm:px-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveSection('correctivo')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-bold transition-colors ${
              activeSection === 'correctivo'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            <span>Reportes Diarios y Movimiento de Lodos ({reports.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSection('consolidado')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-bold transition-colors ${
              activeSection === 'consolidado'
                ? 'bg-[#0F375F] text-white'
                : 'bg-amber-50 text-amber-950 hover:bg-amber-100 border border-amber-200'
            }`}
          >
            <TrendingUp className="h-3.5 w-3.5" />
            <span>Reporte Consolidado de Trazabilidad</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSection('hidrostatica')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-bold transition-colors ${
              activeSection === 'hidrostatica'
                ? 'bg-sky-700 text-white'
                : 'bg-sky-50 text-sky-900 hover:bg-sky-100'
            }`}
          >
            <Droplets className="h-3.5 w-3.5" />
            <span>Pruebas Hidrostáticas PTS — PDF / Word + Testigos ({hydrostaticCount})</span>
          </button>
        </div>
        <span className="text-[11px] font-medium text-slate-500">
          Planta Guatire · Techo Flotante T 23-03 a T 23-07 y Campaña
        </span>
      </div>

      {activeSection === 'hidrostatica' ? (
        <HydrostaticPtsReportsPanel
          activeUserName={activeUserName}
          onPopupOpenChange={onPopupOpenChange}
          onCountChange={setHydrostaticCount}
        />
      ) : activeSection === 'consolidado' ? (
        <DailyReportsAccessGate
          accessToken={accessToken}
          onAccessTokenChange={setAccessToken}
        >
          <ConsolidatedTraceabilityReportPanel
            reports={reports}
            onSelectReport={(reportId) => {
              setSelectedId(reportId);
              setActiveSection('correctivo');
              setDetailTab('resumen');
            }}
          />
        </DailyReportsAccessGate>
      ) : (
        <DailyReportsAccessGate
          accessToken={accessToken}
          onAccessTokenChange={setAccessToken}
        >
      {/* Executive Header & Action Strip */}
      <section className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-start gap-3 sm:items-center">
            <OfficialLogo className="h-10 w-auto" frameClassName="px-1.5 py-0.5" />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                  <History className="h-4 w-4 text-sky-700" />
                  Historial de Reportes de Mantenimiento Preventivo
                </span>
                <span aria-hidden="true">·</span>
                <span>Inversora La Experta B.G., C.A.</span>
                <span aria-hidden="true">·</span>
                <span>Control SIHO-A y Movimiento de Lodos</span>
              </div>
              <p className="text-xs text-slate-600">
                Repositorio cronológico de reportes diarios de mantenimiento preventivo (limpieza e inspección), saneamiento,
                seguridad SIHO-A y balance volumétrico de lodos con respaldo PDF integrado.
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setIsNewModalOpen(false);
                setDetailTab('resumen');
                setConsolidatedPhotos([]);
                setPdfDoc(null);
                setFeedbackMsg(null);
                setAccessToken(null);
              }}
              title="Bloquear Reportes Diarios y volver a solicitar la clave"
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-rose-400 hover:bg-rose-50 hover:text-rose-800"
            >
              <Lock className="h-3.5 w-3.5 text-slate-600" />
              Bloquear
            </button>
            <button
              type="button"
              onClick={handleOpenNewModal}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-sky-700 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-sky-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Nuevo Reporte Diario Oficial
            </button>
          </div>
        </div>

        {feedbackMsg && (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
            <span>{feedbackMsg}</span>
            <button
              type="button"
              onClick={() => setFeedbackMsg(null)}
              className="font-semibold text-emerald-800 hover:underline"
            >
              Ocultar
            </button>
          </div>
        )}

        {/* Consolidated Quantitative Summary */}
        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-200 pt-4 sm:grid-cols-4">
          <div>
            <div className="text-[11px] font-medium text-slate-500">Reportes Anexados</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-slate-900 tabular-nums">
              {totalsSummary.totalReports}
            </div>
            <div className="text-[11px] text-slate-600 tabular-nums">
              {totalsSummary.totalActivities} actividades registradas
            </div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500">Lodos Extraídos a Fosa</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-slate-900 tabular-nums">
              {formatM3(totalsSummary.extractedM3)}
            </div>
            <div className="text-[11px] text-slate-600">Fosa de Contención (100,00 %)</div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500">Enviados a Disposición</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-emerald-700 tabular-nums">
              {formatM3(totalsSummary.disposedM3)}
            </div>
            <div className="font-mono text-[11px] text-emerald-800 tabular-nums">
              {formatPctVe(totalsSummary.disposedRatioPct)} evacuado (Palmoriche)
            </div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500">Remanente por Trasladar</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-amber-700 tabular-nums">
              {formatM3(totalsSummary.remainingM3)}
            </div>
            <div className="text-[11px] text-amber-800">En fosa pendiente de traslado</div>
          </div>
        </div>
      </section>

      {/* Automatic Consolidated Corrective Maintenance Generator (PDF / Word + Photo Witnesses) */}
      <section className="rounded-lg border border-sky-200 bg-gradient-to-br from-sky-50/80 via-white to-slate-50 p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded bg-sky-700 px-2 py-0.5 text-[11px] font-bold text-white">
                <Sparkles className="h-3.5 w-3.5" />
                Generador Automático Consolidado Preventivo
              </span>
              <span className="text-[11px] font-semibold text-slate-700">
                Planificadora Principal: {INSTITUTIONAL_META.planificador}
              </span>
            </div>
            <p className="text-xs text-slate-600">
              Consolida automáticamente las OT Preventivas (Limpieza e Inspección) en campo, reportes diarios de movimiento de lodos y testigos fotográficos capturados, exportando en formato oficial PDF o Word (.docx).
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-sky-600 hover:text-sky-700">
              <Camera className="h-3.5 w-3.5 text-sky-700" />
              <span>Adjuntar Testigo Fotográfico</span>
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => {
                  void handleAttachPhotoToSelectedReport(e);
                }}
                className="hidden"
              />
            </label>
            <button
              type="button"
              disabled={exportingFormat !== null}
              onClick={() => void handleExportConsolidated('pdf')}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
            >
              {exportingFormat === 'pdf' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileText className="h-3.5 w-3.5" />
              )}
              <span>Exportar PDF Consolidado</span>
            </button>
            <button
              type="button"
              disabled={exportingFormat !== null}
              onClick={() => void handleExportConsolidated('docx')}
              className="inline-flex items-center gap-1.5 rounded-md bg-sky-700 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-sky-800 disabled:opacity-60"
            >
              {exportingFormat === 'docx' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileCheck2 className="h-3.5 w-3.5" />
              )}
              <span>Exportar Word (.docx)</span>
            </button>
          </div>
        </div>

        <div className="mt-3.5 grid grid-cols-1 gap-3 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <label className="block text-[11px] font-semibold text-slate-700">
              Alcance del Informe Consolidado
              <select
                value={consolidatedScope}
                onChange={(e) => setConsolidatedScope(e.target.value as 'Todos' | TankId)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-sky-600 focus:outline-none"
              >
                <option value="Todos">Todos los Tanques (T-23-01 a T-23-08)</option>
                {INSTITUTIONAL_META.tanques.map((tId) => (
                  <option key={tId} value={tId}>
                    Tanque {tId}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="lg:col-span-8">
            <label className="block text-[11px] font-semibold text-slate-700">
              Resumen Ejecutivo / Observaciones para el Informe (opcional)
              <input
                type="text"
                value={consolidatedNotes}
                onChange={(e) => setConsolidatedNotes(e.target.value)}
                placeholder="Ej. Consolidación de saneamiento, extracción de lodos y hallazgos mecánicos según programación."
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
              />
            </label>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-sky-200/70 pt-3 text-xs">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-700 tabular-nums">
            <span>
              <strong className="text-slate-900">{scopedCorrectiveOrders.length}</strong> OT Preventivas en alcance
            </span>
            <span>
              <strong className="text-slate-900">{scopedReportsCount}</strong> Reportes diarios
            </span>
            <span>
              <strong className="text-sky-800">{consolidatedPhotos.length}</strong> Testigos fotográficos detectados
            </span>
            {loadingPhotos && (
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                <Loader2 className="h-3 w-3 animate-spin" />
                Escaneando galería...
              </span>
            )}
          </div>
          <span className="text-[11px] text-slate-500">
            Estructura estandarizada: Identificación · OT Preventivas · Lodos · Matriz Fotográfica · 4 Firmas
          </span>
        </div>

        {consolidatedPhotos.length > 0 && (
          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
            {consolidatedPhotos.slice(0, 6).map((p) => (
              <div
                key={p.id}
                className="overflow-hidden rounded-md border border-slate-200 bg-white"
              >
                <WitnessPhotoImg
                  photoId={p.id}
                  src={p.dataUrl}
                  alt={p.title}
                  className="h-24 w-full bg-slate-50 object-contain"
                />
                <div className="p-1.5">
                  <div className="truncate text-[10px] font-bold text-slate-900">
                    {p.otCode ? `[${p.otCode}] ` : ''}
                    {p.title}
                  </div>
                  <div className="truncate text-[9px] text-slate-500">{p.tank}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Master-Detail History Explorer */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left List Column */}
        <aside className="min-w-0 space-y-3 lg:col-span-4">
          <div className="rounded-lg border border-slate-200 bg-white p-3.5">
            <div className="space-y-2.5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar código, tanque, lodos..."
                  className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-1">
                {assetOptions.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setAssetFilter(opt)}
                    className={`rounded px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      assetFilter === opt
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-3 divide-y divide-slate-200 border-t border-slate-200">
              {filteredReports.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  No se encontraron reportes con los filtros actuales.
                </div>
              ) : (
                filteredReports.map((rep) => {
                  const isActive = selectedReport?.id === rep.id;
                  const disposedRow = rep.sludgeMovements.find((s) => s.kind === 'disposed');
                  return (
                    <button
                      key={rep.id}
                      type="button"
                      onClick={() => setSelectedId(rep.id)}
                      className={`flex w-full flex-col gap-1 px-2.5 py-3 text-left transition-colors ${
                        isActive ? 'bg-sky-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-sky-800">
                          {rep.code}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                          {rep.dateLabel}
                        </span>
                      </div>
                      <div className="text-xs font-semibold text-slate-900">
                        {rep.asset} · {rep.activityMain}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-600 tabular-nums">
                        <span>Rev. {rep.revision}</span>
                        <span aria-hidden="true">·</span>
                        <span>{rep.technicalResidency}</span>
                        {disposedRow && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-emerald-700">
                              {formatPctVe(disposedRow.percentagePct)} lodos evacuados
                            </span>
                          </>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </aside>

        {/* Right Inspector Column */}
        <section className="min-w-0 lg:col-span-8">
          {!selectedReport ? (
            <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
              Seleccione un reporte para visualizar su detalle técnico y PDF adjunto.
            </div>
          ) : (
            <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
              {/* Report Title & Controls Header */}
              <div className="border-b border-slate-200 px-4 py-4 sm:px-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 tabular-nums">
                      <span className="font-mono font-bold text-sky-800">
                        {selectedReport.code}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Revisión {selectedReport.revision}</span>
                      <span aria-hidden="true">·</span>
                      <span>Fecha: {selectedReport.dateLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-slate-800">
                        {selectedReport.asset}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900">
                      {selectedReport.reportTitle || 'Reporte Diario de Actividades de Mantenimiento'}
                    </h3>
                    <p className="text-xs leading-relaxed text-slate-600">
                      <strong className="text-slate-800">Frentes Activos:</strong>{' '}
                      {selectedReport.activeFrontsLabel || selectedReport.asset} ·{' '}
                      {formatYmdToSpanishWithWeekday(selectedReport.dateYmd)}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenEditModal(selectedReport)}
                      className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-sky-600 hover:text-sky-700"
                    >
                      <Pencil className="h-3.5 w-3.5 text-sky-700" />
                      Editar Campos
                    </button>
                    {pdfBlobUrl && (
                      <a
                        href={pdfBlobUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-sky-600 hover:text-sky-700"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Abrir PDF
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleDownloadReportPdf(selectedReport)}
                      className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Descargar PDF
                    </button>
                    <button
                      type="button"
                      disabled={exportingFormat === 'single_docx'}
                      onClick={() => void handleDownloadReportWord(selectedReport)}
                      className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-sky-800 disabled:opacity-60"
                    >
                      {exportingFormat === 'single_docx' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <FileCheck2 className="h-3.5 w-3.5" />
                      )}
                      Descargar Word (.docx)
                    </button>
                    {!selectedReport.isOfficialSeed && (
                      <button
                        type="button"
                        onClick={() => handleDeleteCustomReport(selectedReport.id)}
                        title="Eliminar este reporte personalizado"
                        className="inline-flex shrink-0 items-center gap-1 rounded-md border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* View Mode Tabs: Structured Official Format vs PDF */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                    <button
                      type="button"
                      onClick={() => setDetailTab('resumen')}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        detailTab === 'resumen'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <ClipboardCheck className="h-3.5 w-3.5 text-sky-700" />
                      Formato Oficial Estructurado
                    </button>
                    <button
                      type="button"
                      onClick={() => setDetailTab('visor_pdf')}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        detailTab === 'visor_pdf'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <FileText className="h-3.5 w-3.5 text-sky-700" />
                      Vista Previa PDF {pdfNumPages > 0 ? `(${pdfNumPages} págs.)` : ''}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    {selectedReport.referencePdfPath && (
                      <button
                        type="button"
                        onClick={() => {
                          void openPdfWithSession(
                            selectedReport.referencePdfPath!,
                            selectedReport.pdfFilename || 'Reporte_Base_SGM.pdf'
                          );
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 hover:underline"
                      >
                        <ExternalLink className="h-3 w-3" />
                        Ver PDF Base Anexado
                      </button>
                    )}
                    <span className="text-[11px] font-medium text-slate-500">
                      {selectedReport.isOfficialSeed
                        ? 'Formato oficial de jornada diaria'
                        : 'Registro diario guardado localmente'}
                    </span>
                  </div>
                </div>
              </div>

              {detailTab === 'resumen' ? (
                <div className="space-y-6 p-4 sm:p-6">
                  {/* Institutional Document Header matching Official PDF */}
                  <ControlledDocHeader
                    companyName={selectedReport.contractor || 'INVERSORA LA EXPERTA B.G., C.A.'}
                    title={selectedReport.reportTitle || 'REPORTE DIARIO DE ACTIVIDADES DE MANTENIMIENTO'}
                    subtitle={
                      <>
                        Frentes Activos:{' '}
                        <strong className="font-semibold text-slate-800">
                          {selectedReport.activeFrontsLabel || selectedReport.asset}
                        </strong>{' '}
                        | Fecha:{' '}
                        <strong className="font-semibold text-slate-800">
                          {formatYmdToSpanishWithWeekday(selectedReport.dateYmd)}
                        </strong>
                      </>
                    }
                    documentCode={selectedReport.code}
                    revision={selectedReport.revision || '01'}
                    issueDateLabel={formatYmdToSlashDate(selectedReport.dateYmd)}
                  />

                  {/* Section 1: 1. DATOS GENERALES Y RESUMEN EJECUTIVO */}
                  <div className="space-y-4">
                    <h4 className="border-b border-slate-300 pb-1 text-xs font-extrabold uppercase tracking-wider text-slate-900">
                      1. DATOS GENERALES Y RESUMEN EJECUTIVO
                    </h4>

                    <div className="overflow-x-auto rounded border border-slate-300">
                      <table className="w-full min-w-[560px] border-collapse text-left text-xs">
                        <tbody className="divide-y divide-slate-200">
                          <tr>
                            <th className="w-40 bg-slate-100 px-3 py-2 font-bold text-slate-800">
                              Empresa Ejecutora:
                            </th>
                            <td className="px-3 py-2 text-slate-900">
                              {selectedReport.contractor}
                            </td>
                            <th className="w-40 border-l border-slate-200 bg-slate-100 px-3 py-2 font-bold text-slate-800">
                              Fecha de Jornada:
                            </th>
                            <td className="px-3 py-2 text-slate-900">
                              {selectedReport.executionDateLong}
                            </td>
                          </tr>
                          <tr>
                            <th className="bg-slate-100 px-3 py-2 font-bold text-slate-800">
                              Instalación / Área:
                            </th>
                            <td className="px-3 py-2 text-slate-900">
                              {selectedReport.installationArea ||
                                selectedReport.fieldEvidence.front ||
                                selectedReport.asset}
                            </td>
                            <th className="border-l border-slate-200 bg-slate-100 px-3 py-2 font-bold text-slate-800">
                              Ing. Residente:
                            </th>
                            <td className="px-3 py-2 text-slate-900">
                              {selectedReport.technicalResidency}
                            </td>
                          </tr>
                          <tr>
                            <th className="bg-slate-100 px-3 py-2 font-bold text-slate-800">
                              Gerencia Operaciones:
                            </th>
                            <td className="px-3 py-2 text-slate-900">
                              {selectedReport.managementCoord}
                            </td>
                            <th className="border-l border-slate-200 bg-slate-100 px-3 py-2 font-bold text-slate-800">
                              Planificación / SIHO:
                            </th>
                            <td className="px-3 py-2 text-slate-900">
                              {selectedReport.planningSihoLabel ||
                                selectedReport.plannerCoord ||
                                INSTITUTIONAL_META.planificador}
                            </td>
                          </tr>
                          <tr>
                            <th className="bg-slate-100 px-3 py-2 font-bold text-slate-800">
                              Condición Climática:
                            </th>
                            <td className="px-3 py-2 text-slate-900">
                              {selectedReport.weatherCondition || 'Operación diurna en sitio'}
                            </td>
                            <th className="border-l border-slate-200 bg-slate-100 px-3 py-2 font-bold text-slate-800">
                              {selectedReport.keyProgressLabel || 'Actividad Principal:'}
                            </th>
                            <td className="px-3 py-2 font-semibold text-slate-900">
                              {selectedReport.keyProgressValue || selectedReport.activityMain}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>

                    <p className="text-xs leading-relaxed text-slate-800">
                      <strong className="font-bold text-slate-950">Síntesis Operativa:</strong>{' '}
                      {selectedReport.operationalSynthesis || selectedReport.objective}
                    </p>

                    <div className="grid grid-cols-1 divide-y divide-slate-300 overflow-hidden rounded border border-slate-300 bg-slate-50 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                      {getResolvedKpiHighlights(selectedReport).map((card, idx) => (
                        <div key={`${card.title}-${idx}`} className="px-4 py-3 text-center">
                          <div
                            className={`text-lg font-extrabold tabular-nums ${
                              card.tone === 'alert'
                                ? 'text-red-700'
                                : card.tone === 'ok'
                                  ? 'text-emerald-700'
                                  : 'text-slate-900'
                            }`}
                          >
                            {card.value}
                          </div>
                          <div className="mt-0.5 text-xs font-bold text-slate-800">{card.title}</div>
                          <div className="mt-0.5 text-[11px] text-slate-500">{card.subtitle}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Section 2: 2. DESGLOSE CRONOLÓGICO DE ACTIVIDADES Y AVANCES */}
                  <div className="space-y-3">
                    <h4 className="border-b border-slate-300 pb-1 text-xs font-extrabold uppercase tracking-wider text-slate-900">
                      2. DESGLOSE CRONOLÓGICO DE ACTIVIDADES Y AVANCES
                    </h4>

                    <div className="overflow-x-auto rounded border border-slate-300">
                      <table className="w-full min-w-[620px] border-collapse text-left text-xs">
                        <thead>
                          <tr className="bg-neutral-900 text-[11px] font-bold text-white">
                            <th className="w-28 border-r border-neutral-700 px-3 py-2.5 text-center">
                              Hora
                            </th>
                            <th className="w-36 border-r border-neutral-700 px-3 py-2.5 text-center">
                              Frente / Equipo
                            </th>
                            <th className="border-r border-neutral-700 px-3 py-2.5">
                              Descripción de la Actividad Ejecutada
                            </th>
                            <th className="w-36 px-3 py-2.5 text-center">Status / Avance</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 bg-white">
                          {getResolvedChronologicalRows(selectedReport).map((row) => (
                            <tr key={row.id}>
                              <td className="whitespace-pre-line border-r border-slate-200 px-3 py-2.5 text-center font-mono text-[11px] font-bold text-slate-900 tabular-nums">
                                {row.timeRange}
                              </td>
                              <td className="whitespace-pre-line border-r border-slate-200 px-3 py-2.5 text-center text-[11px] font-medium text-slate-800">
                                {row.frontEquipment}
                              </td>
                              <td className="border-r border-slate-200 px-3 py-2.5 leading-relaxed text-slate-800">
                                {row.description}
                              </td>
                              <td
                                className={`whitespace-pre-line px-3 py-2.5 text-center text-xs font-bold ${
                                  row.statusTone === 'alert'
                                    ? 'text-red-700'
                                    : row.statusTone === 'progress'
                                      ? 'text-amber-800'
                                      : 'text-slate-900'
                                }`}
                              >
                                {row.statusAdvance}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {selectedReport.technicalInventory &&
                      selectedReport.technicalInventory.rows.length > 0 && (
                        <div className="space-y-2.5 pt-2">
                          <h4 className="border-b border-slate-300 pb-1 text-xs font-extrabold uppercase tracking-wider text-slate-900">
                            {selectedReport.technicalInventory.title}
                          </h4>
                          <div className="overflow-x-auto rounded border border-slate-300">
                            <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                              <thead>
                                <tr className="bg-sky-950 text-[11px] font-bold text-white">
                                  <th className="w-14 whitespace-nowrap border-r border-sky-800 px-3 py-2 text-center">
                                    {selectedReport.technicalInventory.headers?.[0] ?? 'N°'}
                                  </th>
                                  <th className="w-56 border-r border-sky-800 px-3 py-2">
                                    {selectedReport.technicalInventory.headers?.[1] ?? 'Componente / Accesorio'}
                                  </th>
                                  <th className="w-56 border-r border-sky-800 px-3 py-2">
                                    {selectedReport.technicalInventory.headers?.[2] ?? 'Especificación Identificada'}
                                  </th>
                                  <th className="px-3 py-2">
                                    {selectedReport.technicalInventory.headers?.[3] ?? 'Condición Física y Acción Requerida'}
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-200 bg-white">
                                {selectedReport.technicalInventory.rows.map((row) => (
                                  <tr key={`${row.item}-${row.component}`}>
                                    <td className="border-r border-slate-200 px-3 py-2 text-center align-top font-mono font-bold text-slate-800">
                                      {row.item}
                                    </td>
                                    <td className="border-r border-slate-200 px-3 py-2 align-top font-semibold text-slate-900">
                                      {row.component}
                                    </td>
                                    <td className="border-r border-slate-200 px-3 py-2 align-top font-mono text-[11px] text-slate-800">
                                      {row.specification}
                                    </td>
                                    <td className="whitespace-pre-line px-3 py-2 align-top leading-relaxed text-slate-700">
                                      {row.conditionAction}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}

                    {(selectedReport.environmentalContinuityNote ||
                      selectedReport.fieldEvidence.sihoConditions) && (
                      <div className="rounded border border-amber-600 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-950">
                        <strong className="font-bold text-amber-900">
                          Nota de Control Ambiental y Continuidad Operativa:
                        </strong>{' '}
                        {selectedReport.environmentalContinuityNote ||
                          selectedReport.fieldEvidence.sihoConditions}
                      </div>
                    )}
                  </div>

                  {/* Section 3: 3. REGISTRO FOTOGRÁFICO DE ACTIVIDADES */}
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-300 pb-1">
                      <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                        3. REGISTRO FOTOGRÁFICO DE ACTIVIDADES
                      </h4>
                      <div className="flex flex-wrap items-center gap-3">
                        <label className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline">
                          <Camera className="h-3.5 w-3.5" />
                          <span>Adjuntar foto testigo</span>
                          <input
                            type="file"
                            accept="image/*"
                            multiple
                            onChange={(e) => {
                              void handleAttachPhotoToSelectedReport(e);
                            }}
                            className="hidden"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setPdfCurrentPage(pdfNumPages >= 2 ? 2 : 1);
                            setDetailTab('visor_pdf');
                          }}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:underline"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          Ver PDF Generado ({pdfNumPages || 1} págs.)
                        </button>
                      </div>
                    </div>

                    {(() => {
                      const witnesses = selectedReport.photoWitnesses ?? [];
                      if (witnesses.length === 0) {
                        return (
                          <div className="grid grid-cols-1 divide-y divide-slate-300 overflow-hidden rounded border border-slate-300 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
                            <div className="bg-slate-50/70 p-4 text-xs text-slate-700">
                              <div className="font-bold text-slate-900">
                                Frente: {selectedReport.fieldEvidence.front}
                              </div>
                              <p className="mt-1 leading-relaxed">
                                {selectedReport.fieldEvidence.observedActivity}
                              </p>
                              <p className="mt-2 text-[11px] text-slate-500">
                                Utilice &ldquo;Adjuntar foto testigo&rdquo; o &ldquo;Editar Campos&rdquo; para incorporar las fotografías de la jornada al registro y a las descargas PDF / Word.
                              </p>
                            </div>
                            <div className="flex flex-col items-center justify-center bg-white p-6 text-center text-xs text-slate-500">
                              <div className="font-semibold">
                                {(selectedReport.contractor || 'INVERSORA LA EXPERTA B.G., C.A.').toUpperCase()}
                              </div>
                              <div>{INSTITUTIONAL_META.rif}</div>
                              <div>{selectedReport.executionDateLong}</div>
                            </div>
                          </div>
                        );
                      }

                      return (
                        <div className="grid grid-cols-1 border-l border-t border-slate-300 sm:grid-cols-2">
                          {witnesses.map((w, idx) => (
                            <div
                              key={w.id}
                              className="flex flex-col justify-between border-b border-r border-slate-300 bg-white p-3"
                            >
                              <div>
                                <WitnessPhotoImg
                                  photoId={w.id}
                                  src={w.dataUrl}
                                  alt={w.title}
                                  className="h-64 w-full rounded-sm bg-slate-50 object-contain"
                                />
                                <div className="mt-2.5 flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className="text-xs font-bold text-slate-950">
                                      Foto {idx + 1} — {w.location || w.title || selectedReport.asset}
                                      {w.capturedAt ? ` (${w.capturedAt})` : ''}
                                    </div>
                                    <p className="mt-1 text-xs leading-relaxed text-slate-700">
                                      {w.description}
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleRemovePhotoFromReport(selectedReport.id, w.id)
                                    }
                                    title="Eliminar testigo fotográfico"
                                    className="shrink-0 rounded p-1 text-rose-600 hover:bg-rose-50"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          ))}
                          {witnesses.length % 2 === 1 && (
                            <div className="flex min-h-[180px] flex-col items-center justify-center border-b border-r border-slate-300 bg-white p-6 text-center text-xs text-slate-500">
                              <div className="font-semibold">
                                {(selectedReport.contractor || 'INVERSORA LA EXPERTA B.G., C.A.').toUpperCase()}
                              </div>
                              <div>{INSTITUTIONAL_META.rif}</div>
                              <div>{selectedReport.executionDateLong}</div>
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {(selectedReport.videoWitnesses?.length ?? 0) > 0 && (
                      <div className="space-y-2.5 pt-2 print:hidden">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                          Registro Audiovisual de Campo ({selectedReport.videoWitnesses!.length})
                        </div>
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                          {selectedReport.videoWitnesses!.map((vid) => (
                            <div
                              key={vid.id}
                              className="overflow-hidden rounded border border-slate-300 bg-white"
                            >
                              <video
                                src={vid.fileUrl}
                                controls
                                preload="metadata"
                                className="max-h-72 w-full bg-slate-950 object-contain"
                              />
                              <div className="space-y-1 p-3">
                                <div className="text-xs font-bold text-slate-950">{vid.title}</div>
                                <div className="text-[11px] font-medium text-slate-500">
                                  {vid.location} · {vid.capturedAt}
                                </div>
                                <p className="text-xs leading-relaxed text-slate-700">
                                  {vid.description}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Optional Section 4: Balance Volumétrico de Lodos (only when report contains sludge records) */}
                  {selectedReport.sludgeMovements.some((s) => s.volumeM3 > 0) && (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-300 pb-1">
                        <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                          4. Balance Volumétrico de Movimiento de Lodos
                        </h4>
                        {(() => {
                          const ext =
                            selectedReport.sludgeMovements.find((s) => s.kind === 'extracted')
                              ?.volumeM3 ?? 0;
                          const disp =
                            selectedReport.sludgeMovements.find((s) => s.kind === 'disposed')
                              ?.volumeM3 ?? 0;
                          const pct = ext > 0 ? Math.round((disp / ext) * 10000) / 100 : 0;
                          return (
                            <span className="font-mono text-[11px] font-semibold text-slate-600 tabular-nums">
                              Balance Evacuado: {formatPctVe(pct)}
                            </span>
                          );
                        })()}
                      </div>

                      <div className="overflow-x-auto rounded border border-slate-300">
                        <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                          <thead>
                            <tr className="bg-slate-800 text-[11px] font-bold text-white">
                              <th className="px-3.5 py-2.5">Concepto de Movimiento de Lodos</th>
                              <th className="w-28 px-3.5 py-2.5 text-right">Volumen (m³)</th>
                              <th className="w-28 px-3.5 py-2.5 text-right">Porcentaje</th>
                              <th className="w-56 px-3.5 py-2.5">Destino / Ubicación Actual</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            {selectedReport.sludgeMovements.map((row) => (
                              <tr key={row.concept}>
                                <td className="px-3.5 py-2.5 font-medium text-slate-900">
                                  {row.concept}
                                </td>
                                <td className="px-3.5 py-2.5 text-right font-mono font-bold text-slate-900 tabular-nums">
                                  {formatM3(row.volumeM3)}
                                </td>
                                <td className="px-3.5 py-2.5 text-right font-mono font-semibold text-slate-700 tabular-nums">
                                  {formatPctVe(row.percentagePct)}
                                </td>
                                <td
                                  className={`px-3.5 py-2.5 font-semibold ${
                                    row.kind === 'disposed'
                                      ? 'text-emerald-700'
                                      : row.kind === 'remaining'
                                        ? 'text-amber-700'
                                        : 'text-slate-800'
                                  }`}
                                >
                                  {row.destination}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {selectedReport.includeApprovalSignatures && (
                    <div className="grid grid-cols-1 divide-y divide-slate-300 overflow-hidden rounded border border-slate-300 bg-slate-50/70 text-center text-xs sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                      <div className="px-4 py-4">
                        <div className="text-[11px] font-semibold text-slate-600">
                          Elaborado por:
                        </div>
                        <div className="mt-7 border-t border-slate-400 pt-1.5 font-bold text-slate-900">
                          {selectedReport.technicalResidency}
                        </div>
                        <div className="text-[11px] text-slate-600">
                          Ingeniero Residente en Planta
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {selectedReport.contractor}
                        </div>
                      </div>
                      <div className="px-4 py-4">
                        <div className="text-[11px] font-semibold text-slate-600">
                          Revisado por (Planificación / SIHO):
                        </div>
                        <div className="mt-7 border-t border-slate-400 pt-1.5 font-bold text-slate-900">
                          {selectedReport.planningSihoLabel ||
                            selectedReport.plannerCoord ||
                            INSTITUTIONAL_META.planificador}
                        </div>
                        <div className="text-[11px] text-slate-600">
                          Planificación y Seguridad Industrial
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {selectedReport.contractor}
                        </div>
                      </div>
                      <div className="px-4 py-4">
                        <div className="text-[11px] font-semibold text-slate-600">
                          Aprobado por:
                        </div>
                        <div className="mt-7 border-t border-slate-400 pt-1.5 font-bold text-slate-900">
                          {selectedReport.managementCoord}
                        </div>
                        <div className="text-[11px] text-slate-600">Gerente de Operaciones</div>
                        <div className="text-[10px] text-slate-500">
                          {selectedReport.contractor}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Corporate Institutional Footer Strip */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-[11px] text-slate-500">
                    <span className="font-semibold text-slate-700">
                      {(selectedReport.contractor || 'INVERSORA LA EXPERTA B.G., C.A.').toUpperCase()} ·{' '}
                      {INSTITUTIONAL_META.rif} · {selectedReport.code} · Rev. {selectedReport.revision}
                    </span>
                    <span className="font-mono tabular-nums">{selectedReport.executionDateLong}</span>
                  </div>
                </div>
              ) : (
                /* Embedded PDF.js Canvas Viewer */
                <div className="flex flex-col">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs tabular-nums">
                    <span className="truncate font-mono text-[11px] font-semibold text-slate-700">
                      {selectedReport.pdfFilename || `${selectedReport.code}.pdf`}
                    </span>

                    {pdfNumPages > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <div className="flex items-center rounded-md border border-slate-300 bg-white p-0.5">
                          <button
                            type="button"
                            onClick={() => setPdfCurrentPage((p) => Math.max(1, p - 1))}
                            disabled={pdfCurrentPage <= 1}
                            className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                            aria-label="Página anterior"
                          >
                            <ChevronLeft className="h-4 w-4" />
                          </button>
                          <span className="px-2 font-mono text-[11px] font-semibold text-slate-800">
                            Pág. {pdfCurrentPage} / {pdfNumPages}
                          </span>
                          <button
                            type="button"
                            onClick={() => setPdfCurrentPage((p) => Math.min(pdfNumPages, p + 1))}
                            disabled={pdfCurrentPage >= pdfNumPages}
                            className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                            aria-label="Página siguiente"
                          >
                            <ChevronRight className="h-4 w-4" />
                          </button>
                        </div>

                        <div className="flex items-center rounded-md border border-slate-300 bg-white p-0.5">
                          <button
                            type="button"
                            onClick={() =>
                              setPdfZoomScale(
                                Math.max(0.5, Number((pdfEffectiveScale - 0.25).toFixed(2)))
                              )
                            }
                            className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-700 hover:bg-slate-100"
                            aria-label="Reducir zoom"
                          >
                            <ZoomOut className="h-3.5 w-3.5" />
                          </button>
                          <span className="min-w-[44px] text-center font-mono text-[11px] font-semibold text-slate-800">
                            {Math.round(pdfEffectiveScale * 100)}%
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setPdfZoomScale(
                                Math.min(2.6, Number((pdfEffectiveScale + 0.25).toFixed(2)))
                              )
                            }
                            className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-700 hover:bg-slate-100"
                            aria-label="Aumentar zoom"
                          >
                            <ZoomIn className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPdfZoomScale('fit')}
                            className={`inline-flex h-7 items-center gap-1 rounded px-2 text-[11px] font-semibold transition-colors ${
                              pdfZoomScale === 'fit'
                                ? 'bg-sky-700 text-white'
                                : 'text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            <Maximize2 className="h-3 w-3" />
                            Ajustar
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <div
                    ref={stageRef}
                    className="relative max-h-[68vh] min-h-[380px] overflow-auto bg-slate-200 p-3 sm:p-5"
                  >
                    {pdfLoading && (
                      <div className="flex h-64 flex-col items-center justify-center gap-2 text-xs text-slate-700">
                        <Loader2 className="h-6 w-6 animate-spin text-sky-700" />
                        <span>Cargando reporte PDF...</span>
                      </div>
                    )}

                    {!pdfLoading && pdfError && (
                      <div className="mx-auto max-w-md rounded-lg border border-amber-300 bg-amber-50 p-5 text-center text-xs text-amber-950">
                        <AlertCircle className="mx-auto h-6 w-6 text-amber-700" />
                        <p className="mt-2">{pdfError}</p>
                      </div>
                    )}

                    {!pdfLoading && !pdfError && pdfDoc && (
                      <div className="mx-auto flex w-fit min-w-full flex-col items-center">
                        <div className="relative rounded border border-slate-300 bg-white shadow-md">
                          {pdfRendering && (
                            <div className="pointer-events-none absolute right-2 top-2 z-10 inline-flex items-center gap-1 rounded bg-slate-900/75 px-2 py-1 text-[10px] font-semibold text-white">
                              <Loader2 className="h-3 w-3 animate-spin" />
                              Renderizando pág. {pdfCurrentPage}...
                            </div>
                          )}
                          <canvas ref={canvasRef} className="block max-w-none" />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Modal: Register / Edit Official Daily Activity Report */}
      {isNewModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-stretch justify-stretch bg-slate-900 p-0"
          role="dialog"
          aria-modal="true"
          aria-label="Registrar Reporte Diario Oficial de Actividades"
        >
          <div className="flex h-[100dvh] w-screen max-w-none flex-col overflow-hidden rounded-none border-0 bg-white shadow-none">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200 px-3 py-2.5 sm:gap-3 sm:px-5 sm:py-3">
              <div className="flex min-w-0 items-center gap-2">
                <FilePlus2 className="h-4 w-4 shrink-0 text-sky-700" />
                <h3 className="truncate text-sm font-bold text-slate-900">
                  {editingReportId
                    ? `Editar Reporte Diario Oficial — ${formCode}`
                    : 'Registrar Reporte Diario Oficial de Actividades de Mantenimiento'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsNewModalOpen(false)}
                className="sgm-close-btn"
                aria-label="Cerrar formulario"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateReportSubmit} className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-5">
              {formError && (
                <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
                  {formError}
                </div>
              )}

              {/* 1. Datos Generales */}
              <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/50 p-3.5">
                <div className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                  1. Datos Generales y Resumen Ejecutivo
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <label className="block text-xs">
                    <span className="font-semibold text-slate-700">Código del Reporte</span>
                    <input
                      type="text"
                      required
                      value={formCode}
                      onChange={(e) => setFormCode(e.target.value)}
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                    />
                  </label>
                  <label className="block text-xs">
                    <span className="font-semibold text-slate-700">Revisión</span>
                    <input
                      type="text"
                      value={formRevision}
                      onChange={(e) => setFormRevision(e.target.value)}
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                    />
                  </label>
                  <label className="block text-xs">
                    <span className="font-semibold text-slate-700">Fecha de Jornada</span>
                    <input
                      type="date"
                      required
                      value={formDateYmd}
                      onChange={(e) => setFormDateYmd(e.target.value)}
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block text-xs">
                    <span className="font-semibold text-slate-700">Empresa Ejecutora</span>
                    <input
                      type="text"
                      value={formContractor}
                      onChange={(e) => setFormContractor(e.target.value)}
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                    />
                  </label>
                  <label className="block text-xs">
                    <span className="font-semibold text-slate-700">Frentes Activos (Encabezado)</span>
                    <input
                      type="text"
                      required
                      value={formAsset}
                      onChange={(e) => setFormAsset(e.target.value)}
                      placeholder="Ej. Tanque T23-01 y Tanque T23-07"
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                    />
                  </label>
                  <label className="block text-xs">
                    <span className="font-semibold text-slate-700">Instalación / Área</span>
                    <input
                      type="text"
                      value={formInstallationArea}
                      onChange={(e) => setFormInstallationArea(e.target.value)}
                      placeholder="Ej. Patio de Tanques (T23-01 / T23-07)"
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                    />
                  </label>
                  <label className="block text-xs">
                    <span className="font-semibold text-slate-700">Ing. Residente</span>
                    <input
                      type="text"
                      value={formResidency}
                      onChange={(e) => setFormResidency(e.target.value)}
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                    />
                  </label>
                  <label className="block text-xs">
                    <span className="font-semibold text-slate-700">Gerencia Operaciones</span>
                    <input
                      type="text"
                      value={formCoord}
                      onChange={(e) => setFormCoord(e.target.value)}
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                    />
                  </label>
                  <label className="block text-xs">
                    <span className="font-semibold text-slate-700">Planificación / SIHO</span>
                    <input
                      type="text"
                      value={formPlanningSiho}
                      onChange={(e) => setFormPlanningSiho(e.target.value)}
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                    />
                  </label>
                  <label className="block text-xs">
                    <span className="font-semibold text-slate-700">Condición Climática</span>
                    <input
                      type="text"
                      value={formWeather}
                      onChange={(e) => setFormWeather(e.target.value)}
                      placeholder="Ej. Lluvia matutina; despejado tarde"
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block text-xs">
                      <span className="font-semibold text-slate-700">Etiqueta Indicador</span>
                      <input
                        type="text"
                        value={formKeyProgLabel}
                        onChange={(e) => setFormKeyProgLabel(e.target.value)}
                        placeholder="Ej. Avance Fibra T23-01:"
                        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                      />
                    </label>
                    <label className="block text-xs">
                      <span className="font-semibold text-slate-700">Valor Indicador</span>
                      <input
                        type="text"
                        value={formKeyProgValue}
                        onChange={(e) => setFormKeyProgValue(e.target.value)}
                        placeholder="Ej. 73% Ejecutado"
                        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                      />
                    </label>
                  </div>
                </div>

                <label className="block text-xs">
                  <span className="font-semibold text-slate-700">Síntesis Operativa</span>
                  <textarea
                    rows={3}
                    value={formSynthesis}
                    onChange={(e) => setFormSynthesis(e.target.value)}
                    placeholder="Describa las labores simultáneas ejecutadas durante la jornada en cada frente..."
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                  />
                </label>

                <div className="space-y-2 pt-1">
                  <div className="text-[11px] font-bold text-slate-700">
                    Tarjetas Resumen Ejecutivo (3 Bloques Superiores)
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    {formKpiCards.map((card, idx) => (
                      <div
                        key={idx}
                        className="space-y-1.5 rounded-md border border-slate-200 bg-white p-2.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[10px] font-bold text-slate-500">
                            BLOQUE #{idx + 1}
                          </span>
                          <select
                            value={card.tone ?? 'neutral'}
                            onChange={(e) =>
                              setFormKpiCards((prev) =>
                                prev.map((item, cIdx) =>
                                  cIdx === idx
                                    ? {
                                        ...item,
                                        tone: e.target.value as DailyKpiHighlightCard['tone'],
                                      }
                                    : item
                                )
                              )
                            }
                            className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700"
                          >
                            <option value="neutral">Oscuro</option>
                            <option value="alert">Destacado Rojo</option>
                            <option value="ok">Verde</option>
                          </select>
                        </div>
                        <input
                          type="text"
                          value={card.value}
                          onChange={(e) =>
                            setFormKpiCards((prev) =>
                              prev.map((item, cIdx) =>
                                cIdx === idx ? { ...item, value: e.target.value } : item
                              )
                            )
                          }
                          placeholder="Valor (Ej. 73%)"
                          className="w-full rounded border border-slate-300 px-2 py-1 text-xs font-bold text-slate-900"
                        />
                        <input
                          type="text"
                          value={card.title}
                          onChange={(e) =>
                            setFormKpiCards((prev) =>
                              prev.map((item, cIdx) =>
                                cIdx === idx ? { ...item, title: e.target.value } : item
                              )
                            )
                          }
                          placeholder="Título de actividad"
                          className="w-full rounded border border-slate-300 px-2 py-1 text-[11px] font-semibold text-slate-800"
                        />
                        <input
                          type="text"
                          value={card.subtitle}
                          onChange={(e) =>
                            setFormKpiCards((prev) =>
                              prev.map((item, cIdx) =>
                                cIdx === idx ? { ...item, subtitle: e.target.value } : item
                              )
                            )
                          }
                          placeholder="Subtítulo breve"
                          className="w-full rounded border border-slate-300 px-2 py-1 text-[11px] text-slate-600"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* 2. Desglose Cronológico de Actividades y Avances (Last Column: Status / Avance) */}
              <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                      2. Desglose Cronológico de Actividades y Avances
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Registre cada hora o bloque de trabajo con su Frente / Equipo, Descripción y{' '}
                      <strong className="text-slate-800">Status / Avance</strong> en la última columna.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddChronoRow}
                    className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Agregar Fila Cronológica
                  </button>
                </div>

                {/* Optional Quick Insert from GTEC */}
                <div className="rounded-md border border-sky-200 bg-sky-50/70 p-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-bold text-sky-950">
                      <Sparkles className="h-3.5 w-3.5 text-sky-700" />
                      <span>Insertar fila desde GTEC-IM-ET-2023-009 (Cap. 6.1–6.20)</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleApplyGtecPresetToReport}
                      className="rounded bg-sky-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-sky-800"
                    >
                      + Insertar Actividad GTEC
                    </button>
                  </div>
                  <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <select
                      value={gtecPresetChapter}
                      onChange={(e) => {
                        setGtecPresetChapter(e.target.value);
                        setGtecPresetPartida('');
                      }}
                      aria-label="Capítulo GTEC para reporte diario"
                      className="w-full rounded border border-sky-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-900"
                    >
                      {COMPUTOS_METRICOS_CHAPTERS.map((ch) => (
                        <option key={ch.codigo} value={ch.codigo}>
                          {ch.codigo} — {ch.titulo} ({ch.items.length})
                        </option>
                      ))}
                    </select>
                    <select
                      value={gtecPresetPartida}
                      onChange={(e) => setGtecPresetPartida(e.target.value)}
                      aria-label="Partida GTEC para reporte diario"
                      className="w-full rounded border border-sky-300 bg-white px-2.5 py-1 text-xs text-slate-900"
                    >
                      <option value="">Todo el Capítulo {gtecPresetChapter}</option>
                      {gtecPresetItems.map((it) => (
                        <option key={it.codigo} value={it.codigo}>
                          {it.codigo} — {it.descripcion.slice(0, 68)} ({it.unidad})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {formChronoRows.map((row, rIdx) => (
                    <div
                      key={row.id}
                      className="rounded-md border border-slate-200 bg-slate-50/70 p-2.5 text-xs"
                    >
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] font-bold text-slate-500">
                          ACTIVIDAD #{rIdx + 1}
                        </span>
                        <div className="flex items-center gap-2">
                          <select
                            value={row.statusTone ?? 'ok'}
                            onChange={(e) =>
                              handleUpdateChronoRow(row.id, {
                                statusTone: e.target.value as ChronologicalDailyActivityRow['statusTone'],
                              })
                            }
                            aria-label="Color de Status / Avance"
                            className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700"
                          >
                            <option value="ok">Normal (Completado)</option>
                            <option value="progress">En Proceso (Ámbar)</option>
                            <option value="alert">Destacado (Rojo %)</option>
                          </select>
                          {formChronoRows.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveChronoRow(row.id)}
                              className="rounded p-1 text-rose-600 hover:bg-rose-50"
                              title="Eliminar fila"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                        <div className="sm:col-span-2">
                          <label className="block text-[10px] font-bold text-slate-600">
                            Hora
                            <textarea
                              rows={2}
                              value={row.timeRange}
                              onChange={(e) =>
                                handleUpdateChronoRow(row.id, { timeRange: e.target.value })
                              }
                              placeholder="07:40 a. m."
                              className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] text-slate-900"
                            />
                          </label>
                        </div>
                        <div className="sm:col-span-3">
                          <label className="block text-[10px] font-bold text-slate-600">
                            Frente / Equipo
                            <textarea
                              rows={2}
                              value={row.frontEquipment}
                              onChange={(e) =>
                                handleUpdateChronoRow(row.id, { frontEquipment: e.target.value })
                              }
                              placeholder="Tanque T23-07&#10;Sumidero"
                              className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-900"
                            />
                          </label>
                        </div>
                        <div className="sm:col-span-5">
                          <label className="block text-[10px] font-bold text-slate-600">
                            Descripción de la Actividad Ejecutada
                            <textarea
                              rows={2}
                              value={row.description}
                              onChange={(e) =>
                                handleUpdateChronoRow(row.id, { description: e.target.value })
                              }
                              placeholder="Detalle técnico de la actividad ejecutada..."
                              className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-900"
                            />
                          </label>
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-[10px] font-bold text-slate-900">
                            Status / Avance
                            <textarea
                              rows={2}
                              value={row.statusAdvance}
                              onChange={(e) =>
                                handleUpdateChronoRow(row.id, { statusAdvance: e.target.value })
                              }
                              placeholder="Completado"
                              className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-bold text-slate-900"
                            />
                          </label>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <label className="block text-xs">
                  <span className="font-bold text-amber-900">
                    Nota de Control Ambiental y Continuidad Operativa (Recuadro Amarillo)
                  </span>
                  <textarea
                    rows={2}
                    value={formEnvironmentalNote}
                    onChange={(e) => setFormEnvironmentalNote(e.target.value)}
                    placeholder="Gestión ambiental, acopio de residuos y previsión para la siguiente jornada..."
                    className="mt-1 w-full rounded-md border border-amber-400 bg-amber-50/70 px-2.5 py-1.5 text-xs text-amber-950 focus:border-amber-600 focus:outline-none"
                  />
                </label>
              </div>

              {/* 3. Registro Fotográfico de Actividades */}
              <div className="rounded-lg border border-dashed border-sky-300 bg-sky-50/50 p-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-extrabold uppercase tracking-wider text-slate-900">
                      3. Registro Fotográfico de Actividades ({formPhotoWitnesses.length})
                    </span>
                    <p className="text-[11px] text-slate-500">
                      Edite Frente, Hora y Descripción por cada fotografía para generar automáticamente el anexo de 2 columnas en PDF y Word (.docx).
                    </p>
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-sky-300 bg-white px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-50">
                    <Camera className="h-3.5 w-3.5" />
                    <span>Agregar Fotos</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={(e) => {
                        void handleAttachFormPhotos(e);
                      }}
                      className="hidden"
                    />
                  </label>
                </div>

                {formPhotoWitnesses.length > 0 && (
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {formPhotoWitnesses.map((w, idx) => (
                      <div
                        key={w.id}
                        className="flex gap-2.5 rounded-md border border-slate-200 bg-white p-2.5"
                      >
                        <WitnessPhotoImg
                          photoId={w.id}
                          src={w.dataUrl}
                          alt={w.title}
                          className="h-20 w-24 shrink-0 rounded bg-slate-50 object-contain"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[10px] font-bold text-slate-500">
                              FOTO {idx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setFormPhotoWitnesses((prev) =>
                                  prev.filter((item) => item.id !== w.id)
                                )
                              }
                              className="rounded p-0.5 text-rose-700 hover:bg-rose-50"
                              aria-label="Quitar foto"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <div className="grid grid-cols-2 gap-1.5">
                            <input
                              type="text"
                              value={w.location}
                              onChange={(e) =>
                                setFormPhotoWitnesses((prev) =>
                                  prev.map((item) =>
                                    item.id === w.id ? { ...item, location: e.target.value } : item
                                  )
                                )
                              }
                              placeholder="Frente (Ej. Tanque T23-01)"
                              className="rounded border border-slate-300 px-1.5 py-0.5 text-[11px] font-semibold text-slate-900"
                            />
                            <input
                              type="text"
                              value={w.capturedAt}
                              onChange={(e) =>
                                setFormPhotoWitnesses((prev) =>
                                  prev.map((item) =>
                                    item.id === w.id ? { ...item, capturedAt: e.target.value } : item
                                  )
                                )
                              }
                              placeholder="Hora (Ej. 11:18 a. m.)"
                              className="rounded border border-slate-300 px-1.5 py-0.5 font-mono text-[11px] text-slate-900"
                            />
                          </div>
                          <input
                            type="text"
                            value={w.description}
                            onChange={(e) =>
                              setFormPhotoWitnesses((prev) =>
                                prev.map((item) =>
                                  item.id === w.id
                                    ? { ...item, description: e.target.value }
                                    : item
                                )
                              )
                            }
                            placeholder="Descripción de la evidencia fotográfica"
                            className="w-full rounded border border-slate-300 px-1.5 py-0.5 text-[11px] text-slate-700"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Optional Sludge Movement & Custom PDF Attachment */}
              <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs sm:grid-cols-3">
                <label className="block text-xs">
                  <span className="font-semibold text-slate-700">
                    Lodos Extraídos (m³, opcional)
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={formExtractedM3}
                    onChange={(e) => setFormExtractedM3(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs text-slate-900"
                  />
                </label>
                <label className="block text-xs">
                  <span className="font-semibold text-slate-700">
                    Lodos Evacuados (m³, opcional)
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={formDisposedM3}
                    onChange={(e) => setFormDisposedM3(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs text-slate-900"
                  />
                </label>
                <label className="block text-xs">
                  <span className="font-semibold text-slate-700">Destino Disposición</span>
                  <input
                    type="text"
                    value={formDestination}
                    onChange={(e) => setFormDestination(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900"
                  />
                </label>
              </div>

              <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-slate-800">
                      Anexar PDF Externo Propio (opcional)
                    </span>
                    <p className="text-[11px] text-slate-500">
                      Si no adjunta un archivo externo, el sistema genera automáticamente el PDF y Word (.docx) oficiales con la estructura exacta y la columna Status / Avance.
                    </p>
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-sky-600 hover:text-sky-700">
                    <Upload className="h-3.5 w-3.5 text-sky-700" />
                    <span>{formAttachedPdfName ? 'Cambiar PDF' : 'Seleccionar PDF'}</span>
                    <input
                      type="file"
                      accept="application/pdf,.pdf"
                      onChange={handleAttachPdfFile}
                      className="hidden"
                    />
                  </label>
                </div>
                {formAttachedPdfName && (
                  <div className="mt-2 font-mono text-[11px] font-semibold text-emerald-700">
                    Adjunto: {formAttachedPdfName}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-3">
                <button
                  type="button"
                  onClick={() => setIsNewModalOpen(false)}
                  className="rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveReportRecord('pdf')}
                  className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  Guardar y Descargar PDF
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveReportRecord('docx')}
                  className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                >
                  <FileCheck2 className="h-3.5 w-3.5" />
                  Guardar y Descargar Word
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-md bg-sky-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-sky-800"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Guardar en Historial
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
        </DailyReportsAccessGate>
      )}
    </div>
  );
}
