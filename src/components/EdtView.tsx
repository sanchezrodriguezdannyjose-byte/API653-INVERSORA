import { Fragment, useState } from 'react';
import { Layers, ArrowUpRight, Wrench, Gauge, Package } from 'lucide-react';
import {
  ACTIVITY_ARCHETYPES,
  ActivityArchetype,
  CONSOLIDATED_HH_ROWS,
  INSTITUTIONAL_META,
  PHASE_GROUPS,
  PHASE_TECH_SPECS,
  TankId,
  WORK_ORDERS,
} from '../data/activitiesData';
import { resolveMm001Binding } from '../data/mmMantApi001Catalog';
import {
  Api653CalculatorContextTarget,
  resolveApi653LinkForArchetype,
} from '../utils/api653SystemIntegration';
import { useComputosAlignment } from '../utils/computosAlignmentEngine';

interface EdtViewProps {
  archetypes?: ActivityArchetype[];
  chapterFilter?: string;
  onChangeChapterFilter?: (chapterCode: string) => void;
  onSelectArchetype: (arch: ActivityArchetype, tank?: TankId) => void;
  onOpenApi653Calculator?: (target: Api653CalculatorContextTarget) => void;
}

export function EdtView({
  archetypes = ACTIVITY_ARCHETYPES,
  chapterFilter: externalChapterFilter,
  onChangeChapterFilter,
  onSelectArchetype,
  onOpenApi653Calculator,
}: EdtViewProps) {
  const [activeSpecIndex, setActiveSpecIndex] = useState<number>(0);
  const [internalChapterFilter, setInternalChapterFilter] = useState<string>('Todos');
  const chapterFilter = externalChapterFilter ?? internalChapterFilter;
  const setChapterFilter = (next: string) => {
    setInternalChapterFilter(next);
    onChangeChapterFilter?.(next);
  };
  const computosAlignment = useComputosAlignment(archetypes, WORK_ORDERS);

  const totalDirectas = CONSOLIDATED_HH_ROWS.reduce((s, r) => s + r.hhDirectas, 0);
  const totalPermObra = CONSOLIDATED_HH_ROWS.reduce((s, r) => s + r.hhPermObra, 0);
  const totalHhBase = CONSOLIDATED_HH_ROWS.reduce((s, r) => s + r.totalHh, 0);

  const selectedSpec = PHASE_TECH_SPECS[activeSpecIndex];

  return (
    <div className="min-w-0 space-y-4">
      {/* Section 1: Tabla Maestro EDT */}
      <section className="sgm-card overflow-hidden print:overflow-visible">
        <div className="sgm-section-header">
          <div>
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-sky-700" />
              <h2 className="text-sm font-bold text-slate-900">
                1. Tabla Maestro: Estructura de Desglose de Trabajo (EDT), Cronograma y HH
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              Planificador:{' '}
              <span className="font-semibold text-slate-900">
                {INSTITUTIONAL_META.planificador}
              </span>{' '}
              · Fases I–VI (EDT 1.1–6.3) alineadas a{' '}
              <span className="font-semibold text-slate-900 tabular-nums">
                {computosAlignment.totalChapters} cap. / {computosAlignment.totalPartidas} partidas
              </span>{' '}
              · Ruta Crítica Base:{' '}
              <span className="font-semibold text-slate-900 tabular-nums">
                {INSTITUTIONAL_META.rutaCriticaBaseDias} días/tanque
              </span>
            </p>
          </div>
          <div className="no-print flex flex-wrap items-center gap-2">
            <select
              value={chapterFilter}
              onChange={(e) => setChapterFilter(e.target.value)}
              aria-label="Filtrar EDT por capítulo de Cómputos Métricos"
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-sky-600 focus:outline-none"
            >
              <option value="Todos">Todos Capítulos (6.1–6.20)</option>
              {computosAlignment.chapters.map((ch) => (
                <option key={ch.codigo} value={ch.codigo}>
                  Cap. {ch.codigo} ({ch.items.length} part.)
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto print:overflow-visible">
          <table className="w-full min-w-[920px] border-collapse text-left text-xs print:min-w-0 print:text-[10px]">
            <thead>
              <tr className="sgm-table-head">
                <th className="px-4 py-2.5">EDT</th>
                <th className="px-4 py-2.5">Fase / Actividad</th>
                <th className="px-4 py-2.5">Norma / Estándar</th>
                <th className="px-4 py-2.5 text-right">Duración</th>
                <th className="px-4 py-2.5">Precedencias</th>
                <th className="px-4 py-2.5">Cuadrilla Asignada</th>
                <th className="px-4 py-2.5 text-right">HH / Tanque</th>
                <th className="no-print px-4 py-2.5 text-right">Orden</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {PHASE_GROUPS.map((phase) => {
                const phaseActivities = archetypes.filter((a) => {
                  if (a.phaseId !== phase.id) return false;
                  if (chapterFilter === 'Todos') return true;
                  return computosAlignment
                    .getArchetypeChapters(a.code, a.phaseId)
                    .includes(chapterFilter);
                });
                if (chapterFilter !== 'Todos' && phaseActivities.length === 0) return null;
                const phaseHhSum = phaseActivities.reduce((acc, a) => acc + a.hh, 0);

                return (
                  <Fragment key={phase.id}>
                    <tr className="bg-slate-100/80 font-bold text-slate-900">
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono tabular-nums">
                        {phase.edt}
                      </td>
                      <td className="px-4 py-2.5">
                        {phase.roman}: {phase.title}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-slate-700">
                        {phase.norma}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums">
                        {phase.daysPerTank} d
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono text-slate-700 tabular-nums">
                        {phase.predecessors}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-slate-700">
                        {phase.cuadrillaBase}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono tabular-nums">
                        {phase.isRoutine ? phaseHhSum : phase.hhPerTankEdt} HH
                      </td>
                      <td className="no-print px-4 py-2.5 text-right text-[11px] font-semibold text-slate-500">
                        {phaseActivities.length} act.
                      </td>
                    </tr>

                    {phaseActivities.map((arch) => (
                      <tr
                        key={arch.code}
                        onClick={() => onSelectArchetype(arch)}
                        className="cursor-pointer transition-colors hover:bg-sky-50/60"
                      >
                        <td className="whitespace-nowrap px-4 py-2.5 pl-7 font-mono text-slate-700 tabular-nums">
                          {arch.edt}
                        </td>
                        <td className="px-4 py-2.5 font-medium text-slate-900">
                          <div>
                            <span className="mr-2 font-mono text-[11px] font-bold text-sky-700">
                              {arch.code}
                            </span>
                            {arch.name}
                          </div>
                          {(() => {
                            const mm = resolveMm001Binding(arch.code, {
                              phaseId: arch.phaseId,
                              modality: arch.modality,
                              name: arch.name,
                              mmSystemGroup: arch.mmSystemGroup,
                              mmProgramCodes: arch.mmProgramCodes,
                              mmFrequencyCode: arch.mmFrequencyCode,
                            });
                            return (
                              <div className="mt-0.5 font-mono text-[10px] font-semibold text-indigo-800">
                                {mm.mmSystemGroup} · {mm.mmProgramCodes.join('/')} · {mm.mmSopSection} ({mm.mmFrequencyCode})
                              </div>
                            );
                          })()}
                          {(() => {
                            const comp = computosAlignment.getArchetypeSummary(arch.code, arch.phaseId);
                            if (comp.chapterCodes.length === 0) return null;
                            return (
                              <div
                                className={`mt-0.5 font-mono text-[10px] tabular-nums ${
                                  comp.newPartidasCount > 0 ? 'font-bold text-amber-800' : 'font-medium text-sky-800'
                                }`}
                                title={comp.samplePartidaCodes.length > 0 ? `Ej. partidas: ${comp.samplePartidaCodes.join(', ')}` : undefined}
                              >
                                {comp.label}
                                {comp.newPartidasCount > 0 && ` (+${comp.newPartidasCount} nueva${comp.newPartidasCount === 1 ? '' : 's'})`}
                              </div>
                            );
                          })()}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-slate-600">
                          {arch.norma}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono text-slate-800 tabular-nums">
                          {arch.days} d
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 font-mono text-slate-600 tabular-nums">
                          {arch.predecessors}
                        </td>
                        <td className="px-4 py-2.5 text-slate-700">{arch.cuadrilla}</td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                          {arch.hh} HH
                        </td>
                        <td className="no-print whitespace-nowrap px-4 py-2.5 text-right">
                          <div className="inline-flex items-center gap-2">
                            {(() => {
                              const apiLink = resolveApi653LinkForArchetype(arch);
                              if (!apiLink.isApplicable || !onOpenApi653Calculator) return null;
                              return (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onOpenApi653Calculator({
                                      tankId: INSTITUTIONAL_META.tanques[0],
                                      initialStep: apiLink.primaryStep,
                                      archetypeCode: arch.code,
                                      formatCode: arch.formatoNormativo,
                                      sourceLabel: `EDT ${arch.edt} (${arch.code})`,
                                    });
                                  }}
                                  className="rounded border border-sky-300 bg-sky-50 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-900 hover:bg-sky-100"
                                >
                                  Calc. P{apiLink.primaryStep}
                                </button>
                              );
                            })()}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectArchetype(arch);
                              }}
                              className="inline-flex items-center gap-1 font-semibold text-sky-700 hover:text-sky-900"
                            >
                              Ver <ArrowUpRight className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 2: Consolidado de Horas-Hombre por Especialidad */}
      <section className="sgm-card overflow-hidden print:overflow-visible">
        <div className="sgm-section-header">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              2. Consolidado de Horas-Hombre por Especialidad y Estrategia Multi-Tanque
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Cálculo base por tanque (45 días ruta crítica base) y proyección de campaña Fast-Tracking para
              {INSTITUTIONAL_META.tanques.join(', ')} (Planta Guatire)
            </p>
          </div>
        </div>

        {/* Multi-tank projection strip */}
        <div className="grid grid-cols-2 divide-x divide-y divide-slate-200 border-b border-slate-200 bg-slate-50 sm:grid-cols-4 sm:divide-y-0">
          <div className="min-w-0 p-4">
            <div className="sgm-kpi-label">
              HH Directas / Tanque
            </div>
            <div className="mt-1 font-mono text-base font-bold text-slate-900 tabular-nums sm:text-lg">
              {totalDirectas.toLocaleString('es-VE')} HH
            </div>
          </div>
          <div className="min-w-0 p-4">
            <div className="sgm-kpi-label">
              HH Permanencia Obra
            </div>
            <div className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
              {totalPermObra.toLocaleString('es-VE')} HH
            </div>
          </div>
          <div className="min-w-0 p-4">
            <div className="sgm-kpi-label">
              Total Base / Tanque
            </div>
            <div className="mt-1 font-mono text-lg font-bold text-sky-700 tabular-nums">
              {totalHhBase.toLocaleString('es-VE')} HH
            </div>
          </div>
          <div className="min-w-0 p-4">
            <div className="sgm-kpi-label">
              Proyección EDT {INSTITUTIONAL_META.tanques.length} Tanques
            </div>
            <div className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
              ~{INSTITUTIONAL_META.hhProyeccionCampanaEdt.toLocaleString('es-VE')} HH
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left text-xs">
            <thead>
              <tr className="sgm-table-head">
                <th className="px-4 py-2.5">Especialidad / Cargo</th>
                <th className="px-4 py-2.5 text-right">HH Directas (EDT)</th>
                <th className="px-4 py-2.5 text-right">HH Permanencia</th>
                <th className="px-4 py-2.5 text-right">Total HH / Tanque</th>
                <th className="px-4 py-2.5">Alcance y Notas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {CONSOLIDATED_HH_ROWS.map((row) => (
                <tr key={row.especialidad} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-semibold text-slate-900">{row.especialidad}</td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono text-slate-800 tabular-nums">
                    {row.hhDirectas.toLocaleString('es-VE')}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono text-slate-800 tabular-nums">
                    {row.hhPermObra.toLocaleString('es-VE')}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono font-bold text-slate-900 tabular-nums">
                    {row.totalHh.toLocaleString('es-VE')}
                  </td>
                  <td className="px-4 py-2.5 text-slate-600">{row.notas}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-300 bg-slate-50 font-bold text-slate-900">
                <td className="px-4 py-3">TOTAL CONSOLIDADO POR TANQUE (BASE)</td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums">
                  {totalDirectas.toLocaleString('es-VE')} HH
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums">
                  {totalPermObra.toLocaleString('es-VE')} HH
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-sky-700 tabular-nums">
                  {totalHhBase.toLocaleString('es-VE')} HH
                </td>
                <td className="px-4 py-3 font-medium text-slate-700">
                  Campaña {WORK_ORDERS.length} OT programadas ({archetypes.length} activ. × {INSTITUTIONAL_META.tanques.length} tanques):{' '}
                  {INSTITUTIONAL_META.totalHhCampana.toLocaleString('es-VE')} HH directas
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* Section 3: Especificaciones Tecnicas Detalladas por Fase */}
      <section className="sgm-card overflow-hidden print:overflow-visible">
        <div className="sgm-section-header">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              3. Especificaciones Técnicas Detalladas por Fase Operativa
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Procedimientos, materiales, equipos, herramientas e instrumentación certificada (Fases I–VI + Rutinas CBM MM-MANT-API-001)
            </p>
          </div>
        </div>

        {/* Phase selector tabs */}
        <div className="no-print flex flex-wrap gap-1.5 border-b border-slate-200 bg-slate-50 px-4 py-3 sm:px-5">
          {PHASE_TECH_SPECS.map((spec, idx) => (
            <button
              key={spec.edtRange}
              type="button"
              onClick={() => setActiveSpecIndex(idx)}
              className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeSpecIndex === idx
                  ? 'border-sky-700 bg-sky-700 text-white'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              {spec.edtRange} · {spec.fase.split('·')[0].trim()}
            </button>
          ))}
        </div>

        {selectedSpec && (
          <div className="divide-y divide-slate-200">
            <div className="px-5 py-4">
              <div className="text-xs font-mono font-semibold text-sky-700">
                {selectedSpec.edtRange}
              </div>
              <h3 className="mt-0.5 text-sm font-bold text-slate-900">{selectedSpec.fase}</h3>
            </div>

            <div className="grid grid-cols-1 divide-y divide-slate-200 lg:grid-cols-2 lg:divide-x lg:divide-y-0">
              <div className="px-5 py-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Procedimientos Técnicos Normativos
                </h4>
                <ol className="mt-2.5 space-y-2 text-xs leading-relaxed text-slate-700">
                  {selectedSpec.procedimientos.map((proc, i) => (
                    <li key={i} className="flex gap-2.5">
                      <span className="font-mono font-bold text-sky-700 tabular-nums">
                        {i + 1}.
                      </span>
                      <span>{proc}</span>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="px-5 py-4">
                <div className="flex items-center gap-1.5">
                  <Package className="h-3.5 w-3.5 text-slate-600" />
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Materiales y Consumibles Especificados
                  </h4>
                </div>
                <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-slate-700">
                  {selectedSpec.materiales.map((mat, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="text-slate-400">•</span>
                      <span>{mat}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="grid grid-cols-1 divide-y divide-slate-200 md:grid-cols-3 md:divide-x md:divide-y-0">
              <div className="px-5 py-4">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
                  <Wrench className="h-3.5 w-3.5 text-slate-600" />
                  Equipos Mayores
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-700">
                  {selectedSpec.equipos}
                </p>
              </div>
              <div className="px-5 py-4">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
                  <Wrench className="h-3.5 w-3.5 text-slate-600" />
                  Herramientas Especiales
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-700">
                  {selectedSpec.herramientas}
                </p>
              </div>
              <div className="px-5 py-4">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
                  <Gauge className="h-3.5 w-3.5 text-slate-600" />
                  Instrumentos de Medición y Control
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-700">
                  {selectedSpec.instrumentos}
                </p>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
