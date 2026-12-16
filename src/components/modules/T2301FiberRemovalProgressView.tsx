import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { jsPDF } from 'jspdf';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  FileDown,
  Loader2,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import { INSTITUTIONAL_META, withBaseUrl } from '../../data/activitiesData';
import { useFullscreenState } from '../../hooks/useFullscreenState';
import {
  FiberDiagramTheme,
  FiberLaneDirection,
  FiberRemovalState,
  T2301_DEFAULT_CENTER_BAND_M,
  T2301_DEFAULT_LANE_PCTS,
  T2301_REFERENCE_CENTER_BAND_M,
  buildFiberRemovalTextSummary,
  computeFiberRemovalMetrics,
  createDefaultFiberRemovalState,
  formatBandWidthEs,
  formatFiberEsNumber,
  formatYmdToEsDate,
  loadFiberRemovalState,
  saveFiberRemovalState,
} from '../../utils/fiberRemovalProgress';
import {
  downloadSvgElement,
  svgElementToPngDataUrl,
} from '../TankCleaningBlueprintSvg';
import {
  FIBER_DIAGRAM_HEIGHT,
  FIBER_DIAGRAM_WIDTH,
  T2301FiberRemovalDiagramSvg,
} from '../T2301FiberRemovalDiagramSvg';

interface T2301FiberRemovalProgressViewProps {
  todayYmd?: string;
  activeUserName?: string;
}

const REFERENCE_IMAGE_URL = withBaseUrl('assets/aistudio/IMG-20261215-WA0130_1d6e9db2.jpg');

function parseNum(raw: string, fallback: number): number {
  const cleaned = raw.replace(',', '.').trim();
  if (cleaned === '') return 0;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : fallback;
}

export function T2301FiberRemovalProgressView({
  todayYmd,
  activeUserName,
}: T2301FiberRemovalProgressViewProps) {
  const [state, setState] = useState<FiberRemovalState>(() =>
    loadFiberRemovalState(todayYmd)
  );
  const [selectedLaneIdx, setSelectedLaneIdx] = useState<number | null>(null);
  const [showReference, setShowReference] = useState(false);
  const [referenceFailed, setReferenceFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [exportingKind, setExportingKind] = useState<'png' | 'pdf' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const laneInputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const { isFullscreen, toggleFullscreen } = useFullscreenState(stageRef);

  const metrics = useMemo(() => computeFiberRemovalMetrics(state), [state]);

  useEffect(() => {
    saveFiberRemovalState(state);
  }, [state]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const showNotice = useCallback((msg: string) => setNotice(msg), []);

  const updateLanePct = (idx: number, nextRaw: number) => {
    const safe = Math.max(0, Math.min(100, Math.round(nextRaw * 10) / 10));
    setState((prev) => {
      const next = [...prev.lanePcts];
      next[idx] = safe;
      return { ...prev, lanePcts: next };
    });
  };

  const handleSelectLaneFromDiagram = useCallback((idx: number) => {
    setSelectedLaneIdx(idx);
    const inputEl = laneInputRefs.current[idx];
    if (inputEl) {
      inputEl.focus({ preventScroll: false });
      inputEl.select();
    }
  }, []);

  const handleResetDefaults = () => {
    setState(createDefaultFiberRemovalState(todayYmd));
    setSelectedLaneIdx(null);
    showNotice('Diagrama restaurado: franja de 7,00 m (5 × 1,40 m), F3 y F4 al 60% (~80,0%) y 9 Big-Bags llenos.');
  };

  const handleApply34Preset = (pct: number) => {
    setState((prev) => {
      const next = [...prev.lanePcts];
      next[2] = pct;
      next[3] = pct;
      return { ...prev, lanePcts: next };
    });
  };

  const handleStepBigBags = (delta: number) => {
    setState((prev) => ({
      ...prev,
      bigBagsFilled: Math.max(0, Math.round((prev.bigBagsFilled + delta) * 4) / 4),
    }));
  };

  const handleCopySummary = async () => {
    try {
      const text = buildFiberRemovalTextSummary(state, metrics);
      await navigator.clipboard.writeText(text);
      setCopied(true);
      showNotice('Resumen de avance copiado al portapapeles.');
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      showNotice('No se pudo acceder al portapapeles en este navegador.');
    }
  };

  const handleDownloadSvg = () => {
    if (!svgRef.current) return;
    const filename = `Avance_Fibra_${state.tankCode}_${state.reportDate}.svg`;
    downloadSvgElement(svgRef.current, filename);
    showNotice(`Diagrama vectorial descargado: ${filename}`);
  };

  const handleExportRaster = async (kind: 'png' | 'pdf') => {
    if (!svgRef.current || exportingKind) return;
    setExportingKind(kind);
    try {
      // 2x HD rasterization (2160 x 2700 px) for sharp sharing & print
      const pxW = FIBER_DIAGRAM_WIDTH * 2;
      const pxH = FIBER_DIAGRAM_HEIGHT * 2;
      const dataUrl = await svgElementToPngDataUrl(svgRef.current, pxW, pxH);
      if (!dataUrl) {
        showNotice('No se pudo generar la imagen. Intente nuevamente.');
        return;
      }

      if (kind === 'png') {
        const filename = `Avance_Fibra_${state.tankCode}_${state.reportDate}.png`;
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        showNotice(`Imagen HD descargada (${pxW} × ${pxH} px): ${filename}`);
      } else {
        const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
        const pageW = doc.internal.pageSize.getWidth(); // 215.9
        const pageH = doc.internal.pageSize.getHeight(); // 279.4
        const marginX = 9.5;
        const imgW = pageW - marginX * 2; // 196.9 mm
        const imgH = imgW * (FIBER_DIAGRAM_HEIGHT / FIBER_DIAGRAM_WIDTH); // 246.125 mm
        const topY = Math.max(8, (pageH - imgH - 8) / 2);

        doc.addImage(dataUrl, 'PNG', marginX, topY, imgW, imgH, undefined, 'FAST');
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(100, 116, 139);
        const author = activeUserName || INSTITUTIONAL_META.residente;
        doc.text(
          `${INSTITUTIONAL_META.empresa} - Tanque ${state.tankCode} - Corte ${formatYmdToEsDate(state.reportDate)} - Emitido por ${author}`,
          pageW / 2,
          pageH - 7,
          { align: 'center' }
        );
        const filename = `Lamina_Avance_Fibra_${state.tankCode}_${state.reportDate}.pdf`;
        doc.save(filename);
        showNotice(`Lámina PDF descargada: ${filename}`);
      }
    } catch {
      showNotice('Ocurrió un error al exportar el diagrama.');
    } finally {
      setExportingKind(null);
    }
  };

  const bagCountLabel = Number.isInteger(metrics.bigBagsFilled)
    ? String(metrics.bigBagsFilled)
    : formatFiberEsNumber(metrics.bigBagsFilled, 2);

  const isDefault34 =
    state.lanePcts[0] === T2301_DEFAULT_LANE_PCTS[0] &&
    state.lanePcts[1] === T2301_DEFAULT_LANE_PCTS[1] &&
    state.lanePcts[2] === T2301_DEFAULT_LANE_PCTS[2] &&
    state.lanePcts[3] === T2301_DEFAULT_LANE_PCTS[3] &&
    state.lanePcts[4] === T2301_DEFAULT_LANE_PCTS[4] &&
    state.bigBagsFilled === 9 &&
    state.direction === 'south_to_north' &&
    state.leftWingPct === 100 &&
    state.rightWingPct === 100 &&
    Math.abs(state.centerBandWidthM - T2301_DEFAULT_CENTER_BAND_M) < 0.01;

  return (
    <div className="sgm-page-stack space-y-4">
      {/* Unified 4-Column Flat KPI Strip */}
      <div className="grid grid-cols-1 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500">
            Avance total verde ({state.tankCode})
          </p>
          <p className="mt-1 font-mono text-2xl font-bold tracking-tight tabular-nums text-emerald-800">
            ~{formatFiberEsNumber(metrics.totalProgressPct, 1)}
            <span className="ml-0.5 text-sm font-semibold">%</span>
          </p>
          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500">
            {formatFiberEsNumber(metrics.totalDoneM2, 2)} m² de{' '}
            {formatFiberEsNumber(metrics.totalAreaM2, 2)} m²
          </p>
        </div>

        <div className="px-4 py-3 sm:border-l sm:border-slate-200 lg:border-l-0">
          <p className="text-[11px] font-medium text-slate-500">
            {metrics.activeLanesLabel} (en verde)
          </p>
          <p className="mt-1 font-mono text-2xl font-bold tracking-tight tabular-nums text-[#0F3D56]">
            +{formatFiberEsNumber(metrics.centerDoneM2, 2)}{' '}
            <span className="text-sm font-semibold">m²</span>
          </p>
          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500">
            {formatFiberEsNumber(metrics.wingsDoneM2, 1)} lat. +{' '}
            {formatFiberEsNumber(metrics.centerDoneM2, 1)} ={' '}
            {formatFiberEsNumber(metrics.totalDoneM2, 1)} m²
          </p>
        </div>

        <div className="px-4 py-3 sm:border-t sm:border-slate-200 lg:border-t-0">
          <p className="text-[11px] font-medium text-slate-500">Fibra pendiente (gris)</p>
          <p className="mt-1 font-mono text-2xl font-bold tracking-tight tabular-nums text-slate-900">
            {formatFiberEsNumber(metrics.totalPendingM2, 2)}{' '}
            <span className="text-sm font-semibold text-slate-600">m²</span>
          </p>
          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500">
            {formatFiberEsNumber(metrics.totalPendingPct, 1)}% restante · franja{' '}
            {formatBandWidthEs(metrics.centerBandWidthM)} m
          </p>
        </div>

        <div className="px-4 py-3 sm:border-l sm:border-t sm:border-slate-200 lg:border-l-0 lg:border-t-0">
          <p className="text-[11px] font-medium text-slate-500">Big-Bags llenos</p>
          <p className="mt-1 font-mono text-2xl font-bold tracking-tight tabular-nums text-slate-900">
            {bagCountLabel}{' '}
            <span className="text-sm font-semibold text-slate-600">
              {metrics.bigBagsFilled === 1 ? 'saca llena' : 'sacos llenos'}
            </span>
          </p>
          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500">
            {metrics.m2PerBigBag && metrics.estimatedRemainingBigBags !== null
              ? `~${formatFiberEsNumber(metrics.m2PerBigBag, 1)} m²/saca · ~${Math.round(metrics.estimatedRemainingBigBags)} est. rest.`
              : 'Fibra de vidrio removida'}
          </p>
        </div>
      </div>

      {/* Command Bar */}
      <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5"
              role="group"
              aria-label="Estilo visual de la lámina"
            >
              {(
                [
                  { id: 'estudio', label: 'Estudio realista' },
                  { id: 'plano', label: 'Plano blanco' },
                ] as Array<{ id: FiberDiagramTheme; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setState((prev) => ({ ...prev, visualTheme: opt.id }))}
                  className={`whitespace-nowrap shrink-0 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                    state.visualTheme === opt.id
                      ? 'bg-white text-[#0F3D56] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              aria-pressed={state.showColumns}
              onClick={() =>
                setState((prev) => ({ ...prev, showColumns: !prev.showColumns }))
              }
              className={`whitespace-nowrap shrink-0 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                state.showColumns
                  ? 'border-[#0F3D56] bg-sky-50 text-[#0F3D56]'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {state.showColumns ? 'Ocultar 22 parales' : 'Mostrar 22 parales'}
            </button>

            <button
              type="button"
              aria-pressed={state.showMidlineCallout}
              onClick={() =>
                setState((prev) => ({
                  ...prev,
                  showMidlineCallout: !prev.showMidlineCallout,
                }))
              }
              className={`whitespace-nowrap shrink-0 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                state.showMidlineCallout
                  ? 'border-[#0F3D56] bg-sky-50 text-[#0F3D56]'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              Cota mitad 50%
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopySummary()}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-700" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copied ? 'Copiado' : 'Copiar resumen'}
            </button>

            <button
              type="button"
              onClick={handleDownloadSvg}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              SVG
            </button>

            <button
              type="button"
              disabled={exportingKind !== null}
              onClick={() => void handleExportRaster('pdf')}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-wait disabled:opacity-65"
            >
              {exportingKind === 'pdf' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileDown className="h-3.5 w-3.5" />
              )}
              PDF
            </button>

            <button
              type="button"
              disabled={exportingKind !== null}
              onClick={() => void handleExportRaster('png')}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-[#0F3D56] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#0b2f43] disabled:cursor-wait disabled:opacity-70"
            >
              {exportingKind === 'png' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              {exportingKind === 'png' ? 'Exportando…' : 'Descargar imagen PNG'}
            </button>
          </div>
        </div>

        {notice && (
          <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2 text-xs text-[#0F3D56]">
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-slate-400 hover:text-slate-700"
              aria-label="Ocultar aviso"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Main Asymmetric Split Workspace: Dominant Diagram Stage + Precision Control Column */}
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        {/* Left: Live Realistic Engineering Sheet */}
        <section className="min-w-0 rounded-lg border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-2.5">
            <div className="min-w-0">
              <h3 className="truncate text-xs font-semibold text-slate-900">
                Lámina de progreso — Tanque {state.tankCode} (Ø{' '}
                {formatFiberEsNumber(metrics.diameterM, 3)} m)
              </h3>
              <p className="text-[11px] text-slate-500">
                Haga clic sobre cualquiera de las 5 franjas centrales para ajustar su avance. Exportación HD 2160 × 2700 px.
              </p>
            </div>
            <button
              type="button"
              onClick={toggleFullscreen}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
            >
              {isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
              {isFullscreen ? 'Salir' : 'Ampliar'}
            </button>
          </div>

          <div
            ref={stageRef}
            className={`flex items-center justify-center bg-slate-100/80 p-3 sm:p-5 ${
              isFullscreen ? 'h-screen overflow-auto bg-slate-900 p-4' : ''
            }`}
          >
            <div className={`w-full ${isFullscreen ? 'max-w-[900px]' : 'max-w-[760px]'}`}>
              <T2301FiberRemovalDiagramSvg
                ref={svgRef}
                state={state}
                metrics={metrics}
                onSelectLane={handleSelectLaneFromDiagram}
                className="block h-auto w-full select-none shadow-md"
              />
            </div>
          </div>

          {/* Collapsible Original Reference Comparison */}
          <div className="border-t border-slate-200 px-4 py-2.5">
            <button
              type="button"
              onClick={() => setShowReference((v) => !v)}
              aria-expanded={showReference}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#0F3D56]"
            >
              {showReference ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
              {showReference
                ? 'Ocultar imagen de referencia recibida'
                : 'Ver imagen de referencia recibida (bloque amarillo anterior omitido)'}
            </button>

            {showReference && (
              <div className="mt-3 flex flex-col gap-3 border-t border-slate-100 pt-3 sm:flex-row sm:items-start">
                {referenceFailed ? (
                  <p className="text-xs text-slate-500">
                    La imagen de referencia original no está disponible en esta sesión.
                  </p>
                ) : (
                  <img
                    src={REFERENCE_IMAGE_URL}
                    alt="Diagrama de progreso original del Tanque T23-01 usado como referencia"
                    referrerPolicy="no-referrer"
                    onError={() => setReferenceFailed(true)}
                    className="h-auto w-full max-w-[220px] shrink-0 border border-slate-200 object-contain"
                  />
                )}
                <div className="space-y-1.5 text-xs leading-relaxed text-slate-600">
                  <p className="font-semibold text-slate-900">Cambios aplicados sobre la referencia</p>
                  <p>
                    Se eliminó el bloque amarillo escalonado inferior (4,0 m / 3,0 m) y se ajustó la proporción entre los laterales verdes y la franja gris central de los 14 m del croquis original a 7,00 m (5 partes iguales de 1,40 m), manteniendo las partes 3 y 4 por encima de la mitad del círculo (~60% de cada parte) integradas en verde. Así, los laterales (649,91 m² · 73,6%) más F3 y F4 (56,21 m² · 6,4%) suman 706,12 m² de 882,89 m² (~80,0% de avance real sobre la geometría circular), con el logotipo oficial correcto de {INSTITUTIONAL_META.empresa} ({INSTITUTIONAL_META.rif}) y los 9 Big-Bags llenos.
                  </p>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Right: Precision Controls & Exact Calculation Breakdown */}
        <aside className="min-w-0 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
          {/* Section 1: General Parameters */}
          <div className="space-y-3 p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-900">Parámetros del diagrama</h3>
              {!isDefault34 && (
                <button
                  type="button"
                  onClick={handleResetDefaults}
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[11px] font-medium text-[#0F3D56] hover:underline"
                >
                  <RotateCcw className="h-3 w-3" />
                  Restaurar base
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-slate-600">
                  Fecha de corte
                </span>
                <input
                  type="date"
                  value={state.reportDate}
                  onChange={(e) =>
                    setState((prev) => ({ ...prev, reportDate: e.target.value || prev.reportDate }))
                  }
                  className="sgm-input font-mono text-xs tabular-nums"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-slate-600">
                  Franja central (m)
                </span>
                <input
                  type="number"
                  min={2}
                  max={Math.max(2, state.diameterM - 1)}
                  step={0.1}
                  value={state.centerBandWidthM}
                  onChange={(e) =>
                    setState((prev) => ({
                      ...prev,
                      centerBandWidthM: Math.max(
                        2,
                        Math.min(prev.diameterM - 1, parseNum(e.target.value, prev.centerBandWidthM))
                      ),
                    }))
                  }
                  className="sgm-input font-mono text-xs tabular-nums"
                />
              </label>
            </div>

            <div>
              <span className="mb-1 block text-[11px] font-medium text-slate-600">
                Proporción de franja central
              </span>
              <div
                className="grid grid-cols-2 rounded-md border border-slate-200 bg-slate-100 p-0.5"
                role="group"
                aria-label="Proporción rápida de franja central"
              >
                {[
                  { width: T2301_DEFAULT_CENTER_BAND_M, label: 'Base ~80% (7 m)' },
                  { width: T2301_REFERENCE_CENTER_BAND_M, label: 'Ref. 14 m (~61%)' },
                ].map((opt) => {
                  const active = Math.abs(state.centerBandWidthM - opt.width) < 0.05;
                  return (
                    <button
                      key={opt.width}
                      type="button"
                      onClick={() =>
                        setState((prev) => ({
                          ...prev,
                          centerBandWidthM: opt.width,
                          leftWingPct: 100,
                          rightWingPct: 100,
                          lanePcts: [...T2301_DEFAULT_LANE_PCTS],
                        }))
                      }
                      className={`whitespace-nowrap rounded px-2 py-1 text-xs font-medium transition-colors ${
                        active
                          ? 'bg-white text-emerald-800 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-baseline justify-between">
                <span className="text-[11px] font-medium text-slate-600">
                  Big-Bags llenos de fibra
                </span>
                <span className="font-mono text-[10.5px] tabular-nums text-slate-500">
                  {metrics.m2PerBigBag
                    ? `~${formatFiberEsNumber(metrics.m2PerBigBag, 1)} m²/saca`
                    : '—'}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleStepBigBags(-1)}
                  aria-label="Restar un Big-Bag"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <input
                  type="number"
                  min={0}
                  max={200}
                  step={0.25}
                  value={state.bigBagsFilled}
                  onChange={(e) =>
                    setState((prev) => ({
                      ...prev,
                      bigBagsFilled: Math.max(0, parseNum(e.target.value, prev.bigBagsFilled)),
                    }))
                  }
                  aria-label="Cantidad de Big-Bags llenos"
                  className="sgm-input text-center font-mono text-sm font-semibold tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => handleStepBigBags(1)}
                  aria-label="Sumar un Big-Bag"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div>
              <span className="mb-1 block text-[11px] font-medium text-slate-600">
                Sentido de avance en franjas
              </span>
              <div
                className="grid grid-cols-2 rounded-md border border-slate-200 bg-slate-100 p-0.5"
                role="group"
                aria-label="Sentido de avance"
              >
                {(
                  [
                    { id: 'south_to_north', label: 'Sur → Norte' },
                    { id: 'north_to_south', label: 'Norte → Sur' },
                  ] as Array<{ id: FiberLaneDirection; label: string }>
                ).map((dir) => (
                  <button
                    key={dir.id}
                    type="button"
                    onClick={() => setState((prev) => ({ ...prev, direction: dir.id }))}
                    className={`whitespace-nowrap rounded px-2 py-1 text-xs font-medium transition-colors ${
                      state.direction === dir.id
                        ? 'bg-white text-[#0F3D56] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {dir.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Section 2: 5 Equal Lanes Control */}
          <div className="space-y-3 p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-1.5">
              <div>
                <h3 className="text-xs font-semibold text-slate-900">
                  5 partes iguales ({formatFiberEsNumber(metrics.laneWidthM, 2)} m c/u)
                </h3>
                <p className="text-[11px] text-slate-500">
                  Izquierda a derecha (Oeste → Este)
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleApply34Preset(60)}
                className="whitespace-nowrap text-[11px] font-medium text-emerald-800 hover:underline"
              >
                F3 y F4 al 60%
              </button>
            </div>

            <div className="divide-y divide-slate-100">
              {metrics.lanes.map((lane, idx) => {
                const isActive = lane.pct > 0;
                const isFocused = selectedLaneIdx === idx;
                return (
                  <div
                    key={`ctrl-lane-${lane.index}`}
                    className={`py-2.5 first:pt-1 last:pb-1 transition-colors ${
                      isFocused ? 'bg-emerald-50/80 -mx-2 px-2' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-xs font-semibold text-slate-900">
                          Parte {lane.index}
                        </span>
                        <span className="ml-1.5 font-mono text-[10.5px] tabular-nums text-slate-500">
                          {formatFiberEsNumber(lane.doneAreaM2, 1)} /{' '}
                          {formatFiberEsNumber(lane.fullAreaM2, 1)} m²
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <input
                          ref={(el) => {
                            laneInputRefs.current[idx] = el;
                          }}
                          type="number"
                          min={0}
                          max={100}
                          step={1}
                          value={lane.pct}
                          onFocus={() => setSelectedLaneIdx(idx)}
                          onBlur={() => setSelectedLaneIdx(null)}
                          onChange={(e) => updateLanePct(idx, parseNum(e.target.value, lane.pct))}
                          aria-label={`Porcentaje de avance Parte ${lane.index}`}
                          className={`w-14 rounded border px-1.5 py-0.5 text-right font-mono text-xs font-semibold tabular-nums focus:outline-none ${
                            isActive
                              ? 'border-emerald-400 bg-emerald-50 text-emerald-950 focus:border-emerald-600'
                              : 'border-slate-300 bg-white text-slate-700 focus:border-[#0F3D56]'
                          }`}
                        />
                        <span className="font-mono text-[11px] text-slate-500">%</span>
                      </div>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={lane.pct}
                      onChange={(e) => updateLanePct(idx, Number(e.target.value))}
                      aria-label={`Control deslizante Parte ${lane.index}`}
                      className="mt-1.5 h-1.5 w-full cursor-pointer accent-emerald-600"
                    />
                  </div>
                );
              })}
            </div>

            {metrics.primaryPastMidlineM !== null && metrics.primaryReachFromStartM !== null && (
              <p className="text-[11px] leading-relaxed text-slate-500">
                Con el avance actual, el frente verde en franjas se ubica a{' '}
                <span className="font-mono font-semibold tabular-nums text-slate-800">
                  {metrics.primaryPastMidlineM >= 0
                    ? `+${formatFiberEsNumber(metrics.primaryPastMidlineM, 2)} m`
                    : `${formatFiberEsNumber(metrics.primaryPastMidlineM, 2)} m`}
                </span>{' '}
                respecto a la mitad del círculo (~
                <span className="font-mono tabular-nums text-slate-700">
                  {formatFiberEsNumber(metrics.primaryReachFromStartM, 1)} m
                </span>{' '}
                desde el borde {state.direction === 'south_to_north' ? 'sur' : 'norte'}).
              </p>
            )}
          </div>

          {/* Section 3: Side Wings */}
          <div className="space-y-2.5 p-4">
            <h3 className="text-xs font-semibold text-slate-900">Laterales (verde)</h3>
            {(
              [
                {
                  key: 'left',
                  label: 'Lateral Oeste (izq.)',
                  pct: metrics.leftWingPct,
                  done: metrics.leftWingDoneM2,
                  full: metrics.leftWingFullM2,
                  onChange: (v: number) => setState((p) => ({ ...p, leftWingPct: v })),
                },
                {
                  key: 'right',
                  label: 'Lateral Este (der.)',
                  pct: metrics.rightWingPct,
                  done: metrics.rightWingDoneM2,
                  full: metrics.rightWingFullM2,
                  onChange: (v: number) => setState((p) => ({ ...p, rightWingPct: v })),
                },
              ] as const
            ).map((wing) => (
              <div key={wing.key}>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-slate-700">{wing.label}</span>
                  <span className="font-mono tabular-nums text-emerald-800">
                    {formatFiberEsNumber(wing.pct, 0)}% · {formatFiberEsNumber(wing.done, 1)} m²
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={wing.pct}
                  onChange={(e) => wing.onChange(Number(e.target.value))}
                  aria-label={`Porcentaje ${wing.label}`}
                  className="mt-1 h-1.5 w-full cursor-pointer accent-emerald-600"
                />
              </div>
            ))}
          </div>

          {/* Section 4: Transparent Math Summary */}
          <div className="space-y-2 p-4">
            <h3 className="text-xs font-semibold text-slate-900">Base de cálculo geométrico</h3>
            <dl className="space-y-1.5 text-[11px]">
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-slate-500">Área total (π × R²)</dt>
                <dd className="font-mono font-medium tabular-nums text-slate-900">
                  {formatFiberEsNumber(metrics.totalAreaM2, 2)} m²
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-slate-500">Laterales (2 × segmento)</dt>
                <dd className="font-mono font-medium tabular-nums text-emerald-800">
                  {formatFiberEsNumber(metrics.wingsDoneM2, 2)} m² (
                  {formatFiberEsNumber(metrics.wingsDoneSharePct, 1)}%)
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-slate-500">Franja central ({formatBandWidthEs(metrics.centerBandWidthM)} m)</dt>
                <dd className="font-mono font-medium tabular-nums text-slate-800">
                  {formatFiberEsNumber(metrics.centerFullM2, 2)} m²
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-slate-500">Removido en franjas (verde)</dt>
                <dd className="font-mono font-medium tabular-nums text-emerald-800">
                  +{formatFiberEsNumber(metrics.centerDoneM2, 2)} m² (
                  {formatFiberEsNumber(metrics.centerDoneSharePct, 1)}%)
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-2 border-t border-slate-100 pt-1.5">
                <dt className="font-semibold text-slate-900">Total verde consolidado</dt>
                <dd className="font-mono font-bold tabular-nums text-emerald-800">
                  {formatFiberEsNumber(metrics.totalDoneM2, 2)} m² (~
                  {formatFiberEsNumber(metrics.totalProgressPct, 1)}%)
                </dd>
              </div>
            </dl>
            <p className="pt-1 text-[10.5px] leading-relaxed text-slate-500">
              Cada franja integra exactamente la curvatura del arco circular (R ={' '}
              {formatFiberEsNumber(metrics.radiusM, 3)} m). Los cambios se guardan automáticamente en este equipo para futuras actualizaciones diarias.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
