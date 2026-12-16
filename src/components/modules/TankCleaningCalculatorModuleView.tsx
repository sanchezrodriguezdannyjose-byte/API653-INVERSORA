import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  FileDown,
  Loader2,
  Maximize2,
  Minimize2,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { INSTITUTIONAL_META, TANK_INFO, TankId } from '../../data/activitiesData';
import { useFullscreenState } from '../../hooks/useFullscreenState';
import {
  CleaningPartidaKey,
  ColumnDiameterMode,
  ColumnHeightMode,
  ColumnLayoutPreset,
  CustomColumnRingInput,
  FloorBasis,
  PrecisionMode,
  RoofGeometryType,
  RoofSlopePreset,
  SavedCleaningSheet,
  TankCleaningInput,
  TankPresetId,
  buildCleaningPlainTextSummary,
  buildPresetRings,
  clampNum,
  computeTankCleaning,
  createTankCleaningPreset,
  formatEsNumber,
  loadSavedCleaningSheets,
  saveCleaningSheets,
} from '../../utils/tankCleaningCalculator';
import {
  BlueprintLayerOptions,
  BlueprintTheme,
  BlueprintViewMode,
  TankCleaningBlueprintSvg,
  downloadSvgElement,
  svgElementToPngDataUrl,
} from '../TankCleaningBlueprintSvg';
import { exportTankCleaningPdf } from '../../utils/tankCleaningPdfExport';

interface TankCleaningCalculatorModuleViewProps {
  initialTankId?: TankId;
  activeUserName?: string;
  todayYmd?: string;
}

type ParamSectionKey = 'geometria' | 'techo' | 'parales' | 'valuacion' | 'actividades';
type NormTabKey = 'virolas' | 'anillos' | 'coordenadas';
type ActivityToggleKey = keyof TankCleaningInput['enabledActivities'];

const PARTIDA_KEYS: CleaningPartidaKey[] = ['piso', 'paredes', 'parales', 'techo'];

const LAYOUT_PRESET_OPTIONS: Array<{ value: ColumnLayoutPreset; label: string; total?: number }> = [
  { value: '1_7_14', label: '1 + 7 + 14 (22 parales)', total: 22 },
  { value: '1_6_15', label: '1 + 6 + 15 (22 parales)', total: 22 },
  { value: '6_16', label: '6 + 16 (22 sin central)', total: 22 },
  { value: '1_8_16', label: '1 + 8 + 16 (25 parales)', total: 25 },
  { value: '1_6', label: '1 + 6 (7 parales)', total: 7 },
  { value: 'custom', label: 'Personalizada por anillos' },
];

function parseNumInput(raw: string, fallback: number): number {
  const normalized = raw.replace(',', '.').trim();
  if (normalized === '') return 0;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function TankCleaningCalculatorModuleView({
  initialTankId = 'T-23-01',
  activeUserName,
  todayYmd,
}: TankCleaningCalculatorModuleViewProps) {
  const [input, setInput] = useState<TankCleaningInput>(() =>
    createTankCleaningPreset(initialTankId, todayYmd)
  );
  const [viewMode, setViewMode] = useState<BlueprintViewMode>('integral');
  const [theme, setTheme] = useState<BlueprintTheme>('blueprint');
  const [layers, setLayers] = useState<BlueprintLayerOptions>({
    showCourses: true,
    showDimensions: true,
    showSludge: false,
    showRafters: true,
  });
  const [activePartida, setActivePartida] = useState<CleaningPartidaKey | null>(null);
  const [normTab, setNormTab] = useState<NormTabKey>('virolas');
  const [openSections, setOpenSections] = useState<Record<ParamSectionKey, boolean>>({
    geometria: true,
    techo: false,
    parales: true,
    valuacion: false,
    actividades: false,
  });

  // Saved sheets state (localStorage)
  const [savedSheets, setSavedSheets] = useState<SavedCleaningSheet[]>(() =>
    loadSavedCleaningSheets()
  );
  const [showSheetsPanel, setShowSheetsPanel] = useState(false);
  const [sheetNameDraft, setSheetNameDraft] = useState('');

  // Status feedback & export state
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  // Refs for SVG viewport, fullscreen, and offscreen 2x PDF capture
  const blueprintContainerRef = useRef<HTMLDivElement | null>(null);
  const liveSvgRef = useRef<SVGSVGElement | null>(null);
  const pdfIntegralRef = useRef<SVGSVGElement | null>(null);
  const pdfDesgloseRef = useRef<SVGSVGElement | null>(null);
  const pdfPlantaRef = useRef<SVGSVGElement | null>(null);

  const { isFullscreen, toggleFullscreen } = useFullscreenState(blueprintContainerRef);

  const result = useMemo(() => computeTankCleaning(input), [input]);

  const showNotice = useCallback((msg: string) => {
    setStatusMessage(msg);
  }, []);

  useEffect(() => {
    if (!statusMessage) return;
    const timer = window.setTimeout(() => setStatusMessage(null), 4200);
    return () => window.clearTimeout(timer);
  }, [statusMessage]);

  const toggleSection = (key: ParamSectionKey) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handlePresetChange = (nextPreset: TankPresetId) => {
    setInput(createTankCleaningPreset(nextPreset, todayYmd));
    setActivePartida(null);
    if (nextPreset !== 'CUSTOM') {
      showNotice(`Cargada geometría oficial de ${TANK_INFO[nextPreset].displayCode}.`);
    }
  };

  const handleResetPreset = () => {
    setInput(createTankCleaningPreset(input.presetId, todayYmd));
    setActivePartida(null);
    showNotice('Valores geométricos restaurados al estándar del tanque.');
  };

  const handleShellHeightChange = (nextH: number) => {
    const safeH = clampNum(nextH, 0.5, 45);
    setInput((prev) => {
      const wasFullWashed = Math.abs(prev.washedHeightM - prev.shellHeightM) < 0.005;
      const wasColSameAsShell =
        prev.roofType !== 'flotante' && Math.abs(prev.columnHeightM - prev.shellHeightM) < 0.005;
      return {
        ...prev,
        shellHeightM: safeH,
        washedHeightM: wasFullWashed ? safeH : Math.min(prev.washedHeightM, safeH),
        columnHeightM: wasColSameAsShell ? safeH : prev.columnHeightM,
      };
    });
  };

  const handleRoofTypeChange = (nextRoof: RoofGeometryType) => {
    setInput((prev) => {
      if (nextRoof === 'flotante') {
        return {
          ...prev,
          roofType: nextRoof,
          pontoonWidthM: prev.pontoonWidthM > 0.3 ? prev.pontoonWidthM : 2.1,
          columnHeightM: prev.columnHeightM > 4 ? 1.83 : prev.columnHeightM,
          columnDiameterIn: prev.columnDiameterIn >= 8 ? 3 : prev.columnDiameterIn,
          columnHeightMode: 'uniform',
        };
      }
      if (nextRoof === 'conico_autosoportado') {
        return {
          ...prev,
          roofType: nextRoof,
          roofSlopePreset: prev.roofSlopePreset === '1:16' ? '2:12' : prev.roofSlopePreset,
          columnCount: 0,
          columnLayoutPreset: 'custom',
          customRings: [],
          enabledPartidas: { ...prev.enabledPartidas, parales: false },
        };
      }
      const restoredCount = prev.columnCount > 0 ? prev.columnCount : 22;
      const restoredLayout: ColumnLayoutPreset = restoredCount === 22 ? '1_7_14' : 'custom';
      return {
        ...prev,
        roofType: nextRoof,
        columnCount: restoredCount,
        columnLayoutPreset: restoredLayout,
        customRings: buildPresetRings(restoredLayout, restoredCount),
        columnHeightM: prev.shellHeightM,
        columnDiameterIn: prev.columnDiameterIn <= 4 ? 10 : prev.columnDiameterIn,
        enabledPartidas: { ...prev.enabledPartidas, parales: true },
      };
    });
  };

  const handleLayoutPresetChange = (preset: ColumnLayoutPreset) => {
    setInput((prev) => {
      if (preset === 'custom') {
        const rings =
          prev.customRings.length > 0
            ? prev.customRings
            : buildPresetRings(prev.columnLayoutPreset, prev.columnCount);
        const total = rings.reduce((acc, r) => acc + Math.max(0, Math.round(r.count)), 0);
        return {
          ...prev,
          columnLayoutPreset: 'custom',
          customRings: rings,
          columnCount: total,
        };
      }
      const presetOpt = LAYOUT_PRESET_OPTIONS.find((o) => o.value === preset);
      const total = presetOpt?.total ?? prev.columnCount;
      return {
        ...prev,
        columnLayoutPreset: preset,
        columnCount: total,
        customRings: buildPresetRings(preset, total),
        enabledPartidas: { ...prev.enabledPartidas, parales: total > 0 },
      };
    });
  };

  const handleTotalColumnsChange = (nextCount: number) => {
    const safeN = Math.round(clampNum(nextCount, 0, 120));
    setInput((prev) => {
      const rings = buildPresetRings('custom', safeN);
      return {
        ...prev,
        columnCount: safeN,
        columnLayoutPreset: 'custom',
        customRings: rings,
        enabledPartidas: { ...prev.enabledPartidas, parales: safeN > 0 },
      };
    });
  };

  const handleUpdateCustomRing = (
    ringId: string,
    patch: Partial<Pick<CustomColumnRingInput, 'label' | 'count' | 'radiusRatio'>>
  ) => {
    setInput((prev) => {
      const nextRings = prev.customRings.map((r) => (r.id === ringId ? { ...r, ...patch } : r));
      const total = nextRings.reduce((acc, r) => acc + Math.max(0, Math.round(r.count)), 0);
      return {
        ...prev,
        columnLayoutPreset: 'custom',
        customRings: nextRings,
        columnCount: total,
      };
    });
  };

  const handleAddCustomRing = () => {
    setInput((prev) => {
      const idx = prev.customRings.length;
      const nextRatio = idx === 0 ? 0 : Math.min(0.86, 0.35 + idx * 0.22);
      const nextRing: CustomColumnRingInput = {
        id: `rc-${Date.now()}`,
        label: idx === 0 ? 'Columna Central' : `Anillo R${idx}`,
        count: idx === 0 ? 1 : 8,
        radiusRatio: Number(nextRatio.toFixed(2)),
      };
      const nextRings = [...prev.customRings, nextRing];
      const total = nextRings.reduce((acc, r) => acc + Math.max(0, Math.round(r.count)), 0);
      return {
        ...prev,
        columnLayoutPreset: 'custom',
        customRings: nextRings,
        columnCount: total,
        enabledPartidas: { ...prev.enabledPartidas, parales: total > 0 },
      };
    });
  };

  const handleRemoveCustomRing = (ringId: string) => {
    setInput((prev) => {
      const nextRings = prev.customRings.filter((r) => r.id !== ringId);
      const total = nextRings.reduce((acc, r) => acc + Math.max(0, Math.round(r.count)), 0);
      return {
        ...prev,
        columnLayoutPreset: 'custom',
        customRings: nextRings,
        columnCount: total,
      };
    });
  };

  const handleSaveSheet = () => {
    const cleanName =
      sheetNameDraft.trim() || `${input.tankCode} — ${input.sheetDate} (${formatEsNumber(result.grandTotalFullM2, 2)} m²)`;
    const newEntry: SavedCleaningSheet = {
      id: `sheet-${Date.now()}`,
      name: cleanName,
      savedAt: new Date().toISOString(),
      totalM2: result.grandTotalFullM2,
      tankCode: input.tankCode,
      input,
    };
    const next = [newEntry, ...savedSheets].slice(0, 25);
    setSavedSheets(next);
    saveCleaningSheets(next);
    setSheetNameDraft('');
    showNotice(`Ficha guardada: ${cleanName}`);
  };

  const handleLoadSheet = (sheet: SavedCleaningSheet) => {
    setInput(sheet.input);
    setShowSheetsPanel(false);
    setActivePartida(null);
    showNotice(`Ficha cargada: ${sheet.name}`);
  };

  const handleDeleteSheet = (id: string) => {
    const next = savedSheets.filter((s) => s.id !== id);
    setSavedSheets(next);
    saveCleaningSheets(next);
    showNotice('Ficha eliminada del almacenamiento local.');
  };

  const handleCopySummary = async () => {
    const text = buildCleaningPlainTextSummary(input, result);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSummary(true);
      showNotice('Resumen técnico copiado al portapapeles.');
      window.setTimeout(() => setCopiedSummary(false), 2200);
    } catch {
      showNotice('No se pudo acceder al portapapeles en este navegador.');
    }
  };

  const handleDownloadSvg = () => {
    if (!liveSvgRef.current) return;
    const slug = (input.tankCode || 'tanque').replace(/[^A-Za-z0-9_-]/g, '');
    const viewTag =
      viewMode === 'integral' ? 'Integral_AA_Planta' : viewMode === 'desglose' ? 'Desglose_4_Partidas' : 'Planta_API_Detalles';
    downloadSvgElement(liveSvgRef.current, `Plano_${slug}_${viewTag}.svg`);
    showNotice(`Plano SVG descargado (${viewTag.replace(/_/g, ' ')}).`);
  };

  // Trigger offscreen paper-mode SVG rendering -> 2x PNG -> 3-page PDF export
  useEffect(() => {
    if (!isExportingPdf) return;
    let cancelled = false;

    const runExport = async () => {
      try {
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
        );
        if (cancelled) return;

        const [integralPng, desglosePng, plantaApiPng] = await Promise.all([
          pdfIntegralRef.current
            ? svgElementToPngDataUrl(pdfIntegralRef.current, 2240, 1240)
            : Promise.resolve(null),
          pdfDesgloseRef.current
            ? svgElementToPngDataUrl(pdfDesgloseRef.current, 2240, 1400)
            : Promise.resolve(null),
          pdfPlantaRef.current
            ? svgElementToPngDataUrl(pdfPlantaRef.current, 2240, 1280)
            : Promise.resolve(null),
        ]);

        if (cancelled) return;

        const filename = exportTankCleaningPdf({
          input,
          result,
          integralPng,
          desglosePng,
          plantaApiPng,
          preparedBy: activeUserName || INSTITUTIONAL_META.residente,
        });
        showNotice(`PDF generado: ${filename}`);
      } catch {
        if (!cancelled) {
          showNotice('No se pudo generar el PDF de valuación. Intente nuevamente.');
        }
      } finally {
        if (!cancelled) {
          setIsExportingPdf(false);
        }
      }
    };

    void runExport();
    return () => {
      cancelled = true;
    };
  }, [isExportingPdf, input, result, activeUserName, showNotice]);

  const activePartidas = result.partidas.filter((p) => p.enabled);
  const enabledExtras = result.optionalExtras.filter((e) => e.enabled);
  const sumFormulaTerms = [
    ...activePartidas.map((p) => formatEsNumber(p.areaFullM2, p.displayDecimals)),
    ...enabledExtras.map((e) => formatEsNumber(e.areaM2, 2)),
  ].join(' + ');

  const isPartialHeight = Math.abs(result.washedHeightM - result.shellHeightM) > 0.005;
  const isFloating = input.roofType === 'flotante';
  const showRoundingDelta =
    input.precisionMode === 'valuacion' && Math.abs(result.coreDeltaVsExactM2) > 0.0005;

  return (
    <div className="sgm-page-stack space-y-4">
      {/* Top Command Toolbar */}
      <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
              <span className="whitespace-nowrap">Tanque</span>
              <select
                value={input.presetId}
                onChange={(e) => handlePresetChange(e.target.value as TankPresetId)}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-[#0F3D56] focus:outline-none"
              >
                {INSTITUTIONAL_META.tanques.map((tid) => {
                  const t = TANK_INFO[tid];
                  return (
                    <option key={tid} value={tid}>
                      {t.displayCode} · {t.roofType} · Ø {formatEsNumber(t.diameterM, 3)} m
                    </option>
                  );
                })}
                <option value="CUSTOM">Tanque personalizado</option>
              </select>
            </label>

            <div
              className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5"
              role="group"
              aria-label="Criterio de precisión"
            >
              {(
                [
                  { id: 'valuacion', label: 'Valuación' },
                  { id: 'exacto', label: 'Exacto π' },
                ] as Array<{ id: PrecisionMode; label: string }>
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setInput((prev) => ({ ...prev, precisionMode: mode.id }))}
                  className={`whitespace-nowrap shrink-0 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                    input.precisionMode === mode.id
                      ? 'bg-white text-[#0F3D56] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowSheetsPanel((v) => !v)}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                showSheetsPanel
                  ? 'border-[#0F3D56] bg-sky-50 text-[#0F3D56]'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Bookmark className="h-3.5 w-3.5" />
              Fichas ({savedSheets.length})
            </button>

            <button
              type="button"
              onClick={() => void handleCopySummary()}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              {copiedSummary ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedSummary ? 'Copiado' : 'Copiar resumen'}
            </button>

            <button
              type="button"
              disabled={isExportingPdf}
              onClick={() => setIsExportingPdf(true)}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-[#0F3D56] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#0b2f43] disabled:cursor-wait disabled:opacity-70"
            >
              {isExportingPdf ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileDown className="h-3.5 w-3.5" />
              )}
              {isExportingPdf ? 'Generando PDF…' : 'Descargar PDF'}
            </button>
          </div>
        </div>

        {/* Inline Saved Sheets Drawer */}
        {showSheetsPanel && (
          <div className="mt-3 border-t border-slate-200 pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-1 flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={sheetNameDraft}
                  onChange={(e) => setSheetNameDraft(e.target.value)}
                  placeholder={`Nombre de la ficha (ej. ${input.tankCode} Valuación N.° 1)`}
                  className="min-w-[220px] flex-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleSaveSheet}
                  className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-sky-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-800"
                >
                  <Save className="h-3.5 w-3.5" />
                  Guardar ficha
                </button>
              </div>
              <button
                type="button"
                onClick={() => setShowSheetsPanel(false)}
                className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                aria-label="Cerrar panel de fichas"
              >
                <X className="h-3.5 w-3.5" />
                Cerrar
              </button>
            </div>

            {savedSheets.length > 0 ? (
              <div className="mt-2.5 max-h-44 divide-y divide-slate-100 overflow-y-auto border-t border-slate-100">
                {savedSheets.map((sheet) => (
                  <div
                    key={sheet.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-1.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900">{sheet.name}</p>
                      <p className="font-mono text-[11px] tabular-nums text-slate-500">
                        {sheet.tankCode} · {formatEsNumber(sheet.totalM2, 3)} m² ·{' '}
                        {sheet.savedAt.slice(0, 10)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleLoadSheet(sheet)}
                        className="rounded border border-slate-300 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Cargar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSheet(sheet.id)}
                        className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                        aria-label={`Eliminar ${sheet.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-xs text-slate-500">
                Aún no hay fichas guardadas en este equipo. Guarde el cálculo actual para consultarlo luego.
              </p>
            )}
          </div>
        )}

        {statusMessage && (
          <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2 text-xs text-[#0F3D56]">
            <span>{statusMessage}</span>
            <button
              type="button"
              onClick={() => setStatusMessage(null)}
              className="text-slate-400 hover:text-slate-700"
              aria-label="Ocultar aviso"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Unified 4-Column Flat KPI Strip */}
      <div className="grid grid-cols-1 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500">Área total lavada (100%)</p>
          <p className="mt-1 font-mono text-2xl font-bold tracking-tight tabular-nums text-[#0F3D56]">
            {formatEsNumber(result.grandTotalFullM2, 3)} <span className="text-sm font-semibold">m²</span>
          </p>
          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500">
            {activePartidas.length} partidas · Ø int {formatEsNumber(result.dIntM, 3)} m
          </p>
        </div>

        <div className="px-4 py-3 sm:border-l sm:border-slate-200 lg:border-l-0">
          <p className="text-[11px] font-medium text-slate-500">Área ejecutada valuable</p>
          <p className="mt-1 font-mono text-2xl font-bold tracking-tight tabular-nums text-slate-900">
            {formatEsNumber(result.grandTotalExecutedM2, 3)}{' '}
            <span className="text-sm font-semibold text-slate-600">m²</span>
          </p>
          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500">
            {formatEsNumber(result.weightedProgressPct, 1)}% avance ponderado
            {enabledExtras.length > 0 ? ` · +${enabledExtras.length} opc.` : ''}
          </p>
        </div>

        <div className="px-4 py-3 sm:border-t sm:border-slate-200 lg:border-t-0">
          <p className="text-[11px] font-medium text-slate-500">Volumen interno total</p>
          <p className="mt-1 font-mono text-2xl font-bold tracking-tight tabular-nums text-slate-900">
            {formatEsNumber(result.totalInternalVolumeM3, 1)}{' '}
            <span className="text-sm font-semibold text-slate-600">m³</span>
          </p>
          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500">
            {formatEsNumber(result.totalInternalVolumeBbl, 0)} Bbl ·{' '}
            {isFloating ? 'solo cilindro' : 'cilindro + cono'}
          </p>
        </div>

        <div className="px-4 py-3 sm:border-l sm:border-t sm:border-slate-200 lg:border-l-0 lg:border-t-0">
          <p className="text-[11px] font-medium text-slate-500">Partida predominante</p>
          <p className="mt-1 truncate text-xl font-bold tracking-tight text-slate-900">
            {result.dominantPartida ? result.dominantPartida.shortLabel : 'Sin partidas'}
          </p>
          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500">
            {result.dominantPartida
              ? `${formatEsNumber(result.dominantPartida.areaFullM2, result.dominantPartida.displayDecimals)} m² · ${formatEsNumber(result.dominantPartida.sharePct, 1)}% del total`
              : 'Active al menos una partida'}
          </p>
        </div>
      </div>

      {/* Main Asymmetric Split: Left Parameters | Right CAD & Tables */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[332px_minmax(0,1fr)]">
        {/* LEFT COLUMN: Engineering Parameters */}
        <aside className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
          <div className="flex items-center justify-between px-4 py-2.5">
            <h2 className="text-xs font-semibold text-slate-900">Parámetros geométricos</h2>
            <button
              type="button"
              onClick={handleResetPreset}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            >
              <RotateCcw className="h-3 w-3" />
              Restaurar
            </button>
          </div>

          {/* 1. Geometría del tanque */}
          <div>
            <button
              type="button"
              onClick={() => toggleSection('geometria')}
              className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              <span>1. Geometría del tanque</span>
              {openSections.geometria ? (
                <ChevronDown className="h-4 w-4 text-slate-400" />
              ) : (
                <ChevronRight className="h-4 w-4 text-slate-400" />
              )}
            </button>
            {openSections.geometria && (
              <div className="space-y-2.5 px-4 pb-3.5 text-xs">
                <label className="block">
                  <span className="mb-1 block text-[11px] text-slate-600">Código del tanque</span>
                  <input
                    type="text"
                    value={input.tankCode}
                    onChange={(e) => setInput((prev) => ({ ...prev, tankCode: e.target.value }))}
                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                  />
                </label>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block">
                    <span className="mb-1 block text-[11px] text-slate-600">Ø nominal (m)</span>
                    <input
                      type="number"
                      step="0.001"
                      min="1"
                      max="120"
                      value={input.diameterNominalM}
                      onChange={(e) =>
                        setInput((prev) => ({
                          ...prev,
                          diameterNominalM: parseNumInput(e.target.value, prev.diameterNominalM),
                        }))
                      }
                      className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[11px] text-slate-600">Espesor t (mm)</span>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max="80"
                      value={input.shellThicknessMm}
                      onChange={(e) =>
                        setInput((prev) => ({
                          ...prev,
                          shellThicknessMm: parseNumInput(e.target.value, prev.shellThicknessMm),
                        }))
                      }
                      className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                    />
                  </label>
                </div>

                <p className="font-mono text-[11px] tabular-nums text-slate-500">
                  Ø int = {formatEsNumber(result.dIntM, 3)} m · R int = {formatEsNumber(result.rIntM, 3)} m · P int ={' '}
                  {formatEsNumber(result.perimeterIntUsedM, input.precisionMode === 'valuacion' ? 2 : 3)} m
                </p>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block">
                    <span className="mb-1 block text-[11px] text-slate-600">Altura H (m)</span>
                    <input
                      type="number"
                      step="0.001"
                      min="0.5"
                      max="45"
                      value={input.shellHeightM}
                      onChange={(e) =>
                        handleShellHeightChange(parseNumInput(e.target.value, input.shellHeightM))
                      }
                      className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 flex items-center justify-between text-[11px] text-slate-600">
                      <span>H lavada (m)</span>
                      {isPartialHeight && (
                        <button
                          type="button"
                          onClick={() =>
                            setInput((prev) => ({ ...prev, washedHeightM: prev.shellHeightM }))
                          }
                          className="font-mono text-[10px] font-semibold text-sky-700 hover:underline"
                        >
                          = H
                        </button>
                      )}
                    </span>
                    <input
                      type="number"
                      step="0.001"
                      min="0"
                      max={input.shellHeightM}
                      value={input.washedHeightM}
                      onChange={(e) =>
                        setInput((prev) => ({
                          ...prev,
                          washedHeightM: clampNum(
                            parseNumInput(e.target.value, prev.washedHeightM),
                            0,
                            prev.shellHeightM
                          ),
                        }))
                      }
                      className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                    />
                  </label>
                </div>

                <label className="block">
                  <span className="mb-1 block text-[11px] text-slate-600">
                    Número de virolas (API 653 §4.3)
                  </span>
                  <input
                    type="number"
                    step="1"
                    min="1"
                    max="14"
                    value={input.courseCount}
                    onChange={(e) =>
                      setInput((prev) => ({
                        ...prev,
                        courseCount: Math.round(
                          clampNum(parseNumInput(e.target.value, prev.courseCount), 1, 14)
                        ),
                      }))
                    }
                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                  />
                </label>
              </div>
            )}
          </div>

          {/* 2. Techo y pendiente */}
          <div>
            <button
              type="button"
              onClick={() => toggleSection('techo')}
              className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              <span>2. Techo y pendiente</span>
              {openSections.techo ? (
                <ChevronDown className="h-4 w-4 text-slate-400" />
              ) : (
                <ChevronRight className="h-4 w-4 text-slate-400" />
              )}
            </button>
            {openSections.techo && (
              <div className="space-y-2.5 px-4 pb-3.5 text-xs">
                <label className="block">
                  <span className="mb-1 block text-[11px] text-slate-600">Tipo de techo</span>
                  <select
                    value={input.roofType}
                    onChange={(e) => handleRoofTypeChange(e.target.value as RoofGeometryType)}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                  >
                    <option value="conico_soportado">Cónico soportado (API 650 §5.10.4)</option>
                    <option value="conico_autosoportado">Cónico autosoportado (§5.10.5)</option>
                    <option value="flotante">Flotante externo (Anexo C)</option>
                  </select>
                </label>

                {!isFloating ? (
                  <>
                    <label className="block">
                      <span className="mb-1 block text-[11px] text-slate-600">Pendiente del cono</span>
                      <select
                        value={input.roofSlopePreset}
                        onChange={(e) =>
                          setInput((prev) => ({
                            ...prev,
                            roofSlopePreset: e.target.value as RoofSlopePreset,
                          }))
                        }
                        className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                      >
                        <option value="1:16">1:16 (¾ in/ft · estándar API 650)</option>
                        <option value="1:12">1:12 (1 in/ft)</option>
                        <option value="1:8">1:8 (1½ in/ft)</option>
                        <option value="2:12">2:12 (1:6 · autosoportado)</option>
                        <option value="3:12">3:12 (1:4)</option>
                        <option value="custom">Flecha personalizada (h_c)</option>
                      </select>
                    </label>
                    {input.roofSlopePreset === 'custom' && (
                      <label className="block">
                        <span className="mb-1 block text-[11px] text-slate-600">Flecha h_c (m)</span>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          max="12"
                          value={input.customConeRiseM}
                          onChange={(e) =>
                            setInput((prev) => ({
                              ...prev,
                              customConeRiseM: parseNumInput(e.target.value, prev.customConeRiseM),
                            }))
                          }
                          className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                        />
                      </label>
                    )}
                    <p className="font-mono text-[11px] tabular-nums text-slate-500">
                      h_c = {formatEsNumber(result.coneRiseM, 3)} m · g ={' '}
                      {formatEsNumber(result.generatrixUsedM, 3)} m · {formatEsNumber(result.coneAngleDeg, 2)}°
                    </p>
                  </>
                ) : (
                  <label className="block">
                    <span className="mb-1 block text-[11px] text-slate-600">
                      Ancho de pontón anular (m)
                    </span>
                    <input
                      type="number"
                      step="0.05"
                      min="0.4"
                      max="8"
                      value={input.pontoonWidthM}
                      onChange={(e) =>
                        setInput((prev) => ({
                          ...prev,
                          pontoonWidthM: parseNumInput(e.target.value, prev.pontoonWidthM),
                        }))
                      }
                      className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                    />
                  </label>
                )}
              </div>
            )}
          </div>

          {/* 3. Parales / Columnas */}
          <div>
            <button
              type="button"
              onClick={() => toggleSection('parales')}
              className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              <span>
                3. {isFloating ? 'Patas de soporte' : 'Parales / columnas'} ({result.activeColumnCount})
              </span>
              {openSections.parales ? (
                <ChevronDown className="h-4 w-4 text-slate-400" />
              ) : (
                <ChevronRight className="h-4 w-4 text-slate-400" />
              )}
            </button>
            {openSections.parales && (
              <div className="space-y-2.5 px-4 pb-3.5 text-xs">
                <div className="grid grid-cols-[minmax(0,1fr)_82px] gap-2">
                  <label className="block">
                    <span className="mb-1 block text-[11px] text-slate-600">Distribución API 650</span>
                    <select
                      value={input.columnLayoutPreset}
                      onChange={(e) => handleLayoutPresetChange(e.target.value as ColumnLayoutPreset)}
                      className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                    >
                      {LAYOUT_PRESET_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[11px] text-slate-600">Cantidad</span>
                    <input
                      type="number"
                      step="1"
                      min="0"
                      max="120"
                      value={result.activeColumnCount}
                      onChange={(e) =>
                        handleTotalColumnsChange(parseNumInput(e.target.value, result.activeColumnCount))
                      }
                      className="w-full rounded-md border border-slate-300 px-2 py-1.5 font-mono text-xs tabular-nums text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                    />
                  </label>
                </div>

                {input.columnLayoutPreset === 'custom' && (
                  <div className="space-y-1.5 border-y border-slate-100 py-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-medium text-slate-600">Anillos concéntricos</span>
                      <button
                        type="button"
                        onClick={handleAddCustomRing}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-700 hover:underline"
                      >
                        <Plus className="h-3 w-3" />
                        Agregar anillo
                      </button>
                    </div>
                    {input.customRings.map((ring) => (
                      <div key={ring.id} className="grid grid-cols-[minmax(0,1fr)_52px_58px_24px] items-center gap-1.5">
                        <input
                          type="text"
                          value={ring.label}
                          onChange={(e) => handleUpdateCustomRing(ring.id, { label: e.target.value })}
                          className="rounded border border-slate-300 px-1.5 py-1 text-[11px] text-slate-800 focus:border-[#0F3D56] focus:outline-none"
                          aria-label="Nombre del anillo"
                        />
                        <input
                          type="number"
                          min="0"
                          max="60"
                          value={ring.count}
                          onChange={(e) =>
                            handleUpdateCustomRing(ring.id, {
                              count: Math.round(clampNum(parseNumInput(e.target.value, ring.count), 0, 60)),
                            })
                          }
                          className="rounded border border-slate-300 px-1.5 py-1 font-mono text-[11px] tabular-nums text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                          title="Cantidad en el anillo"
                        />
                        <input
                          type="number"
                          step="0.02"
                          min="0"
                          max="0.92"
                          value={ring.radiusRatio}
                          onChange={(e) =>
                            handleUpdateCustomRing(ring.id, {
                              radiusRatio: clampNum(parseNumInput(e.target.value, ring.radiusRatio), 0, 0.92),
                            })
                          }
                          className="rounded border border-slate-300 px-1.5 py-1 font-mono text-[11px] tabular-nums text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                          title="Fracción del radio interno (0 = centro)"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveCustomRing(ring.id)}
                          className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                          aria-label={`Quitar ${ring.label}`}
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block">
                    <span className="mb-1 block text-[11px] text-slate-600">Diámetro Ø (in)</span>
                    <input
                      type="number"
                      step="0.25"
                      min="1"
                      max="48"
                      value={input.columnDiameterIn}
                      onChange={(e) =>
                        setInput((prev) => ({
                          ...prev,
                          columnDiameterIn: parseNumInput(e.target.value, prev.columnDiameterIn),
                        }))
                      }
                      className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[11px] text-slate-600">Altura base (m)</span>
                    <input
                      type="number"
                      step="0.001"
                      min="0.2"
                      max="45"
                      value={input.columnHeightM}
                      onChange={(e) =>
                        setInput((prev) => ({
                          ...prev,
                          columnHeightM: parseNumInput(e.target.value, prev.columnHeightM),
                        }))
                      }
                      className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block">
                    <span className="mb-1 block text-[11px] text-slate-600">Criterio Ø</span>
                    <select
                      value={input.columnDiameterMode}
                      onChange={(e) =>
                        setInput((prev) => ({
                          ...prev,
                          columnDiameterMode: e.target.value as ColumnDiameterMode,
                        }))
                      }
                      className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-[11px] text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                    >
                      <option value="geometric">Exacto (10" = 0,254 m)</option>
                      <option value="nps_od">NPS ASME OD</option>
                    </select>
                  </label>
                  {!isFloating && (
                    <label className="block">
                      <span className="mb-1 block text-[11px] text-slate-600">Criterio altura</span>
                      <select
                        value={input.columnHeightMode}
                        onChange={(e) =>
                          setInput((prev) => ({
                            ...prev,
                            columnHeightMode: e.target.value as ColumnHeightMode,
                          }))
                        }
                        className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-[11px] text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                      >
                        <option value="uniform">Uniforme (= H)</option>
                        <option value="sloped">Según cono</option>
                      </select>
                    </label>
                  )}
                </div>

                <p className="font-mono text-[11px] tabular-nums text-slate-500">
                  d = {formatEsNumber(result.columnDiaM, 4)} m ·{' '}
                  {formatEsNumber(result.columnAreaUniformEachM2, 2)} m²/und
                </p>
              </div>
            )}
          </div>

          {/* 4. Criterios de valuación y extras */}
          <div>
            <button
              type="button"
              onClick={() => toggleSection('valuacion')}
              className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              <span>4. Criterios de valuación</span>
              {openSections.valuacion ? (
                <ChevronDown className="h-4 w-4 text-slate-400" />
              ) : (
                <ChevronRight className="h-4 w-4 text-slate-400" />
              )}
            </button>
            {openSections.valuacion && (
              <div className="space-y-2.5 px-4 pb-3.5 text-xs">
                <label className="block">
                  <span className="mb-1 block text-[11px] text-slate-600">Base de cálculo del piso</span>
                  <select
                    value={input.floorBasis}
                    onChange={(e) =>
                      setInput((prev) => ({ ...prev, floorBasis: e.target.value as FloorBasis }))
                    }
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                  >
                    <option value="nominal">
                      Ø nominal ({formatEsNumber(result.dNomM, 3)} m)
                    </option>
                    <option value="interno">
                      Ø interno ({formatEsNumber(result.dIntM, 3)} m)
                    </option>
                  </select>
                </label>

                <label className="flex items-start gap-2 text-[11px] text-slate-700">
                  <input
                    type="checkbox"
                    checked={input.deductColumnFootprints}
                    onChange={(e) =>
                      setInput((prev) => ({ ...prev, deductColumnFootprints: e.target.checked }))
                    }
                    className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-[#0F3D56] focus:ring-[#0F3D56]"
                  />
                  <span>
                    Descontar huella de parales ({formatEsNumber(result.columnFootprintTotalM2, 2)} m²)
                  </span>
                </label>

                {!isFloating && (
                  <div className="space-y-1.5">
                    <label className="flex items-start gap-2 text-[11px] text-slate-700">
                      <input
                        type="checkbox"
                        checked={input.includeRoofFraming}
                        onChange={(e) =>
                          setInput((prev) => ({ ...prev, includeRoofFraming: e.target.checked }))
                        }
                        className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-[#0F3D56] focus:ring-[#0F3D56]"
                      />
                      <span>Incluir estructura de techo (rafters / girders)</span>
                    </label>
                    {input.includeRoofFraming && (
                      <label className="block pl-5">
                        <span className="mb-1 block text-[10px] text-slate-500">Factor sobre techo (%)</span>
                        <input
                          type="number"
                          min="0"
                          max="60"
                          value={input.roofFramingFactorPct}
                          onChange={(e) =>
                            setInput((prev) => ({
                              ...prev,
                              roofFramingFactorPct: parseNumInput(
                                e.target.value,
                                prev.roofFramingFactorPct
                              ),
                            }))
                          }
                          className="w-24 rounded border border-slate-300 px-2 py-1 font-mono text-xs tabular-nums"
                        />
                      </label>
                    )}
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="flex items-start gap-2 text-[11px] text-slate-700">
                    <input
                      type="checkbox"
                      checked={input.includeAccessories}
                      onChange={(e) =>
                        setInput((prev) => ({ ...prev, includeAccessories: e.target.checked }))
                      }
                      className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-[#0F3D56] focus:ring-[#0F3D56]"
                    />
                    <span>Incluir accesorios (manholes, boquillas, sumidero)</span>
                  </label>
                  {input.includeAccessories && (
                    <div className="grid grid-cols-2 gap-2 pl-5">
                      <label className="block">
                        <span className="block text-[10px] text-slate-500">Manholes (und)</span>
                        <input
                          type="number"
                          min="0"
                          max="12"
                          value={input.manwayCount}
                          onChange={(e) =>
                            setInput((prev) => ({
                              ...prev,
                              manwayCount: Math.round(parseNumInput(e.target.value, prev.manwayCount)),
                            }))
                          }
                          className="w-full rounded border border-slate-300 px-2 py-1 font-mono text-xs tabular-nums"
                        />
                      </label>
                      <label className="block">
                        <span className="block text-[10px] text-slate-500">Ø manhole (in)</span>
                        <input
                          type="number"
                          min="12"
                          max="48"
                          value={input.manwayDiameterIn}
                          onChange={(e) =>
                            setInput((prev) => ({
                              ...prev,
                              manwayDiameterIn: parseNumInput(e.target.value, prev.manwayDiameterIn),
                            }))
                          }
                          className="w-full rounded border border-slate-300 px-2 py-1 font-mono text-xs tabular-nums"
                        />
                      </label>
                      <label className="block">
                        <span className="block text-[10px] text-slate-500">Boquillas (und)</span>
                        <input
                          type="number"
                          min="0"
                          max="30"
                          value={input.nozzleCount}
                          onChange={(e) =>
                            setInput((prev) => ({
                              ...prev,
                              nozzleCount: Math.round(parseNumInput(e.target.value, prev.nozzleCount)),
                            }))
                          }
                          className="w-full rounded border border-slate-300 px-2 py-1 font-mono text-xs tabular-nums"
                        />
                      </label>
                      <label className="block">
                        <span className="block text-[10px] text-slate-500">Sumidero (m²)</span>
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          max="20"
                          value={input.sumpAreaM2}
                          onChange={(e) =>
                            setInput((prev) => ({
                              ...prev,
                              sumpAreaM2: parseNumInput(e.target.value, prev.sumpAreaM2),
                            }))
                          }
                          className="w-full rounded border border-slate-300 px-2 py-1 font-mono text-xs tabular-nums"
                        />
                      </label>
                    </div>
                  )}
                </div>

                <label className="block">
                  <span className="mb-1 block text-[11px] text-slate-600">Revisión para valuaciones</span>
                  <input
                    type="text"
                    value={input.reviewers}
                    onChange={(e) => setInput((prev) => ({ ...prev, reviewers: e.target.value }))}
                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                  />
                </label>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block">
                    <span className="mb-1 block text-[11px] text-slate-600">Fecha</span>
                    <input
                      type="date"
                      value={input.sheetDate}
                      onChange={(e) => setInput((prev) => ({ ...prev, sheetDate: e.target.value }))}
                      className="w-full rounded-md border border-slate-300 px-2 py-1.5 font-mono text-[11px] text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[11px] text-slate-600">Ref. 6.2.7 (m²)</span>
                    <input
                      type="number"
                      min="0"
                      value={input.contractualPartida627M2}
                      onChange={(e) =>
                        setInput((prev) => ({
                          ...prev,
                          contractualPartida627M2: parseNumInput(
                            e.target.value,
                            prev.contractualPartida627M2
                          ),
                        }))
                      }
                      className="w-full rounded-md border border-slate-300 px-2 py-1.5 font-mono text-xs tabular-nums text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                    />
                  </label>
                </div>
              </div>
            )}
          </div>

          {/* 5. Parámetros de actividades API 2015 / 2016 */}
          <div>
            <button
              type="button"
              onClick={() => toggleSection('actividades')}
              className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              <span>5. Factores de limpieza (API 2015)</span>
              {openSections.actividades ? (
                <ChevronDown className="h-4 w-4 text-slate-400" />
              ) : (
                <ChevronRight className="h-4 w-4 text-slate-400" />
              )}
            </button>
            {openSections.actividades && (
              <div className="grid grid-cols-2 gap-2.5 px-4 pb-3.5 text-xs">
                <label className="block">
                  <span className="mb-1 block text-[11px] text-slate-600">Lodo espesor (cm)</span>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    max="300"
                    value={input.sludgeThicknessCm}
                    onChange={(e) =>
                      setInput((prev) => ({
                        ...prev,
                        sludgeThicknessCm: parseNumInput(e.target.value, prev.sludgeThicknessCm),
                      }))
                    }
                    className="w-full rounded-md border border-slate-300 px-2 py-1.5 font-mono text-xs tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11px] text-slate-600">Vacuum (m³/viaje)</span>
                  <input
                    type="number"
                    step="1"
                    min="1"
                    max="60"
                    value={input.vacuumCapacityM3}
                    onChange={(e) =>
                      setInput((prev) => ({
                        ...prev,
                        vacuumCapacityM3: parseNumInput(e.target.value, prev.vacuumCapacityM3),
                      }))
                    }
                    className="w-full rounded-md border border-slate-300 px-2 py-1.5 font-mono text-xs tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11px] text-slate-600">Distancia lodo (km)</span>
                  <input
                    type="number"
                    step="10"
                    min="0"
                    max="2000"
                    value={input.sludgeDistanceKm}
                    onChange={(e) =>
                      setInput((prev) => ({
                        ...prev,
                        sludgeDistanceKm: parseNumInput(e.target.value, prev.sludgeDistanceKm),
                      }))
                    }
                    className="w-full rounded-md border border-slate-300 px-2 py-1.5 font-mono text-xs tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11px] text-slate-600">Fibra removida (%)</span>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    max="100"
                    value={input.fiberRemovedPct}
                    onChange={(e) =>
                      setInput((prev) => ({
                        ...prev,
                        fiberRemovedPct: clampNum(
                          parseNumInput(e.target.value, prev.fiberRemovedPct),
                          0,
                          100
                        ),
                      }))
                    }
                    className="w-full rounded-md border border-slate-300 px-2 py-1.5 font-mono text-xs tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11px] text-slate-600">Extractores (und)</span>
                  <input
                    type="number"
                    min="1"
                    max="20"
                    value={input.extractorCount}
                    onChange={(e) =>
                      setInput((prev) => ({
                        ...prev,
                        extractorCount: Math.round(parseNumInput(e.target.value, prev.extractorCount)),
                      }))
                    }
                    className="w-full rounded-md border border-slate-300 px-2 py-1.5 font-mono text-xs tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11px] text-slate-600">CFM c/extractor</span>
                  <input
                    type="number"
                    step="100"
                    min="100"
                    max="30000"
                    value={input.extractorCfmEach}
                    onChange={(e) =>
                      setInput((prev) => ({
                        ...prev,
                        extractorCfmEach: parseNumInput(e.target.value, prev.extractorCfmEach),
                      }))
                    }
                    className="w-full rounded-md border border-slate-300 px-2 py-1.5 font-mono text-xs tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11px] text-slate-600">Renovaciones aire</span>
                  <input
                    type="number"
                    min="1"
                    max="30"
                    value={input.totalAirChangesRequired}
                    onChange={(e) =>
                      setInput((prev) => ({
                        ...prev,
                        totalAirChangesRequired: parseNumInput(
                          e.target.value,
                          prev.totalAirChangesRequired
                        ),
                      }))
                    }
                    className="w-full rounded-md border border-slate-300 px-2 py-1.5 font-mono text-xs tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11px] text-slate-600">m² por big-bag</span>
                  <input
                    type="number"
                    min="2"
                    max="200"
                    value={input.fiberM2PerBigBag}
                    onChange={(e) =>
                      setInput((prev) => ({
                        ...prev,
                        fiberM2PerBigBag: parseNumInput(e.target.value, prev.fiberM2PerBigBag),
                      }))
                    }
                    className="w-full rounded-md border border-slate-300 px-2 py-1.5 font-mono text-xs tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11px] text-slate-600">Agua (L/m²)</span>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="100"
                    value={input.waterLitersPerM2}
                    onChange={(e) =>
                      setInput((prev) => ({
                        ...prev,
                        waterLitersPerM2: parseNumInput(e.target.value, prev.waterLitersPerM2),
                      }))
                    }
                    className="w-full rounded-md border border-slate-300 px-2 py-1.5 font-mono text-xs tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11px] text-slate-600">Desengrasante (L/m²)</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="10"
                    value={input.degreaserLitersPerM2}
                    onChange={(e) =>
                      setInput((prev) => ({
                        ...prev,
                        degreaserLitersPerM2: parseNumInput(
                          e.target.value,
                          prev.degreaserLitersPerM2
                        ),
                      }))
                    }
                    className="w-full rounded-md border border-slate-300 px-2 py-1.5 font-mono text-xs tabular-nums"
                  />
                </label>
              </div>
            )}
          </div>
        </aside>

        {/* RIGHT COLUMN: CAD Drawings, Valuation Table, Normative Breakdown & Activities */}
        <div className="min-w-0 space-y-4">
          {/* A. CAD Blueprint Viewport */}
          <section
            ref={blueprintContainerRef}
            className={
              isFullscreen
                ? 'fixed inset-0 z-50 flex flex-col bg-white p-3 sm:p-4'
                : 'rounded-lg border border-slate-200 bg-white'
            }
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3.5 py-2.5">
              <div className="inline-flex flex-wrap rounded-md border border-slate-200 bg-slate-100 p-0.5">
                {(
                  [
                    { id: 'integral', label: 'Integral A–A + Planta' },
                    { id: 'desglose', label: 'Desglose 4 Partidas' },
                    { id: 'planta_api', label: 'Planta API y Detalles' },
                  ] as Array<{ id: BlueprintViewMode; label: string }>
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setViewMode(tab.id)}
                    className={`whitespace-nowrap shrink-0 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                      viewMode === tab.id
                        ? 'bg-[#0F3D56] text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-slate-600">
                  {(
                    [
                      { key: 'showCourses', label: 'Virolas' },
                      { key: 'showDimensions', label: 'Cotas' },
                      { key: 'showRafters', label: 'Rafters' },
                      { key: 'showSludge', label: 'Lodo' },
                    ] as Array<{ key: keyof BlueprintLayerOptions; label: string }>
                  ).map((layer) => (
                    <label key={layer.key} className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={layers[layer.key]}
                        onChange={(e) =>
                          setLayers((prev) => ({ ...prev, [layer.key]: e.target.checked }))
                        }
                        className="h-3.5 w-3.5 rounded border-slate-300 text-[#0F3D56] focus:ring-[#0F3D56]"
                      />
                      <span>{layer.label}</span>
                    </label>
                  ))}
                </div>

                <div className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5">
                  {(
                    [
                      { id: 'blueprint', label: 'Azul' },
                      { id: 'paper', label: 'Clara' },
                    ] as Array<{ id: BlueprintTheme; label: string }>
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTheme(t.id)}
                      className={`whitespace-nowrap shrink-0 rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
                        theme === t.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleDownloadSvg}
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  SVG
                </button>

                <button
                  type="button"
                  onClick={toggleFullscreen}
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                  aria-label={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
                >
                  {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                  {isFullscreen ? 'Salir' : 'Ampliar'}
                </button>
              </div>
            </div>

            <div
              className={
                isFullscreen
                  ? 'flex min-h-0 flex-1 items-center justify-center overflow-auto bg-slate-950/5 p-2'
                  : 'overflow-x-auto bg-slate-950/5 p-2'
              }
            >
              <div className={isFullscreen ? 'w-full max-w-[1440px]' : 'min-w-[640px]'}>
                <TankCleaningBlueprintSvg
                  ref={liveSvgRef}
                  input={input}
                  result={result}
                  viewMode={viewMode}
                  theme={theme}
                  layers={layers}
                  activePartida={activePartida}
                  onSelectPartida={setActivePartida}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-3.5 py-2 text-[11px] text-slate-500">
              <span>
                Haga clic en cualquier zona del plano o fila del cuadro para resaltarla · Distribución de parales referencial (API 650 §5.10.4).
              </span>
              {activePartida && (
                <button
                  type="button"
                  onClick={() => setActivePartida(null)}
                  className="whitespace-nowrap font-medium text-[#0F3D56] hover:underline"
                >
                  Mostrar todas las partidas
                </button>
              )}
            </div>
          </section>

          {/* B. Valuation Summary Table & Formula Explanation */}
          <section className="rounded-lg border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-4 py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-sm font-bold text-[#0F3D56]">
                  1. Cuadro Resumen de Área Lavada — Tanque {input.tankCode}
                </h2>
                <p className="font-mono text-[11px] tabular-nums text-slate-500">
                  Ø nom = {formatEsNumber(result.dNomM, 3)} m · Espesor ={' '}
                  {formatEsNumber(result.tMm, 1, true)} mm
                </p>
              </div>
              <p className="mt-1 text-xs text-slate-600">
                <span className="font-semibold text-slate-800">Revisión para valuaciones:</span>{' '}
                {input.reviewers}
                {input.contractualPartida627M2 > 0 && (
                  <span className="text-slate-500">
                    {' '}
                    · Ref. partida 6.2.7: {formatEsNumber(result.contractualCoveragePct, 1)}% de{' '}
                    {formatEsNumber(input.contractualPartida627M2, 0)} m²
                  </span>
                )}
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[660px] border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-[#0F3D56] text-white">
                    <th className="w-9 px-3 py-2.5 text-center font-semibold">Inc.</th>
                    <th className="px-3 py-2.5 font-semibold">Partida / Superficie</th>
                    <th className="px-3 py-2.5 font-semibold">Criterio de Cálculo</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Área Lavada (m²)</th>
                    <th className="w-24 px-3 py-2.5 text-right font-semibold">% Ejec.</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Valuable (m²)</th>
                    <th className="w-16 px-3 py-2.5 text-right font-semibold">Peso</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {result.partidas.map((p) => {
                    const isSelected = activePartida === p.key;
                    return (
                      <tr
                        key={p.key}
                        onClick={() => setActivePartida(isSelected ? null : p.key)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-sky-50/90'
                            : p.enabled
                              ? 'hover:bg-slate-50'
                              : 'bg-slate-50/60 text-slate-400'
                        }`}
                      >
                        <td
                          className="px-3 py-2.5 text-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={p.enabled}
                            onChange={(e) =>
                              setInput((prev) => ({
                                ...prev,
                                enabledPartidas: {
                                  ...prev.enabledPartidas,
                                  [p.key]: e.target.checked,
                                },
                              }))
                            }
                            className="h-3.5 w-3.5 rounded border-slate-300 text-[#0F3D56] focus:ring-[#0F3D56]"
                            aria-label={`Incluir ${p.label}`}
                          />
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-slate-900">
                          <span className="inline-flex items-center gap-2">
                            <span
                              className="inline-block h-2.5 w-2.5 shrink-0 rounded-[2px]"
                              style={{ backgroundColor: p.enabled ? p.colorHex : '#cbd5e1' }}
                            />
                            <span className={p.enabled ? '' : 'line-through text-slate-400'}>
                              {p.label}
                            </span>
                          </span>
                          <span className="mt-0.5 block pl-4.5 font-normal text-[11px] text-slate-500">
                            {p.apiRef}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-slate-700">{p.criterion}</td>
                        <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900">
                          {formatEsNumber(p.areaFullM2, p.displayDecimals)} m²
                        </td>
                        <td
                          className="px-3 py-2 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="number"
                            min="0"
                            max="100"
                            step="1"
                            disabled={!p.enabled}
                            value={p.pctExecuted}
                            onChange={(e) =>
                              setInput((prev) => ({
                                ...prev,
                                progressPartidas: {
                                  ...prev.progressPartidas,
                                  [p.key]: clampNum(
                                    parseNumInput(e.target.value, prev.progressPartidas[p.key]),
                                    0,
                                    100
                                  ),
                                },
                              }))
                            }
                            className="w-16 rounded border border-slate-300 bg-white px-1.5 py-1 text-right font-mono text-xs tabular-nums text-slate-900 focus:border-[#0F3D56] focus:outline-none disabled:bg-slate-100 disabled:text-slate-400"
                            aria-label={`Porcentaje ejecutado de ${p.label}`}
                          />
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-800">
                          {p.enabled
                            ? `${formatEsNumber(p.areaExecutedM2, p.displayDecimals)} m²`
                            : '—'}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-[11px] tabular-nums text-slate-500">
                          {p.enabled ? `${formatEsNumber(p.sharePct, 1)}%` : '—'}
                        </td>
                      </tr>
                    );
                  })}

                  {enabledExtras.map((extra) => (
                    <tr key={extra.id} className="bg-slate-50/40">
                      <td className="px-3 py-2 text-center text-[10px] font-medium text-slate-500">
                        Opc.
                      </td>
                      <td className="px-3 py-2 font-medium text-slate-800">
                        {extra.label}
                        <span className="mt-0.5 block text-[11px] text-slate-500">{extra.apiRef}</span>
                      </td>
                      <td className="px-3 py-2 text-slate-600">{extra.criterion}</td>
                      <td className="px-3 py-2 text-right font-mono font-medium tabular-nums text-slate-900">
                        {formatEsNumber(extra.areaM2, 2)} m²
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-[11px] tabular-nums text-slate-500">
                        100%
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-800">
                        {formatEsNumber(extra.areaM2, 2)} m²
                      </td>
                      <td className="px-3 py-2 text-right text-[11px] text-slate-400">—</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-slate-300 bg-[#E0F2FE] font-bold text-slate-900">
                    <td className="px-3 py-2.5" />
                    <td className="px-3 py-2.5">ÁREA TOTAL LAVADA</td>
                    <td className="px-3 py-2.5">Suma de partidas de superficie interna intervenida</td>
                    <td className="px-3 py-2.5 text-right font-mono text-sm tabular-nums text-[#0F3D56]">
                      {formatEsNumber(result.grandTotalFullM2, 3)} m²
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      {formatEsNumber(result.weightedProgressPct, 1)}%
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-sm tabular-nums text-[#0F3D56]">
                      {formatEsNumber(result.grandTotalExecutedM2, 3)} m²
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-[11px] tabular-nums">100%</td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* 2. Explicación por Partida (hairline separated, no nested card) */}
            <div className="border-t border-slate-200 px-4 py-3.5">
              <h3 className="text-xs font-bold text-[#0F3D56]">2. Explicación y fórmulas por partida</h3>
              <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-slate-700">
                {activePartidas.map((p) => (
                  <li key={`exp-${p.key}`} className="flex items-start gap-2">
                    <span
                      className="mt-1.5 inline-block h-1.5 w-1.5 shrink-0 rounded-[1px]"
                      style={{ backgroundColor: p.colorHex }}
                    />
                    <div>
                      <span className="font-semibold text-slate-900">
                        {p.label} ({formatEsNumber(p.areaFullM2, p.displayDecimals)} m²):
                      </span>{' '}
                      <span className="font-mono text-[11px] text-slate-800">{p.formula}</span> ={' '}
                      <span className="font-mono text-[11px] tabular-nums text-slate-800">
                        {p.substitution}
                      </span>
                      . <span className="text-slate-600">{p.detailNote}</span>
                    </div>
                  </li>
                ))}
                {enabledExtras.map((e) => (
                  <li key={`exp-${e.id}`} className="flex items-start gap-2">
                    <span className="mt-1.5 inline-block h-1.5 w-1.5 shrink-0 rounded-[1px] bg-slate-400" />
                    <div>
                      <span className="font-semibold text-slate-900">
                        {e.label} ({formatEsNumber(e.areaM2, 2)} m²):
                      </span>{' '}
                      {e.detailNote}
                    </div>
                  </li>
                ))}
                <li className="border-t border-slate-100 pt-2 text-slate-800">
                  <span className="font-semibold text-[#0F3D56]">
                    Área Total Lavada ({formatEsNumber(result.grandTotalFullM2, 3)} m²):
                  </span>{' '}
                  sumatoria directa:{' '}
                  <span className="font-mono text-[11px] font-semibold tabular-nums">
                    {sumFormulaTerms || '0'} = {formatEsNumber(result.grandTotalFullM2, 3)} m²
                  </span>
                  .
                </li>
              </ul>

              {showRoundingDelta && (
                <p className="mt-2 text-[11px] text-slate-500">
                  Criterio Valuación activo (redondeo intermedio de perímetro y generatriz). Con{' '}
                  <span className="font-mono">π</span> continuo sin redondear el núcleo resulta{' '}
                  <span className="font-mono tabular-nums text-slate-700">
                    {formatEsNumber(result.coreTotalExactM2, 3)} m²
                  </span>{' '}
                  (Δ ={' '}
                  <span className="font-mono tabular-nums text-slate-700">
                    {result.coreDeltaVsExactM2 >= 0 ? '+' : ''}
                    {formatEsNumber(result.coreDeltaVsExactM2, 3)} m²
                  </span>
                  ).
                </p>
              )}
            </div>
          </section>

          {/* C. Desglose Normativo API 650 / 653 */}
          <section className="rounded-lg border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-2.5">
              <div>
                <h2 className="text-xs font-bold text-[#0F3D56]">
                  3. Desglose normativo API 650 / API 653
                </h2>
                <p className="text-[11px] text-slate-500">
                  Virolas de abajo hacia arriba · Distribución de parales referencial: {result.columnRingSummaryLabel}
                </p>
              </div>
              <div className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5">
                {(
                  [
                    { id: 'virolas', label: `Virolas (V1–V${result.courses.length})` },
                    { id: 'anillos', label: 'Anillos de parales' },
                    { id: 'coordenadas', label: `Coordenadas (${result.activeColumnCount})` },
                  ] as Array<{ id: NormTabKey; label: string }>
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setNormTab(tab.id)}
                    className={`whitespace-nowrap shrink-0 rounded px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      normTab === tab.id ? 'bg-white text-[#0F3D56] shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {normTab === 'virolas' && (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[580px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] text-slate-600">
                      <th className="px-3.5 py-2 font-semibold">Virola</th>
                      <th className="px-3.5 py-2 font-semibold">Elevación (m)</th>
                      <th className="px-3.5 py-2 text-right font-semibold">Altura (m)</th>
                      <th className="px-3.5 py-2 text-right font-semibold">Lavada (m)</th>
                      <th className="px-3.5 py-2 text-right font-semibold">t ref. (mm)</th>
                      <th className="px-3.5 py-2 text-right font-semibold">Área total (m²)</th>
                      <th className="px-3.5 py-2 text-right font-semibold">Área lavada (m²)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono text-[11px] tabular-nums">
                    {result.courses.map((c) => (
                      <tr key={c.code} className="hover:bg-slate-50/70">
                        <td className="px-3.5 py-2 font-semibold text-[#0F3D56]">{c.code}</td>
                        <td className="px-3.5 py-2 text-slate-700">
                          {formatEsNumber(c.bottomElevM, 2)} – {formatEsNumber(c.topElevM, 2)}
                        </td>
                        <td className="px-3.5 py-2 text-right text-slate-700">
                          {formatEsNumber(c.heightM, 3)}
                        </td>
                        <td className="px-3.5 py-2 text-right text-slate-700">
                          {formatEsNumber(c.washedHeightM, 3)}
                        </td>
                        <td className="px-3.5 py-2 text-right text-slate-600">
                          {formatEsNumber(c.nominalThicknessMm, 1)}
                        </td>
                        <td className="px-3.5 py-2 text-right text-slate-800">
                          {formatEsNumber(c.areaM2, 2)}
                        </td>
                        <td className="px-3.5 py-2 text-right font-semibold text-slate-900">
                          {formatEsNumber(c.washedAreaM2, 2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {normTab === 'anillos' && (
              <div className="overflow-x-auto">
                {result.columnRings.length > 0 ? (
                  <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] text-slate-600">
                        <th className="px-3.5 py-2 font-semibold">Anillo</th>
                        <th className="px-3 py-2 text-right font-semibold">Cant.</th>
                        <th className="px-3 py-2 text-right font-semibold">Radio (m)</th>
                        <th className="px-3 py-2 text-right font-semibold">r / R</th>
                        <th className="px-3 py-2 text-right font-semibold">Paso (°)</th>
                        <th className="px-3 py-2 text-right font-semibold">Cuerda (m)</th>
                        <th className="px-3 py-2 text-right font-semibold">Arco (m)</th>
                        <th className="px-3 py-2 text-right font-semibold">H paral (m)</th>
                        <th className="px-3.5 py-2 text-right font-semibold">Área total (m²)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-[11px]">
                      {result.columnRings.map((r) => (
                        <tr key={r.id} className="hover:bg-slate-50/70">
                          <td className="px-3.5 py-2 font-medium text-slate-900">{r.label}</td>
                          <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums">
                            {r.count}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">
                            {formatEsNumber(r.radiusM, 2)}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-500">
                            {formatEsNumber(r.radiusRatio, 2)}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">
                            {r.radiusM > 0 ? `${formatEsNumber(r.angleStepDeg, 1)}°` : '—'}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">
                            {r.chordSpacingM > 0 ? formatEsNumber(r.chordSpacingM, 2) : '—'}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">
                            {r.arcSpacingM > 0 ? formatEsNumber(r.arcSpacingM, 2) : '—'}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">
                            {formatEsNumber(r.columnHeightM, 3)}
                          </td>
                          <td className="px-3.5 py-2 text-right font-mono font-semibold tabular-nums text-slate-900">
                            {formatEsNumber(r.areaTotalM2, 2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className="px-4 py-5 text-xs text-slate-500">
                    Este tanque no tiene parales configurados actualmente.
                  </p>
                )}
              </div>
            )}

            {normTab === 'coordenadas' && (
              <div className="max-h-72 overflow-auto">
                {result.allColumns.length > 0 ? (
                  <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                    <thead className="sticky top-0 bg-slate-50">
                      <tr className="border-b border-slate-200 text-[11px] text-slate-600">
                        <th className="px-3.5 py-2 font-semibold">ID</th>
                        <th className="px-3.5 py-2 font-semibold">Anillo</th>
                        <th className="px-3 py-2 text-right font-semibold">Radio (m)</th>
                        <th className="px-3 py-2 text-right font-semibold">Ángulo (° N)</th>
                        <th className="px-3 py-2 text-right font-semibold">X (m)</th>
                        <th className="px-3 py-2 text-right font-semibold">Y (m)</th>
                        <th className="px-3.5 py-2 text-right font-semibold">Altura (m)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-[11px]">
                      {result.allColumns.map((col) => (
                        <tr key={col.id} className="hover:bg-slate-50/70">
                          <td className="px-3.5 py-1.5 font-mono font-semibold text-amber-800">
                            {col.id}
                          </td>
                          <td className="px-3.5 py-1.5 text-slate-700">{col.ringLabel}</td>
                          <td className="px-3 py-1.5 text-right font-mono tabular-nums">
                            {formatEsNumber(col.radiusM, 2)}
                          </td>
                          <td className="px-3 py-1.5 text-right font-mono tabular-nums">
                            {formatEsNumber(col.angleDeg, 1)}°
                          </td>
                          <td className="px-3 py-1.5 text-right font-mono tabular-nums">
                            {formatEsNumber(col.xM, 2)}
                          </td>
                          <td className="px-3 py-1.5 text-right font-mono tabular-nums">
                            {formatEsNumber(col.yM, 2)}
                          </td>
                          <td className="px-3.5 py-1.5 text-right font-mono tabular-nums">
                            {formatEsNumber(col.heightM, 3)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className="px-4 py-5 text-xs text-slate-500">
                    Sin columnas activas para listar coordenadas.
                  </p>
                )}
              </div>
            )}
          </section>

          {/* D. Automatic Cleaning Activities Table */}
          <section className="rounded-lg border border-slate-200 bg-white">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 px-4 py-2.5">
              <h2 className="text-xs font-bold text-[#0F3D56]">
                4. Cómputo automático de actividades de limpieza interna
              </h2>
              <p className="text-[11px] text-slate-500">
                API 2015 · API 2016 · API RP 652 · GTEC Cap. 6.2 y 6.10
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] text-slate-600">
                    <th className="w-9 px-3 py-2 text-center font-semibold">Inc.</th>
                    <th className="w-20 px-3 py-2 font-semibold">Cód.</th>
                    <th className="px-3 py-2 font-semibold">Actividad y norma</th>
                    <th className="px-3 py-2 font-semibold">Fórmula</th>
                    <th className="px-3 py-2 text-right font-semibold">Cantidad</th>
                    <th className="px-3 py-2 font-semibold">Referencia técnica</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {result.activities.map((act) => {
                    const toggleKey = act.id as ActivityToggleKey;
                    const isSandblasting = act.id === 'sandblastingSp10';
                    return (
                      <tr
                        key={act.id}
                        className={act.enabled ? 'hover:bg-slate-50/70' : 'bg-slate-50/50 text-slate-400'}
                      >
                        <td className="px-3 py-2.5 text-center align-top">
                          <input
                            type="checkbox"
                            checked={act.enabled}
                            onChange={(e) =>
                              setInput((prev) => ({
                                ...prev,
                                enabledActivities: {
                                  ...prev.enabledActivities,
                                  [toggleKey]: e.target.checked,
                                },
                              }))
                            }
                            className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-[#0F3D56] focus:ring-[#0F3D56]"
                            aria-label={`Activar ${act.name}`}
                          />
                        </td>
                        <td className="px-3 py-2.5 align-top font-mono text-[11px] font-semibold text-slate-700">
                          {act.gtecCode}
                        </td>
                        <td className="px-3 py-2.5 align-top">
                          <p className={`font-medium ${act.enabled ? 'text-slate-900' : 'text-slate-400'}`}>
                            {act.name}
                          </p>
                          <p className="text-[11px] text-slate-500">{act.apiRef}</p>
                          {isSandblasting && act.enabled && (
                            <div className="mt-1.5 flex flex-wrap items-center gap-2.5 text-[11px] text-slate-700">
                              {PARTIDA_KEYS.map((pk) => (
                                <label key={pk} className="inline-flex cursor-pointer items-center gap-1 capitalize">
                                  <input
                                    type="checkbox"
                                    checked={input.sandblastingSurfaces[pk]}
                                    onChange={(e) =>
                                      setInput((prev) => ({
                                        ...prev,
                                        sandblastingSurfaces: {
                                          ...prev.sandblastingSurfaces,
                                          [pk]: e.target.checked,
                                        },
                                      }))
                                    }
                                    className="h-3 w-3 rounded border-slate-300 text-[#0F3D56]"
                                  />
                                  <span>{pk}</span>
                                </label>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 align-top font-mono text-[11px] text-slate-600">
                          {act.formula}
                        </td>
                        <td className="px-3 py-2.5 text-right align-top font-mono font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                          {act.enabled ? `${act.quantityDisplay} ${act.unit}` : '—'}
                        </td>
                        <td className="px-3 py-2.5 align-top text-[11px] text-slate-600">
                          {act.secondaryNote}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>

      {/* Offscreen Paper-Mode SVGs rendered strictly during 2x PNG capture for PDF export */}
      {isExportingPdf && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed -left-[12000px] top-0 opacity-0"
        >
          <div className="w-[1120px]">
            <TankCleaningBlueprintSvg
              ref={pdfIntegralRef}
              input={input}
              result={result}
              viewMode="integral"
              theme="paper"
              layers={{ showCourses: true, showDimensions: true, showSludge: layers.showSludge, showRafters: true }}
              activePartida={null}
            />
          </div>
          <div className="w-[1120px]">
            <TankCleaningBlueprintSvg
              ref={pdfDesgloseRef}
              input={input}
              result={result}
              viewMode="desglose"
              theme="paper"
              layers={{ showCourses: true, showDimensions: true, showSludge: false, showRafters: true }}
              activePartida={null}
            />
          </div>
          <div className="w-[1120px]">
            <TankCleaningBlueprintSvg
              ref={pdfPlantaRef}
              input={input}
              result={result}
              viewMode="planta_api"
              theme="paper"
              layers={{ showCourses: true, showDimensions: true, showSludge: false, showRafters: true }}
              activePartida={null}
            />
          </div>
        </div>
      )}
    </div>
  );
}
