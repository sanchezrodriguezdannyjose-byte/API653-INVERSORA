import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Box,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Columns2,
  Download,
  FileText,
  Maximize2,
  Minimize2,
  Ruler,
  Table2,
  X,
} from 'lucide-react';
import { INSTITUTIONAL_META, TANK_INFO } from '../data/activitiesData';
import { FRAC_TANK_T2303, StudioAssetId } from '../data/fracTankData';
import { useFullscreenState } from '../hooks/useFullscreenState';
import { downloadPdfWithSession } from '../utils/offlineCache';
import { AssetScaleComparisonPanel } from './AssetScaleComparisonPanel';
import { DesignerCredit } from './DesignerCredit';
import { FracTankThreeDViewer } from './FracTankThreeDViewer';
import { FracTankTwoDBlueprint } from './FracTankTwoDBlueprint';
import { OfficialLogo } from './OfficialLogo';
import { TankThreeDViewer } from './TankThreeDViewer';
import { TankTwoDBlueprint } from './TankTwoDBlueprint';

interface TankDimensionsStudioModalProps {
  isOpen: boolean;
  initialTank?: StudioAssetId;
  onOpenPdfDoc?: () => void;
  onClose: () => void;
}

type StudioViewMode = 'split' | '3d' | '2d' | 'compare' | 'table';

export function TankDimensionsStudioModal({
  isOpen,
  initialTank,
  onOpenPdfDoc,
  onClose,
}: TankDimensionsStudioModalProps) {
  const [selectedAssetId, setSelectedAssetId] = useState<StudioAssetId>(
    initialTank ?? INSTITUTIONAL_META.tanques[0]
  );
  const [viewMode, setViewMode] = useState<StudioViewMode>('split');
  const [sharedFillPct, setSharedFillPct] = useState<number>(68);
  const [showFracPhotos, setShowFracPhotos] = useState<boolean>(false);
  const [expandedPhotoIdx, setExpandedPhotoIdx] = useState<number | null>(null);

  const modalBoxRef = useRef<HTMLDivElement | null>(null);
  const viewStageRef = useRef<HTMLDivElement | null>(null);

  const {
    isFullscreen: isModalFullscreen,
    toggleFullscreen: toggleModalFullscreen,
  } = useFullscreenState(modalBoxRef, { enabled: isOpen });

  const {
    isFullscreen: isViewFullscreen,
    enterFullscreen: enterViewFullscreen,
    exitFullscreen: exitViewFullscreen,
    toggleFullscreen: toggleViewFullscreen,
  } = useFullscreenState(viewStageRef, { enabled: isOpen });

  useEffect(() => {
    if (isOpen && initialTank) {
      setSelectedAssetId(initialTank);
      if (initialTank === 'FRAC-T23-03') {
        setViewMode((prev) => (prev === 'table' ? 'split' : prev));
      }
    }
  }, [isOpen, initialTank]);

  useEffect(() => {
    if (!isOpen) {
      setExpandedPhotoIdx(null);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || expandedPhotoIdx === null) return;
    const onPhotoEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        setExpandedPhotoIdx(null);
      }
    };
    window.addEventListener('keydown', onPhotoEscape, true);
    return () => window.removeEventListener('keydown', onPhotoEscape, true);
  }, [isOpen, expandedPhotoIdx]);

  const allTanks = useMemo(
    () => INSTITUTIONAL_META.tanques.map((id) => TANK_INFO[id]),
    []
  );

  const totals = useMemo(() => {
    return allTanks.reduce(
      (acc, t) => ({
        m3: acc.m3 + t.volumeM3,
        liters: acc.liters + t.volumeLiters,
        barrels: acc.barrels + t.volumeBarrels,
      }),
      { m3: 0, liters: 0, barrels: 0 }
    );
  }, [allTanks]);

  if (!isOpen) return null;

  const isFracSelected = selectedAssetId === FRAC_TANK_T2303.id;
  const activeTank =
    selectedAssetId === FRAC_TANK_T2303.id
      ? TANK_INFO[INSTITUTIONAL_META.tanques[0]]
      : (TANK_INFO[selectedAssetId] ?? TANK_INFO[INSTITUTIONAL_META.tanques[0]]);

  // Live volumetric readout synchronized across 3D, 2D and scale comparison
  const liveRatio = Math.max(0, Math.min(1, sharedFillPct / 100));
  const activeHeightM = isFracSelected ? FRAC_TANK_T2303.heightM : activeTank.heightM;
  const activeNomM3 = isFracSelected ? FRAC_TANK_T2303.volumeM3 : activeTank.volumeM3;
  const activeNomLiters = isFracSelected ? FRAC_TANK_T2303.volumeLiters : activeTank.volumeLiters;
  const activeNomBbl = isFracSelected ? FRAC_TANK_T2303.volumeBarrels : activeTank.volumeBarrels;
  const liveHeightM = activeHeightM * liveRatio;
  const liveFreeboardM = Math.max(0, activeHeightM - liveHeightM);
  const liveM3 = activeNomM3 * liveRatio;
  const liveLiters = activeNomLiters * liveRatio;
  const liveBbl = activeNomBbl * liveRatio;
  const remainBbl = Math.max(0, activeNomBbl - liveBbl);
  const fillAccentClass = isFracSelected
    ? 'bg-amber-600'
    : activeTank.fuelType === 'Diésel'
      ? 'bg-amber-500'
      : activeTank.fuelType === 'Gasolina'
        ? 'bg-emerald-500'
        : 'bg-slate-500';
  const fillRangeAccent = isFracSelected
    ? 'accent-amber-600'
    : activeTank.fuelType === 'Diésel'
      ? 'accent-amber-500'
      : activeTank.fuelType === 'Gasolina'
        ? 'accent-emerald-600'
        : 'accent-slate-600';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Dimensiones, Capacidades y Planos 3D / 2D — Tanques Planta Guatire"
      className="no-print fixed inset-0 z-50 flex items-stretch justify-stretch bg-slate-950 p-0"
    >
      <div
        ref={modalBoxRef}
        className="flex h-[100dvh] w-screen max-w-none flex-col overflow-hidden rounded-none border-0 bg-white shadow-none"
      >
        {/* Studio Header */}
        <header className="flex flex-col gap-1.5 border-b border-slate-200 bg-slate-900 px-3 py-2 text-white sm:flex-row sm:items-center sm:justify-between sm:gap-2 sm:px-5 sm:py-2.5">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <OfficialLogo className="hidden h-8 w-auto sm:block" frameClassName="px-1.5 py-0.5" />
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-600/20 text-sky-300 ring-1 ring-sky-400/30 sm:h-9 sm:w-9">
              <Box className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-xs font-bold sm:text-base">
                Dimensiones, Capacidades y Planos 3D / 2D — Tanques Planta Guatire
              </h2>
              <p className="hidden truncate text-[11px] text-slate-300 sm:block">
                Planta de Distribución y Llenado Guatire, Edo. Miranda · 8 Tanques (T 23-01 a T 23-08) + Frac Tank T 23-03 · Modelo CAD 3D y Plano Ortogonal 2D
              </p>
            </div>
          </div>

          <div className="flex flex-nowrap items-center justify-end gap-1.5 overflow-x-auto sm:gap-2">
            {onOpenPdfDoc && (
              <button
                type="button"
                onClick={onOpenPdfDoc}
                className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-sky-400/40 bg-sky-600/25 px-3 py-1.5 text-xs font-semibold text-sky-100 transition-colors hover:bg-sky-600/40"
              >
                <FileText className="h-3.5 w-3.5" />
                <span>Ver PDF Oficial</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                void downloadPdfWithSession(
                  INSTITUTIONAL_META.pdfMedidasTanquesPath,
                  'MEDIDAS_TANQUES_PLANTA_GUATIRE.pdf'
                );
              }}
              className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-100 transition-colors hover:bg-slate-700"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Descargar PDF</span>
            </button>

            <button
              type="button"
              onClick={toggleModalFullscreen}
              aria-label={isModalFullscreen ? 'Restaurar tamaño de ventana' : 'Expandir ventana a pantalla completa'}
              title={isModalFullscreen ? 'Restaurar ventana' : 'Pantalla completa'}
              className={`inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                isModalFullscreen
                  ? 'border-sky-400 bg-sky-600 text-white hover:bg-sky-700'
                  : 'border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700'
              }`}
            >
              {isModalFullscreen ? (
                <>
                  <Minimize2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Restaurar</span>
                </>
              ) : (
                <>
                  <Maximize2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Pantalla completa</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar visor 3D y 2D de tanques"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-700 bg-slate-800 text-slate-200 transition-colors hover:bg-rose-600 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Tank Selector & View Mode Bar */}
        <div className="flex flex-col gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2.5 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
          {/* Tank Strip (8 Tanks + Unified Frac Tank T 23-03) */}
          <div className="flex flex-wrap items-center gap-1.5">
            {allTanks.map((t) => {
              const active = t.id === selectedAssetId;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedAssetId(t.id)}
                  className={`flex min-h-[36px] flex-col items-start justify-center rounded-md border px-2.5 py-1 text-left transition-colors ${
                    active
                      ? 'border-sky-600 bg-sky-700 text-white shadow-sm'
                      : 'border-slate-300 bg-white text-slate-800 hover:border-sky-400 hover:bg-sky-50'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-[11px] font-bold">
                    <span className="font-mono">{t.displayCode}</span>
                    <span
                      className={`text-[10px] font-semibold ${
                        active ? 'text-sky-100' : 'text-slate-500'
                      }`}
                    >
                      {t.roofType}
                    </span>
                  </div>
                  <div
                    className={`font-mono text-[10px] tabular-nums ${
                      active ? 'text-sky-100' : 'text-slate-600'
                    }`}
                  >
                    Ø {t.diameterM}m · {Math.round(t.volumeBarrels).toLocaleString('es-VE')} Bbl
                  </div>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => {
                setSelectedAssetId(FRAC_TANK_T2303.id);
                if (viewMode === 'table') setViewMode('split');
              }}
              className={`flex min-h-[36px] flex-col items-start justify-center rounded-md border px-2.5 py-1 text-left transition-colors ${
                isFracSelected
                  ? 'border-amber-600 bg-amber-700 text-white shadow-sm'
                  : 'border-amber-300 bg-amber-50/70 text-amber-950 hover:border-amber-500 hover:bg-amber-100'
              }`}
            >
              <div className="flex items-center gap-1.5 text-[11px] font-bold">
                <span className="font-mono">{FRAC_TANK_T2303.displayCode}</span>
                <span
                  className={`text-[10px] font-semibold ${
                    isFracSelected ? 'text-amber-100' : 'text-amber-700'
                  }`}
                >
                  Frac Tank
                </span>
              </div>
              <div
                className={`font-mono text-[10px] tabular-nums ${
                  isFracSelected ? 'text-amber-100' : 'text-amber-800'
                }`}
              >
                {FRAC_TANK_T2303.lengthM.toFixed(2)}×{FRAC_TANK_T2303.widthM.toFixed(2)}×{FRAC_TANK_T2303.heightM.toFixed(2)}m ·{' '}
                {Math.round(FRAC_TANK_T2303.volumeBarrels).toLocaleString('es-VE')} Bbl
              </div>
            </button>
          </div>

          {/* View Mode Switcher + Active View Fullscreen */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'split', label: '3D + 2D Completo', icon: Columns2 },
                { id: '3d', label: 'Modelo 3D', icon: Box },
                { id: '2d', label: 'Plano 2D', icon: Ruler },
                { id: 'compare', label: 'Escala Visual', icon: BarChart3 },
                { id: 'table', label: 'Tabla PDF (8 Tanques)', icon: Table2 },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = viewMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setViewMode(tab.id)}
                  className={`inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-3 py-1.5 text-xs font-bold transition-colors ${
                    active
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={toggleViewFullscreen}
              className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-sky-600 bg-sky-600 px-3 py-1.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-sky-700"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              <span>Pantalla completa</span>
            </button>
          </div>
        </div>

        {/* Scrollable Workspace Content */}
        <div className="min-h-0 flex-1 overflow-y-auto bg-slate-100/70 p-3 sm:p-5">
          <div className="space-y-4">
            {/* Selected Asset Quick Dimension & Capacity Strip */}
            {isFracSelected ? (
              <section className="grid grid-cols-2 divide-x divide-y divide-slate-200 overflow-hidden rounded-xl border border-amber-200 bg-white text-xs sm:grid-cols-4 lg:grid-cols-8 lg:divide-y-0 tabular-nums">
                <div className="px-3.5 py-2.5">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Equipo / Asoc.</div>
                  <div className="mt-0.5 font-mono font-bold text-amber-900">
                    {FRAC_TANK_T2303.displayCode} · {FRAC_TANK_T2303.linkedTankId}
                  </div>
                </div>
                <div className="px-3.5 py-2.5">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Servicio</div>
                  <div className="mt-0.5 truncate font-bold text-slate-900" title={FRAC_TANK_T2303.serviceType}>
                    Saneamiento / Lodos
                  </div>
                </div>
                <div className="px-3.5 py-2.5">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Largo (X)</div>
                  <div className="mt-0.5 font-mono font-bold text-sky-800">
                    {FRAC_TANK_T2303.lengthM.toFixed(2)} m
                  </div>
                </div>
                <div className="px-3.5 py-2.5">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Ancho (Z)</div>
                  <div className="mt-0.5 font-mono font-bold text-amber-700">
                    {FRAC_TANK_T2303.widthM.toFixed(2)} m
                  </div>
                </div>
                <div className="px-3.5 py-2.5">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Alto (Y)</div>
                  <div className="mt-0.5 font-mono font-bold text-emerald-700">
                    {FRAC_TANK_T2303.heightM.toFixed(2)} m
                  </div>
                </div>
                <div className="px-3.5 py-2.5">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Volumen m³</div>
                  <div className="mt-0.5 font-mono font-bold text-slate-900">
                    {FRAC_TANK_T2303.volumeM3.toLocaleString('es-VE', { maximumFractionDigits: 3 })} m³
                  </div>
                </div>
                <div className="px-3.5 py-2.5">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Volumen Litros</div>
                  <div className="mt-0.5 font-mono font-bold text-slate-900">
                    {FRAC_TANK_T2303.volumeLiters.toLocaleString('es-VE', { maximumFractionDigits: 0 })} L
                  </div>
                </div>
                <div className="px-3.5 py-2.5">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Capacidad Bbl</div>
                  <div className="mt-0.5 font-mono font-bold text-emerald-800">
                    {FRAC_TANK_T2303.volumeBarrels.toLocaleString('es-VE', { maximumFractionDigits: 2 })} Bbl
                  </div>
                </div>
              </section>
            ) : (
              <section className="grid grid-cols-2 divide-x divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white text-xs sm:grid-cols-4 lg:grid-cols-8 lg:divide-y-0 tabular-nums">
                <div className="px-3.5 py-2.5">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Tanque / Techo</div>
                  <div className="mt-0.5 font-mono font-bold text-slate-900">
                    {activeTank.displayCode} · {activeTank.roofType}
                  </div>
                </div>
                <div className="px-3.5 py-2.5">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Combustible</div>
                  <div className="mt-0.5 font-bold text-amber-800">{activeTank.fuelType}</div>
                </div>
                <div className="px-3.5 py-2.5">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Diámetro (m)</div>
                  <div className="mt-0.5 font-mono font-bold text-sky-800">
                    {activeTank.diameterM} m
                  </div>
                </div>
                <div className="px-3.5 py-2.5">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Radio (m)</div>
                  <div className="mt-0.5 font-mono font-bold text-amber-700">
                    {activeTank.radiusM} m
                  </div>
                </div>
                <div className="px-3.5 py-2.5">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Altura (m)</div>
                  <div className="mt-0.5 font-mono font-bold text-emerald-700">
                    {activeTank.heightM} m
                  </div>
                </div>
                <div className="px-3.5 py-2.5">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Volumen m³</div>
                  <div className="mt-0.5 font-mono font-bold text-slate-900">
                    {activeTank.volumeM3.toLocaleString('es-VE', { maximumFractionDigits: 5 })} m³
                  </div>
                </div>
                <div className="px-3.5 py-2.5">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Volumen Litros</div>
                  <div className="mt-0.5 font-mono font-bold text-slate-900">
                    {activeTank.volumeLiters.toLocaleString('es-VE', { maximumFractionDigits: 4 })} L
                  </div>
                </div>
                <div className="px-3.5 py-2.5">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Volumen Barriles</div>
                  <div className="mt-0.5 font-mono font-bold text-emerald-800">
                    {activeTank.volumeBarrels.toLocaleString('es-VE', { maximumFractionDigits: 5 })} Bbl
                  </div>
                </div>
              </section>
            )}

            {/* Synchronized Live Volumetric Level Strip (3D ↔ 2D ↔ Escala Visual) */}
            <section className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
              <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
                {/* Visual Level Bar + Slider + Quick Presets */}
                <div className="flex flex-1 flex-wrap items-center gap-3">
                  <div className="min-w-[150px] flex-1">
                    <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-slate-700">
                      <span>Nivel Operativo Sincronizado</span>
                      <span className="font-mono font-bold text-slate-900 tabular-nums">
                        {sharedFillPct}% · {liveHeightM.toFixed(2)} m
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className={`h-full rounded-full transition-all duration-150 ${fillAccentClass}`}
                        style={{ width: `${sharedFillPct}%` }}
                      />
                    </div>
                  </div>

                  <input
                    type="range"
                    min={5}
                    max={100}
                    value={sharedFillPct}
                    onChange={(e) => setSharedFillPct(Number(e.target.value))}
                    aria-label="Nivel de llenado sincronizado para 3D, 2D y comparativa"
                    className={`h-2 w-28 cursor-pointer sm:w-36 ${fillRangeAccent}`}
                  />

                  <div className="flex items-center gap-1">
                    {[25, 50, 68, 85, 100].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => setSharedFillPct(pct)}
                        className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums transition-colors ${
                          sharedFillPct === pct
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {pct}%
                      </button>
                    ))}
                  </div>
                </div>

                {/* Live Volumetric Metrics */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-100 pt-2 font-mono text-[11px] tabular-nums lg:border-l lg:border-t-0 lg:pl-4 lg:pt-0">
                  <div>
                    <span className="text-[10px] font-sans text-slate-500">Vol. Actual: </span>
                    <span className="font-bold text-slate-900">
                      {liveM3.toLocaleString('es-VE', { maximumFractionDigits: 1 })} m³
                    </span>
                    <span className="text-slate-400"> · </span>
                    <span className="font-bold text-emerald-700">
                      {liveBbl.toLocaleString('es-VE', { maximumFractionDigits: 1 })} Bbl
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-sans text-slate-500">Litros: </span>
                    <span className="font-semibold text-slate-800">
                      {Math.round(liveLiters).toLocaleString('es-VE')} L
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-sans text-slate-500">Libre: </span>
                    <span className="font-semibold text-sky-700">
                      {liveFreeboardM.toFixed(2)} m
                    </span>
                    <span className="text-slate-400"> · </span>
                    <span className="font-semibold text-slate-600">
                      {remainBbl.toLocaleString('es-VE', { maximumFractionDigits: 1 })} Bbl
                    </span>
                  </div>
                </div>
              </div>
            </section>

            {/* Fullscreen-Capable Primary Visualizers & Table Stage */}
            <div
              ref={viewStageRef}
              className={
                isViewFullscreen
                  ? `fixed inset-0 z-[75] flex h-[100dvh] w-screen flex-col overflow-hidden ${
                      viewMode === 'table' ? 'bg-slate-100' : 'bg-slate-950'
                    }`
                  : 'space-y-4'
              }
            >
              {isViewFullscreen && (
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900 px-3 py-2 text-white">
                  <div className="flex min-w-0 items-center gap-2">
                    <label htmlFor="fs-asset-select" className="sr-only">
                      Seleccionar tanque o equipo
                    </label>
                    <select
                      id="fs-asset-select"
                      value={selectedAssetId}
                      onChange={(e) => {
                        const nextId = e.target.value as StudioAssetId;
                        setSelectedAssetId(nextId);
                        if (nextId === FRAC_TANK_T2303.id && viewMode === 'table') {
                          setViewMode('split');
                        }
                      }}
                      className="min-h-[34px] max-w-[210px] rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-bold text-white outline-none focus:border-sky-400"
                    >
                      {allTanks.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.displayCode} · {t.roofType} (Ø {t.diameterM}m)
                        </option>
                      ))}
                      <option value={FRAC_TANK_T2303.id}>
                        {FRAC_TANK_T2303.displayCode} · Frac Tank
                      </option>
                    </select>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: 'split', label: '3D + 2D', icon: Columns2 },
                        { id: '3d', label: '3D', icon: Box },
                        { id: '2d', label: '2D', icon: Ruler },
                        { id: 'compare', label: 'Escala', icon: BarChart3 },
                        { id: 'table', label: 'Tabla', icon: Table2 },
                      ] as const
                    ).map((tab) => {
                      const Icon = tab.icon;
                      const active = viewMode === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setViewMode(tab.id)}
                          className={`inline-flex min-h-[34px] shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-2.5 py-1 text-xs font-bold transition-colors ${
                            active
                              ? 'border-sky-500 bg-sky-600 text-white'
                              : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          <span>{tab.label}</span>
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      onClick={exitViewFullscreen}
                      className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-rose-600 px-3 py-1 text-xs font-bold text-white transition-colors hover:bg-rose-700"
                    >
                      <Minimize2 className="h-3.5 w-3.5" />
                      <span>Salir</span>
                    </button>
                  </div>
                </div>
              )}

              <div
                className={
                  isViewFullscreen
                    ? 'min-h-0 flex-1 overflow-y-auto p-2 sm:p-3'
                    : 'space-y-4'
                }
              >
                {/* Primary Visualizers */}
                {viewMode === 'split' && (
                  <div
                    className={`grid grid-cols-1 gap-4 xl:grid-cols-2 ${
                      isViewFullscreen ? 'xl:h-full' : ''
                    }`}
                  >
                    {isFracSelected ? (
                      <>
                        <FracTankThreeDViewer
                          fracTank={FRAC_TANK_T2303}
                          fillPct={sharedFillPct}
                          onChangeFillPct={setSharedFillPct}
                          className={
                            isViewFullscreen
                              ? 'h-[48dvh] min-h-[300px] xl:h-full'
                              : 'h-[430px] sm:h-[510px]'
                          }
                        />
                        <FracTankTwoDBlueprint
                          fracTank={FRAC_TANK_T2303}
                          fillPct={sharedFillPct}
                          onChangeFillPct={setSharedFillPct}
                          className={isViewFullscreen ? 'xl:h-full' : ''}
                        />
                      </>
                    ) : (
                      <>
                        <TankThreeDViewer
                          tank={activeTank}
                          fillPct={sharedFillPct}
                          onChangeFillPct={setSharedFillPct}
                          className={
                            isViewFullscreen
                              ? 'h-[48dvh] min-h-[300px] xl:h-full'
                              : 'h-[430px] sm:h-[510px]'
                          }
                        />
                        <TankTwoDBlueprint
                          tank={activeTank}
                          fillPct={sharedFillPct}
                          onChangeFillPct={setSharedFillPct}
                          className={isViewFullscreen ? 'xl:h-full' : ''}
                        />
                      </>
                    )}
                  </div>
                )}

                {viewMode === '3d' &&
                  (isFracSelected ? (
                    <FracTankThreeDViewer
                      fracTank={FRAC_TANK_T2303}
                      fillPct={sharedFillPct}
                      onChangeFillPct={setSharedFillPct}
                      className={
                        isViewFullscreen
                          ? 'h-full min-h-[360px]'
                          : 'h-[500px] sm:h-[620px]'
                      }
                    />
                  ) : (
                    <TankThreeDViewer
                      tank={activeTank}
                      fillPct={sharedFillPct}
                      onChangeFillPct={setSharedFillPct}
                      className={
                        isViewFullscreen
                          ? 'h-full min-h-[360px]'
                          : 'h-[500px] sm:h-[620px]'
                      }
                    />
                  ))}

                {viewMode === '2d' &&
                  (isFracSelected ? (
                    <FracTankTwoDBlueprint
                      fracTank={FRAC_TANK_T2303}
                      fillPct={sharedFillPct}
                      onChangeFillPct={setSharedFillPct}
                      className={isViewFullscreen ? 'h-full' : ''}
                    />
                  ) : (
                    <TankTwoDBlueprint
                      tank={activeTank}
                      fillPct={sharedFillPct}
                      onChangeFillPct={setSharedFillPct}
                      className={isViewFullscreen ? 'h-full' : ''}
                    />
                  ))}

                {viewMode === 'compare' && (
                  <AssetScaleComparisonPanel
                    tanks={allTanks}
                    fracTank={FRAC_TANK_T2303}
                    selectedAssetId={selectedAssetId}
                    fillPct={sharedFillPct}
                    onSelectAsset={(id) => setSelectedAssetId(id)}
                    onOpenFullscreen={!isViewFullscreen ? enterViewFullscreen : undefined}
                  />
                )}

                {/* Reference Photos Strip (Collapsible, only for Frac Tank T 23-03) */}
                {!isViewFullscreen && isFracSelected && viewMode !== 'table' && (
                  <section className="overflow-hidden rounded-xl border border-amber-200 bg-white">
                    <button
                      type="button"
                      onClick={() => setShowFracPhotos((v) => !v)}
                      className="flex w-full items-center justify-between px-4 py-2.5 text-left transition-colors hover:bg-amber-50/70"
                    >
                      <div className="flex items-center gap-2">
                        <Camera className="h-4 w-4 text-amber-700" />
                        <span className="text-xs font-bold text-slate-900">
                          Fotos Base del Levantamiento — Frac Tank T 23-03 (4 Ángulos Unificados en 3D / 2D)
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800">
                        {showFracPhotos ? (
                          <>
                            <span>Ocultar Fotos</span>
                            <ChevronUp className="h-4 w-4" />
                          </>
                        ) : (
                          <>
                            <span>Ver 4 Ángulos</span>
                            <ChevronDown className="h-4 w-4" />
                          </>
                        )}
                      </span>
                    </button>
                    {showFracPhotos && (
                      <div className="grid grid-cols-1 gap-3 border-t border-amber-100 bg-slate-50/60 p-3 sm:grid-cols-2 lg:grid-cols-4">
                        {FRAC_TANK_T2303.referencePhotos.map((photo, idx) => (
                          <figure
                            key={photo.id}
                            className="group overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xs"
                          >
                            <div className="relative">
                              <img
                                src={photo.src}
                                alt={photo.angleLabel}
                                className="h-36 w-full cursor-pointer object-cover"
                                loading="lazy"
                                onClick={() => setExpandedPhotoIdx(idx)}
                              />
                              <button
                                type="button"
                                onClick={() => setExpandedPhotoIdx(idx)}
                                aria-label={`Ver ${photo.angleLabel} en pantalla completa`}
                                className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-md bg-slate-900/85 px-2 py-1 text-[10px] font-semibold text-white shadow-sm transition-colors hover:bg-amber-700"
                              >
                                <Maximize2 className="h-3 w-3" />
                                <span>Ampliar</span>
                              </button>
                            </div>
                            <figcaption className="p-2.5">
                              <div className="text-[11px] font-bold text-slate-900">{photo.angleLabel}</div>
                              <p className="mt-0.5 text-[10px] leading-relaxed text-slate-600">
                                {photo.caption}
                              </p>
                            </figcaption>
                          </figure>
                        ))}
                      </div>
                    )}
                  </section>
                )}

                {/* Proportional Scale Comparison Lineup (Always accessible below Split view) */}
                {viewMode === 'split' && !isViewFullscreen && (
                  <AssetScaleComparisonPanel
                    tanks={allTanks}
                    fracTank={FRAC_TANK_T2303}
                    selectedAssetId={selectedAssetId}
                    fillPct={sharedFillPct}
                    onSelectAsset={(id) => setSelectedAssetId(id)}
                    onOpenFullscreen={() => {
                      setViewMode('compare');
                      enterViewFullscreen();
                    }}
                  />
                )}

                {/* Complete Official PDF Table (Always visible in 'table' and below 'split' for full verification) */}
                {(viewMode === 'table' || (viewMode === 'split' && !isViewFullscreen)) && (
                  <section
                    className={`overflow-hidden rounded-xl border border-slate-200 bg-white ${
                      isViewFullscreen ? 'flex h-full flex-col' : ''
                    }`}
                  >
                    <div className="flex flex-col gap-2 border-b border-slate-200 bg-sky-50/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-900 sm:text-sm">
                          TANQUES PLANTA DE DISTRIBUCIÓN Y LLENADO GUATIRE, ESTADO MIRANDA
                        </h3>
                        <p className="text-[11px] text-slate-600">
                          Datos exactos del documento oficial PDF · Haga clic en cualquier fila para inspeccionar su modelo 3D y plano 2D
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] font-bold text-sky-800 tabular-nums">
                          Total Capacidad: {totals.barrels.toLocaleString('es-VE', { maximumFractionDigits: 2 })} Bbl
                        </span>
                        {!isViewFullscreen && (
                          <button
                            type="button"
                            onClick={() => {
                              setViewMode('table');
                              enterViewFullscreen();
                            }}
                            className="inline-flex min-h-[32px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-sky-600 bg-white px-2.5 py-1 text-[11px] font-bold text-sky-800 transition-colors hover:bg-sky-600 hover:text-white"
                          >
                            <Maximize2 className="h-3.5 w-3.5" />
                            <span>Pantalla completa</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className={isViewFullscreen ? 'min-h-0 flex-1 overflow-auto' : 'overflow-x-auto'}>
                  <table className="w-full min-w-[820px] border-collapse text-left text-xs tabular-nums">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-700">
                        <th className="px-3.5 py-2.5">Tanques</th>
                        <th className="px-3.5 py-2.5">Tipo de Techo</th>
                        <th className="px-3.5 py-2.5">Combustible</th>
                        <th className="px-3.5 py-2.5 text-right">Diámetro (m)</th>
                        <th className="px-3.5 py-2.5 text-right">Radio (m)</th>
                        <th className="px-3.5 py-2.5 text-right">Altura (m)</th>
                        <th className="px-3.5 py-2.5 text-right">Volumen m³</th>
                        <th className="px-3.5 py-2.5 text-right">Volumen Litros</th>
                        <th className="px-3.5 py-2.5 text-right">Volumen Barriles</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {allTanks.map((t) => {
                        const isSelected = t.id === selectedAssetId;
                        return (
                          <tr
                            key={t.id}
                            onClick={() => {
                              setSelectedAssetId(t.id);
                              if (viewMode === 'table') setViewMode('split');
                            }}
                            className={`cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-sky-50 font-semibold ring-1 ring-inset ring-sky-300'
                                : 'hover:bg-slate-50'
                            }`}
                          >
                            <td className="whitespace-nowrap px-3.5 py-2.5 font-mono font-bold text-sky-800">
                              {t.displayCode}
                            </td>
                            <td className="whitespace-nowrap px-3.5 py-2.5 uppercase text-slate-800">
                              {t.roofType}
                            </td>
                            <td className="whitespace-nowrap px-3.5 py-2.5 uppercase text-slate-800">
                              {t.fuelType}
                            </td>
                            <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-mono text-slate-900">
                              {t.diameterM.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 3 })}
                            </td>
                            <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-mono text-slate-900">
                              {t.radiusM.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 3 })}
                            </td>
                            <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-mono text-slate-900">
                              {t.heightM.toLocaleString('es-VE', { minimumFractionDigits: 3, maximumFractionDigits: 3 })}
                            </td>
                            <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-mono text-slate-900">
                              {t.volumeM3.toLocaleString('es-VE', { maximumFractionDigits: 7 })}
                            </td>
                            <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-mono text-slate-900">
                              {t.volumeLiters.toLocaleString('es-VE', { maximumFractionDigits: 4 })}
                            </td>
                            <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-mono font-bold text-emerald-800">
                              {t.volumeBarrels.toLocaleString('es-VE', { maximumFractionDigits: 5 })}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-slate-300 bg-slate-900 font-bold text-white">
                        <td colSpan={6} className="px-3.5 py-2.5 text-right uppercase tracking-wider text-[11px]">
                          Totales Consolidados Planta Guatire (8 Tanques)
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-mono text-sky-300">
                          {totals.m3.toLocaleString('es-VE', { maximumFractionDigits: 5 })} m³
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-mono text-slate-200">
                          {totals.liters.toLocaleString('es-VE', { maximumFractionDigits: 2 })} L
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-mono text-emerald-300">
                          {totals.barrels.toLocaleString('es-VE', { maximumFractionDigits: 5 })} Bbl
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                    </div>
                  </section>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Footer Credit */}
        <footer className="border-t border-slate-200 bg-white px-4 py-2">
          <DesignerCredit />
        </footer>
      </div>

      {/* Fullscreen Lightbox for Frac Tank Reference Photos */}
      {expandedPhotoIdx !== null && FRAC_TANK_T2303.referencePhotos[expandedPhotoIdx] && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Foto de referencia en pantalla completa"
          className="fixed inset-0 z-[90] flex h-[100dvh] w-screen flex-col bg-slate-950/95 text-white"
          onClick={() => setExpandedPhotoIdx(null)}
        >
          <div
            className="flex items-center justify-between gap-3 border-b border-slate-800 bg-slate-900 px-4 py-2.5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="min-w-0">
              <div className="truncate text-xs font-bold sm:text-sm">
                {FRAC_TANK_T2303.referencePhotos[expandedPhotoIdx].angleLabel}
              </div>
              <p className="truncate text-[11px] text-slate-300">
                {FRAC_TANK_T2303.referencePhotos[expandedPhotoIdx].caption}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setExpandedPhotoIdx(null)}
              className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
            >
              <Minimize2 className="h-3.5 w-3.5" />
              <span>Salir</span>
            </button>
          </div>
          <div
            className="relative flex min-h-0 flex-1 items-center justify-center p-3 sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() =>
                setExpandedPhotoIdx((prev) =>
                  prev === null
                    ? 0
                    : (prev - 1 + FRAC_TANK_T2303.referencePhotos.length) %
                      FRAC_TANK_T2303.referencePhotos.length
                )
              }
              aria-label="Foto anterior"
              className="absolute left-3 top-1/2 z-10 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-slate-700 bg-slate-900/85 text-white hover:bg-slate-800"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <img
              src={FRAC_TANK_T2303.referencePhotos[expandedPhotoIdx].src}
              alt={FRAC_TANK_T2303.referencePhotos[expandedPhotoIdx].angleLabel}
              className="max-h-full max-w-full rounded-lg object-contain shadow-2xl"
            />
            <button
              type="button"
              onClick={() =>
                setExpandedPhotoIdx((prev) =>
                  prev === null ? 0 : (prev + 1) % FRAC_TANK_T2303.referencePhotos.length
                )
              }
              aria-label="Siguiente foto"
              className="absolute right-3 top-1/2 z-10 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-slate-700 bg-slate-900/85 text-white hover:bg-slate-800"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
