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
  Maximize2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Wrench,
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
} from '../../data/activitiesData';
import {
  ALL_COMPUTOS_METRICOS_ITEMS,
  COMPUTOS_METRICOS_CHAPTERS,
} from '../../data/computosMetricosData';
import { buildCorrectiveReportPresetFromGtec } from '../../data/gtecCorrectiveIntegration';
import { FieldStateMap } from '../../types/fieldState';
import {
  CorrectiveActivityItem,
  CorrectiveMaintenanceReportRecord,
  CorrectivePhotoWitness,
  SludgeMovementRow,
  formatM3,
  formatPctVe,
  formatYmdToSlashDate,
  formatYmdToSpanishLong,
  generateCorrectiveReportPdfBlob,
  loadCorrectiveReportsHistory,
  saveCorrectiveReportsHistory,
} from '../../utils/correctiveReportsHistory';
import {
  ConsolidatedCorrectivePhoto,
  fileToCorrectivePhotoWitness,
  gatherCorrectivePhotoWitnesses,
  generateConsolidatedCorrectiveDocxBlob,
  generateConsolidatedCorrectivePdfBlob,
  generateCorrectiveSingleDocxBlob,
} from '../../utils/correctiveConsolidatedExport';
import { fetchPdfWithOfflineCache } from '../../utils/offlineCache';
import { OfficialLogo } from '../OfficialLogo';
import { HydrostaticPtsReportsPanel } from './HydrostaticPtsReportsPanel';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface CorrectiveReportsHistoryViewProps {
  activeUserName?: string;
  initialSection?: 'correctivo' | 'hidrostatica';
  workOrders?: WorkOrder[];
  archetypes?: ActivityArchetype[];
  fieldStateMap?: FieldStateMap;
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
  onReportsCountChange,
  onPopupOpenChange,
}: CorrectiveReportsHistoryViewProps) {
  const [activeSection, setActiveSection] = useState<'correctivo' | 'hidrostatica'>(initialSection);
  const [hydrostaticCount, setHydrostaticCount] = useState<number>(5);
  const [reports, setReports] = useState<CorrectiveMaintenanceReportRecord[]>(
    loadCorrectiveReportsHistory
  );

  useEffect(() => {
    setActiveSection(initialSection);
  }, [initialSection]);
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

  // New Corrective Report Form States
  const [formCode, setFormCode] = useState<string>('REP-TK2301-031');
  const [formRevision, setFormRevision] = useState<string>('01');
  const [formDateYmd, setFormDateYmd] = useState<string>('2026-12-01');
  const [formAsset, setFormAsset] = useState<string>('Tanque 23-01');
  const [formActivityMain, setFormActivityMain] = useState<string>(
    'Mantenimiento Correctivo / Saneamiento'
  );
  const [formResidency, setFormResidency] = useState<string>(activeUserName);
  const [formCoord, setFormCoord] = useState<string>('Ing. Samuel Gill');
  const [formPlannerCoord, setFormPlannerCoord] = useState<string>(INSTITUTIONAL_META.planificador);
  const [formObjective, setFormObjective] = useState<string>(
    'Consolidar actividades SIHO-A, avance de saneamiento y balance de movimiento de lodos.'
  );
  const [formExtractedM3, setFormExtractedM3] = useState<string>('0');
  const [formDisposedM3, setFormDisposedM3] = useState<string>('0');
  const [formDestination, setFormDestination] = useState<string>('Palmoriche (Evacuado)');
  const [formActivityTitle, setFormActivityTitle] = useState<string>(
    'Saneamiento y Limpieza Mecánica'
  );
  const [formActivityDesc, setFormActivityDesc] = useState<string>('');
  const [formActivityPct, setFormActivityPct] = useState<string>('100');
  const [formEvidenceFront, setFormEvidenceFront] = useState<string>('Interior del Tanque 23-01.');
  const [formEvidenceObserved, setFormEvidenceObserved] = useState<string>('');
  const [formEvidenceSiho, setFormEvidenceSiho] = useState<string>(
    'Permiso de trabajo vigente, ventilación forzada activa y EPP completo.'
  );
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
    setFormObjective(preset.objective);
    setFormActivityTitle(preset.activityTitle);
    setFormActivityDesc(preset.activityDesc);
    setFormEvidenceFront(preset.evidenceFront);
    setFormEvidenceObserved(preset.evidenceObserved);
    setFormEvidenceSiho(preset.evidenceSiho);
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
        rep.activityMain.toLowerCase().includes(q) ||
        rep.technicalResidency.toLowerCase().includes(q) ||
        rep.managementCoord.toLowerCase().includes(q) ||
        rep.dateLabel.toLowerCase().includes(q) ||
        rep.objective.toLowerCase().includes(q) ||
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
      totalActivities += rep.activities.length;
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
    if (activeSection !== 'correctivo') return;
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
  }, [activeSection, consolidatedScope, reports, workOrders]);

  const scopedCorrectiveOrders = useMemo(
    () =>
      workOrders.filter(
        (wo) => wo.modality === 'Correctivo' && (consolidatedScope === 'Todos' || wo.tank === consolidatedScope)
      ),
    [workOrders, consolidatedScope]
  );

  const scopedReportsCount = useMemo(() => {
    if (consolidatedScope === 'Todos') return reports.length;
    const normTarget = consolidatedScope.toUpperCase().replace(/[^A-Z0-9-]/g, '');
    return reports.filter((r) => {
      const aNorm = r.asset.toUpperCase().replace(/TANQUE\s+/g, 'T-').replace(/[^A-Z0-9-]/g, '');
      return (
        aNorm.includes(normTarget) ||
        r.asset.toLowerCase().includes(consolidatedScope.replace('T-', '').toLowerCase())
      );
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
    if (!selectedReport) return;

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
          blob = generateCorrectiveReportPdfBlob(selectedReport);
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
  }, [selectedReport]);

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

  const handleDownloadReportPdf = useCallback((report: CorrectiveMaintenanceReportRecord) => {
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
      void fetchPdfWithOfflineCache(report.pdfPath)
        .then(({ buffer }) => {
          const blob = new Blob([buffer], { type: 'application/pdf' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          window.setTimeout(() => URL.revokeObjectURL(url), 1500);
        })
        .catch(() => {
          const fallback = generateCorrectiveReportPdfBlob(report);
          const url = URL.createObjectURL(fallback);
          const a = document.createElement('a');
          a.href = url;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          window.setTimeout(() => URL.revokeObjectURL(url), 1500);
        });
      return;
    }

    const generated = generateCorrectiveReportPdfBlob(report);
    const url = URL.createObjectURL(generated);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  }, []);

  const handleExportHistoryCsv = useCallback(() => {
    const headers = [
      'Código',
      'Revisión',
      'Fecha',
      'Activo',
      'Actividad Principal',
      'Residencia Técnica',
      'Gerencia',
      'Lodos Extraídos (m3)',
      'Lodos Evacuados (m3)',
      'Lodos Remanentes (m3)',
      'Actividades Ejecutadas',
      'Objeto',
    ];
    const escapeCell = (val: string | number) => {
      const s = String(val ?? '');
      return `"${s.replace(/"/g, '""')}"`;
    };
    const rows = reports.map((r) => {
      const ext = r.sludgeMovements.find((s) => s.kind === 'extracted')?.volumeM3 ?? 0;
      const disp = r.sludgeMovements.find((s) => s.kind === 'disposed')?.volumeM3 ?? 0;
      const rem = r.sludgeMovements.find((s) => s.kind === 'remaining')?.volumeM3 ?? 0;
      const acts = r.activities.map((a) => `${a.item}. ${a.activity}: ${a.statusLabel}`).join(' | ');
      return [
        r.code,
        r.revision,
        r.dateLabel,
        r.asset,
        r.activityMain,
        r.technicalResidency,
        r.managementCoord,
        ext.toFixed(2),
        disp.toFixed(2),
        rem.toFixed(2),
        acts,
        r.objective,
      ]
        .map(escapeCell)
        .join(',');
    });
    const csv = `\uFEFF${headers.map(escapeCell).join(',')}\n${rows.join('\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Historial-Mantenimiento-Correctivo-SGM-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    setFeedbackMsg('Historial consolidado exportado en formato CSV / Excel.');
  }, [reports]);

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
          const matchingOtPhotos = consolidatedPhotos.filter((p) => {
            const normReport = report.asset
              .toUpperCase()
              .replace(/TANQUE\s+/g, 'T-')
              .replace(/[^A-Z0-9-]/g, '');
            const normPhoto = p.tank
              .toUpperCase()
              .replace(/TANQUE\s+/g, 'T-')
              .replace(/[^A-Z0-9-]/g, '');
            return normPhoto.includes(normReport) || normReport.includes(normPhoto);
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
      [consolidatedPhotos]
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
            triggerBlobDownload(blob, `Informe-Consolidado-Correctivo-${scopeTag}-${dateTag}.pdf`);
            setFeedbackMsg(
              `Informe consolidado correctivo PDF generado (${photos.length} testigos fotográficos incluidos).`
            );
          } else {
            const blob = await generateConsolidatedCorrectiveDocxBlob(payload);
            triggerBlobDownload(blob, `Informe-Consolidado-Correctivo-${scopeTag}-${dateTag}.docx`);
            setFeedbackMsg(
              `Informe consolidado correctivo Word (.docx) generado (${photos.length} testigos fotográficos incluidos).`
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
            description: `Testigo fotográfico de mantenimiento correctivo en ${target.asset}.`,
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
          description: formEvidenceObserved.trim() || `Testigo de campo — ${formAsset.trim()}`,
          location: formEvidenceFront.trim() || formAsset.trim(),
        });
        if (w) convertedList.push(w);
      }
      if (convertedList.length > 0) {
        setFormPhotoWitnesses((prev) => [...prev, ...convertedList]);
      }
    };

    const handleOpenNewModal = () => {
    const nextNum = reports.length + 30;
    setFormCode(`REP-TK2301-0${nextNum}`);
    setFormRevision('01');
    setFormDateYmd(new Date().toISOString().slice(0, 10));
    setFormAsset('Tanque 23-01');
    setFormActivityMain('Mantenimiento Correctivo / Saneamiento');
    setFormResidency(activeUserName);
    setFormCoord('Ing. Samuel Gill');
    setFormPlannerCoord(INSTITUTIONAL_META.planificador);
    setFormObjective(
      'Consolidar actividades de seguridad industrial (SIHO-A), avance de saneamiento y balance volumétrico de movimiento de lodos.'
    );
    setFormExtractedM3('0');
    setFormDisposedM3('0');
    setFormDestination('Palmoriche (Evacuado)');
    setFormActivityTitle('Saneamiento y Limpieza Mecánica');
    setFormActivityDesc(
      'Continuación de labores correctivas, saneamiento interior y control atmosférico.'
    );
    setFormActivityPct('100');
    setFormEvidenceFront('Interior del Tanque 23-01.');
    setFormEvidenceObserved(
      'Cuadrilla ejecutando actividades correctivas conforme al permiso de trabajo vigente.'
    );
    setFormEvidenceSiho(
      'Operación ejecutada bajo permiso de trabajo vigente, ventilación forzada activa y EPP completo.'
    );
    setFormPhotoWitnesses([]);
    setFormAttachedPdfName('');
    setFormAttachedPdfDataUrl('');
    setFormError(null);
    setIsNewModalOpen(true);
  };

  const handleCreateReportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formCode.trim() || !formAsset.trim()) {
      setFormError('Ingrese al menos el código del reporte y el equipo / activo.');
      return;
    }
    const ext = Math.max(0, Number.parseFloat(formExtractedM3) || 0);
    const disp = Math.max(0, Math.min(ext > 0 ? ext : Number.MAX_SAFE_INTEGER, Number.parseFloat(formDisposedM3) || 0));
    const rem = Math.max(0, Math.round((ext - disp) * 100) / 100);
    const dispPct = ext > 0 ? Math.round((disp / ext) * 10000) / 100 : 0;
    const remPct = ext > 0 ? Math.round((rem / ext) * 10000) / 100 : 0;
    const actPct = Math.max(0, Math.min(100, Number.parseInt(formActivityPct, 10) || 0));

    const activities: CorrectiveActivityItem[] = [
      {
        item: '01',
        activity: 'Permisología de Trabajo y Charla SIHO-A',
        description:
          'Apertura formal de permisos de trabajo y charla diaria de seguridad en espacios confinados.',
        statusLabel: 'Completado (100%)',
        progressPct: 100,
      },
      {
        item: '02',
        activity: formActivityTitle.trim() || 'Actividad Correctiva de Campo',
        description:
          formActivityDesc.trim() || 'Ejecución de mantenimiento correctivo en frente de obra.',
        statusLabel:
          actPct === 100
            ? 'Completado (100%)'
            : `${actPct}% Ejecutado (${100 - actPct}% Pendiente)`,
        progressPct: actPct,
      },
    ];

    const sludgeMovements: SludgeMovementRow[] = [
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
    ];

    const slashDate = formatYmdToSlashDate(formDateYmd);
    const nowIso = new Date().toISOString();
    const created: CorrectiveMaintenanceReportRecord = {
      id: `rep-custom-${Date.now()}`,
      code: formCode.trim().toUpperCase(),
      revision: formRevision.trim() || '01',
      dateYmd: formDateYmd,
      dateLabel: slashDate,
      executionDateLong: formatYmdToSpanishLong(formDateYmd),
      asset: formAsset.trim(),
      contractor: 'Inversora La Experta B.G',
      activityMain: formActivityMain.trim() || 'Mantenimiento Correctivo',
      technicalResidency: formResidency.trim() || activeUserName,
      managementCoord: formCoord.trim() || 'Ing. Samuel Gill',
      plannerCoord: formPlannerCoord.trim() || INSTITUTIONAL_META.planificador,
      objective: formObjective.trim(),
      activities,
      sludgeMovements,
      fieldEvidence: {
        front: formEvidenceFront.trim() || `Interior de ${formAsset.trim()}`,
        observedActivity: formEvidenceObserved.trim() || formActivityDesc.trim(),
        sihoConditions: formEvidenceSiho.trim(),
        recordDateLabel: slashDate,
        caption: `Registro de campo — ${formAsset.trim()} (${slashDate})`,
      },
      photoWitnesses: formPhotoWitnesses,
      pdfDataUrl: formAttachedPdfDataUrl || undefined,
      pdfFilename:
        formAttachedPdfName || `${formCode.trim()}-${formAsset.trim().replace(/\s+/g, '_')}.pdf`,
      isOfficialSeed: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const next = [created, ...reports];
    setReports(next);
    saveCorrectiveReportsHistory(next);
    setSelectedId(created.id);
    setIsNewModalOpen(false);
    setFeedbackMsg(`Reporte ${created.code} anexado al historial de mantenimiento correctivo.`);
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
      ) : (
        <>
      {/* Executive Header & Action Strip */}
      <section className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-start gap-3 sm:items-center">
            <OfficialLogo className="h-10 w-auto" frameClassName="px-1.5 py-0.5" />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                  <History className="h-4 w-4 text-sky-700" />
                  Historial de Reportes de Mantenimiento Correctivo
                </span>
                <span aria-hidden="true">·</span>
                <span>Inversora La Experta B.G., C.A.</span>
                <span aria-hidden="true">·</span>
                <span>Control SIHO-A y Movimiento de Lodos</span>
              </div>
              <p className="text-xs text-slate-600">
                Repositorio cronológico de reportes diarios de mantenimiento correctivo, saneamiento,
                seguridad SIHO-A y balance volumétrico de lodos con respaldo PDF integrado.
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportHistoryCsv}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-sky-600 hover:text-sky-700"
            >
              <Download className="h-3.5 w-3.5 text-sky-700" />
              Exportar CSV
            </button>
            <button
              type="button"
              onClick={handleOpenNewModal}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-sky-700 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-sky-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Anexar Reporte Correctivo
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
                Generador Automático Consolidado Correctivo
              </span>
              <span className="text-[11px] font-semibold text-slate-700">
                Planificadora Principal: {INSTITUTIONAL_META.planificador}
              </span>
            </div>
            <p className="text-xs text-slate-600">
              Consolida automáticamente todas las OT Correctivas en campo, reportes diarios de movimiento de lodos y testigos fotográficos capturados, exportando en formato oficial PDF o Word (.docx).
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
              <strong className="text-slate-900">{scopedCorrectiveOrders.length}</strong> OT Correctivas en alcance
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
            Estructura estandarizada: Identificación · OT Correctivas · Lodos · Matriz Fotográfica · 4 Firmas
          </span>
        </div>

        {consolidatedPhotos.length > 0 && (
          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
            {consolidatedPhotos.slice(0, 6).map((p) => (
              <div
                key={p.id}
                className="overflow-hidden rounded-md border border-slate-200 bg-white"
              >
                <img
                  src={p.dataUrl}
                  alt={p.title}
                  className="h-20 w-full object-cover"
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
                      Reporte Diario de Mantenimiento y Movimiento de Lodos
                    </h3>
                    <p className="text-xs leading-relaxed text-slate-600">
                      <strong className="text-slate-800">Objeto:</strong> {selectedReport.objective}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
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
                      onClick={() => handleDownloadReportPdf(selectedReport)}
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

                {/* View Mode Tabs: Structured Summary vs Original Embedded PDF */}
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
                      Resumen Técnico y Lodos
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
                      Documento PDF Original {pdfNumPages > 0 ? `(${pdfNumPages} págs.)` : ''}
                    </button>
                  </div>

                  <span className="text-[11px] font-medium text-slate-500">
                    {selectedReport.isOfficialSeed
                      ? 'Documento oficial anexado en campo'
                      : 'Registro complementario guardado localmente'}
                  </span>
                </div>
              </div>

              {detailTab === 'resumen' ? (
                <div className="space-y-6 p-4 sm:p-6">
                  {/* Section 1: Identificación Operativa */}
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                      1. Identificación Operativa
                    </h4>
                    <div className="mt-2.5 overflow-x-auto rounded-lg border border-slate-200">
                      <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                        <tbody className="divide-y divide-slate-200">
                          <tr>
                            <th className="w-40 bg-slate-50 px-3.5 py-2 font-semibold text-slate-700">
                              Empresa Contratista
                            </th>
                            <td className="px-3.5 py-2 text-slate-900">
                              {selectedReport.contractor}
                            </td>
                            <th className="w-40 bg-slate-50 px-3.5 py-2 font-semibold text-slate-700">
                              Fecha de Ejecución
                            </th>
                            <td className="px-3.5 py-2 text-slate-900">
                              {selectedReport.executionDateLong}
                            </td>
                          </tr>
                          <tr>
                            <th className="bg-slate-50 px-3.5 py-2 font-semibold text-slate-700">
                              Equipo / Activo
                            </th>
                            <td className="px-3.5 py-2 font-semibold text-slate-900">
                              {selectedReport.asset}
                            </td>
                            <th className="bg-slate-50 px-3.5 py-2 font-semibold text-slate-700">
                              Actividad Principal
                            </th>
                            <td className="px-3.5 py-2 text-slate-900">
                              {selectedReport.activityMain}
                            </td>
                          </tr>
                          <tr>
                            <th className="bg-slate-50 px-3.5 py-2 font-semibold text-slate-700">
                              Residencia Técnica
                            </th>
                            <td className="px-3.5 py-2 text-slate-900">
                              {selectedReport.technicalResidency}
                            </td>
                            <th className="bg-slate-50 px-3.5 py-2 font-semibold text-slate-700">
                              Gerencia / Coordinación
                            </th>
                            <td className="px-3.5 py-2 text-slate-900">
                              {selectedReport.managementCoord}
                            </td>
                          </tr>
                          <tr>
                            <th className="bg-slate-50 px-3.5 py-2 font-semibold text-slate-700">
                              Planificadora Principal
                            </th>
                            <td className="px-3.5 py-2 font-semibold text-slate-900">
                              {selectedReport.plannerCoord || INSTITUTIONAL_META.planificador}
                            </td>
                            <th className="bg-slate-50 px-3.5 py-2 font-semibold text-slate-700">
                              Documento Maestro
                            </th>
                            <td className="px-3.5 py-2 font-mono text-slate-800">
                              {INSTITUTIONAL_META.documentoMaster}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Section 2: Actividades de Mantenimiento y Control SIHO-A */}
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                      2. Actividades de Mantenimiento y Control SIHO-A
                    </h4>
                    <div className="mt-2.5 overflow-x-auto rounded-lg border border-slate-200">
                      <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                            <th className="w-14 px-3.5 py-2.5 text-center">Ítem</th>
                            <th className="w-44 px-3.5 py-2.5">Actividad Ejecutada</th>
                            <th className="px-3.5 py-2.5">Descripción Técnica y Control Operativo</th>
                            <th className="w-48 px-3.5 py-2.5">Estatus / Avance</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {selectedReport.activities.map((act) => (
                            <tr key={`${act.item}-${act.activity}`}>
                              <td className="px-3.5 py-2.5 text-center font-mono font-semibold text-slate-700 tabular-nums">
                                {act.item}
                              </td>
                              <td className="px-3.5 py-2.5 font-semibold text-slate-900">
                                {act.activity}
                              </td>
                              <td className="px-3.5 py-2.5 leading-relaxed text-slate-700">
                                {act.description}
                              </td>
                              <td className="px-3.5 py-2.5">
                                <div
                                  className={`font-semibold ${
                                    act.progressPct === 100
                                      ? 'text-emerald-700'
                                      : act.progressPct !== null
                                        ? 'text-amber-700'
                                        : 'text-sky-700'
                                  }`}
                                >
                                  {act.statusLabel}
                                </div>
                                {act.progressPct !== null && (
                                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                                    <div
                                      className={`h-full ${
                                        act.progressPct === 100
                                          ? 'bg-emerald-600'
                                          : 'bg-amber-600'
                                      }`}
                                      style={{ width: `${act.progressPct}%` }}
                                    />
                                  </div>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Section 3: Reporte de Movimiento de Lodos */}
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                        3. Reporte de Movimiento de Lodos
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

                    <div className="mt-2.5 overflow-x-auto rounded-lg border border-slate-200">
                      <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-600">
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

                    {/* Visual Volumetric Split Bar */}
                    {(() => {
                      const dispRow = selectedReport.sludgeMovements.find(
                        (s) => s.kind === 'disposed'
                      );
                      const remRow = selectedReport.sludgeMovements.find(
                        (s) => s.kind === 'remaining'
                      );
                      if (!dispRow && !remRow) return null;
                      const dispPct = dispRow?.percentagePct ?? 0;
                      const remPct = remRow?.percentagePct ?? 0;
                      return (
                        <div className="mt-2.5 space-y-1">
                          <div className="flex h-2.5 w-full overflow-hidden rounded-sm bg-slate-200">
                            <div
                              className="h-full bg-emerald-600"
                              style={{ width: `${Math.min(100, Math.max(0, dispPct))}%` }}
                              title={`Evacuado a disposición final: ${formatPctVe(dispPct)}`}
                            />
                            <div
                              className="h-full bg-amber-500"
                              style={{ width: `${Math.min(100, Math.max(0, remPct))}%` }}
                              title={`Remanente en fosa: ${formatPctVe(remPct)}`}
                            />
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-slate-600 tabular-nums">
                            <span>
                              Evacuado a disposición final: {formatM3(dispRow?.volumeM3 ?? 0)} (
                              {formatPctVe(dispPct)})
                            </span>
                            <span>
                              Pendiente en fosa: {formatM3(remRow?.volumeM3 ?? 0)} (
                              {formatPctVe(remPct)})
                            </span>
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  {/* Section 4: Evidencia Fotográfica y Condiciones en Campo */}
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                        4. Evidencia Fotográfica de Actividades en Campo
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
                          Ver registro fotográfico en PDF (Pág. {pdfNumPages >= 2 ? 2 : 1})
                        </button>
                      </div>
                    </div>

                    <div className="mt-2.5 rounded-lg border border-slate-200 bg-slate-50/60 p-4 text-xs">
                      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <dt className="font-semibold text-slate-700">Frente de Trabajo</dt>
                          <dd className="mt-0.5 text-slate-900">
                            {selectedReport.fieldEvidence.front}
                          </dd>
                        </div>
                        <div>
                          <dt className="font-semibold text-slate-700">Fecha de Registro</dt>
                          <dd className="mt-0.5 font-mono text-slate-900 tabular-nums">
                            {selectedReport.fieldEvidence.recordDateLabel}
                          </dd>
                        </div>
                        <div className="sm:col-span-2">
                          <dt className="font-semibold text-slate-700">Actividad Observada</dt>
                          <dd className="mt-0.5 leading-relaxed text-slate-900">
                            {selectedReport.fieldEvidence.observedActivity}
                          </dd>
                        </div>
                        <div className="sm:col-span-2">
                          <dt className="font-semibold text-slate-700">Condiciones SIHO-A</dt>
                          <dd className="mt-0.5 leading-relaxed text-slate-900">
                            {selectedReport.fieldEvidence.sihoConditions}
                          </dd>
                        </div>
                      </dl>

                      {(selectedReport.photoWitnesses?.length ?? 0) > 0 && (
                        <div className="mt-4 border-t border-slate-200 pt-3">
                          <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-700">
                            Testigos Fotográficos Adjuntos ({selectedReport.photoWitnesses!.length})
                          </div>
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            {selectedReport.photoWitnesses!.map((w) => (
                              <div
                                key={w.id}
                                className="overflow-hidden rounded-md border border-slate-200 bg-white"
                              >
                                <img
                                  src={w.dataUrl}
                                  alt={w.title}
                                  className="h-40 w-full object-cover"
                                />
                                <div className="flex items-start justify-between gap-2 p-2.5">
                                  <div className="min-w-0">
                                    <div className="truncate text-xs font-bold text-slate-900">
                                      {w.otCode ? `[${w.otCode}] ` : ''}
                                      {w.title}
                                    </div>
                                    <div className="text-[10px] text-sky-700">
                                      {w.location} · {w.capturedAt}
                                    </div>
                                    <p className="mt-0.5 text-[11px] text-slate-600">{w.description}</p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => handleRemovePhotoFromReport(selectedReport.id, w.id)}
                                    title="Eliminar testigo fotográfico"
                                    className="rounded p-1 text-rose-600 hover:bg-rose-50"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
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

      {/* Modal: Attach / Register New Corrective Maintenance Report */}
      {isNewModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label="Anexar Reporte de Mantenimiento Correctivo"
        >
          <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-5">
              <div className="flex min-w-0 items-center gap-2">
                <FilePlus2 className="h-4 w-4 shrink-0 text-sky-700" />
                <h3 className="truncate text-sm font-bold text-slate-900">
                  Anexar Reporte Diario de Mantenimiento Correctivo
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

            <form onSubmit={handleCreateReportSubmit} className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
              {formError && (
                <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
                  {formError}
                </div>
              )}

              <div className="rounded-lg border border-sky-200 bg-sky-50/70 p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-bold text-sky-950">
                    <Sparkles className="h-3.5 w-3.5 text-sky-700" />
                    <span>Cargar Actividad desde GTEC-IM-ET-2023-009 (Cap. 6.1–6.20)</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleApplyGtecPresetToReport}
                    className="rounded-md bg-sky-700 px-3 py-1 text-[11px] font-bold text-white hover:bg-sky-800"
                  >
                    Auto-llenar Reporte
                  </button>
                </div>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <select
                    value={gtecPresetChapter}
                    onChange={(e) => {
                      setGtecPresetChapter(e.target.value);
                      setGtecPresetPartida('');
                    }}
                    aria-label="Capítulo GTEC para reporte correctivo"
                    className="w-full rounded border border-sky-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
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
                    aria-label="Partida GTEC para reporte correctivo"
                    className="w-full rounded border border-sky-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  >
                    <option value="">Todo el Capítulo {gtecPresetChapter}</option>
                    {gtecPresetItems.map((it) => (
                      <option key={it.codigo} value={it.codigo}>
                        {it.codigo} — {it.descripcion.slice(0, 72)} ({it.unidad})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="block text-xs">
                  <span className="font-semibold text-slate-700">Código del Reporte</span>
                  <input
                    type="text"
                    required
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                  />
                </label>
                <label className="block text-xs">
                  <span className="font-semibold text-slate-700">Revisión</span>
                  <input
                    type="text"
                    value={formRevision}
                    onChange={(e) => setFormRevision(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                  />
                </label>
                <label className="block text-xs">
                  <span className="font-semibold text-slate-700">Fecha de Ejecución</span>
                  <input
                    type="date"
                    required
                    value={formDateYmd}
                    onChange={(e) => setFormDateYmd(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-xs">
                  <span className="font-semibold text-slate-700">Equipo / Activo</span>
                  <input
                    type="text"
                    required
                    value={formAsset}
                    onChange={(e) => setFormAsset(e.target.value)}
                    placeholder="Ej. T-23-01, T-23-03, T-23-08"
                    className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                  />
                </label>
                <label className="block text-xs">
                  <span className="font-semibold text-slate-700">Actividad Principal</span>
                  <input
                    type="text"
                    value={formActivityMain}
                    onChange={(e) => setFormActivityMain(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                  />
                </label>
                <label className="block text-xs">
                  <span className="font-semibold text-slate-700">Residencia Técnica</span>
                  <input
                    type="text"
                    value={formResidency}
                    onChange={(e) => setFormResidency(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                  />
                </label>
                <label className="block text-xs">
                  <span className="font-semibold text-slate-700">Gerencia / Coordinación</span>
                  <input
                    type="text"
                    value={formCoord}
                    onChange={(e) => setFormCoord(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                  />
                </label>
                <label className="block text-xs sm:col-span-2">
                  <span className="font-semibold text-slate-700">Planificadora Principal</span>
                  <input
                    type="text"
                    value={formPlannerCoord}
                    onChange={(e) => setFormPlannerCoord(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                  />
                </label>
              </div>

              <label className="block text-xs">
                <span className="font-semibold text-slate-700">Objeto del Reporte</span>
                <textarea
                  rows={2}
                  value={formObjective}
                  onChange={(e) => setFormObjective(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                />
              </label>

              <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3.5 space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <Wrench className="h-3.5 w-3.5 text-sky-700" />
                  Actividad Correctiva y Movimiento de Lodos
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <label className="block text-xs sm:col-span-2">
                    <span className="font-semibold text-slate-700">Actividad Correctiva Clave</span>
                    <input
                      type="text"
                      value={formActivityTitle}
                      onChange={(e) => setFormActivityTitle(e.target.value)}
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                    />
                  </label>
                  <label className="block text-xs">
                    <span className="font-semibold text-slate-700">Avance (%)</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={formActivityPct}
                      onChange={(e) => setFormActivityPct(e.target.value)}
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                    />
                  </label>
                </div>
                <label className="block text-xs">
                  <span className="font-semibold text-slate-700">Descripción Técnica</span>
                  <textarea
                    rows={2}
                    value={formActivityDesc}
                    onChange={(e) => setFormActivityDesc(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                  />
                </label>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <label className="block text-xs">
                    <span className="font-semibold text-slate-700">Lodos Extraídos (m³)</span>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      value={formExtractedM3}
                      onChange={(e) => setFormExtractedM3(e.target.value)}
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                    />
                  </label>
                  <label className="block text-xs">
                    <span className="font-semibold text-slate-700">Lodos Evacuados (m³)</span>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      value={formDisposedM3}
                      onChange={(e) => setFormDisposedM3(e.target.value)}
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                    />
                  </label>
                  <label className="block text-xs">
                    <span className="font-semibold text-slate-700">Destino Disposición Final</span>
                    <input
                      type="text"
                      value={formDestination}
                      onChange={(e) => setFormDestination(e.target.value)}
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                    />
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-xs">
                  <span className="font-semibold text-slate-700">Frente de Trabajo (Campo)</span>
                  <input
                    type="text"
                    value={formEvidenceFront}
                    onChange={(e) => setFormEvidenceFront(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                  />
                </label>
                <label className="block text-xs">
                  <span className="font-semibold text-slate-700">Condiciones SIHO-A</span>
                  <input
                    type="text"
                    value={formEvidenceSiho}
                    onChange={(e) => setFormEvidenceSiho(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                  />
                </label>
                <label className="block text-xs sm:col-span-2">
                  <span className="font-semibold text-slate-700">Actividad Observada en Campo</span>
                  <input
                    type="text"
                    value={formEvidenceObserved}
                    onChange={(e) => setFormEvidenceObserved(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                  />
                </label>
              </div>

              <div className="rounded-lg border border-dashed border-sky-300 bg-sky-50/60 p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-slate-800">
                      Testigos Fotográficos del Mantenimiento Correctivo ({formPhotoWitnesses.length})
                    </span>
                    <p className="text-[11px] text-slate-500">
                      Se incorporan automáticamente en los reportes PDF y Word (.docx).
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
                  <div className="mt-2.5 grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {formPhotoWitnesses.map((w) => (
                      <div key={w.id} className="relative overflow-hidden rounded border border-slate-200 bg-white">
                        <img src={w.dataUrl} alt={w.title} className="h-16 w-full object-cover" />
                        <button
                          type="button"
                          onClick={() =>
                            setFormPhotoWitnesses((prev) => prev.filter((item) => item.id !== w.id))
                          }
                          className="absolute right-1 top-1 rounded bg-white/90 p-0.5 text-rose-700 hover:bg-white"
                          aria-label="Quitar foto"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-slate-800">
                      Anexar PDF de Respaldo (opcional)
                    </span>
                    <p className="text-[11px] text-slate-500">
                      Si no adjunta PDF, el sistema genera automáticamente un PDF oficial con los datos ingresados y testigos fotográficos.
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

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3">
                <button
                  type="button"
                  onClick={() => setIsNewModalOpen(false)}
                  className="rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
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
        </>
      )}
    </div>
  );
}
