import { Fragment, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Filter,
  Search,
} from 'lucide-react';
import { ActivityArchetype, Modality, TankId } from '../../data/activitiesData';
import { ChapterAlignmentRow } from '../../utils/computosAlignmentEngine';
import { NEW_PARTIDA_YELLOW_BG } from '../../utils/livePartidasCatalog';

interface ComputosScopeAlignmentPanelProps {
  context: 'programa' | 'planificacion' | 'ordenes';
  chapterRows: ChapterAlignmentRow[];
  totalPartidas: number;
  basePartidasCount: number;
  newPartidasCount: number;
  totalArchetypes: number;
  coveredArchetypesCount: number;
  totalWorkOrders: number;
  totalHh: number;
  activeChapterFilter?: string;
  onApplyChapterFilter?: (chapterCode: string) => void;
  onSelectArchetype?: (arch: ActivityArchetype, tank?: TankId) => void;
  onOpenComputosModule?: () => void;
}

const CONTEXT_LABELS: Record<ComputosScopeAlignmentPanelProps['context'], { title: string; filterLabel: string }> = {
  programa: {
    title: 'Alineación del Programa con Cómputos Métricos y Partidas Documentadas (6.1–6.20)',
    filterLabel: 'Filtrar Programa',
  },
  planificacion: {
    title: 'Matriz de Alcance: Cómputos Métricos (6.1–6.20) ↔ Estructura EDT y Planificación',
    filterLabel: 'Filtrar EDT',
  },
  ordenes: {
    title: 'Trazabilidad de Órdenes de Trabajo contra Cómputos Métricos (6.1–6.20)',
    filterLabel: 'Filtrar OT',
  },
};

export function ComputosScopeAlignmentPanel({
  context,
  chapterRows,
  totalPartidas,
  basePartidasCount,
  newPartidasCount,
  totalArchetypes,
  coveredArchetypesCount,
  totalWorkOrders,
  totalHh,
  activeChapterFilter = 'Todos',
  onApplyChapterFilter,
  onSelectArchetype,
  onOpenComputosModule,
}: ComputosScopeAlignmentPanelProps) {
  const [search, setSearch] = useState('');
  const [modalityFilter, setModalityFilter] = useState<'Todas' | Modality>('Todas');
  const [expandedCode, setExpandedCode] = useState<string | null>(null);

  const meta = CONTEXT_LABELS[context];

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return chapterRows.filter((row) => {
      if (modalityFilter !== 'Todas' && row.modality !== modalityFilter) return false;
      if (!q) return true;
      return (
        row.codigo.toLowerCase().includes(q) ||
        row.titulo.toLowerCase().includes(q) ||
        row.normasAplicables.toLowerCase().includes(q) ||
        row.archetypeCodes.some((c) => c.toLowerCase().includes(q)) ||
        row.partidas.some(
          (p) =>
            p.codigo.toLowerCase().includes(q) ||
            p.descripcion.toLowerCase().includes(q)
        )
      );
    });
  }, [chapterRows, modalityFilter, search]);

  return (
    <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
      <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-3.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-slate-900">{meta.title}</h3>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-600 tabular-nums">
            <span>
              <strong className="font-semibold text-slate-900">{chapterRows.length}</strong> capítulos
            </span>
            <span className="text-slate-300" aria-hidden="true">|</span>
            <span>
              <strong className="font-semibold text-slate-900">{totalPartidas}</strong> partidas ({basePartidasCount} base
              {newPartidasCount > 0 ? ` + ${newPartidasCount} nuevas EETT` : ''})
            </span>
            <span className="text-slate-300" aria-hidden="true">|</span>
            <span>
              <strong className="font-semibold text-slate-900">
                {coveredArchetypesCount}/{totalArchetypes}
              </strong>{' '}
              act. maestras alineadas
            </span>
            <span className="text-slate-300" aria-hidden="true">|</span>
            <span>
              <strong className="font-semibold text-slate-900">{totalWorkOrders}</strong> OT ·{' '}
              <strong className="font-semibold text-slate-900">
                {totalHh.toLocaleString('es-VE')}
              </strong>{' '}
              HH
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar 6.3, partida, P15, API..."
              className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
            />
          </div>
          <select
            value={modalityFilter}
            onChange={(e) => setModalityFilter(e.target.value as 'Todas' | Modality)}
            aria-label="Filtrar capítulos por modalidad"
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-sky-600 focus:outline-none"
          >
            <option value="Todas">Todas Modalidades</option>
            <option value="Preventivo">Preventivo</option>
            <option value="Predictivo">Predictivo</option>
          </select>
          {onOpenComputosModule && (
            <button
              type="button"
              onClick={onOpenComputosModule}
              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-sky-600 hover:text-sky-700 whitespace-nowrap"
            >
              <span>Abrir Cómputos</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[860px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-600">
              <th className="w-10 px-2.5 py-2.5 text-center" aria-label="Expandir" />
              <th className="px-3 py-2.5">Cap. / Alcance Documentado</th>
              <th className="px-3 py-2.5">Modalidad · Permiso</th>
              <th className="px-3 py-2.5 text-center">Partidas</th>
              <th className="px-3 py-2.5">Actividades Maestras</th>
              <th className="px-3 py-2.5 text-right">OT · HH</th>
              <th className="px-3 py-2.5 text-center">Avance</th>
              {onApplyChapterFilter && (
                <th className="px-3 py-2.5 text-right">Acción</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredRows.map((row) => {
              const isExpanded = expandedCode === row.codigo;
              const isActiveFilter = activeChapterFilter === row.codigo;
              return (
                <Fragment key={row.codigo}>
                  <tr
                    onClick={() =>
                      setExpandedCode((curr) => (curr === row.codigo ? null : row.codigo))
                    }
                    className={`cursor-pointer transition-colors ${
                      isActiveFilter ? 'bg-sky-50/80' : 'hover:bg-slate-50/80'
                    }`}
                  >
                    <td className="px-2.5 py-2.5 text-center text-slate-500">
                      {isExpanded ? (
                        <ChevronDown className="mx-auto h-3.5 w-3.5 text-sky-700" />
                      ) : (
                        <ChevronRight className="mx-auto h-3.5 w-3.5" />
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-semibold text-slate-900">
                        <span className="mr-1.5 font-mono font-bold text-sky-800">
                          Cap. {row.codigo}
                        </span>
                        {row.tituloCorto}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {row.normasAplicables}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-slate-700">
                      <span className="font-semibold">{row.modality}</span>
                      <span className="mx-1 text-slate-300" aria-hidden="true">·</span>
                      <span className="text-[11px] text-slate-600">{row.permitType}</span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-center font-mono tabular-nums">
                      <span className="font-bold text-slate-900">{row.partidas.length}</span>
                      {row.newPartidaCodes.length > 0 && (
                        <span className="ml-1 text-[10px] font-bold text-amber-800">
                          (+{row.newPartidaCodes.length})
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap gap-1">
                        {row.archetypes.map((arch) => (
                          <button
                            key={arch.code}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectArchetype?.(arch);
                            }}
                            title={`${arch.code}: ${arch.name}`}
                            className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-sky-800 hover:border-sky-600 hover:bg-sky-50"
                          >
                            {arch.code}
                          </button>
                        ))}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums text-slate-800">
                      <div className="font-semibold">{row.workOrdersCount} OT</div>
                      <div className="text-[10.5px] text-slate-500">
                        {row.totalHh.toLocaleString('es-VE')} HH
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-center font-mono tabular-nums text-slate-700">
                      {row.progressPct}%
                    </td>
                    {onApplyChapterFilter && (
                      <td className="whitespace-nowrap px-3 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onApplyChapterFilter(
                              isActiveFilter ? 'Todos' : row.codigo
                            );
                          }}
                          className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
                            isActiveFilter
                              ? 'bg-sky-700 text-white hover:bg-sky-800'
                              : 'border border-slate-300 bg-white text-slate-700 hover:border-sky-600 hover:text-sky-700'
                          }`}
                        >
                          <Filter className="h-3 w-3" />
                          <span>{isActiveFilter ? 'Quitar' : meta.filterLabel}</span>
                        </button>
                      </td>
                    )}
                  </tr>

                  {isExpanded && (
                    <tr className="bg-slate-50/70">
                      <td colSpan={onApplyChapterFilter ? 8 : 7} className="px-4 py-3">
                        <div className="mb-2 flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-700">
                          <span>
                            Partidas documentadas del Capítulo {row.codigo} ({row.partidas.length} ítems)
                          </span>
                          <span className="font-mono text-slate-500">
                            {row.titulo}
                          </span>
                        </div>
                        <div className="overflow-x-auto rounded border border-slate-200 bg-white">
                          <table className="w-full text-left text-[11.5px]">
                            <thead className="border-b border-slate-200 bg-slate-50 text-[10.5px] font-bold uppercase text-slate-600">
                              <tr>
                                <th className="px-2.5 py-1.5">Código</th>
                                <th className="px-2.5 py-1.5">Descripción de la partida</th>
                                <th className="px-2.5 py-1.5 text-right">Cant.</th>
                                <th className="px-2.5 py-1.5 text-center">Unid.</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {row.partidas.map((p) => {
                                const isNew = row.newPartidaCodes.includes(p.codigo);
                                return (
                                  <tr
                                    key={p.codigo}
                                    className={isNew ? NEW_PARTIDA_YELLOW_BG : ''}
                                  >
                                    <td className="whitespace-nowrap px-2.5 py-1.5 font-mono font-bold text-sky-800">
                                      {p.codigo}
                                      {isNew && (
                                        <span className="ml-1.5 font-sans text-[10px] font-bold text-amber-900">
                                          (Nueva)
                                        </span>
                                      )}
                                    </td>
                                    <td className="px-2.5 py-1.5 text-slate-800">
                                      {p.descripcion}
                                    </td>
                                    <td className="whitespace-nowrap px-2.5 py-1.5 text-right font-mono font-semibold tabular-nums text-slate-900">
                                      {p.cantidad.toLocaleString('es-VE')}
                                    </td>
                                    <td className="whitespace-nowrap px-2.5 py-1.5 text-center text-slate-600">
                                      {p.unidad}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
            {filteredRows.length === 0 && (
              <tr>
                <td
                  colSpan={onApplyChapterFilter ? 8 : 7}
                  className="px-4 py-8 text-center text-xs text-slate-500"
                >
                  No se encontraron capítulos o partidas con ese criterio de búsqueda.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
