import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calculator,
  ChevronRight,
  Download,
  FileText,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { INSTITUTIONAL_META, TANK_INFO, TankId } from '../../data/activitiesData';
import {
  COMPUTOS_DOCUMENT_META,
  COMPUTOS_METRICOS_CHAPTERS,
} from '../../data/computosMetricosData';
import {
  GTEC_SEARCH_CATEGORY_LABELS,
  GtecSearchCategory,
  GtecSearchEntry,
  getGtecDocumentSearchIndex,
  searchGtecDocument,
} from '../../data/gtecDocumentSearchIndex';
import { StepId } from '../../utils/api653CalculatorEngine';
import { Api653CalculatorContextTarget } from '../../utils/api653SystemIntegration';

interface GtecAdvancedSearchModalProps {
  isOpen: boolean;
  initialQuery?: string;
  selectedTank: TankId;
  onChangeTank: (tank: TankId) => void;
  onClose: () => void;
  onSelectInViewer: (chapterCode: string, partidaCode?: string) => void;
  onDownloadStructuredPdf: (chapterCode: string, partidaCode?: string) => void;
  onLaunchFormats: (target: {
    tank: TankId;
    chapterCode: string;
    partidaCode?: string;
  }) => void;
  onOpenApi653Calculator: (target?: Api653CalculatorContextTarget) => void;
  onOpenPdfDocs: () => void;
}

const SUGGESTED_QUERIES = [
  't_min',
  'Caja de vacío',
  'Sistema 14B',
  'Prueba hidrostática',
  'LOTO',
  'Cloruros',
  'Asentamiento',
  'Torque',
  'RACDA',
  'SENCAMER',
];

const CALC_STEP_BY_CHAPTER = new Map<string, StepId>([
  ['6.10', 2],
  ['6.11', 2],
  ['6.12', 4],
  ['6.14', 1],
  ['6.15', 3],
  ['6.16', 4],
]);

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function HighlightedText({ text, query }: { text: string; query: string }) {
  const terms = query
    .trim()
    .split(/\s+/)
    .filter((t) => t.length >= 2);
  if (terms.length === 0) return <>{text}</>;

  const pattern = new RegExp(`(${terms.map(escapeRegExp).join('|')})`, 'gi');
  const parts = text.split(pattern);
  return (
    <>
      {parts.map((part, idx) => {
        const isMatch = terms.some((t) => part.toLowerCase() === t.toLowerCase());
        return isMatch ? (
          <mark
            key={idx}
            className="rounded-sm bg-amber-200/80 px-0.5 font-semibold text-slate-950"
          >
            {part}
          </mark>
        ) : (
          <span key={idx}>{part}</span>
        );
      })}
    </>
  );
}

export function GtecAdvancedSearchModal({
  isOpen,
  initialQuery = '',
  selectedTank,
  onChangeTank,
  onClose,
  onSelectInViewer,
  onDownloadStructuredPdf,
  onLaunchFormats,
  onOpenApi653Calculator,
  onOpenPdfDocs,
}: GtecAdvancedSearchModalProps) {
  const [query, setQuery] = useState<string>(initialQuery);
  const [category, setCategory] = useState<GtecSearchCategory | 'todos'>('todos');
  const [chapterFilter, setChapterFilter] = useState<string>('Todos');
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (initialQuery) setQuery(initialQuery);
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 40);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, initialQuery, onClose]);

  const totalIndexSize = useMemo(() => getGtecDocumentSearchIndex().length, []);

  const queryMatchesAllCategories = useMemo(
    () => searchGtecDocument(query, { category: 'todos', chapterCode: chapterFilter }),
    [query, chapterFilter]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<GtecSearchCategory, number> = {
      procedimiento: 0,
      actividad: 0,
      calculo: 0,
      siho: 0,
      pie: 0,
      materiales_pintura: 0,
      documento_general: 0,
    };
    queryMatchesAllCategories.forEach((entry) => {
      counts[entry.category] += 1;
    });
    return counts;
  }, [queryMatchesAllCategories]);

  const results = useMemo(() => {
    if (category === 'todos') return queryMatchesAllCategories;
    return queryMatchesAllCategories.filter((entry) => entry.category === category);
  }, [queryMatchesAllCategories, category]);

  const activeEntry: GtecSearchEntry | null = useMemo(() => {
    if (results.length === 0) return null;
    if (selectedEntryId) {
      const found = results.find((r) => r.id === selectedEntryId);
      if (found) return found;
    }
    return results[0];
  }, [results, selectedEntryId]);

  if (!isOpen) return null;

  const activeCalcStep = activeEntry?.chapterCode
    ? CALC_STEP_BY_CHAPTER.get(activeEntry.chapterCode)
    : undefined;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="gtec-adv-search-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-2.5 backdrop-blur-[2px] sm:p-5"
    >
      <div className="flex h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-slate-300 bg-white shadow-2xl">
        {/* Top Modal Header with Clear Close Button */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-900 px-4 py-3 text-white sm:px-5">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-300">
              {COMPUTOS_DOCUMENT_META.codigoDocumento} ({COMPUTOS_DOCUMENT_META.revision}) ·{' '}
              {totalIndexSize} Registros Indexados
            </div>
            <h2
              id="gtec-adv-search-title"
              className="truncate text-sm font-bold tracking-tight text-white sm:text-base"
            >
              Búsqueda Avanzada en Todo el Documento (Procedimientos, Actividades, Cálculos, SIHO-A y PIE)
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-600 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:border-rose-400 hover:bg-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <X className="h-4 w-4" />
            Cerrar
          </button>
        </header>

        {/* Search Input + Quick Topic Chips + Filters */}
        <div className="space-y-3 border-b border-slate-200 bg-slate-50 px-4 py-3.5 sm:px-5">
          <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-12">
            <div className="relative lg:col-span-6">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                ref={inputRef}
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSelectedEntryId(null);
                }}
                placeholder="Buscar en todo el documento: procedimientos, cálculos, SIHO-A, partidas 6.1–6.20, normas..."
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
              />
            </div>

            <div className="lg:col-span-3">
              <select
                aria-label="Filtrar búsqueda por capítulo"
                value={chapterFilter}
                onChange={(e) => {
                  setChapterFilter(e.target.value);
                  setSelectedEntryId(null);
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-sky-600 focus:outline-none"
              >
                <option value="Todos">Todos los capítulos y secciones generales</option>
                {COMPUTOS_METRICOS_CHAPTERS.map((chap) => (
                  <option key={chap.codigo} value={chap.codigo}>
                    Cap. {chap.codigo} — {chap.titulo}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 lg:col-span-3">
              <select
                aria-label="Tanque activo para formatos PDF"
                value={selectedTank}
                onChange={(e) => onChangeTank(e.target.value as TankId)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-xs font-semibold text-slate-900 focus:border-sky-600 focus:outline-none"
              >
                {INSTITUTIONAL_META.tanques.map((t) => (
                  <option key={t} value={t}>
                    {t} ({TANK_INFO[t].fuelType})
                  </option>
                ))}
              </select>

              {(query.trim() !== '' || category !== 'todos' || chapterFilter !== 'Todos') && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setCategory('todos');
                    setChapterFilter('Todos');
                    setSelectedEntryId(null);
                  }}
                  title="Limpiar búsqueda"
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:border-sky-600 hover:text-sky-700"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Quick Topic Suggestions */}
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="font-semibold text-slate-500">Consultas frecuentes:</span>
            {SUGGESTED_QUERIES.map((topic) => (
              <button
                key={topic}
                type="button"
                onClick={() => {
                  setQuery(topic);
                  setSelectedEntryId(null);
                }}
                className="whitespace-nowrap rounded border border-slate-300 bg-white px-2 py-0.5 font-medium text-slate-700 transition-colors hover:border-sky-600 hover:bg-sky-50 hover:text-sky-800"
              >
                {topic}
              </button>
            ))}
          </div>

          {/* Category Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={() => {
                setCategory('todos');
                setSelectedEntryId(null);
              }}
              className={`whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors tabular-nums ${
                category === 'todos'
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-300 bg-white text-slate-700 hover:border-sky-600'
              }`}
            >
              Todo ({queryMatchesAllCategories.length})
            </button>

            {(Object.keys(GTEC_SEARCH_CATEGORY_LABELS) as GtecSearchCategory[]).map((catKey) => (
              <button
                key={catKey}
                type="button"
                onClick={() => {
                  setCategory(catKey);
                  setSelectedEntryId(null);
                }}
                className={`whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors tabular-nums ${
                  category === catKey
                    ? 'bg-sky-700 text-white'
                    : 'border border-slate-300 bg-white text-slate-700 hover:border-sky-600 hover:text-sky-800'
                }`}
              >
                {GTEC_SEARCH_CATEGORY_LABELS[catKey]} ({categoryCounts[catKey]})
              </button>
            ))}
          </div>
        </div>

        {/* Main Split Body: Results List + Full Detail Preview */}
        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
          {/* Left: Scrollable Result List */}
          <div className="min-h-0 overflow-y-auto border-b border-slate-200 lg:col-span-5 lg:border-b-0 lg:border-r">
            {results.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
                <Search className="h-6 w-6 text-slate-400" />
                <p className="text-xs font-semibold text-slate-800">
                  Sin coincidencias para &ldquo;{query}&rdquo;
                </p>
                <p className="text-[11px] text-slate-500">
                  Pruebe con términos técnicos como LOTO, t_min, Sistema 14B, caja de vacío o un número de capítulo.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {results.map((entry) => {
                  const isActive = activeEntry?.id === entry.id;
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => setSelectedEntryId(entry.id)}
                      className={`flex w-full items-start justify-between gap-2 px-4 py-3 text-left transition-colors ${
                        isActive ? 'bg-sky-50' : 'bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <span className="font-mono font-bold text-sky-800">{entry.code}</span>
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                          <span className="font-semibold text-slate-600">
                            {GTEC_SEARCH_CATEGORY_LABELS[entry.category]}
                          </span>
                          {entry.chapterCode && (
                            <>
                              <span aria-hidden="true" className="text-slate-300">
                                ·
                              </span>
                              <span className="font-mono text-slate-500">
                                Cap. {entry.chapterCode}
                              </span>
                            </>
                          )}
                        </div>
                        <div className="text-xs font-bold leading-snug text-slate-900">
                          <HighlightedText text={entry.title} query={query} />
                        </div>
                        <p className="line-clamp-2 text-[11px] leading-relaxed text-slate-600">
                          <HighlightedText text={entry.summary} query={query} />
                        </p>
                      </div>
                      <ChevronRight
                        className={`mt-1 h-4 w-4 shrink-0 ${
                          isActive ? 'text-sky-700' : 'text-slate-300'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Complete Structured Detail Inspection */}
          <div className="min-h-0 overflow-y-auto bg-white p-4 sm:p-5 lg:col-span-7">
            {activeEntry ? (
              <div className="space-y-4">
                <div className="border-b border-slate-200 pb-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                    <span className="font-mono font-bold text-sky-800">{activeEntry.code}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-slate-800">
                      {GTEC_SEARCH_CATEGORY_LABELS[activeEntry.category]}
                    </span>
                    {activeEntry.chapterCode && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">Capítulo {activeEntry.chapterCode}</span>
                      </>
                    )}
                  </div>

                  <h3 className="mt-1.5 text-base font-bold leading-snug text-slate-950">
                    <HighlightedText text={activeEntry.title} query={query} />
                  </h3>
                  <p className="mt-1 text-xs text-slate-600">
                    <HighlightedText text={activeEntry.subtitle} query={query} />
                  </p>
                  {activeEntry.normaRef && (
                    <div className="mt-2 text-[11px] font-medium text-slate-700">
                      <strong className="text-slate-900">Referencia Normativa:</strong>{' '}
                      {activeEntry.normaRef}
                    </div>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap gap-2">
                  {activeEntry.chapterCode && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectInViewer(activeEntry.chapterCode!, activeEntry.partidaCode);
                          onClose();
                        }}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                        Ir en Visor Técnico
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onDownloadStructuredPdf(
                            activeEntry.chapterCode!,
                            activeEntry.partidaCode
                          )
                        }
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-sky-600 hover:text-sky-700"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Formato PDF Oficial ({selectedTank})
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          onLaunchFormats({
                            tank: selectedTank,
                            chapterCode: activeEntry.chapterCode!,
                            partidaCode: activeEntry.partidaCode,
                          });
                          onClose();
                        }}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-sky-800"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        Auto-llenar 10 Formatos
                      </button>
                    </>
                  )}

                  {activeCalcStep !== undefined && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenApi653Calculator({
                          tankId: selectedTank,
                          initialStep: activeCalcStep,
                          sourceLabel: `GTEC ${activeEntry.code}`,
                        });
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-sky-600 hover:text-sky-700"
                    >
                      <Calculator className="h-3.5 w-3.5" />
                      Abrir Calculadora API 653
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={onOpenPdfDocs}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-sky-600 hover:text-sky-700"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Abrir PDF Original
                  </button>
                </div>

                {/* Complete Structured Specifications & Values */}
                <div className="overflow-hidden rounded-lg border border-slate-200">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                        <th className="w-44 px-3 py-2">Sección / Parámetro</th>
                        <th className="px-3 py-2">Contenido Completo del Documento</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {activeEntry.details.map((row, idx) => (
                        <tr key={idx} className="align-top">
                          <td className="bg-slate-50/60 px-3 py-2.5 font-semibold text-slate-800">
                            {row.label}
                          </td>
                          <td className="px-3 py-2.5 leading-relaxed text-slate-800">
                            <HighlightedText text={row.value} query={query} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-500">
                Seleccione un resultado para visualizar el detalle técnico completo.
              </div>
            )}
          </div>
        </div>

        {/* Footer with Clear Close Action */}
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-xs sm:px-5">
          <div className="text-slate-600 tabular-nums">
            Mostrando <strong className="text-slate-900">{results.length}</strong> resultados en todo el documento (Esc para cerrar).
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-4 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-slate-900 hover:bg-slate-900 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
            Cerrar Ventana
          </button>
        </footer>
      </div>
    </div>
  );
}
