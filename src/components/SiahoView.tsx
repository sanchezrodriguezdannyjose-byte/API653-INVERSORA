import { useMemo, useState } from 'react';
import { ShieldAlert, HardHat, Search, ArrowUpRight } from 'lucide-react';
import {
  ACTIVITY_ARCHETYPES,
  ActivityArchetype,
  SIAHO_PROTOCOLS,
  TankId,
} from '../data/activitiesData';

interface SiahoViewProps {
  onSelectArchetype: (arch: ActivityArchetype, tank?: TankId) => void;
}

export function SiahoView({ onSelectArchetype }: SiahoViewProps) {
  const [permitFilter, setPermitFilter] = useState<string>('Todos');
  const [query, setQuery] = useState<string>('');

  const permitTypes = useMemo(() => {
    const unique = Array.from(new Set(ACTIVITY_ARCHETYPES.map((a) => a.permitType)));
    return ['Todos', ...unique];
  }, []);

  const filteredArchetypes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ACTIVITY_ARCHETYPES.filter((a) => {
      if (permitFilter !== 'Todos' && a.permitType !== permitFilter) return false;
      if (!q) return true;
      return (
        a.code.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        a.limitesSiaho.toLowerCase().includes(q) ||
        a.eppEspecializado.toLowerCase().includes(q) ||
        a.permitType.toLowerCase().includes(q)
      );
    });
  }, [permitFilter, query]);

  return (
    <div className="min-w-0 space-y-6">
      {/* Critical protocol banner */}
      <section className="min-w-0 rounded-lg border border-amber-300 bg-amber-50 p-5">
        <div className="flex items-start gap-3">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-800" />
          <div className="min-w-0">
            <h2 className="text-sm font-bold uppercase tracking-wide text-amber-950">
              Protocolo Crítico Obligatorio de Seguridad SIAHO (API 2015 / OSHA 1910.147)
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-amber-950">
              {SIAHO_PROTOCOLS.protocoloCritico}
            </p>
          </div>
        </div>
      </section>

      {/* A. Medidas Preventivas + B. EPP Basico */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="sgm-card overflow-hidden">
          <div className="sgm-section-header">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                A. Medidas Preventivas y Control de Riesgos
              </h3>
              <p className="mt-0.5 text-xs text-slate-600">
                Controles mandatorios por tipo de peligro operacional en campo
              </p>
            </div>
          </div>
          <div className="divide-y divide-slate-200">
            {SIAHO_PROTOCOLS.medidasPreventivas.map((item) => (
              <div key={item.titulo} className="px-4 py-3.5 sm:px-5">
                <div className="text-xs font-bold text-slate-900">{item.titulo}</div>
                <p className="mt-1 text-xs leading-relaxed text-slate-700">{item.detalle}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="sgm-card overflow-hidden">
          <div className="sgm-section-header">
            <div>
              <div className="flex items-center gap-2">
                <HardHat className="h-4 w-4 text-sky-700" />
                <h3 className="text-sm font-bold text-slate-900">
                  B. Equipo de Protección Personal (EPP) Básico Obligatorio
                </h3>
              </div>
              <p className="mt-0.5 text-xs text-slate-600">
                Dotación mínima requerida para ingreso permanente al área de tanques
              </p>
            </div>
          </div>
          <div className="divide-y divide-slate-200">
            {SIAHO_PROTOCOLS.eppBasico.map((item) => (
              <div
                key={item.zona}
                className="grid grid-cols-1 gap-1 px-4 py-3 sm:grid-cols-[130px_1fr] sm:items-baseline sm:gap-3 sm:px-5"
              >
                <div className="text-xs font-bold text-slate-900">{item.zona}</div>
                <div className="text-xs leading-relaxed text-slate-700">{item.detalle}</div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* C. EPP Especializado por Actividad Critica */}
      <section className="sgm-card overflow-hidden">
        <div className="sgm-section-header">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              C. EPP Especializado por Actividad Crítica
            </h3>
            <p className="mt-0.5 text-xs text-slate-600">
              Protección específica adicional según exposición química, térmica, abrasiva o altura
            </p>
          </div>
        </div>
        <div className="divide-y divide-slate-200">
          {SIAHO_PROTOCOLS.eppEspecializado.map((item) => (
            <div
              key={item.actividad}
              className="grid grid-cols-1 gap-1 px-4 py-3.5 sm:px-5 md:grid-cols-[240px_1fr] md:gap-4"
            >
              <div className="text-xs font-bold text-slate-900">{item.actividad}</div>
              <div className="text-xs leading-relaxed text-slate-700">{item.detalle}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Filterable Matrix of LEL/O2/H2S/CO Limits & Permits across all 28 activities */}
      <section className="sgm-card overflow-hidden print:overflow-visible">
        <div className="sgm-section-header">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900">
              Matriz de Permisología SIAHO, Límites Atmosféricos y EPP por Actividad ({ACTIVITY_ARCHETYPES.length} Actividades)
            </h3>
            <p className="mt-0.5 text-xs text-slate-600">
              Seleccione cualquier fila para abrir su formato normativo y protocolo de Nivel II
            </p>
          </div>
          <div className="no-print flex w-full flex-wrap items-center gap-2 lg:w-auto">
            <div className="relative w-full sm:w-60">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar límite, gas, EPP o código..."
                className="sgm-input pl-8"
              />
            </div>
          </div>
        </div>

        {/* Permit filter bar */}
        <div className="no-print flex flex-wrap items-center gap-1.5 border-b border-slate-200 bg-slate-50 px-4 py-2.5 sm:px-5">
          <span className="mr-1 text-xs font-semibold text-slate-600">Tipo de Permiso:</span>
          {permitTypes.map((pt) => (
            <button
              key={pt}
              type="button"
              onClick={() => setPermitFilter(pt)}
              className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                permitFilter === pt
                  ? 'border-sky-700 bg-sky-700 text-white'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              {pt}
            </button>
          ))}
        </div>

        <div className="overflow-x-auto print:overflow-visible">
          <table className="w-full min-w-[820px] border-collapse text-left text-xs print:min-w-0 print:text-[10px]">
            <thead>
              <tr className="sgm-table-head">
                <th className="px-4 py-2.5">Código / EDT</th>
                <th className="px-4 py-2.5">Actividad</th>
                <th className="px-4 py-2.5">Permiso SIAHO</th>
                <th className="px-4 py-2.5">Límites Atmosféricos y Control</th>
                <th className="px-4 py-2.5">EPP Especializado</th>
                <th className="no-print px-4 py-2.5 text-right">Ficha</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredArchetypes.map((arch) => (
                <tr
                  key={arch.code}
                  onClick={() => onSelectArchetype(arch)}
                  className="cursor-pointer transition-colors hover:bg-sky-50/50"
                >
                  <td className="whitespace-nowrap px-4 py-3 font-mono font-semibold text-slate-900 tabular-nums">
                    {arch.code} · {arch.edt}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-900">{arch.shortName}</td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <span
                      className={`font-semibold ${
                        arch.permitType === 'Espacio Confinado'
                          ? 'text-red-700'
                          : arch.permitType === 'Trabajo en Caliente'
                            ? 'text-amber-700'
                            : arch.permitType === 'Trabajo en Altura'
                              ? 'text-indigo-700'
                              : 'text-sky-700'
                      }`}
                    >
                      {arch.permitType}
                    </span>
                    <div className="font-mono text-[11px] text-slate-500">
                      PT-XXXX-{arch.permitCodeSuffix}
                    </div>
                  </td>
                  <td className="max-w-xs px-4 py-3 leading-relaxed text-slate-700">
                    {arch.limitesSiaho}
                  </td>
                  <td className="max-w-sm px-4 py-3 leading-relaxed text-slate-700">
                    {arch.eppEspecializado}
                  </td>
                  <td className="no-print whitespace-nowrap px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectArchetype(arch);
                      }}
                      className="inline-flex items-center gap-1 font-semibold text-sky-700 hover:text-sky-900"
                    >
                      Abrir <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
              {filteredArchetypes.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-500">
                    No se encontraron actividades para el filtro aplicado.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
