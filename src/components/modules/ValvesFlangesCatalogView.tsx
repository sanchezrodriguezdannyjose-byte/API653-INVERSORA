import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  FileDown,
  FileSpreadsheet,
  Layers,
  Plus,
  RotateCcw,
  Ruler,
  Search,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react';
import {
  ASME_B165_CLASS150_REF_TABLE,
  CATALOG_CHAPTERS,
  CATALOG_REQUISITION_STORAGE_KEY,
  CatalogChapterCode,
  CatalogEquipmentItem,
  ENGINEERING_DISCREPANCIES,
  VALVES_FLANGES_CATALOG,
  buildConsolidatedBomLines,
} from '../../data/valvesFlangesCatalogData';
import { EquipmentBlueprintSvg } from './EquipmentBlueprintSvg';
import { EquipmentExplodedPartsDiagram } from './EquipmentExplodedPartsDiagram';
import {
  FAMILY_PARTS_BREAKDOWN,
  PARTS_REGISTRY_STORAGE_KEY,
  PartsRegistryRecord,
  PartsRegistryStore,
} from '../../data/equipmentPartsBreakdownData';
import {
  RequisitionSelectionMap,
  exportSolicitudComprasCsv,
  exportSolicitudComprasExcel,
  exportSolicitudComprasPdf,
} from '../../utils/valvesFlangesExports';

type ModuleViewTab = 'catalogo' | 'desglose' | 'solicitud' | 'referencia';

function buildDefaultSelectionMap(): RequisitionSelectionMap {
  const map: RequisitionSelectionMap = {};
  VALVES_FLANGES_CATALOG.forEach((item) => {
    map[item.codigo] = { included: true, qty: item.cantidadComputo, nota: '' };
  });
  return map;
}

function loadSavedSelectionState(): {
  selectionMap: RequisitionSelectionMap;
  generalNote: string;
} {
  const fallback = { selectionMap: buildDefaultSelectionMap(), generalNote: '' };
  try {
    const raw = window.localStorage.getItem(CATALOG_REQUISITION_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as {
      selectionMap?: RequisitionSelectionMap;
      generalNote?: string;
    };
    const merged = buildDefaultSelectionMap();
    if (parsed.selectionMap && typeof parsed.selectionMap === 'object') {
      Object.entries(parsed.selectionMap).forEach(([code, val]) => {
        if (merged[code] && val && typeof val === 'object') {
          merged[code] = {
            included: Boolean(val.included),
            qty: Number.isFinite(Number(val.qty)) ? Math.max(0, Number(val.qty)) : merged[code].qty,
            nota: typeof val.nota === 'string' ? val.nota : '',
          };
        }
      });
    }
    return {
      selectionMap: merged,
      generalNote: typeof parsed.generalNote === 'string' ? parsed.generalNote : '',
    };
  } catch {
    return fallback;
  }
}

function loadSavedPartsRegistry(): PartsRegistryStore {
  try {
    const raw = window.localStorage.getItem(PARTS_REGISTRY_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as PartsRegistryStore;
  } catch {
    return {};
  }
}

export function ValvesFlangesCatalogView() {
  const [activeTab, setActiveTab] = useState<ModuleViewTab>('catalogo');
  const [chapterFilter, setChapterFilter] = useState<'all' | CatalogChapterCode>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyAlerts, setOnlyAlerts] = useState(false);
  const [selectedItemCode, setSelectedItemCode] = useState<string>('6.6.1');
  const [detailVisualMode, setDetailVisualMode] = useState<'foto' | 'plano' | 'desglose'>('foto');
  const [detailOpenMobile, setDetailOpenMobile] = useState(false);
  const [imageFailures, setImageFailures] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState<string | null>(null);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [partsChapterFilter, setPartsChapterFilter] = useState<'all' | CatalogChapterCode>('all');
  const [partsSearchQuery, setPartsSearchQuery] = useState('');

  const initialState = useMemo(() => loadSavedSelectionState(), []);
  const [selectionMap, setSelectionMap] = useState<RequisitionSelectionMap>(
    initialState.selectionMap
  );
  const [generalNote, setGeneralNote] = useState(initialState.generalNote);
  const [partsRegistry, setPartsRegistry] = useState<PartsRegistryStore>(() =>
    loadSavedPartsRegistry()
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(
        CATALOG_REQUISITION_STORAGE_KEY,
        JSON.stringify({ selectionMap, generalNote })
      );
    } catch {
      // Ignore storage quota issues
    }
  }, [selectionMap, generalNote]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        PARTS_REGISTRY_STORAGE_KEY,
        JSON.stringify(partsRegistry)
      );
    } catch {
      // Ignore storage quota issues
    }
  }, [partsRegistry]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return VALVES_FLANGES_CATALOG.filter((item) => {
      if (chapterFilter !== 'all' && item.capitulo !== chapterFilter) return false;
      if (onlyAlerts && !item.alertaTecnica) return false;
      if (!q) return true;
      return `${item.codigo} ${item.nombre} ${item.descripcionComputo} ${item.nps} ${item.clase} ${item.normas.join(' ')}`
        .toLowerCase()
        .includes(q);
    });
  }, [chapterFilter, onlyAlerts, searchQuery]);

  const selectedItem: CatalogEquipmentItem = useMemo(
    () =>
      VALVES_FLANGES_CATALOG.find((it) => it.codigo === selectedItemCode) ??
      VALVES_FLANGES_CATALOG[0],
    [selectedItemCode]
  );

  const bomLines = useMemo(
    () => buildConsolidatedBomLines(VALVES_FLANGES_CATALOG, selectionMap),
    [selectionMap]
  );

  const includedCount = useMemo(
    () =>
      VALVES_FLANGES_CATALOG.filter((it) => {
        const s = selectionMap[it.codigo];
        return s ? s.included && s.qty > 0 : it.cantidadComputo > 0;
      }).length,
    [selectionMap]
  );

  const totalAlertsCount = useMemo(
    () => VALVES_FLANGES_CATALOG.filter((it) => Boolean(it.alertaTecnica)).length,
    []
  );

  const flaggedPartsCount = useMemo(() => {
    let count = 0;
    Object.values(partsRegistry).forEach((itemMap) => {
      Object.values(itemMap).forEach((rec) => {
        if (rec.status === 'reparar' || rec.status === 'reemplazar') {
          count += 1;
        }
      });
    });
    return count;
  }, [partsRegistry]);

  const registeredPartsCount = useMemo(() => {
    let count = 0;
    Object.values(partsRegistry).forEach((itemMap) => {
      Object.values(itemMap).forEach((rec) => {
        if (rec.status !== 'pendiente' || rec.nota.trim().length > 0) {
          count += 1;
        }
      });
    });
    return count;
  }, [partsRegistry]);

  const partsFilteredItems = useMemo(() => {
    const q = partsSearchQuery.trim().toLowerCase();
    return VALVES_FLANGES_CATALOG.filter((item) => {
      if (partsChapterFilter !== 'all' && item.capitulo !== partsChapterFilter) return false;
      if (!q) return true;
      return `${item.codigo} ${item.nombre} ${item.nps} ${item.clase}`.toLowerCase().includes(q);
    });
  }, [partsChapterFilter, partsSearchQuery]);

  const handleUpdatePart = (
    codigo: string,
    itemNum: number,
    patch: Partial<PartsRegistryRecord>
  ) => {
    setPartsRegistry((prev) => {
      const currentItem = prev[codigo] ?? {};
      const currentPart = currentItem[itemNum] ?? { status: 'pendiente' as const, nota: '' };
      return {
        ...prev,
        [codigo]: {
          ...currentItem,
          [itemNum]: {
            ...currentPart,
            ...patch,
            updatedAt: new Date().toISOString(),
          },
        },
      };
    });
  };

  const handleClearItemParts = (codigo: string) => {
    setPartsRegistry((prev) => {
      const next = { ...prev };
      delete next[codigo];
      return next;
    });
    setToast(`Registro de partes de la partida ${codigo} restablecido a pendiente.`);
  };

  const updateItemSelection = (
    codigo: string,
    patch: Partial<{ included: boolean; qty: number; nota: string }>
  ) => {
    setSelectionMap((prev) => ({
      ...prev,
      [codigo]: {
        ...(prev[codigo] ?? { included: true, qty: 1, nota: '' }),
        ...patch,
      },
    }));
  };

  const handleResetToComputos = () => {
    setSelectionMap(buildDefaultSelectionMap());
    setGeneralNote('');
    setToast('Solicitud restablecida exactamente a las cantidades de los cómputos métricos.');
  };

  const handleExportExcel = async () => {
    setExportingExcel(true);
    try {
      const filename = await exportSolicitudComprasExcel({
        items: VALVES_FLANGES_CATALOG,
        selectionMap,
        bomLines,
        generalNote,
        partsRegistry,
      });
      setToast(`Excel descargado: ${filename}`);
    } catch {
      setToast('No se pudo generar el archivo Excel.');
    } finally {
      setExportingExcel(false);
    }
  };

  const handleExportPdf = () => {
    try {
      const filename = exportSolicitudComprasPdf({
        items: VALVES_FLANGES_CATALOG,
        selectionMap,
        bomLines,
        generalNote,
        partsRegistry,
      });
      setToast(`PDF descargado: ${filename}`);
    } catch {
      setToast('No se pudo generar el archivo PDF.');
    }
  };

  const handleExportCsv = () => {
    const filename = exportSolicitudComprasCsv(bomLines);
    setToast(`CSV BOM descargado: ${filename}`);
  };

  const handleCopyRfqText = async (item: CatalogEquipmentItem) => {
    const qty = selectionMap[item.codigo]?.qty ?? item.cantidadComputo;
    const text = `[${item.codigo}] ${item.nombre} — Cant.: ${qty} ${item.unidad}\n${item.recomendacionCompra}`;
    try {
      await navigator.clipboard.writeText(text);
      setToast(`Especificación de ${item.codigo} copiada para orden de compra.`);
    } catch {
      setToast('No se pudo copiar automáticamente al portapapeles.');
    }
  };

  const renderItemMedia = (item: CatalogEquipmentItem, className: string) => {
    const failed = imageFailures[item.imageSrc];
    if (failed) {
      return (
        <div
          className={`flex flex-col items-center justify-center bg-slate-100 text-slate-500 ${className}`}
        >
          <Layers className="mb-1.5 h-7 w-7 text-slate-400" />
          <span className="text-xs font-medium">{item.nps} · {item.clase}</span>
        </div>
      );
    }
    return (
      <img
        src={item.imageSrc}
        alt={item.imageAlt}
        referrerPolicy="no-referrer"
        onError={() => setImageFailures((prev) => ({ ...prev, [item.imageSrc]: true }))}
        className={`object-cover ${className}`}
      />
    );
  };

  return (
    <div className="min-h-full bg-[#F8FAFC] text-slate-900">
      {/* Module Header */}
      <div className="border-b border-slate-200 bg-white px-4 py-4 sm:px-6">
        <div className="mx-auto flex max-w-[1400px] flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="text-xs font-medium text-slate-500">
              <span>TK 23-01</span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span>Capítulos 6.3 a 6.7</span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span>GTEC-IM-ET-2023-009 Rev. 4</span>
            </div>
            <h1 className="mt-0.5 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              Catálogo Técnico y Solicitud de Compras
            </h1>
            <p className="mt-0.5 max-w-3xl text-sm text-slate-600">
              Juntas bridadas, aislamiento catódico, válvulas y disco de ruptura Ø 8&quot; con fotos, planos acotados y despiece consolidado para órdenes de compra.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <FileDown className="h-3.5 w-3.5" />
              <span>CSV BOM</span>
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <FileDown className="h-3.5 w-3.5" />
              <span>PDF Compras</span>
            </button>
            <button
              type="button"
              disabled={exportingExcel}
              onClick={() => void handleExportExcel()}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0F3D56] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0c3145] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>{exportingExcel ? 'Exportando...' : 'Excel (.xlsx)'}</span>
            </button>
          </div>
        </div>

        {/* Clean Unboxed Summary Strip & Segmented Tabs */}
        <div className="mx-auto mt-4 flex max-w-[1400px] flex-col gap-3 border-t border-slate-100 pt-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 tabular-nums">
            <span>
              <strong className="font-semibold text-slate-900">{VALVES_FLANGES_CATALOG.length}</strong> partidas
            </span>
            <span className="text-slate-300" aria-hidden="true">|</span>
            <span>
              <strong className="font-semibold text-slate-900">{includedCount}</strong> en solicitud
            </span>
            <span className="text-slate-300" aria-hidden="true">|</span>
            <span>
              <strong className="font-semibold text-slate-900">{bomLines.length}</strong> líneas de despiece
            </span>
            <span className="text-slate-300" aria-hidden="true">|</span>
            <span className="text-amber-700">
              <strong className="font-semibold">{totalAlertsCount}</strong> puntos a verificar en campo
            </span>
            <span className="text-slate-300" aria-hidden="true">|</span>
            <span className={flaggedPartsCount > 0 ? 'text-rose-700' : 'text-slate-600'}>
              <strong className="font-semibold">{flaggedPartsCount}</strong> partes por reparar/reemplazar
              {registeredPartsCount > 0 && ` (${registeredPartsCount} reg.)`}
            </span>
          </div>

          <div className="inline-flex flex-wrap items-center gap-1 self-start rounded-lg bg-slate-100 p-1 sm:self-auto">
            {(
              [
                { id: 'catalogo', label: 'Catálogo y Fotos' },
                { id: 'desglose', label: 'Desglose y Registro' },
                { id: 'solicitud', label: `Solicitud (${includedCount})` },
                { id: 'referencia', label: 'Alertas y Tablas ASME' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Inline Notification */}
      {toast && (
        <div className="mx-auto max-w-[1400px] px-4 pt-3 sm:px-6">
          <div className="flex items-center justify-between rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-800">
            <span className="inline-flex items-center gap-2">
              <Check className="h-3.5 w-3.5 text-emerald-700" />
              {toast}
            </span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-slate-400 hover:text-slate-700"
              aria-label="Cerrar notificación"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="mx-auto max-w-[1400px] px-4 py-5 sm:px-6">
        {activeTab === 'catalogo' && (
          <div className="flex flex-col gap-5">
            {/* Search & Chapter Filter Bar */}
            <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setChapterFilter('all')}
                  className={`rounded px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                    chapterFilter === 'all'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Todos (46)
                </button>
                {CATALOG_CHAPTERS.map((ch) => (
                  <button
                    key={ch.codigo}
                    type="button"
                    onClick={() => setChapterFilter(ch.codigo)}
                    className={`rounded px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                      chapterFilter === ch.codigo
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {ch.corto}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative flex-1 sm:w-72 sm:flex-none">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar código, Ø, WCB, B7, API..."
                    className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                  />
                </div>
                <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-700 whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={onlyAlerts}
                    onChange={(e) => setOnlyAlerts(e.target.checked)}
                    className="h-3.5 w-3.5 accent-amber-600"
                  />
                  <span>Solo alertas ({totalAlertsCount})</span>
                </label>
              </div>
            </div>

            {/* Catalog Split Grid: Cards on Left, Detailed Specification Inspector on Right */}
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
              <div className="xl:col-span-7">
                {filteredItems.length === 0 ? (
                  <div className="rounded-lg border border-slate-200 bg-white px-6 py-12 text-center">
                    <p className="text-sm font-medium text-slate-700">
                      No se encontraron partidas con ese criterio de búsqueda.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setChapterFilter('all');
                        setSearchQuery('');
                        setOnlyAlerts(false);
                      }}
                      className="mt-3 rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      Mostrar todas las partidas
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {filteredItems.map((item) => {
                      const isSelected = item.codigo === selectedItem.codigo;
                      const sel = selectionMap[item.codigo];
                      const isIncluded = sel ? sel.included && sel.qty > 0 : true;
                      return (
                        <article
                          key={item.codigo}
                          onClick={() => {
                            setSelectedItemCode(item.codigo);
                            setDetailOpenMobile(true);
                          }}
                          className={`group flex cursor-pointer flex-col overflow-hidden rounded-lg border bg-white transition-colors ${
                            isSelected
                              ? 'border-[#0F3D56] ring-1 ring-[#0F3D56]/25'
                              : 'border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100">
                            {renderItemMedia(
                              item,
                              'h-full w-full transition-transform duration-200 group-hover:scale-[1.02]'
                            )}
                            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-900/75 via-slate-900/25 to-transparent px-3 py-2 text-[11px] font-medium text-white">
                              <span className="font-mono tabular-nums">{item.codigo}</span>
                              <span className="mx-1.5 opacity-70" aria-hidden="true">·</span>
                              <span>{item.nps}</span>
                              <span className="mx-1.5 opacity-70" aria-hidden="true">·</span>
                              <span className="tabular-nums">{item.cantidadComputo} {item.unidad}</span>
                            </div>
                          </div>
                          <div className="flex flex-1 flex-col justify-between p-3">
                            <div>
                              <h3 className="text-sm font-semibold leading-snug text-slate-900">
                                {item.nombre}
                              </h3>
                              <p className="mt-1 text-xs text-slate-500">
                                {item.clase}
                                {item.pesoAproxKg > 0 && ` · ~${item.pesoAproxKg} kg`}
                              </p>
                              {item.alertaTecnica && (
                                <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-amber-800">
                                  <AlertTriangle className="h-3 w-3 shrink-0 text-amber-600" />
                                  <span className="line-clamp-1">{item.alertaTecnica.titulo}</span>
                                </p>
                              )}
                            </div>

                            <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2 text-[11px]">
                              <span className="text-slate-500">
                                {item.componentes.length} subcomp. · {isIncluded ? 'En solicitud' : 'Omitida'}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  updateItemSelection(item.codigo, {
                                    included: !isIncluded,
                                    qty: sel?.qty || item.cantidadComputo,
                                  });
                                }}
                                className={`font-semibold transition-colors ${
                                  isIncluded
                                    ? 'text-slate-500 hover:text-rose-700'
                                    : 'text-[#0F3D56] hover:underline'
                                }`}
                              >
                                {isIncluded ? 'Quitar' : 'Incluir'}
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Right Detailed Technical Specification Sheet */}
              <div
                className={`xl:col-span-5 ${
                  detailOpenMobile
                    ? 'fixed inset-0 z-50 overflow-y-auto bg-white p-4 xl:static xl:z-auto xl:bg-transparent xl:p-0'
                    : 'hidden xl:block'
                }`}
              >
                <div className="rounded-lg border border-slate-200 bg-white p-4 xl:sticky xl:top-4">
                  <div className="mb-3 flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-500">
                        <span>Partida {selectedItem.codigo}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>Cap. {selectedItem.capitulo}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{selectedItem.nps}</span>
                      </div>
                      <h2 className="mt-0.5 text-base font-bold leading-snug text-slate-900">
                        {selectedItem.nombre}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDetailOpenMobile(false)}
                      className="rounded border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 xl:hidden"
                      aria-label="Cerrar ficha técnica"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Photo vs Dimensional Blueprint vs Exploded Parts Toggle */}
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex flex-wrap rounded-md bg-slate-100 p-0.5">
                      <button
                        type="button"
                        onClick={() => setDetailVisualMode('foto')}
                        className={`rounded px-2.5 py-1 text-xs font-semibold transition-colors ${
                          detailVisualMode === 'foto'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Foto real
                      </button>
                      <button
                        type="button"
                        onClick={() => setDetailVisualMode('plano')}
                        className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-semibold transition-colors ${
                          detailVisualMode === 'plano'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <Ruler className="h-3 w-3" />
                        <span>Plano acotado</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDetailVisualMode('desglose')}
                        className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-semibold transition-colors ${
                          detailVisualMode === 'desglose'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <Layers className="h-3 w-3" />
                        <span>Desglose partes</span>
                      </button>
                    </div>
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                      Cómputo: {selectedItem.cantidadComputo} {selectedItem.unidad}
                    </span>
                  </div>

                  {detailVisualMode === 'foto' ? (
                    <div className="mb-3 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                      {renderItemMedia(selectedItem, 'aspect-[4/3] w-full')}
                    </div>
                  ) : detailVisualMode === 'plano' ? (
                    <div className="mb-3">
                      <EquipmentBlueprintSvg item={selectedItem} />
                    </div>
                  ) : (
                    <div className="mb-3">
                      <EquipmentExplodedPartsDiagram
                        item={selectedItem}
                        registry={partsRegistry}
                        onUpdatePart={handleUpdatePart}
                        compact
                      />
                    </div>
                  )}

                  {/* Engineering Alert if Present */}
                  {selectedItem.alertaTecnica && (
                    <div className="mb-3 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                        <div>
                          <div className="font-semibold">
                            {selectedItem.alertaTecnica.titulo}
                          </div>
                          <p className="mt-0.5 leading-relaxed text-amber-900/90">
                            {selectedItem.alertaTecnica.detalle}
                          </p>
                          <p className="mt-1 font-medium text-amber-950">
                            Acción: {selectedItem.alertaTecnica.accionSugerida}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Dimensions Table */}
                  <div className="mb-3">
                    <h3 className="mb-1.5 text-xs font-bold text-slate-800">
                      Dimensiones técnicas detalladas
                    </h3>
                    <div className="overflow-x-auto border-y border-slate-200">
                      <table className="w-full text-left text-xs">
                        <tbody className="divide-y divide-slate-100">
                          {selectedItem.dimensiones.map((dim) => (
                            <tr key={dim.label}>
                              <td className="py-1.5 pr-2 text-slate-600">{dim.label}</td>
                              <td className="py-1.5 pr-2 text-right font-mono font-medium text-slate-900 tabular-nums whitespace-nowrap">
                                {dim.valorIn}
                              </td>
                              <td className="py-1.5 text-right font-mono text-slate-600 tabular-nums whitespace-nowrap">
                                {dim.valorMm}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {selectedItem.torqueRef && (
                      <p className="mt-1.5 text-[11px] text-slate-500">
                        Torque / ajuste ref.: <strong className="font-mono text-slate-700">{selectedItem.torqueRef}</strong>
                      </p>
                    )}
                  </div>

                  {/* Materials & Standards */}
                  <div className="mb-3">
                    <h3 className="mb-1.5 text-xs font-bold text-slate-800">
                      Materiales y normas aplicables
                    </h3>
                    <ul className="space-y-1 text-xs text-slate-700">
                      {selectedItem.materiales.map((mat) => (
                        <li key={mat.parte}>
                          <strong className="text-slate-900">{mat.parte}:</strong> {mat.especificacion}
                        </li>
                      ))}
                    </ul>
                    <p className="mt-1.5 text-[11px] text-slate-500">
                      Normas: {selectedItem.normas.join(' · ')}
                    </p>
                  </div>

                  {/* Subcomponents Breakdown */}
                  <div className="mb-3">
                    <h3 className="mb-1.5 text-xs font-bold text-slate-800">
                      Despiece por unidad ({selectedItem.componentes.length} elementos)
                    </h3>
                    <div className="divide-y divide-slate-100 border-y border-slate-200">
                      {selectedItem.componentes.map((comp) => (
                        <div key={comp.id} className="flex items-start justify-between gap-2 py-1.5 text-xs">
                          <div className="min-w-0">
                            <div className="font-medium text-slate-900">{comp.nombre}</div>
                            <div className="text-[11px] text-slate-500">
                              {comp.especificacion} · {comp.material}
                            </div>
                          </div>
                          <span className="font-mono font-semibold text-slate-800 tabular-nums whitespace-nowrap">
                            {comp.cantidadPorUnidad} {comp.unidad}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* PO Copy & Add/Update Quantity */}
                  <div className="space-y-2 border-t border-slate-100 pt-3">
                    <div className="text-[11px] leading-relaxed text-slate-600">
                      <strong className="text-slate-800">Texto sugerido para Orden de Compra:</strong>{' '}
                      {selectedItem.recomendacionCompra}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
                        <span>Cant.:</span>
                        <input
                          type="number"
                          min={0}
                          value={selectionMap[selectedItem.codigo]?.qty ?? selectedItem.cantidadComputo}
                          onChange={(e) =>
                            updateItemSelection(selectedItem.codigo, {
                              qty: Math.max(0, Number(e.target.value) || 0),
                              included: (Number(e.target.value) || 0) > 0,
                            })
                          }
                          className="w-16 rounded border border-slate-300 px-2 py-1 text-right font-mono text-xs font-semibold tabular-nums focus:border-[#0F3D56] focus:outline-none"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => void handleCopyRfqText(selectedItem)}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copiar spec RFQ</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          updateItemSelection(selectedItem.codigo, {
                            included: true,
                            qty:
                              (selectionMap[selectedItem.codigo]?.qty || 0) > 0
                                ? selectionMap[selectedItem.codigo].qty
                                : selectedItem.cantidadComputo,
                          });
                          setActiveTab('solicitud');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-md bg-[#0F3D56] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0c3145]"
                      >
                        <ShoppingCart className="h-3.5 w-3.5" />
                        <span>Ir a Solicitud</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'desglose' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Equipment Selector Rail */}
            <aside className="lg:col-span-4 xl:col-span-3">
              <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
                <div className="space-y-2.5 border-b border-slate-200 p-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      Equipos y partidas ({partsFilteredItems.length})
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Selecciona una partida para ver su desglose numerado y registrar cada componente.
                    </p>
                  </div>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={partsSearchQuery}
                      onChange={(e) => setPartsSearchQuery(e.target.value)}
                      placeholder="Filtrar código, NPS, válvula..."
                      className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-2.5 text-xs text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1 rounded-md bg-slate-100 p-1">
                    <button
                      type="button"
                      onClick={() => setPartsChapterFilter('all')}
                      className={`rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
                        partsChapterFilter === 'all'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Todos
                    </button>
                    {CATALOG_CHAPTERS.map((ch) => (
                      <button
                        key={ch.codigo}
                        type="button"
                        onClick={() => setPartsChapterFilter(ch.codigo)}
                        className={`rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
                          partsChapterFilter === ch.codigo
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {ch.codigo}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="max-h-[640px] divide-y divide-slate-100 overflow-y-auto">
                  {partsFilteredItems.map((item) => {
                    const isSelected = item.codigo === selectedItem.codigo;
                    const breakdownTotal = FAMILY_PARTS_BREAKDOWN[item.familia].partes.length;
                    const itemMap = partsRegistry[item.codigo] ?? {};
                    const itemRecords = Object.values(itemMap);
                    const regCount = itemRecords.filter(
                      (r) => r.status !== 'pendiente' || r.nota.trim().length > 0
                    ).length;
                    const flagCount = itemRecords.filter(
                      (r) => r.status === 'reparar' || r.status === 'reemplazar'
                    ).length;

                    return (
                      <button
                        key={item.codigo}
                        type="button"
                        onClick={() => setSelectedItemCode(item.codigo)}
                        className={`block w-full px-3 py-2.5 text-left transition-colors ${
                          isSelected
                            ? 'bg-sky-50/80 text-slate-900'
                            : 'hover:bg-slate-50 text-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-mono font-bold text-[#0F3D56] tabular-nums">
                            {item.codigo}
                          </span>
                          <span className="font-mono text-slate-500 tabular-nums">
                            {item.nps}
                          </span>
                        </div>
                        <div className="mt-0.5 line-clamp-2 text-xs font-semibold leading-snug text-slate-900">
                          {item.nombre}
                        </div>
                        <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-slate-500 tabular-nums">
                          <span>
                            {regCount}/{breakdownTotal} partes reg.
                          </span>
                          {flagCount > 0 && (
                            <span className="font-semibold text-rose-700">
                              {flagCount} alerta{flagCount === 1 ? '' : 's'}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                  {partsFilteredItems.length === 0 && (
                    <div className="px-4 py-8 text-center text-xs text-slate-500">
                      Sin coincidencias para este filtro.
                    </div>
                  )}
                </div>
              </div>
            </aside>

            {/* Full-Width Exploded Parts Diagram & Inspection Registry */}
            <div className="space-y-4 lg:col-span-8 xl:col-span-9">
              <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-500">
                    <span>Partida {selectedItem.codigo}</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span>Cap. {selectedItem.capitulo}</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{selectedItem.nps}</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span>{selectedItem.clase}</span>
                  </div>
                  <h2 className="mt-0.5 text-base font-bold text-slate-900">
                    {selectedItem.nombre}
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleClearItemParts(selectedItem.codigo)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Limpiar registro</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportPdf}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    <FileDown className="h-3.5 w-3.5" />
                    <span>PDF</span>
                  </button>
                  <button
                    type="button"
                    disabled={exportingExcel}
                    onClick={() => void handleExportExcel()}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#0F3D56] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0c3145] disabled:opacity-60"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                    <span>Excel</span>
                  </button>
                </div>
              </div>

              <EquipmentExplodedPartsDiagram
                item={selectedItem}
                registry={partsRegistry}
                onUpdatePart={handleUpdatePart}
              />
            </div>
          </div>
        )}

        {activeTab === 'solicitud' && (
          <div className="space-y-6">
            {/* Requisition Header Controls */}
            <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="flex-1">
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nota general para el proveedor / Orden de Compra
                </label>
                <input
                  type="text"
                  value={generalNote}
                  onChange={(e) => setGeneralNote(e.target.value)}
                  placeholder="Ej. Entregar con certificados MTR 3.1, pruebas API 598/576 y despacho en almacén PD Guatire..."
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleResetToComputos}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Restablecer cómputos</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleExportExcel()}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#0F3D56] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0c3145]"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  <span>Descargar Excel</span>
                </button>
              </div>
            </div>

            {/* Partidas Selection Table */}
            <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                <h2 className="text-sm font-bold text-slate-900">
                  1. Partidas incluidas en la Solicitud de Compras ({includedCount} de {VALVES_FLANGES_CATALOG.length})
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                    <tr>
                      <th className="px-3 py-2 text-center">Inc.</th>
                      <th className="px-3 py-2">Código</th>
                      <th className="px-3 py-2">Descripción técnica</th>
                      <th className="px-3 py-2">NPS / Clase</th>
                      <th className="px-3 py-2 text-right">Cómputo</th>
                      <th className="px-3 py-2 text-right">Solicitar</th>
                      <th className="px-3 py-2">Unid.</th>
                      <th className="px-3 py-2">Nota comprador</th>
                      <th className="px-3 py-2 text-center">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {VALVES_FLANGES_CATALOG.map((item) => {
                      const sel = selectionMap[item.codigo] ?? {
                        included: true,
                        qty: item.cantidadComputo,
                        nota: '',
                      };
                      return (
                        <tr
                          key={item.codigo}
                          className={sel.included ? 'hover:bg-slate-50/70' : 'bg-slate-50/60 opacity-60'}
                        >
                          <td className="px-3 py-2 text-center">
                            <input
                              type="checkbox"
                              checked={sel.included}
                              onChange={(e) =>
                                updateItemSelection(item.codigo, { included: e.target.checked })
                              }
                              aria-label={`Incluir partida ${item.codigo}`}
                              className="h-3.5 w-3.5 accent-[#0F3D56]"
                            />
                          </td>
                          <td className="px-3 py-2 font-mono font-semibold text-slate-900 whitespace-nowrap">
                            {item.codigo}
                          </td>
                          <td className="px-3 py-2">
                            <div className="font-medium text-slate-900">{item.nombre}</div>
                            {item.alertaTecnica && (
                              <div className="mt-0.5 text-[11px] text-amber-800">
                                {item.alertaTecnica.titulo}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2 text-slate-600 whitespace-nowrap">
                            {item.nps} · {item.clase}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-500">
                            {item.cantidadComputo}
                          </td>
                          <td className="px-3 py-2 text-right">
                            <input
                              type="number"
                              min={0}
                              value={sel.qty}
                              onChange={(e) =>
                                updateItemSelection(item.codigo, {
                                  qty: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              className="w-16 rounded border border-slate-300 px-2 py-1 text-right font-mono text-xs font-semibold tabular-nums focus:border-[#0F3D56] focus:outline-none"
                            />
                          </td>
                          <td className="px-3 py-2 text-slate-600">{item.unidad}</td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={sel.nota ?? ''}
                              onChange={(e) =>
                                updateItemSelection(item.codigo, { nota: e.target.value })
                              }
                              placeholder="Opcional..."
                              className="w-40 rounded border border-slate-200 px-2 py-1 text-[11px] text-slate-800 focus:border-[#0F3D56] focus:outline-none"
                            />
                          </td>
                          <td className="px-3 py-2 text-center">
                            <button
                              type="button"
                              onClick={() =>
                                updateItemSelection(item.codigo, {
                                  included: !sel.included,
                                })
                              }
                              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                              title={sel.included ? 'Excluir de solicitud' : 'Volver a incluir'}
                            >
                              {sel.included ? (
                                <Trash2 className="h-3.5 w-3.5" />
                              ) : (
                                <Plus className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Consolidated BOM Table */}
            <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    2. Despiece consolidado de subcomponentes (BOM total)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Cantidades sumadas automáticamente por pieza (espárragos, tuercas 2H, camisas aislantes, arandelas G10/metálicas, empacaduras, kits y porta disco).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <FileDown className="h-3.5 w-3.5" />
                  <span>Descargar CSV</span>
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                    <tr>
                      <th className="px-3 py-2">Categoría</th>
                      <th className="px-3 py-2">Subcomponente</th>
                      <th className="px-3 py-2">Especificación técnica</th>
                      <th className="px-3 py-2">Material</th>
                      <th className="px-3 py-2 text-right">Total</th>
                      <th className="px-3 py-2">Unid.</th>
                      <th className="px-3 py-2">Partidas origen</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bomLines.map((line) => (
                      <tr key={line.key} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2 font-medium text-slate-600 whitespace-nowrap">
                          {line.categoria}
                        </td>
                        <td className="px-3 py-2 font-semibold text-slate-900">{line.nombre}</td>
                        <td className="px-3 py-2 text-slate-600">{line.especificacion}</td>
                        <td className="px-3 py-2 text-slate-700 whitespace-nowrap">{line.material}</td>
                        <td className="px-3 py-2 text-right font-mono font-bold text-[#0F3D56] tabular-nums">
                          {line.cantidadTotal}
                        </td>
                        <td className="px-3 py-2 text-slate-600">{line.unidad}</td>
                        <td className="px-3 py-2 font-mono text-[11px] text-slate-500">
                          {line.origenCodigos.join(', ')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {activeTab === 'referencia' && (
          <div className="space-y-6">
            {/* Discrepancies / Field Verification Checklist */}
            <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
              <div className="border-b border-slate-200 px-4 py-3">
                <h2 className="text-sm font-bold text-slate-900">
                  Verificaciones críticas previas a emitir la Orden de Compra
                </h2>
                <p className="text-xs text-slate-500">
                  Hallazgos detectados al cruzar los cómputos métricos del TK 23-01 con ASME B16.5, ASME B16.10, ASME B16.20 y API 650.
                </p>
              </div>
              <div className="divide-y divide-slate-100">
                {ENGINEERING_DISCREPANCIES.map((disc) => (
                  <div key={disc.id} className="grid grid-cols-1 gap-2 px-4 py-3 md:grid-cols-12">
                    <div className="md:col-span-3">
                      <div className="text-xs font-semibold text-slate-900">
                        <span className={disc.severidad === 'ALTA' ? 'text-rose-700' : 'text-amber-700'}>
                          {disc.severidad}
                        </span>
                        <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
                        <span className="font-mono text-slate-600">{disc.codigos.join(', ')}</span>
                      </div>
                      <h3 className="mt-0.5 text-sm font-semibold text-slate-900">{disc.titulo}</h3>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-600 md:col-span-5">
                      {disc.hallazgo}
                    </p>
                    <p className="text-xs leading-relaxed font-medium text-slate-800 md:col-span-4">
                      {disc.accionRequerida}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* ASME B16.5 / B16.20 / API 650 Reference Dimensions */}
            <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
              <div className="border-b border-slate-200 px-4 py-3">
                <h2 className="text-sm font-bold text-slate-900">
                  Tabla maestra dimensional: Bridas ASME B16.5 Cl. 150, Espirometálicas B16.20 y Manholes API 650
                </h2>
                <p className="text-xs text-slate-500">
                  Medidas nominales de referencia para compra de espárragos, empacaduras y kits de aislamiento catódico.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                    <tr>
                      <th className="px-3 py-2">NPS</th>
                      <th className="px-3 py-2 text-right">OD (in / mm)</th>
                      <th className="px-3 py-2 text-right">BCD (in / mm)</th>
                      <th className="px-3 py-2 text-right">Huecos</th>
                      <th className="px-3 py-2">Ø Hueco</th>
                      <th className="px-3 py-2">Espárrago / Perno</th>
                      <th className="px-3 py-2">Long. std.</th>
                      <th className="px-3 py-2">d1 / d4 B16.20 (mm)</th>
                      <th className="px-3 py-2 text-right">Torque (ft-lb)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {ASME_B165_CLASS150_REF_TABLE.map((row) => (
                      <tr key={row.nps} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2 font-mono font-bold text-slate-900">{row.nps}</td>
                        <td className="px-3 py-2 text-right font-mono text-slate-700 whitespace-nowrap">
                          {row.odIn} / {row.odMm}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-slate-700 whitespace-nowrap">
                          {row.bcdIn} / {row.bcdMm}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-slate-800">{row.holes}</td>
                        <td className="px-3 py-2 font-mono text-slate-600 whitespace-nowrap">
                          {row.holeDiaIn}
                        </td>
                        <td className="px-3 py-2 font-mono text-slate-800 whitespace-nowrap">
                          {row.studDiaIn}
                        </td>
                        <td className="px-3 py-2 font-mono text-slate-700 whitespace-nowrap">
                          {row.studLenStdIn}
                        </td>
                        <td className="px-3 py-2 font-mono text-slate-600 whitespace-nowrap">
                          {row.spiralD1Mm} / {row.spiralD4Mm}
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-semibold text-[#0F3D56] whitespace-nowrap">
                          {row.torqueLubFtLb}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
