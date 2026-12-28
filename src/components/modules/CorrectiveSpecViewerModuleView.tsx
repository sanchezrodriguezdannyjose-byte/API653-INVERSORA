import { useMemo, useState } from 'react';
import {
  Calculator,
  Camera,
  ChevronDown,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Filter,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import {
  ActivityArchetype,
  INSTITUTIONAL_META,
  Modality,
  TANK_INFO,
  TankId,
  WorkOrder,
} from '../../data/activitiesData';
import {
  ALL_COMPUTOS_METRICOS_ITEMS,
  COMPUTOS_DOCUMENT_META,
  COMPUTOS_METRICOS_CHAPTERS,
  COMPUTOS_METRICOS_PDF_PATH,
  ComputoMetricChapter,
  ComputoMetricItem,
} from '../../data/computosMetricosData';
import {
  NEW_PARTIDA_YELLOW_BADGE,
  NEW_PARTIDA_YELLOW_ROW,
  useLivePartidasCatalog,
} from '../../utils/livePartidasCatalog';
import {
  GTEC_CHAPTER_PROFILES,
  GtecChapterProfile,
  buildGtecPartidaFormatPacketPdfBlob,
  getGtecProfileForChapter,
} from '../../data/gtecCorrectiveIntegration';
import { FieldStateMap, getOrderStatus } from '../../types/fieldState';
import { StepId } from '../../utils/api653CalculatorEngine';
import { Api653CalculatorContextTarget } from '../../utils/api653SystemIntegration';
import {
  createDefaultPackage,
  loadOperationalPackages,
} from '../../utils/operationalFormatsData';
import { downloadPdfWithSession, openPdfWithSession } from '../../utils/offlineCache';
import { GtecAdvancedSearchModal } from './GtecAdvancedSearchModal';
import { ComputosMetricosTablePanel } from './ComputosMetricosTablePanel';

type ViewerSubTab = 'computos_metricos' | 'catalogo_detalle' | 'matriz_pie' | 'pdf_fuente';
type PermitFilter = 'Todos' | 'Frío' | 'Caliente' | 'Espacio Confinado';
type CoatingFilter =
  | 'Todos'
  | 'Sistema 9B (Externo)'
  | 'Sistema 14B (Interno)'
  | 'Sistema 9B / 14B'
  | 'Sin pintura';
type NdtFilter =
  | 'Todos'
  | 'Con END'
  | 'Particulas Magneticas (MT)'
  | 'Liquidos Penetrantes (PT)'
  | 'Caja de Vacio'
  | 'Radiografia (RT)';

interface CorrectiveSpecViewerModuleViewProps {
  workOrders: WorkOrder[];
  archetypes: ActivityArchetype[];
  fieldStateMap: FieldStateMap;
  onSelectWorkOrder: (wo: WorkOrder) => void;
  onLaunchFormats: (target: {
    tank: TankId;
    chapterCode: string;
    partidaCode?: string;
    otCode?: string;
  }) => void;
  onLaunchTestigos: (target: {
    chapterCode: string;
    partidaCode?: string;
    tankLabel: string;
  }) => void;
  onOpenPdfDocs: () => void;
  onOpenApi653Calculator: (target?: Api653CalculatorContextTarget) => void;
  onOpenValuacionesT2301?: () => void;
}

interface FilteredChapterBlock {
  chapter: ComputoMetricChapter;
  profile: GtecChapterProfile;
  items: ComputoMetricItem[];
}

const API653_CALC_CHAPTERS = new Map<string, StepId>([
  ['6.10', 2],
  ['6.11', 2],
  ['6.12', 4],
  ['6.14', 1],
  ['6.15', 3],
  ['6.16', 4],
]);

export function CorrectiveSpecViewerModuleView({
  workOrders,
  fieldStateMap,
  onSelectWorkOrder,
  onLaunchFormats,
  onLaunchTestigos,
  onOpenPdfDocs,
  onOpenApi653Calculator,
  onOpenValuacionesT2301,
}: CorrectiveSpecViewerModuleViewProps) {
  const [subTab, setSubTab] = useState<ViewerSubTab>('computos_metricos');
  const [selectedTank, setSelectedTank] = useState<TankId>(INSTITUTIONAL_META.tanques[0]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [chapterFilter, setChapterFilter] = useState<string>('Todos');
  const [modalityFilter, setModalityFilter] = useState<'Todas' | Modality>('Todas');
  const [permitFilter, setPermitFilter] = useState<PermitFilter>('Todos');
  const [coatingFilter, setCoatingFilter] = useState<CoatingFilter>('Todos');
  const [ndtFilter, setNdtFilter] = useState<NdtFilter>('Todos');
  const [unitFilter, setUnitFilter] = useState<string>('Todas');
  const [collapsedChapters, setCollapsedChapters] = useState<Record<string, boolean>>({});
  const [selectedPartidaCode, setSelectedPartidaCode] = useState<string>(
    ALL_COMPUTOS_METRICOS_ITEMS[0]?.codigo ?? '6.1.1'
  );
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [isAdvancedSearchOpen, setIsAdvancedSearchOpen] = useState<boolean>(false);

  const liveCatalog = useLivePartidasCatalog();

  const uniqueUnits = useMemo(() => {
    const set = new Set<string>();
    liveCatalog.items.forEach((it) => {
      if (it.unidad.trim()) set.add(it.unidad.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [liveCatalog.items]);

  const filteredChapters = useMemo<FilteredChapterBlock[]>(() => {
    const q = searchQuery.trim().toLowerCase();

    return liveCatalog.chapters.map((chapter) => {
      const profile = getGtecProfileForChapter(chapter.codigo);

      if (chapterFilter !== 'Todos' && chapter.codigo !== chapterFilter) {
        return null;
      }
      if (modalityFilter !== 'Todas' && profile.modality !== modalityFilter) {
        return null;
      }
      if (permitFilter !== 'Todos' && profile.permitType !== permitFilter) {
        return null;
      }
      if (coatingFilter !== 'Todos') {
        if (coatingFilter === 'Sin pintura' && profile.coatingSystem !== 'N/A') {
          return null;
        }
        if (coatingFilter !== 'Sin pintura' && profile.coatingSystem !== coatingFilter) {
          return null;
        }
      }
      if (ndtFilter !== 'Todos') {
        if (ndtFilter === 'Con END' && profile.ndtMetodo === null) {
          return null;
        }
        if (ndtFilter !== 'Con END' && profile.ndtMetodo !== ndtFilter) {
          return null;
        }
      }

      const chapterMatchesQuery =
        !q ||
        chapter.codigo.toLowerCase().includes(q) ||
        chapter.titulo.toLowerCase().includes(q) ||
        chapter.descripcionCapitulo.toLowerCase().includes(q) ||
        profile.normasAplicables.toLowerCase().includes(q) ||
        profile.controlesSihoAmbiente.toLowerCase().includes(q) ||
        profile.criteriosQcPie.some((c) => c.toLowerCase().includes(q)) ||
        profile.pieMatrix.some(
          (p) =>
            p.code.toLowerCase().includes(q) ||
            p.parameter.toLowerCase().includes(q) ||
            p.acceptanceCriteria.toLowerCase().includes(q)
        );

      const matchingItems = chapter.items.filter((item) => {
        if (unitFilter !== 'Todas' && item.unidad.trim() !== unitFilter) {
          return false;
        }
        if (!q || chapterMatchesQuery) return true;
        return (
          item.codigo.toLowerCase().includes(q) ||
          (item.codigoTablaPdf?.toLowerCase().includes(q) ?? false) ||
          item.descripcion.toLowerCase().includes(q) ||
          item.unidad.toLowerCase().includes(q) ||
          (item.alcanceTecnico?.toLowerCase().includes(q) ?? false) ||
          (item.formaPagoNota?.toLowerCase().includes(q) ?? false)
        );
      });

      if (matchingItems.length === 0) return null;
      return { chapter, profile, items: matchingItems };
    }).filter((block): block is FilteredChapterBlock => block !== null);
  }, [
    searchQuery,
    chapterFilter,
    modalityFilter,
    permitFilter,
    coatingFilter,
    ndtFilter,
    unitFilter,
    liveCatalog.chapters,
  ]);

  const totalFilteredItems = useMemo(
    () => filteredChapters.reduce((sum, blk) => sum + blk.items.length, 0),
    [filteredChapters]
  );

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    chapterFilter !== 'Todos' ||
    modalityFilter !== 'Todas' ||
    permitFilter !== 'Todos' ||
    coatingFilter !== 'Todos' ||
    ndtFilter !== 'Todos' ||
    unitFilter !== 'Todas';

  const resetAllFilters = () => {
    setSearchQuery('');
    setChapterFilter('Todos');
    setModalityFilter('Todas');
    setPermitFilter('Todos');
    setCoatingFilter('Todos');
    setNdtFilter('Todos');
    setUnitFilter('Todas');
  };

  const activeSelection = useMemo(() => {
    for (const blk of filteredChapters) {
      const found = blk.items.find((it) => it.codigo === selectedPartidaCode);
      if (found) {
        return { chapter: blk.chapter, profile: blk.profile, item: found };
      }
    }
    const firstBlock = filteredChapters[0];
    if (firstBlock && firstBlock.items[0]) {
      return {
        chapter: firstBlock.chapter,
        profile: firstBlock.profile,
        item: firstBlock.items[0],
      };
    }
    const fallbackChap = COMPUTOS_METRICOS_CHAPTERS[0];
    return {
      chapter: fallbackChap,
      profile: getGtecProfileForChapter(fallbackChap.codigo),
      item: fallbackChap.items[0],
    };
  }, [filteredChapters, selectedPartidaCode]);

  const linkedTankWorkOrders = useMemo(() => {
    const codes = new Set(activeSelection.profile.linkedArchetypeCodes);
    return workOrders.filter((wo) => wo.tank === selectedTank && codes.has(wo.archetypeCode));
  }, [activeSelection.profile.linkedArchetypeCodes, selectedTank, workOrders]);

  const tankMeta = TANK_INFO[selectedTank];

  const handleDownloadPiePacket = (chapterCode: string, partidaCode?: string) => {
    const key = `${chapterCode}-${partidaCode ?? 'cap'}`;
    setDownloadingKey(key);
    try {
      const pkgs = loadOperationalPackages();
      const pkg =
        pkgs.find((p) => p.tank === selectedTank) ??
        createDefaultPackage(selectedTank, `PKG-${selectedTank.replace('T-', '')}-001`);
      const prof = GTEC_CHAPTER_PROFILES[chapterCode];
      const linkedWo = workOrders.find(
        (w) => w.tank === selectedTank && prof?.linkedArchetypeCodes.includes(w.archetypeCode)
      );
      const { blob, fileName } = buildGtecPartidaFormatPacketPdfBlob({
        tank: selectedTank,
        chapterCode,
        partidaCode,
        pkg,
        workOrder: linkedWo,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1800);
    } finally {
      setDownloadingKey(null);
    }
  };

  const toggleChapterCollapsed = (codigo: string) => {
    setCollapsedChapters((prev) => ({
      ...prev,
      [codigo]: !prev[codigo],
    }));
  };

  const calcStepForSelection = API653_CALC_CHAPTERS.get(activeSelection.chapter.codigo);

  return (
    <div className="min-w-0 space-y-5 text-slate-900">
      {/* 1. Institutional Specification Header */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 tabular-nums">
              <span className="font-mono font-bold text-sky-800">
                {COMPUTOS_DOCUMENT_META.codigoDocumento}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-slate-800">
                {COMPUTOS_DOCUMENT_META.revision} ({COMPUTOS_DOCUMENT_META.fechaEmision})
              </span>
              <span aria-hidden="true">·</span>
              <span>Sello Comisión: {COMPUTOS_DOCUMENT_META.fechaSelloComision}</span>
              <span aria-hidden="true">·</span>
              <span>{COMPUTOS_DOCUMENT_META.organizacion}</span>
            </div>

            <h2 className="text-base font-bold tracking-tight text-slate-950 sm:text-lg">
              {COMPUTOS_DOCUMENT_META.titulo}
            </h2>

            <p className="text-xs leading-relaxed text-slate-600 tabular-nums">
              Equipo base:{' '}
              <strong className="font-mono text-slate-900">
                {COMPUTOS_DOCUMENT_META.tanqueReferencia}
              </strong>{' '}
              ({COMPUTOS_DOCUMENT_META.tipoTecho} · Ø {COMPUTOS_DOCUMENT_META.diametroM} m × H{' '}
              {COMPUTOS_DOCUMENT_META.alturaM} m · Producto: {COMPUTOS_DOCUMENT_META.producto} ·{' '}
              Coordenadas {COMPUTOS_DOCUMENT_META.coordenadas}) · Plazo:{' '}
              {COMPUTOS_DOCUMENT_META.duracionContractualMeses} meses · Máx.{' '}
              {COMPUTOS_DOCUMENT_META.frentesSimultaneosMax} frentes simultáneos.
            </p>

            <p className="text-[11px] text-slate-500">
              Elaboró: <strong className="text-slate-700">{COMPUTOS_DOCUMENT_META.elaboradoPor}</strong>{' '}
              · Revisó:{' '}
              <strong className="text-slate-700">{COMPUTOS_DOCUMENT_META.revisadoPor}</strong> ·
              Aprobó:{' '}
              <strong className="text-slate-700">{COMPUTOS_DOCUMENT_META.aprobadoPor}</strong>
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {onOpenValuacionesT2301 && (
              <button
                type="button"
                onClick={onOpenValuacionesT2301}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
              >
                <Calculator className="h-3.5 w-3.5" />
                Valuaciones Automatizadas T23-01
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsAdvancedSearchOpen(true)}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
            >
              <Search className="h-3.5 w-3.5" />
              Búsqueda Avanzada (Todo el Documento)
            </button>

            <button
              type="button"
              onClick={onOpenPdfDocs}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
            >
              <FileText className="h-3.5 w-3.5" />
              Abrir PDF Anexo
            </button>

            <button
              type="button"
              disabled={downloadingKey === 'spec-pdf-main'}
              onClick={async () => {
                setDownloadingKey('spec-pdf-main');
                try {
                  await downloadPdfWithSession(
                    COMPUTOS_METRICOS_PDF_PATH,
                    'GTEC-IM-ET-2023-009_Rev4_Especificacion_Tecnica_Preventiva.pdf'
                  );
                } finally {
                  setDownloadingKey(null);
                }
              }}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-sky-600 hover:text-sky-700 disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5" />
              {downloadingKey === 'spec-pdf-main' ? 'Generando PDF...' : 'Descargar PDF'}
            </button>
          </div>
        </div>

        {/* Summary Strip */}
        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-200 pt-3.5 sm:grid-cols-4">
          <div>
            <div className="text-[11px] font-medium text-slate-500">Capítulos Filtrados</div>
            <div className="mt-0.5 font-mono text-base font-bold text-slate-900 tabular-nums">
              {filteredChapters.length} / {COMPUTOS_METRICOS_CHAPTERS.length}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500">Partidas Visibles</div>
            <div className="mt-0.5 font-mono text-base font-bold text-sky-800 tabular-nums">
              {totalFilteredItems} / {liveCatalog.items.length}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500">Tanque en Planta</div>
            <div className="mt-0.5 font-mono text-sm font-bold text-slate-900 tabular-nums">
              {selectedTank} · {tankMeta.fuelType}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500">Puntos PIE / Pintura</div>
            <div className="mt-0.5 font-mono text-sm font-bold text-slate-900 tabular-nums">
              {COMPUTOS_DOCUMENT_META.sistemasPintura.length} Sist. (9B / 14B)
            </div>
          </div>
        </div>
      </section>

      {/* 2. View Mode Tabs & Multi-Criteria Filter Panel */}
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div
            role="tablist"
            aria-label="Vistas de especificación técnica GTEC"
            className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'computos_metricos'}
              onClick={() => setSubTab('computos_metricos')}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                subTab === 'computos_metricos'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tabla Cómputos Métricos ({totalFilteredItems})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'catalogo_detalle'}
              onClick={() => setSubTab('catalogo_detalle')}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                subTab === 'catalogo_detalle'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Detalle Capítulos y Partidas ({totalFilteredItems})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'matriz_pie'}
              onClick={() => setSubTab('matriz_pie')}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                subTab === 'matriz_pie'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Matriz PIE y Sistemas 9B / 14B
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'pdf_fuente'}
              onClick={() => setSubTab('pdf_fuente')}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                subTab === 'pdf_fuente'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Visor PDF Original
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="gtec-tank-selector" className="text-xs font-semibold text-slate-700">
              Aplicar a Tanque:
            </label>
            <select
              id="gtec-tank-selector"
              value={selectedTank}
              onChange={(e) => setSelectedTank(e.target.value as TankId)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-900 focus:border-sky-600 focus:outline-none"
            >
              {INSTITUTIONAL_META.tanques.map((t) => (
                <option key={t} value={t}>
                  {t} — {TANK_INFO[t].fuelType} ({TANK_INFO[t].diameterM}m × {TANK_INFO[t].heightM}m)
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Multi-Criteria Filters */}
        {subTab !== 'pdf_fuente' && (
          <div className="mt-3.5 space-y-3">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="relative md:col-span-5">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filtrar por código (ej. 6.10.2), norma, alcance, PIE, SIHO-A o descripción..."
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
                />
              </div>

              <div className="md:col-span-4">
                <select
                  aria-label="Filtrar por capítulo GTEC"
                  value={chapterFilter}
                  onChange={(e) => setChapterFilter(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-sky-600 focus:outline-none"
                >
                  <option value="Todos">
                    Todos los capítulos (6.1 – 6.20 · {liveCatalog.items.length} partidas)
                  </option>
                  {liveCatalog.chapters.map((chap) => (
                    <option key={chap.codigo} value={chap.codigo}>
                      Cap. {chap.codigo} — {chap.titulo} ({chap.items.length})
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3">
                <select
                  aria-label="Filtrar por unidad de medida"
                  value={unitFilter}
                  onChange={(e) => setUnitFilter(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-sky-600 focus:outline-none"
                >
                  <option value="Todas">Todas las unidades de medida</option>
                  {uniqueUnits.map((u) => (
                    <option key={u} value={u}>
                      Unidad: {u}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {/* Modalidad */}
              <div>
                <div className="mb-1 text-[11px] font-semibold text-slate-600">Modalidad</div>
                <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
                  {(['Todas', 'Preventivo', 'Predictivo'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setModalityFilter(m)}
                      className={`flex-1 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                        modalityFilter === m
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              {/* Permiso SIAHO */}
              <div>
                <label
                  htmlFor="gtec-permit-filter"
                  className="mb-1 block text-[11px] font-semibold text-slate-600"
                >
                  Permiso SIAHO Requerido
                </label>
                <select
                  id="gtec-permit-filter"
                  value={permitFilter}
                  onChange={(e) => setPermitFilter(e.target.value as PermitFilter)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-sky-600 focus:outline-none"
                >
                  <option value="Todos">Todos los permisos</option>
                  <option value="Frío">Trabajo en Frío (IR-S-04)</option>
                  <option value="Caliente">Trabajo en Caliente (IR-S-04)</option>
                  <option value="Espacio Confinado">Espacio Confinado (CERT-EC)</option>
                </select>
              </div>

              {/* Sistema de Pintura */}
              <div>
                <label
                  htmlFor="gtec-coating-filter"
                  className="mb-1 block text-[11px] font-semibold text-slate-600"
                >
                  Sistema de Recubrimiento
                </label>
                <select
                  id="gtec-coating-filter"
                  value={coatingFilter}
                  onChange={(e) => setCoatingFilter(e.target.value as CoatingFilter)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-sky-600 focus:outline-none"
                >
                  <option value="Todos">Todos los sistemas</option>
                  <option value="Sistema 9B (Externo)">Sistema 9B (Externo · 10 mils)</option>
                  <option value="Sistema 14B (Interno)">Sistema 14B (Interno · 16 mils)</option>
                  <option value="Sistema 9B / 14B">Sistema 9B / 14B Mixto</option>
                  <option value="Sin pintura">Sin recubrimiento (Mecánico/Civil/Eléc.)</option>
                </select>
              </div>

              {/* Ensayos No Destructivos */}
              <div>
                <label
                  htmlFor="gtec-ndt-filter"
                  className="mb-1 block text-[11px] font-semibold text-slate-600"
                >
                  Ensayos No Destructivos (END)
                </label>
                <select
                  id="gtec-ndt-filter"
                  value={ndtFilter}
                  onChange={(e) => setNdtFilter(e.target.value as NdtFilter)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-sky-600 focus:outline-none"
                >
                  <option value="Todos">Todos (con o sin END)</option>
                  <option value="Con END">Solo capítulos con END</option>
                  <option value="Particulas Magneticas (MT)">Partículas Magnéticas (MT)</option>
                  <option value="Liquidos Penetrantes (PT)">Líquidos Penetrantes (PT)</option>
                  <option value="Caja de Vacio">Caja de Vacío</option>
                  <option value="Radiografia (RT)">Radiografía (RT)</option>
                </select>
              </div>
            </div>

            {hasActiveFilters && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs">
                <div className="flex items-center gap-1.5 text-slate-600 tabular-nums">
                  <Filter className="h-3.5 w-3.5 text-sky-700" />
                  <span>
                    Mostrando <strong className="text-slate-900">{totalFilteredItems}</strong> de{' '}
                    {liveCatalog.items.length} partidas en{' '}
                    <strong className="text-slate-900">{filteredChapters.length}</strong> capítulos
                  </span>
                </div>
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:border-sky-600 hover:text-sky-700"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Restablecer Filtros
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 3. Main Content Area */}
      {subTab === 'pdf_fuente' ? (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs">
            <div className="font-semibold text-slate-800">
              Documento PDF Original: {COMPUTOS_DOCUMENT_META.codigoDocumento} ({COMPUTOS_DOCUMENT_META.revision})
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onOpenPdfDocs}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-800 hover:border-sky-600 hover:text-sky-700"
              >
                <FileText className="h-3.5 w-3.5" />
                Abrir Visor PDF Integrado
              </button>
              <button
                type="button"
                disabled={downloadingKey === 'spec-pdf-open'}
                onClick={async () => {
                  setDownloadingKey('spec-pdf-open');
                  try {
                    await openPdfWithSession(
                      COMPUTOS_METRICOS_PDF_PATH,
                      'GTEC-IM-ET-2023-009_Rev4_Especificacion_Tecnica_Preventiva.pdf'
                    );
                  } finally {
                    setDownloadingKey(null);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-800 hover:border-sky-600 hover:text-sky-700 disabled:opacity-60"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Abrir en Pestaña
              </button>
              <button
                type="button"
                disabled={downloadingKey === 'spec-pdf-tab'}
                onClick={async () => {
                  setDownloadingKey('spec-pdf-tab');
                  try {
                    await downloadPdfWithSession(
                      COMPUTOS_METRICOS_PDF_PATH,
                      'GTEC-IM-ET-2023-009_Rev4_Especificacion_Tecnica_Preventiva.pdf'
                    );
                  } finally {
                    setDownloadingKey(null);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-md bg-sky-700 px-3 py-1.5 font-semibold text-white hover:bg-sky-800 disabled:opacity-60"
              >
                <Download className="h-3.5 w-3.5" />
                {downloadingKey === 'spec-pdf-tab' ? 'Preparando...' : 'Descargar PDF'}
              </button>
            </div>
          </div>
          <div className="flex min-h-[320px] flex-col items-center justify-center gap-4 bg-slate-50 px-6 py-12 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-sky-200 bg-white text-sky-700 shadow-xs">
              <FileText className="h-7 w-7" />
            </div>
            <div className="max-w-lg space-y-1.5">
              <h3 className="text-sm font-bold text-slate-900">
                Especificación Técnica y Cómputos Métricos {COMPUTOS_DOCUMENT_META.codigoDocumento} ({COMPUTOS_DOCUMENT_META.revision})
              </h3>
              <p className="text-xs leading-relaxed text-slate-600">
                Para evitar bloqueos de cookies en navegadores móviles y visores embebidos, abra el documento en el visor integrado de páginas o descárguelo directamente como PDF verificado ({liveCatalog.chapters.length} capítulos · {liveCatalog.items.length} partidas).
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={onOpenPdfDocs}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <FileText className="h-4 w-4" />
                Ver PDF en Visor Integrado
              </button>
              <button
                type="button"
                disabled={downloadingKey === 'spec-pdf-card'}
                onClick={async () => {
                  setDownloadingKey('spec-pdf-card');
                  try {
                    await downloadPdfWithSession(
                      COMPUTOS_METRICOS_PDF_PATH,
                      'GTEC-IM-ET-2023-009_Rev4_Especificacion_Tecnica_Preventiva.pdf'
                    );
                  } finally {
                    setDownloadingKey(null);
                  }
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-800 disabled:opacity-60"
              >
                <Download className="h-4 w-4" />
                {downloadingKey === 'spec-pdf-card' ? 'Preparando PDF...' : 'Descargar PDF Verificado'}
              </button>
            </div>
          </div>
        </section>
      ) : filteredChapters.length === 0 ? (
        <section className="flex flex-col items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white px-6 py-14 text-center">
          <Filter className="h-7 w-7 text-slate-400" />
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              No hay partidas que coincidan con los filtros seleccionados
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Ajuste la búsqueda de texto, capítulo, permiso SIAHO, recubrimiento o método END.
            </p>
          </div>
          <button
            type="button"
            onClick={resetAllFilters}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Limpiar todos los filtros
          </button>
        </section>
      ) : subTab === 'computos_metricos' ? (
        <ComputosMetricosTablePanel
          filteredChapters={filteredChapters}
          onSelectPartidaDetail={(chapterCode, partidaCode) => {
            setSubTab('catalogo_detalle');
            setCollapsedChapters((prev) => ({ ...prev, [chapterCode]: false }));
            setSelectedPartidaCode(partidaCode);
          }}
        />
      ) : subTab === 'matriz_pie' ? (
        <div className="space-y-4">
          {/* Coating Systems Reference Table */}
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-3">
              <h3 className="text-xs font-bold text-slate-900 sm:text-sm">
                Sistemas de Preparación de Superficie y Pintura PDVSA (O-201)
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
                    <th className="px-4 py-2.5">Sistema</th>
                    <th className="px-4 py-2.5">Área de Aplicación</th>
                    <th className="px-4 py-2.5">Preparación</th>
                    <th className="px-4 py-2.5">Esquema de Capas</th>
                    <th className="px-4 py-2.5">Espesor Seco (DFT)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {COMPUTOS_DOCUMENT_META.sistemasPintura.map((sis) => (
                    <tr key={sis.codigo} className="hover:bg-slate-50/80">
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono font-bold text-sky-800">
                        {sis.codigo}
                      </td>
                      <td className="px-4 py-2.5 text-slate-800">{sis.aplicacion}</td>
                      <td className="px-4 py-2.5 text-slate-700">{sis.preparacion}</td>
                      <td className="px-4 py-2.5 text-slate-700">{sis.esquemaCapas}</td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono font-semibold text-slate-900">
                        {sis.espesorTotalMils}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Filtered PIE Tables by Chapter */}
          {filteredChapters.map(({ chapter, profile, items }) => (
            <section
              key={chapter.codigo}
              className="overflow-hidden rounded-xl border border-slate-200 bg-white"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-bold text-sky-800">Cap. {chapter.codigo}</span>
                    <span aria-hidden="true">·</span>
                    <strong className="text-slate-900">{chapter.titulo}</strong>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-slate-600 tabular-nums">
                      {items.length} {items.length === 1 ? 'partida' : 'partidas'}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-600">
                    {profile.normasAplicables} · Permiso: {profile.permitType}
                    {profile.coatingSystem !== 'N/A' ? ` · ${profile.coatingSystem}` : ''}
                    {profile.ndtMetodo ? ` · END: ${profile.ndtMetodo}` : ''}
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onLaunchFormats({
                        tank: selectedTank,
                        chapterCode: chapter.codigo,
                        partidaCode: items[0]?.codigo,
                      })
                    }
                    className="inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-sky-700 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-sky-800"
                  >
                    <Sparkles className="h-3 w-3" />
                    Auto-llenar 10 Formatos
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadPiePacket(chapter.codigo, items[0]?.codigo)}
                    disabled={downloadingKey !== null}
                    className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 hover:border-sky-600 hover:text-sky-700"
                  >
                    <Download className="h-3 w-3" />
                    PDF PIE
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-white text-[11px] font-semibold text-slate-600">
                      <th className="px-4 py-2">Código PIE</th>
                      <th className="px-4 py-2">Etapa</th>
                      <th className="px-4 py-2">Parámetro / Ensayo</th>
                      <th className="px-4 py-2">Criterio de Aceptación</th>
                      <th className="px-4 py-2">Frecuencia</th>
                      <th className="px-4 py-2">Norma / Equipo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {profile.pieMatrix.map((pie) => (
                      <tr key={pie.code} className="hover:bg-slate-50/70">
                        <td className="whitespace-nowrap px-4 py-2 font-mono font-bold text-sky-800">
                          {pie.code}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2 text-slate-700">{pie.stage}</td>
                        <td className="px-4 py-2 font-medium text-slate-900">{pie.parameter}</td>
                        <td className="px-4 py-2 text-slate-800">{pie.acceptanceCriteria}</td>
                        <td className="whitespace-nowrap px-4 py-2 font-mono text-[11px] text-slate-700">
                          {pie.frequency}
                        </td>
                        <td className="px-4 py-2 text-slate-600">{pie.instrumentOrStandard}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </div>
      ) : (
        /* Master-Detail Chapters & Partidas View */
        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
          {/* Left / Main Column: Filtered Chapters & Partidas Table */}
          <div className="min-w-0 space-y-4 xl:col-span-7">
            {filteredChapters.map(({ chapter, profile, items }) => {
              const isCollapsed = Boolean(collapsedChapters[chapter.codigo]);
              return (
                <section
                  key={chapter.codigo}
                  className="overflow-hidden rounded-xl border border-slate-200 bg-white"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleChapterCollapsed(chapter.codigo)}
                      className="flex min-w-0 flex-1 items-start gap-2 text-left"
                    >
                      {isCollapsed ? (
                        <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-sky-800" />
                      ) : (
                        <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-sky-800" />
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
                          <span className="font-mono font-bold text-sky-800">
                            Cap. {chapter.codigo}
                          </span>
                          <span className="font-bold text-slate-900">{chapter.titulo}</span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-600 tabular-nums">
                          <span>
                            {items.length} {items.length === 1 ? 'partida' : 'partidas'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{profile.modality}</span>
                          <span aria-hidden="true">·</span>
                          <span>Permiso: {profile.permitType}</span>
                          {profile.coatingSystem !== 'N/A' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{profile.coatingSystem}</span>
                            </>
                          )}
                          {profile.ndtMetodo && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>END: {profile.ndtMetodo}</span>
                            </>
                          )}
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">
                          {chapter.descripcionCapitulo}
                        </p>
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleDownloadPiePacket(chapter.codigo)}
                        disabled={downloadingKey !== null}
                        title={`Descargar PDF PIE y formatos del capítulo ${chapter.codigo}`}
                        className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:border-sky-600 hover:text-sky-700"
                      >
                        <Download className="h-3 w-3" />
                        PDF Cap.
                      </button>
                    </div>
                  </div>

                  {!isCollapsed && (
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 bg-white text-[11px] font-semibold text-slate-500">
                            <th className="w-24 px-4 py-2">Código</th>
                            <th className="px-3 py-2">Descripción de Partida</th>
                            <th className="w-16 px-3 py-2 text-center">Und.</th>
                            <th className="w-24 px-4 py-2 text-right">Cantidad</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {items.map((item) => {
                            const isSelected = activeSelection.item.codigo === item.codigo;
                            const isNew = liveCatalog.isNewCode(item.codigo);
                            return (
                              <tr
                                key={item.codigo}
                                onClick={() => setSelectedPartidaCode(item.codigo)}
                                className={`cursor-pointer transition-colors ${
                                  isNew
                                    ? NEW_PARTIDA_YELLOW_ROW
                                    : isSelected
                                      ? 'bg-sky-50'
                                      : 'hover:bg-slate-50'
                                }`}
                              >
                                <td
                                  className={`whitespace-nowrap px-4 py-2.5 align-top font-mono font-bold ${
                                    isNew ? 'text-yellow-950' : 'text-sky-800'
                                  }`}
                                >
                                  <div>{item.codigo}</div>
                                  {isNew && (
                                    <span
                                      className={`mt-0.5 inline-block rounded px-1 py-0.5 text-[9px] font-bold uppercase ${NEW_PARTIDA_YELLOW_BADGE}`}
                                    >
                                      NUEVA
                                    </span>
                                  )}
                                  {item.codigoTablaPdf && (
                                    <div className="mt-0.5 text-[10px] font-normal text-slate-500">
                                      PDF {item.codigoTablaPdf}
                                    </div>
                                  )}
                                </td>
                                <td className="px-3 py-2.5 align-top text-slate-800">
                                  <div className="font-medium leading-relaxed text-slate-900">
                                    {item.descripcion}
                                  </div>
                                  {item.alcanceTecnico && (
                                    <div className="mt-0.5 line-clamp-2 text-[11px] text-slate-500">
                                      {item.alcanceTecnico}
                                    </div>
                                  )}
                                </td>
                                <td className="whitespace-nowrap px-3 py-2.5 text-center align-top font-mono font-semibold text-slate-700">
                                  {item.unidad}
                                </td>
                                <td className="whitespace-nowrap px-4 py-2.5 text-right align-top font-mono font-bold text-slate-900 tabular-nums">
                                  {item.cantidad.toLocaleString('es-VE')}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              );
            })}
          </div>

          {/* Right Column: Sticky Detailed Partida Technical Inspector */}
          <aside className="min-w-0 space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 xl:sticky xl:top-20 xl:col-span-5">
            <div className="border-b border-slate-200 pb-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 tabular-nums">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`font-mono font-bold ${
                      liveCatalog.isNewCode(activeSelection.item.codigo)
                        ? 'rounded bg-yellow-200 px-1.5 py-0.5 text-yellow-950'
                        : 'text-sky-800'
                    }`}
                  >
                    Partida {activeSelection.item.codigo}
                    {activeSelection.item.codigoTablaPdf
                      ? ` (Tabla PDF ${activeSelection.item.codigoTablaPdf})`
                      : ''}
                  </span>
                  {liveCatalog.isNewCode(activeSelection.item.codigo) && (
                    <span
                      className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${NEW_PARTIDA_YELLOW_BADGE}`}
                    >
                      NUEVA EETT
                    </span>
                  )}
                </div>
                <span>
                  Cap. {activeSelection.chapter.codigo} · {activeSelection.profile.modality}
                </span>
              </div>

              <h3 className="mt-1.5 text-sm font-bold leading-snug text-slate-950 sm:text-base">
                {activeSelection.item.descripcion}
              </h3>

              <div className="mt-2.5 flex flex-wrap items-center gap-4 text-xs text-slate-700 tabular-nums">
                <div>
                  Cantidad Contractual:{' '}
                  <strong className="font-mono text-slate-950">
                    {activeSelection.item.cantidad.toLocaleString('es-VE')}{' '}
                    {activeSelection.item.unidad}
                  </strong>
                </div>
                <span aria-hidden="true" className="text-slate-300">
                  |
                </span>
                <div>
                  Tanque Objetivo: <strong className="font-mono text-sky-800">{selectedTank}</strong>
                </div>
              </div>
            </div>

            {/* Direct Operational Actions */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  onLaunchFormats({
                    tank: selectedTank,
                    chapterCode: activeSelection.chapter.codigo,
                    partidaCode: activeSelection.item.codigo,
                    otCode: linkedTankWorkOrders[0]?.otCode,
                  })
                }
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-sky-700 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-800"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Auto-llenar 10 Formatos
              </button>

              <button
                type="button"
                onClick={() =>
                  handleDownloadPiePacket(
                    activeSelection.chapter.codigo,
                    activeSelection.item.codigo
                  )
                }
                disabled={downloadingKey !== null}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-sky-600 hover:text-sky-700"
              >
                <Download className="h-3.5 w-3.5" />
                {downloadingKey ? 'Generando PDF...' : 'Formato Estructurado PDF'}
              </button>

              <button
                type="button"
                onClick={() =>
                  onLaunchTestigos({
                    chapterCode: activeSelection.chapter.codigo,
                    partidaCode: activeSelection.item.codigo,
                    tankLabel: selectedTank.replace('T-', 'TANQUE '),
                  })
                }
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-emerald-600 hover:text-emerald-700"
              >
                <Camera className="h-3.5 w-3.5" />
                Testigo Word (.docx)
              </button>

              {calcStepForSelection !== undefined && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenApi653Calculator({
                      tankId: selectedTank,
                      initialStep: calcStepForSelection,
                      sourceLabel: `GTEC Partida ${activeSelection.item.codigo}`,
                    })
                  }
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-sky-600 hover:text-sky-700"
                >
                  <Calculator className="h-3.5 w-3.5" />
                  Cálculo API 653
                </button>
              )}
            </div>

            {/* Technical Scope & Payment Rules */}
            <div className="space-y-3 border-t border-slate-200 pt-3.5 text-xs">
              <div>
                <div className="font-bold text-slate-900">Alcance Técnico del Capítulo / Partida</div>
                <p className="mt-1 leading-relaxed text-slate-700">
                  {activeSelection.item.alcanceTecnico ||
                    activeSelection.chapter.descripcionCapitulo}
                </p>
              </div>

              {(activeSelection.item.formaPagoNota || activeSelection.chapter.notaCapitulo) && (
                <div>
                  <div className="font-bold text-emerald-900">Medición y Forma de Pago</div>
                  <p className="mt-1 leading-relaxed text-slate-700">
                    {activeSelection.item.formaPagoNota || activeSelection.chapter.notaCapitulo}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2">
                <div>
                  <div className="text-[11px] font-semibold text-slate-500">Normativa Aplicable</div>
                  <div className="mt-0.5 font-medium text-slate-900">
                    {activeSelection.profile.normasAplicables}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-semibold text-slate-500">
                    Permiso y Recubrimiento / END
                  </div>
                  <div className="mt-0.5 font-medium text-slate-900">
                    {activeSelection.profile.permitType} ·{' '}
                    {activeSelection.profile.coatingSystem !== 'N/A'
                      ? activeSelection.profile.coatingSystem
                      : 'Sin recubrimiento'}{' '}
                    {activeSelection.profile.ndtMetodo
                      ? `· END: ${activeSelection.profile.ndtMetodo}`
                      : ''}
                  </div>
                </div>
              </div>

              <div>
                <div className="flex items-center gap-1.5 font-bold text-slate-900">
                  <ShieldCheck className="h-3.5 w-3.5 text-amber-700" />
                  <span>Controles SIHO-A y Ambiente</span>
                </div>
                <p className="mt-1 leading-relaxed text-slate-700">
                  {activeSelection.profile.controlesSihoAmbiente}
                </p>
              </div>

              <div>
                <div className="flex items-center gap-1.5 font-bold text-slate-900">
                  <Wrench className="h-3.5 w-3.5 text-sky-700" />
                  <span>Materiales y Equipos Base</span>
                </div>
                <p className="mt-1 leading-relaxed text-slate-700">
                  {activeSelection.profile.materialesEquiposBase}
                </p>
              </div>

              <div>
                <div className="font-bold text-slate-900">Secuencia Ejecutiva Paso a Paso</div>
                <ol className="mt-1.5 space-y-1 text-slate-700">
                  {activeSelection.profile.stepsPreview.map((step, idx) => (
                    <li key={idx} className="leading-relaxed">
                      <span className="font-mono font-bold text-sky-800">{idx + 1}.</span> {step}
                    </li>
                  ))}
                </ol>
              </div>
            </div>

            {/* Inspection & Test Plan (PIE) */}
            <div className="border-t border-slate-200 pt-3.5">
              <div className="mb-2 text-xs font-bold text-slate-900">
                Plan de Inspección y Ensayo (PIE) — Cap. {activeSelection.chapter.codigo}
              </div>
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full border-collapse text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                      <th className="px-2.5 py-1.5">Parámetro</th>
                      <th className="px-2.5 py-1.5">Criterio</th>
                      <th className="px-2.5 py-1.5">Frecuencia</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {activeSelection.profile.pieMatrix.map((row) => (
                      <tr key={row.code}>
                        <td className="px-2.5 py-1.5 font-medium text-slate-900">
                          <span className="font-mono text-[10px] font-bold text-sky-800">
                            {row.code}
                          </span>{' '}
                          {row.parameter}
                        </td>
                        <td className="px-2.5 py-1.5 text-slate-700">{row.acceptanceCriteria}</td>
                        <td className="whitespace-nowrap px-2.5 py-1.5 font-mono text-[10px] text-slate-600">
                          {row.frequency}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Linked Formats & Work Orders */}
            <div className="space-y-2.5 border-t border-slate-200 pt-3.5 text-xs">
              <div className="text-[11px] text-slate-600">
                <strong className="text-slate-900">Formatos de Campo:</strong>{' '}
                <span className="font-mono">
                  {activeSelection.profile.linkedFormatIds.join(' · ')}
                </span>
                {' · '}
                <strong className="text-slate-900">FMT-SGM:</strong>{' '}
                <span className="font-mono">
                  {activeSelection.profile.linkedFmtSgmCodes.join(' · ')}
                </span>
              </div>

              <div>
                <div className="mb-1.5 font-bold text-slate-900">
                  Órdenes de Trabajo Vinculadas en {selectedTank} ({linkedTankWorkOrders.length})
                </div>
                {linkedTankWorkOrders.length === 0 ? (
                  <p className="text-[11px] text-slate-500">
                    Este capítulo se gestiona directamente vía formatos operativos y valuación contractual.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200 rounded-lg border border-slate-200">
                    {linkedTankWorkOrders.map((wo) => {
                      const status = getOrderStatus(fieldStateMap[wo.otCode]);
                      return (
                        <button
                          key={wo.otCode}
                          type="button"
                          onClick={() => onSelectWorkOrder(wo)}
                          className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition-colors hover:bg-sky-50"
                        >
                          <div className="min-w-0">
                            <div className="font-mono text-[11px] font-bold text-sky-800">
                              {wo.otCode} · EDT {wo.edt}
                            </div>
                            <div className="truncate text-xs font-medium text-slate-800">
                              {wo.name}
                            </div>
                          </div>
                          <span className="shrink-0 whitespace-nowrap font-mono text-[11px] font-semibold text-slate-600 tabular-nums">
                            {status} · {wo.hh} HH
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </aside>
        </div>
      )}

      <GtecAdvancedSearchModal
        isOpen={isAdvancedSearchOpen}
        initialQuery={searchQuery}
        selectedTank={selectedTank}
        onChangeTank={setSelectedTank}
        onClose={() => setIsAdvancedSearchOpen(false)}
        onSelectInViewer={(chapterCode, partidaCode) => {
          setSubTab('catalogo_detalle');
          setChapterFilter(chapterCode);
          setSearchQuery('');
          setCollapsedChapters((prev) => ({ ...prev, [chapterCode]: false }));
          if (partidaCode) {
            setSelectedPartidaCode(partidaCode);
          } else {
            const firstItem = COMPUTOS_METRICOS_CHAPTERS.find((c) => c.codigo === chapterCode)?.items[0];
            if (firstItem) setSelectedPartidaCode(firstItem.codigo);
          }
        }}
        onDownloadStructuredPdf={(chapterCode, partidaCode) => {
          handleDownloadPiePacket(chapterCode, partidaCode);
        }}
        onLaunchFormats={(target) => onLaunchFormats(target)}
        onOpenApi653Calculator={onOpenApi653Calculator}
        onOpenPdfDocs={onOpenPdfDocs}
      />
    </div>
  );
}
