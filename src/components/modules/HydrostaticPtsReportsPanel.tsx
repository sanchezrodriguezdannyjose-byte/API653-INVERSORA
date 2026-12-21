import { ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  AlertTriangle,
  Archive,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Droplets,
  Eye,
  FileCheck2,
  FilePlus2,
  FileText,
  FileType2,
  FolderInput,
  Loader2,
  Maximize2,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { INSTITUTIONAL_META, TANK_INFO, TankId } from '../../data/activitiesData';
import { fetchPdfWithOfflineCache } from '../../utils/offlineCache';
import { listAllEvidences } from '../../utils/evidenceStorage';
import { normalizeImageFileToSlot } from '../../utils/testigosValuacionData';
import {
  FLOATING_ROOF_HYDROSTATIC_TANKS,
  HYDROSTATIC_WITNESS_STAGES,
  HydrostaticPhotoWitness,
  HydrostaticTestReportRecord,
  HydrostaticTestResultStatus,
  createHydrostaticReportTemplateForTank,
  formatYmdLongEs,
  formatYmdSlash,
  generateHydrostaticReportDocxBlob,
  generateHydrostaticReportPdfBlob,
  loadHydrostaticReports,
  saveHydrostaticReportToArchiver,
  saveHydrostaticReports,
} from '../../utils/hydrostaticTestReports';
import { subscribeCloudStoreUpdated } from '../../utils/cloudSyncBus';
import { ControlledDocHeader } from '../ControlledDocHeader';
import { OfficialLogo } from '../OfficialLogo';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface HydrostaticPtsReportsPanelProps {
  activeUserName?: string;
  onPopupOpenChange?: (isOpen: boolean) => void;
  onCountChange?: (count: number) => void;
}

type DetailTab = 'ficha_etapas' | 'testigos' | 'visor_pdf';
type PdfPreviewMode = 'generado' | 'original';
type TankScopeFilter = 'Todos' | 'TechoFlotante' | TankId;

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function HydrostaticPtsReportsPanel({
  activeUserName = INSTITUTIONAL_META.residente,
  onPopupOpenChange,
  onCountChange,
}: HydrostaticPtsReportsPanelProps) {
  const [reports, setReports] = useState<HydrostaticTestReportRecord[]>(loadHydrostaticReports);
  const [selectedId, setSelectedId] = useState<string>(
    () => loadHydrostaticReports()[0]?.id ?? ''
  );
  const [tankScopeFilter, setTankScopeFilter] = useState<TankScopeFilter>('Todos');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [detailTab, setDetailTab] = useState<DetailTab>('ficha_etapas');
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Witness controls
  const [newWitnessStage, setNewWitnessStage] = useState<string>(HYDROSTATIC_WITNESS_STAGES[0]);
  const [newWitnessCaption, setNewWitnessCaption] = useState<string>('');
  const [isImportingOtPhotos, setIsImportingOtPhotos] = useState<boolean>(false);
  const [isProcessingExport, setIsProcessingExport] = useState<'pdf' | 'docx' | 'archive_pdf' | 'archive_docx' | null>(null);

  // New Report Modal
  const [isCreateModalOpen, setIsCreateModalOpen] = useState<boolean>(false);
  const [createTankId, setCreateTankId] = useState<TankId>('T-23-06');
  const [createDateYmd, setCreateDateYmd] = useState<string>(
    () => new Date().toISOString().slice(0, 10)
  );
  const [createResult, setCreateResult] = useState<HydrostaticTestResultStatus>(
    'APROBADA — CERO FUGAS'
  );
  const [createPressurePsi, setCreatePressurePsi] = useState<string>('50');
  const [createHoldMin, setCreateHoldMin] = useState<string>('60');
  const [createAllStepsVerified, setCreateAllStepsVerified] = useState<boolean>(true);

  // PDF Canvas Preview
  const [pdfPreviewMode, setPdfPreviewMode] = useState<PdfPreviewMode>('generado');
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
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

  useEffect(() => {
    onCountChange?.(reports.length);
  }, [reports.length, onCountChange]);

  useEffect(() => {
    onPopupOpenChange?.(isCreateModalOpen);
  }, [isCreateModalOpen, onPopupOpenChange]);

  useEffect(() => {
    return subscribeCloudStoreUpdated((keys) => {
      if (keys.includes('hydrostatic_reports')) {
        setReports(loadHydrostaticReports());
      }
    });
  }, []);

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return reports.filter((rec) => {
      if (tankScopeFilter === 'TechoFlotante' && rec.roofType !== 'Flotante') return false;
      if (
        tankScopeFilter !== 'Todos' &&
        tankScopeFilter !== 'TechoFlotante' &&
        rec.tankId !== tankScopeFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        rec.ptsCode.toLowerCase().includes(q) ||
        rec.reportCode.toLowerCase().includes(q) ||
        rec.tankDisplayCode.toLowerCase().includes(q) ||
        rec.tankId.toLowerCase().includes(q) ||
        rec.fuelType.toLowerCase().includes(q) ||
        rec.circuitTested.toLowerCase().includes(q) ||
        rec.testResult.toLowerCase().includes(q)
      );
    });
  }, [reports, tankScopeFilter, searchQuery]);

  const selectedReport = useMemo(() => {
    const match = filteredReports.find((r) => r.id === selectedId);
    return match ?? filteredReports[0] ?? reports[0] ?? null;
  }, [filteredReports, reports, selectedId]);

  const summaryStats = useMemo(() => {
    const approved = reports.filter((r) => r.testResult === 'APROBADA — CERO FUGAS').length;
    const floatingCount = reports.filter((r) => r.roofType === 'Flotante').length;
    const totalWitnesses = reports.reduce((s, r) => s + r.witnesses.length, 0);
    return { total: reports.length, approved, floatingCount, totalWitnesses };
  }, [reports]);

  const updateReport = useCallback(
    (reportId: string, updater: (prev: HydrostaticTestReportRecord) => HydrostaticTestReportRecord) => {
      setReports((prevList) => {
        const nextList = prevList.map((item) => {
          if (item.id !== reportId) return item;
          return {
            ...updater(item),
            updatedAt: new Date().toISOString(),
          };
        });
        saveHydrostaticReports(nextList);
        return nextList;
      });
    },
    []
  );

  // Keep preview mode sensible when switching reports
  useEffect(() => {
    if (!selectedReport) return;
    if (!selectedReport.officialPdfPath && pdfPreviewMode === 'original') {
      setPdfPreviewMode('generado');
    }
  }, [selectedReport, pdfPreviewMode]);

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

  // Load live PDF or Original PDF into pdf.js
  useEffect(() => {
    if (detailTab !== 'visor_pdf' || !selectedReport) return;

    let cancelled = false;
    let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;

    async function loadPdfForPreview() {
      if (!selectedReport) return;
      setPdfLoading(true);
      setPdfError(null);
      setPdfDoc(null);
      setPdfNumPages(0);
      setPdfCurrentPage(1);
      setPdfZoomScale('fit');

      try {
        let bytes: Uint8Array;
        if (pdfPreviewMode === 'original' && selectedReport.officialPdfPath) {
          const { buffer } = await fetchPdfWithOfflineCache(selectedReport.officialPdfPath);
          bytes = new Uint8Array(buffer.slice(0));
        } else {
          const blob = await generateHydrostaticReportPdfBlob(selectedReport);
          const buf = await blob.arrayBuffer();
          bytes = new Uint8Array(buf);
        }

        loadingTask = pdfjsLib.getDocument({ data: bytes });
        const loaded = await loadingTask.promise;
        if (cancelled) {
          void loadingTask.destroy();
          return;
        }
        setPdfDoc(loaded);
        setPdfNumPages(loaded.numPages);
      } catch {
        if (!cancelled) {
          setPdfError(
            'No se pudo renderizar la vista previa PDF. Utilice "Generar PDF" para descargar el documento.'
          );
        }
      } finally {
        if (!cancelled) setPdfLoading(false);
      }
    }

    void loadPdfForPreview();

    return () => {
      cancelled = true;
      if (loadingTask) void loadingTask.destroy();
    };
  }, [detailTab, selectedReport, pdfPreviewMode]);

  // Render active page to canvas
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

  const handleDownloadPdf = async (rec: HydrostaticTestReportRecord) => {
    setErrorMsg(null);
    setIsProcessingExport('pdf');
    try {
      const blob = await generateHydrostaticReportPdfBlob(rec);
      const filename = `${rec.reportCode}_${rec.tankId}_Prueba_Hidrostatica.pdf`;
      triggerBlobDownload(blob, filename);
      setFeedbackMsg(
        `Reporte PDF generado automáticamente para ${rec.tankDisplayCode} con ${rec.witnesses.length} testigo(s) fotográfico(s).`
      );
    } catch {
      setErrorMsg('Ocurrió un error al generar el reporte en PDF.');
    } finally {
      setIsProcessingExport(null);
    }
  };

  const handleDownloadDocx = async (rec: HydrostaticTestReportRecord) => {
    setErrorMsg(null);
    setIsProcessingExport('docx');
    try {
      const blob = await generateHydrostaticReportDocxBlob(rec);
      const filename = `${rec.reportCode}_${rec.tankId}_Prueba_Hidrostatica.docx`;
      triggerBlobDownload(blob, filename);
      setFeedbackMsg(
        `Reporte Word (.docx) generado automáticamente para ${rec.tankDisplayCode} con ${rec.witnesses.length} testigo(s) fotográfico(s).`
      );
    } catch {
      setErrorMsg('Ocurrió un error al generar el documento Word (.docx).');
    } finally {
      setIsProcessingExport(null);
    }
  };

  const handleArchiveReport = async (rec: HydrostaticTestReportRecord, format: 'pdf' | 'docx') => {
    setErrorMsg(null);
    setIsProcessingExport(format === 'pdf' ? 'archive_pdf' : 'archive_docx');
    try {
      const archivedName = await saveHydrostaticReportToArchiver(rec, format);
      setFeedbackMsg(
        `Archivo "${archivedName}" guardado en el Archivador Global (Carpeta 07 Prueba Hidrostática).`
      );
    } catch {
      setErrorMsg('No se pudo archivar el reporte en almacenamiento local.');
    } finally {
      setIsProcessingExport(null);
    }
  };

  const handleUploadWitnessFiles = async (
    e: ChangeEvent<HTMLInputElement>,
    source: 'upload' | 'camera'
  ) => {
    if (!selectedReport) return;
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    setErrorMsg(null);
    const addedWitnesses: HydrostaticPhotoWitness[] = [];

    for (let idx = 0; idx < files.length; idx += 1) {
      const file = files[idx];
      try {
        const slot = await normalizeImageFileToSlot(file, 1280);
        addedWitnesses.push({
          id: `wit-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          stage: newWitnessStage,
          caption:
            newWitnessCaption.trim() ||
            `${selectedReport.tankDisplayCode} — ${file.name.replace(/\.[^.]+$/, '')}`,
          capturedAt: new Date().toISOString(),
          dataUrl: slot.dataUrl,
          width: slot.width,
          height: slot.height,
          source,
        });
      } catch {
        // Skip invalid images gracefully
      }
    }

    if (addedWitnesses.length === 0) {
      setErrorMsg('No se pudieron procesar las imágenes seleccionadas.');
      return;
    }

    updateReport(selectedReport.id, (prev) => ({
      ...prev,
      witnesses: [...prev.witnesses, ...addedWitnesses],
    }));
    setNewWitnessCaption('');
    setFeedbackMsg(
      `${addedWitnesses.length} testigo(s) fotográfico(s) anexado(s) a ${selectedReport.tankDisplayCode} (listos para PDF y Word).`
    );
  };

  const handleImportFromOtEvidences = async () => {
    if (!selectedReport) return;
    setErrorMsg(null);
    setIsImportingOtPhotos(true);
    try {
      const allEv = await listAllEvidences();
      const matchingImages = allEv.filter(
        (ev) => ev.kind === 'image' && ev.tank === selectedReport.tankId
      );

      if (matchingImages.length === 0) {
        setFeedbackMsg(
          `No hay fotografías almacenadas en las OT del tanque ${selectedReport.tankDisplayCode} todavía. Puede subir fotos o capturarlas directamente arriba.`
        );
        return;
      }

      const existingIds = new Set(selectedReport.witnesses.map((w) => w.id));
      const imported: HydrostaticPhotoWitness[] = [];

      for (const ev of matchingImages) {
        const witnessId = `ot-ev-${ev.id}`;
        if (existingIds.has(witnessId)) continue;
        try {
          const ext = ev.mimeType.includes('png') ? 'png' : 'jpg';
          const file = new File([ev.blob], `${ev.otCode}.${ext}`, {
            type: ev.mimeType || 'image/jpeg',
          });
          const slot = await normalizeImageFileToSlot(file, 1280);
          imported.push({
            id: witnessId,
            stage: newWitnessStage,
            caption: `${ev.otCode}: ${ev.title}${ev.notes ? ` — ${ev.notes}` : ''}`,
            capturedAt: ev.createdAt,
            dataUrl: slot.dataUrl,
            width: slot.width,
            height: slot.height,
            source: 'ot_evidence',
          });
        } catch {
          // Skip broken blob
        }
      }

      if (imported.length === 0) {
        setFeedbackMsg(
          `Todas las fotos disponibles en OT de ${selectedReport.tankDisplayCode} ya estaban anexadas.`
        );
        return;
      }

      updateReport(selectedReport.id, (prev) => ({
        ...prev,
        witnesses: [...prev.witnesses, ...imported],
      }));
      setFeedbackMsg(
        `${imported.length} fotografía(s) importada(s) automáticamente desde las OT del tanque ${selectedReport.tankDisplayCode}.`
      );
    } finally {
      setIsImportingOtPhotos(false);
    }
  };

  const handleRemoveWitness = (witnessId: string) => {
    if (!selectedReport) return;
    updateReport(selectedReport.id, (prev) => ({
      ...prev,
      witnesses: prev.witnesses.filter((w) => w.id !== witnessId),
    }));
  };

  const handleMarkAllStepsVerified = () => {
    if (!selectedReport) return;
    updateReport(selectedReport.id, (prev) => ({
      ...prev,
      testResult: 'APROBADA — CERO FUGAS',
      steps: prev.steps.map((st) => ({
        ...st,
        verified: true,
        observation: st.observation || 'Verificado en campo conforme a PTS.',
      })),
    }));
    setFeedbackMsg(
      `Las 7 etapas del PTS de ${selectedReport.tankDisplayCode} quedaron verificadas y aprobadas.`
    );
  };

  const handleCreateNewReportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const sameTankCount = reports.filter((r) => r.tankId === createTankId).length;
    const psiVal = Math.max(10, Number(createPressurePsi) || 50);
    const holdVal = Math.max(5, Number(createHoldMin) || 60);

    const created = createHydrostaticReportTemplateForTank(createTankId, {
      activeUserName,
      executionDateYmd: createDateYmd,
      isOfficialT2307: false,
      reportSeq: sameTankCount + 1,
    });

    created.testPressurePsi = psiVal;
    created.initialPressurePsi = psiVal;
    created.finalPressurePsi = psiVal;
    created.holdDurationMin = holdVal;
    created.testResult = createResult;
    created.isOfficialSeed = false;
    created.steps = created.steps.map((st) => ({
      ...st,
      verified: createAllStepsVerified,
      observation: createAllStepsVerified ? 'Verificado en sitio conforme al PTS.' : '',
    }));

    const nextList = [created, ...reports];
    setReports(nextList);
    saveHydrostaticReports(nextList);
    setSelectedId(created.id);
    setDetailTab('ficha_etapas');
    setIsCreateModalOpen(false);
    setFeedbackMsg(
      `Reporte ${created.reportCode} (${created.tankDisplayCode}) creado automáticamente con sus dimensiones API 650 y procedimiento PTS.`
    );
  };

  const handleDeleteCustomReport = (rec: HydrostaticTestReportRecord) => {
    if (rec.isOfficialSeed) return;
    const nextList = reports.filter((r) => r.id !== rec.id);
    setReports(nextList);
    saveHydrostaticReports(nextList);
    if (selectedId === rec.id) {
      setSelectedId(nextList[0]?.id ?? '');
    }
    setFeedbackMsg(`Reporte ${rec.reportCode} eliminado del historial local.`);
  };

  return (
    <div className="min-w-0 space-y-4">
      {/* Executive Header Strip */}
      <section className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-start gap-3 sm:items-center">
            <OfficialLogo className="h-10 w-auto" frameClassName="px-1.5 py-0.5" />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                  <Droplets className="h-4 w-4 text-sky-700" />
                  Reportes de Prueba Hidrostática y PTS (50 psi · Techo Flotante y Tanques)
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono font-semibold text-sky-800">ILE-PTS-PH</span>
              </div>
              <p className="text-xs text-slate-600">
                Procedimiento oficial PTS incorporado para <strong>T 23-07</strong> y replicado automáticamente para todos los tanques de techo flotante (<strong>T 23-03 a T 23-07</strong>) y campaña general, con generación automática en <strong>PDF</strong> y <strong>Word (.docx)</strong> e inclusión de <strong>Testigos Fotográficos</strong>.
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsCreateModalOpen(true)}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Nuevo Reporte PTS (Otro Tanque)
            </button>
          </div>
        </div>

        {feedbackMsg && (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-950">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
              {feedbackMsg}
            </span>
            <button
              type="button"
              onClick={() => setFeedbackMsg(null)}
              className="shrink-0 font-semibold text-emerald-800 hover:underline"
            >
              Ocultar
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900">
            <span className="flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-700" />
              {errorMsg}
            </span>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="shrink-0 font-semibold text-rose-800 hover:underline"
            >
              Cerrar
            </button>
          </div>
        )}

        {/* Quantitative Strip */}
        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-200 pt-3.5 sm:grid-cols-4">
          <div>
            <div className="text-[11px] font-medium text-slate-500">Reportes PTS Activos</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-slate-900 tabular-nums">
              {summaryStats.total}
            </div>
            <div className="text-[11px] text-slate-600 tabular-nums">
              {summaryStats.floatingCount} de techo flotante
            </div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500">Pruebas Aprobadas</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-emerald-700 tabular-nums">
              {summaryStats.approved} / {summaryStats.total}
            </div>
            <div className="text-[11px] text-emerald-800">Cero fugas a 50 psi</div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500">Testigos Fotográficos</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-sky-700 tabular-nums">
              {summaryStats.totalWitnesses}
            </div>
            <div className="text-[11px] text-slate-600">Embebidos en PDF / Word</div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500">Tanques Aplicables (Flotante)</div>
            <div className="mt-0.5 font-mono text-xs font-bold text-slate-900">
              {FLOATING_ROOF_HYDROSTATIC_TANKS.map((t) => TANK_INFO[t].displayCode).join(' · ')}
            </div>
            <div className="text-[11px] text-slate-600">Línea Drenaje Techo Flotante</div>
          </div>
        </div>
      </section>

      {/* Master-Detail Workspace */}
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
                  placeholder="Buscar tanque, código PTS, resultado..."
                  className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setTankScopeFilter('Todos')}
                  className={`rounded px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    tankScopeFilter === 'Todos'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Todos ({reports.length})
                </button>
                <button
                  type="button"
                  onClick={() => setTankScopeFilter('TechoFlotante')}
                  className={`rounded px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    tankScopeFilter === 'TechoFlotante'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Techo Flotante (5)
                </button>
                {FLOATING_ROOF_HYDROSTATIC_TANKS.map((tId) => (
                  <button
                    key={tId}
                    type="button"
                    onClick={() => setTankScopeFilter(tId)}
                    className={`rounded px-2 py-1 font-mono text-[11px] font-semibold transition-colors whitespace-nowrap ${
                      tankScopeFilter === tId
                        ? 'bg-white text-sky-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {TANK_INFO[tId].displayCode}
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
                filteredReports.map((rec) => {
                  const isActive = selectedReport?.id === rec.id;
                  const verifiedSteps = rec.steps.filter((s) => s.verified).length;
                  return (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => setSelectedId(rec.id)}
                      className={`flex w-full flex-col gap-1 px-2.5 py-3 text-left transition-colors ${
                        isActive ? 'bg-sky-50/80' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-sky-800">
                          {rec.tankDisplayCode} · {rec.ptsCode}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                          {formatYmdSlash(rec.executionDateYmd)}
                        </span>
                      </div>
                      <div className="text-xs font-semibold text-slate-900">
                        Techo {rec.roofType} ({rec.fuelType}) · {rec.testPressurePsi} psi
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] tabular-nums">
                        <span
                          className={`font-semibold ${
                            rec.testResult === 'APROBADA — CERO FUGAS'
                              ? 'text-emerald-700'
                              : rec.testResult === 'EN EJECUCIÓN'
                                ? 'text-sky-700'
                                : 'text-amber-700'
                          }`}
                        >
                          {rec.testResult}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className="text-slate-600">{verifiedSteps}/7 etapas</span>
                        <span className="text-slate-300">·</span>
                        <span className="font-mono font-semibold text-slate-700">
                          {rec.witnesses.length} foto(s)
                        </span>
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
              Seleccione un tanque para visualizar y generar su reporte de prueba hidrostática PTS.
            </div>
          ) : (
            <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
              {/* Official Controlled Header (Matches Reports & Minutes) */}
              <div className="p-3 pb-0 sm:p-4 sm:pb-0">
                <ControlledDocHeader
                  title={`PRUEBA HIDROSTÁTICA PTS — ${selectedReport.tankDisplayCode} (${selectedReport.fuelType})`}
                  subtitle={
                    <>
                      Circuito: <strong className="font-semibold text-slate-800">{selectedReport.circuitTested}</strong> ·{' '}
                      {selectedReport.diameterLabel} · Vol: {selectedReport.volumeLabel}
                    </>
                  }
                  documentCode={selectedReport.ptsCode || selectedReport.reportCode}
                  revision="00"
                  issueDateLabel={formatYmdSlash(selectedReport.executionDateYmd)}
                />
              </div>

              {/* Top Report Action & Export Bar */}
              <div className="border-b border-slate-200 px-4 py-3 sm:px-6">
                <div className="flex flex-col gap-3 xl:flex-row xl:items-start xl:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 tabular-nums">
                      <span className="font-mono font-bold text-sky-800">
                        {selectedReport.ptsCode}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono font-semibold text-slate-700">
                        {selectedReport.reportCode}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatYmdLongEs(selectedReport.executionDateYmd)}</span>
                      {selectedReport.officialPdfPath && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-emerald-700">
                            PTS Oficial Base Adjunto
                          </span>
                        </>
                      )}
                    </div>
                    <h3 className="text-base font-bold text-slate-900">
                      Tanque {selectedReport.tankDisplayCode} ({selectedReport.fuelType}) — Prueba Hidrostática {selectedReport.circuitTested}
                    </h3>
                    <p className="text-xs text-slate-600">
                      {selectedReport.diameterLabel} · Vol: {selectedReport.volumeLabel} ·{' '}
                      <strong>{selectedReport.witnesses.length} testigo(s) fotográfico(s)</strong> ·{' '}
                      Planificador:{' '}
                      <strong className="text-slate-900">
                        {selectedReport.signatures.planificadorPor || INSTITUTIONAL_META.planificador}
                      </strong>
                    </p>
                  </div>

                  {/* Direct Automatic PDF / Word / Archiver Actions */}
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isProcessingExport !== null}
                      onClick={() => void handleDownloadPdf(selectedReport)}
                      className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
                    >
                      {isProcessingExport === 'pdf' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <FileText className="h-3.5 w-3.5 text-rose-300" />
                      )}
                      Generar PDF (con Testigos)
                    </button>

                    <button
                      type="button"
                      disabled={isProcessingExport !== null}
                      onClick={() => void handleDownloadDocx(selectedReport)}
                      className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60"
                    >
                      {isProcessingExport === 'docx' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <FileType2 className="h-3.5 w-3.5 text-blue-100" />
                      )}
                      Generar Word (.docx)
                    </button>

                    <button
                      type="button"
                      disabled={isProcessingExport !== null}
                      onClick={() => void handleArchiveReport(selectedReport, 'pdf')}
                      title="Guardar copia PDF en el Archivador Global del sistema"
                      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:border-sky-600 hover:text-sky-700 disabled:opacity-60"
                    >
                      <Archive className="h-3.5 w-3.5 text-sky-700" />
                      Archivar PDF
                    </button>

                    <button
                      type="button"
                      disabled={isProcessingExport !== null}
                      onClick={() => void handleArchiveReport(selectedReport, 'docx')}
                      title="Guardar copia Word (.docx) en el Archivador Global del sistema"
                      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:border-blue-600 hover:text-blue-700 disabled:opacity-60"
                    >
                      <Archive className="h-3.5 w-3.5 text-blue-700" />
                      Archivar Word
                    </button>

                    {!selectedReport.isOfficialSeed && (
                      <button
                        type="button"
                        onClick={() => handleDeleteCustomReport(selectedReport)}
                        title="Eliminar este reporte personalizado"
                        className="inline-flex shrink-0 items-center rounded-md border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Detail Tabs */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
                    <button
                      type="button"
                      onClick={() => setDetailTab('ficha_etapas')}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        detailTab === 'ficha_etapas'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <ClipboardCheck className="h-3.5 w-3.5 text-sky-700" />
                      Ficha PTS, Parámetros y 7 Etapas
                    </button>
                    <button
                      type="button"
                      onClick={() => setDetailTab('testigos')}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        detailTab === 'testigos'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Camera className="h-3.5 w-3.5 text-sky-700" />
                      Testigos Fotográficos ({selectedReport.witnesses.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setDetailTab('visor_pdf')}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        detailTab === 'visor_pdf'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Eye className="h-3.5 w-3.5 text-sky-700" />
                      Vista Previa PDF {selectedReport.officialPdfPath ? '/ PTS Original' : ''}
                    </button>
                  </div>
                </div>
              </div>

              {/* TAB 1: FICHA PTS, PARÁMETROS Y 7 ETAPAS */}
              {detailTab === 'ficha_etapas' && (
                <div className="space-y-6 p-4 sm:p-6">
                  {/* Live Editable Field Parameters */}
                  <div className="rounded-lg border border-sky-200 bg-sky-50/50 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-sky-950">
                        Parámetros de Prueba en Campo (Editables — Se reflejan en PDF y Word)
                      </h4>
                      <button
                        type="button"
                        onClick={handleMarkAllStepsVerified}
                        className="inline-flex items-center gap-1 rounded-md border border-emerald-600 bg-white px-2.5 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-50"
                      >
                        <FileCheck2 className="h-3.5 w-3.5" />
                        Marcar 7 Etapas Verificadas
                      </button>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <label className="block text-[11px]">
                        <span className="font-semibold text-slate-700">Fecha Ejecución</span>
                        <input
                          type="date"
                          value={selectedReport.executionDateYmd}
                          onChange={(e) =>
                            updateReport(selectedReport.id, (prev) => ({
                              ...prev,
                              executionDateYmd: e.target.value,
                            }))
                          }
                          className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-slate-900"
                        />
                      </label>

                      <label className="block text-[11px]">
                        <span className="font-semibold text-slate-700">Presión Inicial (psi)</span>
                        <input
                          type="number"
                          min={0}
                          max={200}
                          value={selectedReport.initialPressurePsi}
                          onChange={(e) =>
                            updateReport(selectedReport.id, (prev) => ({
                              ...prev,
                              initialPressurePsi: Number(e.target.value) || 0,
                            }))
                          }
                          className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-slate-900"
                        />
                      </label>

                      <label className="block text-[11px]">
                        <span className="font-semibold text-slate-700">Presión Final (psi)</span>
                        <input
                          type="number"
                          min={0}
                          max={200}
                          value={selectedReport.finalPressurePsi}
                          onChange={(e) =>
                            updateReport(selectedReport.id, (prev) => ({
                              ...prev,
                              finalPressurePsi: Number(e.target.value) || 0,
                            }))
                          }
                          className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-slate-900"
                        />
                      </label>

                      <label className="block text-[11px]">
                        <span className="font-semibold text-slate-700">Retención (min)</span>
                        <input
                          type="number"
                          min={5}
                          max={480}
                          value={selectedReport.holdDurationMin}
                          onChange={(e) =>
                            updateReport(selectedReport.id, (prev) => ({
                              ...prev,
                              holdDurationMin: Number(e.target.value) || 0,
                            }))
                          }
                          className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-slate-900"
                        />
                      </label>

                      <label className="block text-[11px]">
                        <span className="font-semibold text-slate-700">Explosimetría LEL</span>
                        <input
                          type="text"
                          value={selectedReport.lelReadingPct}
                          onChange={(e) =>
                            updateReport(selectedReport.id, (prev) => ({
                              ...prev,
                              lelReadingPct: e.target.value,
                            }))
                          }
                          className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-slate-900"
                        />
                      </label>

                      <label className="block text-[11px]">
                        <span className="font-semibold text-slate-700">Oxígeno O₂</span>
                        <input
                          type="text"
                          value={selectedReport.o2ReadingPct}
                          onChange={(e) =>
                            updateReport(selectedReport.id, (prev) => ({
                              ...prev,
                              o2ReadingPct: e.target.value,
                            }))
                          }
                          className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-slate-900"
                        />
                      </label>

                      <label className="block text-[11px]">
                        <span className="font-semibold text-slate-700">Manómetro TQ / Serial</span>
                        <input
                          type="text"
                          value={selectedReport.manometerSerial}
                          onChange={(e) =>
                            updateReport(selectedReport.id, (prev) => ({
                              ...prev,
                              manometerSerial: e.target.value,
                            }))
                          }
                          className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-slate-900"
                        />
                      </label>

                      <label className="block text-[11px]">
                        <span className="font-semibold text-slate-700">Dictamen Final</span>
                        <select
                          value={selectedReport.testResult}
                          onChange={(e) =>
                            updateReport(selectedReport.id, (prev) => ({
                              ...prev,
                              testResult: e.target.value as HydrostaticTestResultStatus,
                            }))
                          }
                          className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-900"
                        >
                          <option value="APROBADA — CERO FUGAS">APROBADA — CERO FUGAS</option>
                          <option value="EN EJECUCIÓN">EN EJECUCIÓN</option>
                          <option value="OBSERVACIÓN / REPARAR">OBSERVACIÓN / REPARAR</option>
                        </select>
                      </label>

                      <label className="col-span-2 block text-[11px] sm:col-span-4">
                        <span className="font-semibold text-slate-700">
                          Planificador Responsable (Planificación y Control)
                        </span>
                        <input
                          type="text"
                          value={
                            selectedReport.signatures.planificadorPor ??
                            INSTITUTIONAL_META.planificador
                          }
                          onChange={(e) => {
                            const nextPlanner = e.target.value;
                            updateReport(selectedReport.id, (prev) => ({
                              ...prev,
                              roles: {
                                ...prev.roles,
                                planificador: `${nextPlanner || INSTITUTIONAL_META.planificador}: Planificación del alcance EDT, programación en el Cronograma Maestro, asignación en el Planificador Diario, control de HH y seguimiento de ejecución de la prueba hidrostática en el Tanque ${prev.tankDisplayCode}.`,
                              },
                              signatures: {
                                ...prev.signatures,
                                planificadorPor: nextPlanner,
                              },
                            }));
                          }}
                          placeholder="Ej. Ing. Yrania Blanco"
                          className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-900"
                        />
                      </label>
                    </div>
                  </div>

                  {/* Section 1 & 2: Objetivo, Alcance y Normativa */}
                  <div className="space-y-2.5 text-xs">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                      1. Objetivo, Alcance y Marco Normativo ({selectedReport.tankDisplayCode})
                    </h4>
                    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-2 text-slate-700 leading-relaxed">
                      <p>
                        <strong className="text-slate-900">Objetivo:</strong> {selectedReport.objective}
                      </p>
                      <p>
                        <strong className="text-slate-900">Alcance:</strong> {selectedReport.scope}
                      </p>
                      <ul className="list-disc space-y-1 pl-5 text-[11px] text-slate-600">
                        {selectedReport.normativeRefs.map((ref) => (
                          <li key={ref}>{ref}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* Section 3: Ficha Técnica y Datos Métricos */}
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                      2. Ficha Técnica y Datos Métricos del Tanque ({selectedReport.tankDisplayCode})
                    </h4>
                    <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200">
                      <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                        <tbody className="divide-y divide-slate-200">
                          <tr>
                            <th className="w-40 bg-slate-50 px-3 py-2 font-semibold text-slate-700">
                              Identificación / Placa
                            </th>
                            <td className="px-3 py-2 font-semibold text-slate-900">
                              {selectedReport.plateId}
                            </td>
                            <th className="w-40 bg-slate-50 px-3 py-2 font-semibold text-slate-700">
                              Tipo de Techo / Servicio
                            </th>
                            <td className="px-3 py-2 text-slate-900">
                              Techo {selectedReport.roofType} / {selectedReport.fuelType}
                            </td>
                          </tr>
                          <tr>
                            <th className="bg-slate-50 px-3 py-2 font-semibold text-slate-700">
                              Norma / Año / Contrato
                            </th>
                            <td className="px-3 py-2 text-slate-900">
                              {selectedReport.normYearContract}
                            </td>
                            <th className="bg-slate-50 px-3 py-2 font-semibold text-slate-700">
                              Diámetro / Radio
                            </th>
                            <td className="px-3 py-2 font-mono text-slate-900 tabular-nums">
                              {selectedReport.diameterLabel}
                            </td>
                          </tr>
                          <tr>
                            <th className="bg-slate-50 px-3 py-2 font-semibold text-slate-700">
                              Altura del Tanque
                            </th>
                            <td className="px-3 py-2 font-mono text-slate-900 tabular-nums">
                              {selectedReport.heightLabel}
                            </td>
                            <th className="bg-slate-50 px-3 py-2 font-semibold text-slate-700">
                              Volumen Geométrico
                            </th>
                            <td className="px-3 py-2 font-mono text-slate-900 tabular-nums">
                              {selectedReport.volumeLabel}
                            </td>
                          </tr>
                          <tr>
                            <th className="bg-slate-50 px-3 py-2 font-semibold text-slate-700">
                              Capacidad en Barriles
                            </th>
                            <td className="px-3 py-2 font-mono font-semibold text-slate-900 tabular-nums">
                              {selectedReport.barrelsLabel}
                            </td>
                            <th className="bg-slate-50 px-3 py-2 font-semibold text-slate-700">
                              Presión / Fluido
                            </th>
                            <td className="px-3 py-2 font-mono font-semibold text-sky-800">
                              {selectedReport.testPressurePsi} psi sostenidos | {selectedReport.testFluid}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Section 4: Secuencia Operacional 7 Etapas (Interactiva) */}
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                      3. Secuencia Operacional Paso a Paso y Control en Campo (7 Etapas)
                    </h4>
                    <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200">
                      <table className="w-full min-w-[700px] border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-900 text-[11px] font-bold uppercase tracking-wider text-white">
                            <th className="w-36 px-3 py-2.5">Etapa / Actividad</th>
                            <th className="px-3 py-2.5">Descripción Técnica</th>
                            <th className="w-44 px-3 py-2.5">Peligros y Controles</th>
                            <th className="w-44 px-3 py-2.5">Verificación y Obs.</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {selectedReport.steps.map((st) => (
                            <tr key={st.stepNumber} className="align-top hover:bg-slate-50/70">
                              <td className="bg-slate-50 px-3 py-2.5 font-semibold text-slate-900">
                                {st.stage}
                              </td>
                              <td className="px-3 py-2.5 leading-relaxed text-slate-700">
                                {st.technicalDesc}
                              </td>
                              <td className="px-3 py-2.5 space-y-1 text-[11px] leading-relaxed text-slate-600">
                                <p>
                                  <strong className="text-rose-800">Riesgo:</strong> {st.hazards}
                                </p>
                                <p>
                                  <strong className="text-emerald-800">Control:</strong> {st.controls}
                                </p>
                              </td>
                              <td className="px-3 py-2.5 space-y-1.5">
                                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold">
                                  <input
                                    type="checkbox"
                                    checked={st.verified}
                                    onChange={() =>
                                      updateReport(selectedReport.id, (prev) => ({
                                        ...prev,
                                        steps: prev.steps.map((item) =>
                                          item.stepNumber === st.stepNumber
                                            ? { ...item, verified: !item.verified }
                                            : item
                                        ),
                                      }))
                                    }
                                    className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                                  />
                                  <span className={st.verified ? 'text-emerald-700' : 'text-amber-700'}>
                                    {st.verified ? 'VERIFICADO' : 'PENDIENTE'}
                                  </span>
                                </label>
                                <input
                                  type="text"
                                  value={st.observation}
                                  placeholder="Observación de campo..."
                                  onChange={(e) =>
                                    updateReport(selectedReport.id, (prev) => ({
                                      ...prev,
                                      steps: prev.steps.map((item) =>
                                        item.stepNumber === st.stepNumber
                                          ? { ...item, observation: e.target.value }
                                          : item
                                      ),
                                    }))
                                  }
                                  className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-800 focus:border-sky-600 focus:outline-none"
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Section 5: Stop Work & Signatures */}
                  <div className="rounded-lg border border-amber-400 bg-amber-50 p-3.5 text-xs text-amber-950">
                    <div className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-amber-900">
                      <ShieldAlert className="h-4 w-4 shrink-0" />
                      Reglas de Oro — Suspensión Inmediata (Stop Work)
                    </div>
                    <p className="mt-1 leading-relaxed">
                      Detener inmediatamente el bombeo y despresurizar de forma controlada si se presenta:{' '}
                      {selectedReport.stopWorkRules.join(' ')}
                    </p>
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-xs text-slate-700">
                    <span className="font-bold text-slate-900">Planificación y Control:</span>{' '}
                    {selectedReport.roles.planificador ||
                      `${selectedReport.signatures.planificadorPor || INSTITUTIONAL_META.planificador}: Planificación EDT, programación en cronograma, asignación en planificador diario y seguimiento de ejecución en el Tanque ${selectedReport.tankDisplayCode}.`}
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-center text-xs">
                      <div className="font-bold text-sky-900">ELABORADO POR</div>
                      <div className="mt-2 font-semibold text-slate-900">
                        {selectedReport.signatures.elaboradoPor}
                      </div>
                      <div className="text-[11px] text-slate-600">Ingeniero Residente</div>
                    </div>
                    <div className="rounded-lg border border-sky-200 bg-sky-50/60 p-3 text-center text-xs">
                      <div className="font-bold text-sky-900">PLANIFICADO POR</div>
                      <div className="mt-2 font-semibold text-slate-900">
                        {selectedReport.signatures.planificadorPor || INSTITUTIONAL_META.planificador}
                      </div>
                      <div className="text-[11px] text-slate-600">Planificador Principal</div>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-center text-xs">
                      <div className="font-bold text-sky-900">REVISADO POR</div>
                      <div className="mt-2 font-semibold text-slate-900">
                        {selectedReport.signatures.revisadoPor}
                      </div>
                      <div className="text-[11px] text-slate-600">Gerente de Operaciones</div>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-center text-xs">
                      <div className="font-bold text-sky-900">AVALADO POR (SIAHO)</div>
                      <div className="mt-2 font-semibold text-slate-900">
                        {selectedReport.signatures.avaladoSiaho}
                      </div>
                      <input
                        type="text"
                        value={selectedReport.signatures.avaladoSiahoCi}
                        onChange={(e) =>
                          updateReport(selectedReport.id, (prev) => ({
                            ...prev,
                            signatures: { ...prev.signatures, avaladoSiahoCi: e.target.value },
                          }))
                        }
                        placeholder="C.I. Inspector SIAHO..."
                        className="mt-1.5 w-full rounded border border-slate-300 bg-white px-2 py-0.5 text-center font-mono text-[11px]"
                      />
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-center text-xs">
                      <div className="font-bold text-sky-900">APROBADO POR (PDVSA)</div>
                      <div className="mt-2 font-semibold text-slate-900">
                        {selectedReport.signatures.aprobadoPdvsa}
                      </div>
                      <div className="text-[11px] font-mono text-slate-600">
                        Fecha: {formatYmdSlash(selectedReport.executionDateYmd)}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: TESTIGOS FOTOGRÁFICOS */}
              {detailTab === 'testigos' && (
                <div className="space-y-5 p-4 sm:p-6">
                  {/* Add / Capture / Import Witnesses Panel */}
                  <div className="rounded-lg border border-sky-200 bg-sky-50/50 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="text-xs font-bold uppercase tracking-wider text-sky-950">
                          Anexar Testigos Fotográficos — {selectedReport.tankDisplayCode}
                        </h4>
                        <p className="text-[11px] text-slate-600">
                          Todas las fotos cargadas aquí se insertan automáticamente en una grilla técnica de 2 columnas tanto al generar el <strong>PDF</strong> como el <strong>Word (.docx)</strong>.
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <label className="block text-[11px]">
                        <span className="font-semibold text-slate-700">Etapa de la Prueba Hidrostática</span>
                        <select
                          value={newWitnessStage}
                          onChange={(e) => setNewWitnessStage(e.target.value)}
                          className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                        >
                          {HYDROSTATIC_WITNESS_STAGES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="block text-[11px]">
                        <span className="font-semibold text-slate-700">
                          Descripción / Pie de Foto (opcional)
                        </span>
                        <input
                          type="text"
                          value={newWitnessCaption}
                          onChange={(e) => setNewWitnessCaption(e.target.value)}
                          placeholder="Ej. Manómetro TQ estabilizado en 50 psi..."
                          className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                        />
                      </label>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-sky-700 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-800">
                        <Upload className="h-3.5 w-3.5" />
                        <span>Subir Fotos del Dispositivo</span>
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          onChange={(e) => void handleUploadWitnessFiles(e, 'upload')}
                          className="hidden"
                        />
                      </label>

                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-emerald-700 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-800">
                        <Camera className="h-3.5 w-3.5" />
                        <span>Tomar Foto en Campo</span>
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={(e) => void handleUploadWitnessFiles(e, 'camera')}
                          className="hidden"
                        />
                      </label>

                      <button
                        type="button"
                        disabled={isImportingOtPhotos}
                        onClick={() => void handleImportFromOtEvidences()}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-sky-600 hover:text-sky-700 disabled:opacity-60"
                      >
                        {isImportingOtPhotos ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-700" />
                        ) : (
                          <FolderInput className="h-3.5 w-3.5 text-sky-700" />
                        )}
                        Importar Fotos de OT ({selectedReport.tankDisplayCode})
                      </button>
                    </div>
                  </div>

                  {/* Witness Grid */}
                  {selectedReport.witnesses.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-6 py-10 text-center text-xs text-slate-500">
                      <Camera className="mx-auto h-7 w-7 text-slate-400" />
                      <p className="mt-2 font-semibold text-slate-700">
                        Aún no hay testigos fotográficos anexados para {selectedReport.tankDisplayCode}
                      </p>
                      <p className="mt-1">
                        Suba imágenes, tome fotos con la cámara del teléfono o importe fotos desde las OT del tanque.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      {selectedReport.witnesses.map((w, idx) => (
                        <div
                          key={w.id}
                          className="flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm"
                        >
                          <div className="flex items-center justify-between gap-2 bg-slate-900 px-3 py-2 text-[11px] font-bold text-white">
                            <span className="truncate">
                              Testigo #{idx + 1} · {selectedReport.tankDisplayCode}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveWitness(w.id)}
                              className="inline-flex items-center gap-1 rounded bg-rose-600/90 px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-rose-700"
                              title="Eliminar testigo fotográfico"
                            >
                              <Trash2 className="h-3 w-3" />
                              Quitar
                            </button>
                          </div>

                          <div className="flex h-48 items-center justify-center bg-slate-100 p-2">
                            <img
                              src={w.dataUrl}
                              alt={w.caption}
                              className="max-h-full max-w-full rounded object-contain"
                            />
                          </div>

                          <div className="space-y-2 border-t border-slate-200 p-3 text-xs">
                            <select
                              value={w.stage}
                              onChange={(e) =>
                                updateReport(selectedReport.id, (prev) => ({
                                  ...prev,
                                  witnesses: prev.witnesses.map((item) =>
                                    item.id === w.id ? { ...item, stage: e.target.value } : item
                                  ),
                                }))
                              }
                              className="w-full rounded border border-slate-300 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-800"
                            >
                              {HYDROSTATIC_WITNESS_STAGES.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>

                            <input
                              type="text"
                              value={w.caption}
                              onChange={(e) =>
                                updateReport(selectedReport.id, (prev) => ({
                                  ...prev,
                                  witnesses: prev.witnesses.map((item) =>
                                    item.id === w.id ? { ...item, caption: e.target.value } : item
                                  ),
                                }))
                              }
                              placeholder="Descripción del testigo..."
                              className="w-full rounded border border-slate-300 px-2 py-1 text-xs text-slate-900"
                            />

                            <div className="flex items-center justify-between font-mono text-[10px] text-slate-500 tabular-nums">
                              <span>
                                Origen:{' '}
                                {w.source === 'camera'
                                  ? 'Cámara'
                                  : w.source === 'ot_evidence'
                                    ? 'Evidencia OT'
                                    : 'Archivo'}
                              </span>
                              <span>{w.capturedAt.slice(0, 16).replace('T', ' ')}</span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: LIVE PDF PREVIEW & ORIGINAL PTS */}
              {detailTab === 'visor_pdf' && (
                <div className="flex flex-col">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs tabular-nums">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPdfPreviewMode('generado')}
                        className={`rounded px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          pdfPreviewMode === 'generado'
                            ? 'bg-sky-700 text-white'
                            : 'border border-slate-300 bg-white text-slate-700 hover:text-slate-900'
                        }`}
                      >
                        Reporte Generado en Vivo (incl. {selectedReport.witnesses.length} Testigos)
                      </button>
                      {selectedReport.officialPdfPath && (
                        <button
                          type="button"
                          onClick={() => setPdfPreviewMode('original')}
                          className={`rounded px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                            pdfPreviewMode === 'original'
                              ? 'bg-sky-700 text-white'
                              : 'border border-slate-300 bg-white text-slate-700 hover:text-slate-900'
                          }`}
                        >
                          PTS Oficial Original Adjunto (T 23-07)
                        </button>
                      )}
                    </div>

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
                          <span className="min-w-[42px] text-center font-mono text-[11px] font-semibold text-slate-800">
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
                        <span>Generando vista previa PDF...</span>
                      </div>
                    )}

                    {!pdfLoading && pdfError && (
                      <div className="mx-auto max-w-md rounded-lg border border-amber-300 bg-amber-50 p-5 text-center text-xs text-amber-950">
                        <AlertTriangle className="mx-auto h-6 w-6 text-amber-700" />
                        <p className="mt-2">{pdfError}</p>
                      </div>
                    )}

                    {!pdfLoading && !pdfError && pdfDoc && (
                      <div className="mx-auto flex w-fit min-w-full flex-col items-center">
                        <div className="relative rounded border border-slate-300 bg-white shadow-md">
                          {pdfRendering && (
                            <div className="pointer-events-none absolute right-2 top-2 z-10 inline-flex items-center gap-1 rounded bg-slate-900/75 px-2 py-1 text-[10px] font-semibold text-white">
                              <Loader2 className="h-3 w-3 animate-spin" />
                              Pág. {pdfCurrentPage}...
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

      {/* Modal: Create Hydrostatic PTS Report for Any Tank */}
      {isCreateModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-stretch justify-center bg-slate-900/80 p-0 sm:items-center sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label="Generar Nuevo Reporte de Prueba Hidrostática PTS"
        >
          <div className="flex h-[100dvh] w-screen flex-col overflow-hidden rounded-none border-0 bg-white shadow-2xl sm:h-auto sm:max-h-[90vh] sm:max-w-lg sm:rounded-xl sm:border sm:border-slate-200">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200 px-3 py-2.5 sm:gap-3 sm:px-5 sm:py-3">
              <div className="flex min-w-0 items-center gap-2">
                <FilePlus2 className="h-4 w-4 shrink-0 text-sky-700" />
                <h3 className="truncate text-sm font-bold text-slate-900">
                  Nuevo Reporte de Prueba Hidrostática PTS
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="sgm-close-btn"
                aria-label="Cerrar modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateNewReportSubmit} className="space-y-4 overflow-y-auto p-4 sm:p-5">
              <p className="text-xs text-slate-600">
                Seleccione el tanque de Planta Guatire. El sistema cargará automáticamente sus dimensiones exactas (Diámetro, Altura, Volumen, Barriles), la matriz PTS de 7 etapas y habilitará la exportación directa a PDF y Word con testigos fotográficos.
              </p>

              <label className="block text-xs">
                <span className="font-semibold text-slate-700">Tanque Destino (T-23-01 a T-23-08)</span>
                <select
                  value={createTankId}
                  onChange={(e) => setCreateTankId(e.target.value as TankId)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900 focus:border-sky-600 focus:outline-none"
                >
                  {INSTITUTIONAL_META.tanques.map((tId) => {
                    const info = TANK_INFO[tId];
                    return (
                      <option key={tId} value={tId}>
                        {info.displayCode} — Techo {info.roofType} ({info.fuelType}) · Ø {info.diameterM}m ·{' '}
                        {info.volumeBarrels.toLocaleString('es-VE', { maximumFractionDigits: 2 })} BBL
                      </option>
                    );
                  })}
                </select>
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-xs">
                  <span className="font-semibold text-slate-700">Fecha de Ejecución</span>
                  <input
                    type="date"
                    required
                    value={createDateYmd}
                    onChange={(e) => setCreateDateYmd(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900"
                  />
                </label>

                <label className="block text-xs">
                  <span className="font-semibold text-slate-700">Dictamen de Prueba</span>
                  <select
                    value={createResult}
                    onChange={(e) => setCreateResult(e.target.value as HydrostaticTestResultStatus)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                  >
                    <option value="APROBADA — CERO FUGAS">APROBADA — CERO FUGAS</option>
                    <option value="EN EJECUCIÓN">EN EJECUCIÓN</option>
                    <option value="OBSERVACIÓN / REPARAR">OBSERVACIÓN / REPARAR</option>
                  </select>
                </label>

                <label className="block text-xs">
                  <span className="font-semibold text-slate-700">Presión Sostenida (psi)</span>
                  <input
                    type="number"
                    min={10}
                    max={200}
                    value={createPressurePsi}
                    onChange={(e) => setCreatePressurePsi(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900"
                  />
                </label>

                <label className="block text-xs">
                  <span className="font-semibold text-slate-700">Tiempo de Retención (min)</span>
                  <input
                    type="number"
                    min={5}
                    max={480}
                    value={createHoldMin}
                    onChange={(e) => setCreateHoldMin(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900"
                  />
                </label>
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-800">
                <input
                  type="checkbox"
                  checked={createAllStepsVerified}
                  onChange={(e) => setCreateAllStepsVerified(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-sky-700"
                />
                Iniciar con las 7 etapas del PTS marcadas como verificadas
              </label>

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-md bg-sky-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-sky-800"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Crear Reporte PTS
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
