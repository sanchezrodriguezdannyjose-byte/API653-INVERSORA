import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Search, X } from 'lucide-react';
import {
  ActivityArchetype,
  INSTITUTIONAL_META,
  TankId,
  WorkOrder,
} from '../data/activitiesData';
import {
  FieldStateMap,
  evaluateOrderExpiry48h,
  getOrderStatus,
} from '../types/fieldState';
import { resolveMm001Binding } from '../data/mmMantApi001Catalog';

interface GlobalOrderSearchBarProps {
  workOrders: WorkOrder[];
  archetypes: ActivityArchetype[];
  fieldStateMap: FieldStateMap;
  isProgramStarted?: boolean;
  onSelectWorkOrder: (wo: WorkOrder) => void;
  onOpenScheduleWithFilter?: () => void;
}

export function GlobalOrderSearchBar({
  workOrders,
  archetypes,
  fieldStateMap,
  isProgramStarted = true,
  onSelectWorkOrder,
  onOpenScheduleWithFilter,
}: GlobalOrderSearchBarProps) {
  const [query, setQuery] = useState('');
  const [tankFilter, setTankFilter] = useState<'Todos' | TankId>('Todos');
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const archetypeByCode = useMemo(() => {
    const map = new Map<string, ActivityArchetype>();
    archetypes.forEach((a) => map.set(a.code, a));
    return map;
  }, [archetypes]);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        inputRef.current?.blur();
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsOpen(true);
        inputRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const normalizedQuery = query.trim().toLowerCase();

  const matches = useMemo(() => {
    if (!normalizedQuery && tankFilter === 'Todos') return [];
    return workOrders.filter((wo) => {
      if (tankFilter !== 'Todos' && wo.tank !== tankFilter) return false;
      if (!normalizedQuery) return true;
      const arch = archetypeByCode.get(wo.archetypeCode);
      const mm = resolveMm001Binding(wo.archetypeCode, {
        phaseId: wo.phaseId,
        modality: wo.modality,
        name: wo.name,
        mmSystemGroup: wo.mmSystemGroup,
        mmProgramCodes: wo.mmProgramCodes,
        mmFrequencyCode: wo.mmFrequencyCode,
      });
      return (
        wo.otCode.toLowerCase().includes(normalizedQuery) ||
        wo.tank.toLowerCase().includes(normalizedQuery) ||
        wo.name.toLowerCase().includes(normalizedQuery) ||
        wo.edt.toLowerCase().includes(normalizedQuery) ||
        wo.modality.toLowerCase().includes(normalizedQuery) ||
        wo.norma.toLowerCase().includes(normalizedQuery) ||
        (arch?.shortName.toLowerCase().includes(normalizedQuery) ?? false) ||
        mm.mmProgramCodes.some((c) => c.toLowerCase().includes(normalizedQuery)) ||
        mm.mmSystemGroup.toLowerCase().includes(normalizedQuery) ||
        mm.mmSopSection.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [workOrders, archetypeByCode, normalizedQuery, tankFilter]);

  const showResults = isOpen && (normalizedQuery.length > 0 || tankFilter !== 'Todos');

  const handleClear = () => {
    setQuery('');
    setTankFilter('Todos');
    setIsOpen(false);
  };

  return (
    <div ref={containerRef} className="relative min-w-0 w-full">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        {/* Global Search Input */}
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onFocus={() => setIsOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setIsOpen(true);
            }}
            placeholder="Buscar OT (OT-2303-P15), descripción o tanque (T-2303, T-2208, T-2209)..."
            aria-label="Búsqueda global de órdenes de trabajo por código OT, descripción o ID de tanque"
            className="h-9 w-full rounded-lg border border-slate-300 bg-slate-50 pl-9 pr-9 text-xs text-slate-900 placeholder:text-slate-500 focus:border-sky-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-600/20"
          />
          {(query.length > 0 || tankFilter !== 'Todos') && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Limpiar búsqueda global"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Tank ID Quick Filter Segmented Control */}
        <div className="flex shrink-0 flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          {(['Todos', ...INSTITUTIONAL_META.tanques] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                setTankFilter(t);
                if (t !== 'Todos' || query.trim().length > 0) {
                  setIsOpen(true);
                }
              }}
              className={`whitespace-nowrap rounded-md px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors ${
                tankFilter === t
                  ? 'bg-sky-700 text-white shadow-sm'
                  : 'text-slate-700 hover:bg-white hover:text-slate-900'
              }`}
            >
              {t === 'Todos' ? 'Todos' : t}
            </button>
          ))}
        </div>
      </div>

      {/* Contained Live Search Results Dropdown */}
      {showResults && (
        <div className="absolute left-0 right-0 top-full z-40 mt-1.5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3.5 py-2 text-xs">
            <span className="font-semibold text-slate-700 tabular-nums">
              {matches.length} {matches.length === 1 ? 'orden encontrada' : 'órdenes encontradas'}
              {tankFilter !== 'Todos' ? ` en ${tankFilter}` : ''}
            </span>
            <div className="flex items-center gap-3">
              {onOpenScheduleWithFilter && (
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onOpenScheduleWithFilter();
                  }}
                  className="inline-flex items-center gap-1 font-semibold text-sky-700 hover:text-sky-900"
                >
                  <span>Abrir Módulo OT</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="font-semibold text-slate-500 hover:text-slate-800"
              >
                Cerrar
              </button>
            </div>
          </div>

          {matches.length === 0 ? (
            <div className="px-4 py-6 text-center text-xs text-slate-600">
              No se encontraron órdenes de trabajo que coincidan con{' '}
              <strong className="text-slate-900">
                {query.trim() ? `"${query.trim()}"` : tankFilter}
              </strong>
              .
            </div>
          ) : (
            <div className="max-h-[55vh] divide-y divide-slate-100 overflow-y-auto overflow-x-hidden">
              {matches.slice(0, 30).map((wo) => {
                const state = fieldStateMap[wo.otCode];
                const st = getOrderStatus(state);
                const exp48 = evaluateOrderExpiry48h(wo, state, new Date(), isProgramStarted);
                const statusColor =
                  st === 'Completada'
                    ? 'text-emerald-700'
                    : st === 'En Ejecución'
                      ? 'text-sky-700'
                      : 'text-slate-500';
                return (
                  <button
                    key={wo.otCode}
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      onSelectWorkOrder(wo);
                    }}
                    className={`flex w-full items-start justify-between gap-3 px-3.5 py-2.5 text-left transition-colors ${
                      exp48.isExpiringUnder48h
                        ? 'border-l-4 border-l-red-600 bg-red-50/80 hover:bg-red-100/75'
                        : 'hover:bg-sky-50/50'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span
                          className={`font-mono font-bold ${
                            exp48.isExpiringUnder48h ? 'text-red-800' : 'text-sky-700'
                          }`}
                        >
                          {wo.otCode}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className="font-mono font-semibold text-slate-800">{wo.tank}</span>
                        <span className="text-slate-300">·</span>
                        <span className="font-mono text-[11px] text-slate-500">EDT {wo.edt}</span>
                        <span className="text-slate-300">·</span>
                        <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-indigo-800">
                          {resolveMm001Binding(wo.archetypeCode, {
                            phaseId: wo.phaseId,
                            modality: wo.modality,
                            name: wo.name,
                            mmSystemGroup: wo.mmSystemGroup,
                            mmProgramCodes: wo.mmProgramCodes,
                            mmFrequencyCode: wo.mmFrequencyCode,
                          }).mmProgramCodes[0]}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className={`font-semibold ${statusColor}`}>{st}</span>
                        {exp48.isExpiringUnder48h && (
                          <span className="rounded bg-red-600 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white tabular-nums">
                            {exp48.urgencyLabel}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 truncate text-xs font-medium text-slate-900">
                        {wo.name}
                      </div>
                    </div>

                    <div className="shrink-0 text-right font-mono text-[11px] text-slate-600 tabular-nums">
                      <div>{wo.hh} HH</div>
                      <div className="text-slate-400">{wo.modality}</div>
                    </div>
                  </button>
                );
              })}
              {matches.length > 30 && (
                <div className="bg-slate-50 px-3.5 py-2 text-center text-[11px] text-slate-600">
                  Mostrando las primeras 30 coincidencias de {matches.length}. Refine su código OT o
                  tanque.
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
