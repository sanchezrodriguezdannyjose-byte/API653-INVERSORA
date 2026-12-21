import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Maximize2,
  Share2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { INSTITUTIONAL_META } from '../data/activitiesData';
import { fetchPdfWithOfflineCache } from '../utils/offlineCache';
import { DesignerCredit } from './DesignerCredit';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export type PdfDocTab =
  | 'ordenes'
  | 'edt'
  | 'manual_maestro'
  | 'computos_metricos'
  | 'medidas_tanques'
  | 'pts_hidrostatica_t2307';

interface PdfDocsModalProps {
  isOpen: boolean;
  initialDoc?: PdfDocTab;
  onClose: () => void;
}

export function PdfDocsModal({ isOpen, initialDoc, onClose }: PdfDocsModalProps) {
  const [activeDoc, setActiveDoc] = useState<PdfDocTab>(initialDoc ?? 'ordenes');

  useEffect(() => {
    if (isOpen && initialDoc) {
      setActiveDoc(initialDoc);
    }
  }, [isOpen, initialDoc]);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageInput, setPageInput] = useState<string>('1');
  const [zoomScale, setZoomScale] = useState<number | 'fit'>('fit');
  const [effectiveScale, setEffectiveScale] = useState<number>(1);
  const [loading, setLoading] = useState<boolean>(false);
  const [renderingPage, setRenderingPage] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [pdfSource, setPdfSource] = useState<'network' | 'cache' | 'generated' | null>(null);
  const [reloadTick, setReloadTick] = useState<number>(0);

  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [stageWidth, setStageWidth] = useState<number>(0);

  const docs: Record<
    PdfDocTab,
    {
      title: string;
      subtitle: string;
      pages: string;
      path: string;
      filename: string;
    }
  > = useMemo(
    () => ({
      ordenes: {
        title: 'Archivo Normativo de Órdenes y Procedimientos (Referencia Base → Planta Guatire T-23-01 a T-23-08)',
        subtitle:
          'Procedimientos de referencia para las 256 OT del sistema integrado Guatire con MM-MANT-API-001, formatos FMT-SGM, cuadrillas, límites SIAHO, EPP y Niveles I–V',
        pages: '136 páginas',
        path: INSTITUTIONAL_META.pdfOrdenesPath,
        filename: 'Ordenes_Programadas_Normativas_Planta_Guatire_API653.pdf',
      },
      edt: {
        title: 'EDT, Cronograma Maestro y Especificaciones Técnicas (API 653)',
        subtitle:
          'Estructura de Desglose de Trabajo Fases I–VI, Consolidado HH Multi-Tanque, Especificaciones y Protocolos SIAHO',
        pages: '5 páginas',
        path: INSTITUTIONAL_META.pdfEdtPath,
        filename: 'EDT_Cronograma_Especificaciones_Tanques_API653.pdf',
      },
      manual_maestro: {
        title: 'Manual Maestro de Mantenimiento Preventivo y Predictivo (MM-MANT-API-001)',
        subtitle:
          'Taxonomía Sistemas 100/200/300, Matriz Anual M1–M12, SOPs 3.1–3.6, Programa Predictivo END y Seguridad SIAHO',
        pages: '12 páginas',
        path: INSTITUTIONAL_META.pdfManualMaestroPath,
        filename: 'Manual_Maestro_Mantenimiento_MP_MPd_MM_MANT_API_001.pdf',
      },
      computos_metricos: {
        title: 'Cómputos Métricos y Especificaciones Técnicas (GTEC-IM-ET-2023-009 · Rev. 4)',
        subtitle:
          'Especificación Técnica GTEC TK 23-01 PD Guatire (Limpieza e Inspección): 20 Capítulos (6.1–6.20), 109 Partidas, Alcance, Medición y Forma de Pago',
        pages: '250 páginas',
        path: INSTITUTIONAL_META.pdfComputosMetricosPath,
        filename: 'Computos_Metricos_Especificaciones_GTEC_IM_ET_2023_009_Rev4.pdf',
      },
      medidas_tanques: {
        title: 'Dimensiones y Capacidades Volumétricas — Tanques Planta Guatire',
        subtitle:
          'Tabla oficial de Diámetro, Radio, Altura, Techo, Combustible y Capacidad (m³, Litros, Barriles) de T 23-01 a T 23-08',
        pages: '1 página',
        path: INSTITUTIONAL_META.pdfMedidasTanquesPath,
        filename: 'Medidas_y_Capacidades_Tanques_Planta_Guatire.pdf',
      },
      pts_hidrostatica_t2307: {
        title: 'PTS Prueba Hidrostática Línea de Drenaje de Techo Flotante — T 23-07 (ILE-PTS-PH-T2307)',
        subtitle:
          'Procedimiento de Trabajo Seguro, Ficha Técnica, Secuencia Operacional (7 Etapas), Reglas de Oro y Firmas Empresa/PDVSA',
        pages: '3 páginas',
        path: INSTITUTIONAL_META.pdfPtsHidrostaticaT2307Path,
        filename: 'PTS_Prueba_Hidrostatica_Techo_Flotante_T23-07.pdf',
      },
    }),
    []
  );

  const current = docs[activeDoc];

  // Close with Escape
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

  // Measure available stage width for fit-to-width rendering
  useEffect(() => {
    if (!isOpen) return;
    const el = stageRef.current;
    if (!el) return;

    const updateSize = () => {
      setStageWidth(el.clientWidth);
    };
    updateSize();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateSize);
      return () => window.removeEventListener('resize', updateSize);
    }

    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [isOpen]);

  // Fetch PDF through authenticated session, build Blob URL + load PDF.js document
  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    let objectUrl: string | null = null;
    let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;

    async function loadPdf() {
      setLoading(true);
      setErrorMsg(null);
      setShareFeedback(null);
      setPdfSource(null);
      setBlobUrl(null);
      setPdfFile(null);
      setPdfDoc(null);
      setNumPages(0);
      setCurrentPage(1);
      setPageInput('1');
      setZoomScale('fit');

      try {
        const { buffer, source } = await fetchPdfWithOfflineCache(current.path);

        const pdfBlob = new Blob([buffer], { type: 'application/pdf' });
        objectUrl = URL.createObjectURL(pdfBlob);
        const fileObj = new File([pdfBlob], current.filename, {
          type: 'application/pdf',
        });

        // Pass a cloned buffer so worker transfer does not detach our Blob data
        loadingTask = pdfjsLib.getDocument({
          data: new Uint8Array(buffer.slice(0)),
        });
        const loadedDoc = await loadingTask.promise;

        if (cancelled) {
          void loadingTask.destroy();
          URL.revokeObjectURL(objectUrl);
          return;
        }

        setPdfSource(source);
        setBlobUrl(objectUrl);
        setPdfFile(fileObj);
        setPdfDoc(loadedDoc);
        setNumPages(loadedDoc.numPages);
      } catch (err) {
        if (!cancelled) {
          const code = err instanceof Error ? err.message : '';
          setErrorMsg(
            code === 'COOKIE_CHECK_OR_HTML'
              ? 'El navegador bloqueó la cookie de seguridad para archivos PDF dentro del visor embebido. Abra la aplicación en una pestaña independiente del navegador o habilite las cookies de sesión para este sitio.'
              : code === 'PDF_NOT_FOUND'
                ? 'El archivo PDF estático no se encuentra disponible en el servidor en este momento.'
                : code === 'OFFLINE_PDF_NOT_CACHED'
                  ? 'Sin conexión a internet y este documento aún no está en la caché local del dispositivo. Conéctese brevemente o pulse «Preparar PDFs Offline» en el panel principal para almacenarlo.'
                  : 'No se pudo cargar la vista previa del PDF en este dispositivo. Puede intentar descargarlo o recargar la página.'
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadPdf();

    return () => {
      cancelled = true;
      if (loadingTask) {
        void loadingTask.destroy();
      }
      if (objectUrl) {
        const urlToRevoke = objectUrl;
        window.setTimeout(() => URL.revokeObjectURL(urlToRevoke), 5000);
      }
    };
  }, [isOpen, current.path, current.filename, reloadTick]);

  // Render active page onto high-DPI canvas
  useEffect(() => {
    if (!isOpen || !pdfDoc || !canvasRef.current) return;

    let cancelled = false;
    let renderTask: pdfjsLib.RenderTask | null = null;

    async function renderCurrentPage() {
      if (!pdfDoc || !canvasRef.current) return;
      setRenderingPage(true);
      try {
        const page = await pdfDoc.getPage(currentPage);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const availableW = Math.max((stageWidth || window.innerWidth || 360) - 12, 220);
        const computedScale =
          zoomScale === 'fit'
            ? Math.min(Math.max(availableW / baseViewport.width, 0.45), 2.5)
            : zoomScale;

        setEffectiveScale(computedScale);

        const viewport = page.getViewport({ scale: computedScale });
        const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        const canvas = canvasRef.current;
        if (!canvas) return;

        const context = canvas.getContext('2d');
        if (!context) return;

        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        context.setTransform(dpr, 0, 0, dpr, 0, 0);
        context.clearRect(0, 0, viewport.width, viewport.height);

        renderTask = page.render({
          canvasContext: context,
          canvas,
          viewport,
        });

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
        if (!cancelled) {
          setRenderingPage(false);
        }
      }
    }

    renderCurrentPage();

    return () => {
      cancelled = true;
      if (renderTask) {
        renderTask.cancel();
      }
    };
  }, [isOpen, pdfDoc, currentPage, zoomScale, stageWidth]);

  const goToPage = useCallback(
    (target: number) => {
      if (numPages <= 0) return;
      const clamped = Math.max(1, Math.min(numPages, Math.round(target)));
      setCurrentPage(clamped);
      setPageInput(String(clamped));
      if (stageRef.current) {
        stageRef.current.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [numPages]
  );

  const canSharePdf = useMemo(() => {
    if (!pdfFile || typeof navigator === 'undefined') return false;
    if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') {
      return false;
    }
    try {
      return navigator.canShare({ files: [pdfFile] });
    } catch {
      return false;
    }
  }, [pdfFile]);

  const handleSharePdf = async () => {
    if (!pdfFile) return;
    setShareFeedback(null);
    try {
      await navigator.share({
        files: [pdfFile],
        title: current.title,
        text: `${current.title} (${current.pages})`,
      });
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setShareFeedback(
        'El visor embebido restringe el menú de compartir. Use "Abrir" para abrir el PDF en el navegador del dispositivo o "Descargar".'
      );
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-stretch justify-stretch bg-slate-900 p-0"
      role="dialog"
      aria-modal="true"
      aria-label="Documentos Fuente PDF"
    >
      <div className="flex h-[100dvh] w-screen max-w-none min-w-0 flex-col overflow-hidden rounded-none border-0 bg-white">
        {/* Compact Full-Width Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2 sm:px-4 sm:py-2.5">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <FileText className="h-4 w-4 shrink-0 text-sky-700" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <h2 className="truncate text-xs font-bold text-slate-900 sm:text-sm">
                  Documentos Fuente PDF
                </h2>
                {pdfSource && (
                  <span
                    className={`shrink-0 whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-bold ${
                      pdfSource === 'cache'
                        ? 'bg-emerald-100 text-emerald-900'
                        : pdfSource === 'generated'
                          ? 'bg-indigo-100 text-indigo-900'
                          : 'bg-sky-50 text-sky-800'
                    }`}
                    title={
                      pdfSource === 'cache'
                        ? 'Cargado desde caché offline'
                        : pdfSource === 'generated'
                          ? 'PDF generado desde datos oficiales (20 cap. · 109 partidas)'
                          : 'Disponible offline en caché'
                    }
                  >
                    <span className="sm:hidden">
                      {pdfSource === 'cache'
                        ? 'Caché'
                        : pdfSource === 'generated'
                          ? 'Generado'
                          : 'Offline'}
                    </span>
                    <span className="hidden sm:inline">
                      {pdfSource === 'cache'
                        ? 'Cargado desde caché offline'
                        : pdfSource === 'generated'
                          ? 'PDF generado desde datos oficiales (20 cap. · 109 partidas)'
                          : 'Disponible offline en caché'}
                    </span>
                  </span>
                )}
              </div>
              <p className="hidden truncate text-[11px] text-slate-600 sm:block">
                {INSTITUTIONAL_META.empresa} · {INSTITUTIONAL_META.documentoMaster}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="sgm-close-btn"
            aria-label="Cerrar visor de documentos"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Single-Row Horizontally Scrollable Document Selector */}
        <div className="flex shrink-0 flex-nowrap items-center gap-1.5 overflow-x-auto border-b border-slate-200 bg-slate-50 px-3 py-1.5 sm:px-4">
          <button
            type="button"
            onClick={() => setActiveDoc('ordenes')}
            className={`shrink-0 whitespace-nowrap rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors sm:px-3 sm:py-1.5 sm:text-xs ${
              activeDoc === 'ordenes'
                ? 'border-sky-700 bg-sky-700 text-white'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            1. Órdenes (136p)
          </button>
          <button
            type="button"
            onClick={() => setActiveDoc('edt')}
            className={`shrink-0 whitespace-nowrap rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors sm:px-3 sm:py-1.5 sm:text-xs ${
              activeDoc === 'edt'
                ? 'border-sky-700 bg-sky-700 text-white'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            2. EDT (5p)
          </button>
          <button
            type="button"
            onClick={() => setActiveDoc('manual_maestro')}
            className={`shrink-0 whitespace-nowrap rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors sm:px-3 sm:py-1.5 sm:text-xs ${
              activeDoc === 'manual_maestro'
                ? 'border-sky-700 bg-sky-700 text-white'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            3. Manual MP/MPd (12p)
          </button>
          <button
            type="button"
            onClick={() => setActiveDoc('computos_metricos')}
            className={`shrink-0 whitespace-nowrap rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors sm:px-3 sm:py-1.5 sm:text-xs ${
              activeDoc === 'computos_metricos'
                ? 'border-sky-700 bg-sky-700 text-white'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            4. Cómputos Métricos
          </button>
          <button
            type="button"
            onClick={() => setActiveDoc('medidas_tanques')}
            className={`shrink-0 whitespace-nowrap rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors sm:px-3 sm:py-1.5 sm:text-xs ${
              activeDoc === 'medidas_tanques'
                ? 'border-sky-700 bg-sky-700 text-white'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            5. Medidas Tanques
          </button>
          <button
            type="button"
            onClick={() => setActiveDoc('pts_hidrostatica_t2307')}
            className={`shrink-0 whitespace-nowrap rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors sm:px-3 sm:py-1.5 sm:text-xs ${
              activeDoc === 'pts_hidrostatica_t2307'
                ? 'border-sky-700 bg-sky-700 text-white'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            6. PTS Hidrostática T 23-07
          </button>
        </div>

        {/* Compact Action & Pagination Toolbar */}
        <div className="flex shrink-0 flex-col border-b border-slate-200 bg-white sm:flex-row sm:items-center sm:justify-between sm:gap-2 sm:px-4 sm:py-1.5">
          {/* File Actions Row */}
          <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto border-b border-slate-100 px-3 py-1.5 sm:min-w-0 sm:flex-1 sm:border-b-0 sm:p-0">
            {blobUrl && (
              <a
                href={blobUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md bg-sky-700 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-sky-800 sm:px-3 sm:py-1.5 sm:text-xs"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Abrir PDF</span>
              </a>
            )}

            {canSharePdf && (
              <button
                type="button"
                onClick={handleSharePdf}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 transition-colors hover:border-sky-600 hover:text-sky-700 sm:px-3 sm:py-1.5 sm:text-xs"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span className="sm:hidden">Compartir</span>
                <span className="hidden sm:inline">Compartir / Imprimir</span>
              </button>
            )}

            {blobUrl ? (
              <a
                href={blobUrl}
                download={current.filename}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 transition-colors hover:border-sky-600 hover:text-sky-700 sm:px-3 sm:py-1.5 sm:text-xs"
              >
                <Download className="h-3.5 w-3.5" />
                <span>
                  Descargar{numPages > 0 ? ` (${numPages}p)` : ''}
                </span>
              </a>
            ) : loading ? (
              <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Preparando...</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setReloadTick((n) => n + 1)}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-900 transition-colors hover:bg-amber-100"
              >
                Reintentar
              </button>
            )}

            <span className="ml-1 hidden truncate text-xs font-medium text-slate-600 lg:inline">
              {current.title}
            </span>
          </div>

          {/* Pagination & Zoom Row */}
          {numPages > 0 && (
            <div className="flex shrink-0 items-center justify-between gap-1.5 px-3 py-1.5 text-xs tabular-nums sm:justify-end sm:p-0">
              <div className="flex items-center rounded-md border border-slate-300 bg-slate-50 p-0.5">
                <button
                  type="button"
                  onClick={() => goToPage(currentPage - 1)}
                  disabled={currentPage <= 1}
                  className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-700 hover:bg-white disabled:opacity-40"
                  aria-label="Página anterior"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const parsed = Number.parseInt(pageInput, 10);
                    if (!Number.isNaN(parsed)) goToPage(parsed);
                  }}
                  className="flex items-center gap-1 px-1"
                >
                  <input
                    type="number"
                    min={1}
                    max={numPages}
                    value={pageInput}
                    onChange={(e) => setPageInput(e.target.value)}
                    onBlur={() => {
                      const parsed = Number.parseInt(pageInput, 10);
                      if (!Number.isNaN(parsed)) goToPage(parsed);
                      else setPageInput(String(currentPage));
                    }}
                    aria-label="Número de página"
                    className="w-10 rounded border border-slate-300 bg-white px-1 py-0.5 text-center font-mono text-xs font-semibold text-slate-900 focus:border-sky-600 focus:outline-none"
                  />
                  <span className="whitespace-nowrap font-mono text-[11px] text-slate-600">
                    / {numPages}
                  </span>
                </form>
                <button
                  type="button"
                  onClick={() => goToPage(currentPage + 1)}
                  disabled={currentPage >= numPages}
                  className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-700 hover:bg-white disabled:opacity-40"
                  aria-label="Página siguiente"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <div className="flex items-center rounded-md border border-slate-300 bg-slate-50 p-0.5">
                <button
                  type="button"
                  onClick={() =>
                    setZoomScale(Math.max(0.5, Number((effectiveScale - 0.25).toFixed(2))))
                  }
                  className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-700 hover:bg-white"
                  aria-label="Reducir zoom"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <span className="min-w-[40px] text-center font-mono text-[11px] font-semibold text-slate-800">
                  {Math.round(effectiveScale * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setZoomScale(Math.min(2.8, Number((effectiveScale + 0.25).toFixed(2))))
                  }
                  className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-700 hover:bg-white"
                  aria-label="Aumentar zoom"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoomScale('fit')}
                  className={`inline-flex h-7 items-center gap-1 rounded px-2 text-[11px] font-semibold transition-colors ${
                    zoomScale === 'fit'
                      ? 'bg-sky-700 text-white'
                      : 'text-slate-700 hover:bg-white'
                  }`}
                  title="Ajustar al ancho de pantalla"
                >
                  <Maximize2 className="h-3 w-3" />
                  <span className="hidden sm:inline">Ajustar</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {shareFeedback && (
          <div className="shrink-0 border-b border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-950 sm:px-4">
            {shareFeedback}
          </div>
        )}

        {/* Inline PDF.js Canvas Stage (works identically on Android, iOS & Desktop without iframe plugin) */}
        <div
          ref={stageRef}
          className="relative min-h-0 flex-1 overflow-auto bg-slate-200 p-1.5 sm:p-4"
        >
          {loading && (
            <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-xs text-slate-700">
              <Loader2 className="h-6 w-6 animate-spin text-sky-700" />
              <span>Renderizando documento PDF ({current.pages})...</span>
            </div>
          )}

          {!loading && errorMsg && (
            <div className="flex h-full flex-col items-center justify-center p-6 text-center">
              <div className="max-w-md rounded-lg border border-amber-300 bg-amber-50 p-5">
                <AlertCircle className="mx-auto h-6 w-6 text-amber-700" />
                <p className="mt-2 text-xs leading-relaxed text-amber-950">{errorMsg}</p>
                <button
                  type="button"
                  onClick={() => setReloadTick((n) => n + 1)}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-amber-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-800"
                >
                  Reintentar carga
                </button>
              </div>
            </div>
          )}

          {!loading && !errorMsg && pdfDoc && (
            <div className="mx-auto flex w-fit min-w-full flex-col items-center">
              <div className="relative rounded border border-slate-300 bg-white shadow-md">
                {renderingPage && (
                  <div className="pointer-events-none absolute right-2 top-2 z-10 inline-flex items-center gap-1 rounded bg-slate-900/75 px-2 py-1 text-[10px] font-semibold text-white">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Cargando pág. {currentPage}...
                  </div>
                )}
                <canvas ref={canvasRef} className="block max-w-none" />
              </div>
            </div>
          )}
        </div>
        <DesignerCredit />
      </div>
    </div>
  );
}
