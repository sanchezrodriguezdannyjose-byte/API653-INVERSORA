import { useMemo, useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import { COMPUTOS_METRICOS_CHAPTERS } from '../../data/computosMetricosData';
import {
  ADMISSIBILITY_META,
  PROPOSED_NEW_PARTIDAS,
  ProposedNewPartida,
} from '../../data/api653EettScopeData';
import {
  AddedNewPartidaEntry,
  EETT_PHASES,
  EettPhaseId,
  EettPriority,
  NewPartidaAdmissibility,
  getDefaultPhaseForChapter,
  getNextChronologicalCodeForChapter,
} from '../../data/eettVolumetriaCalculations';

interface EettNewPartidaPanelProps {
  addedNewPartidas: AddedNewPartidaEntry[];
  onAddFromCatalog: (
    proposed: ProposedNewPartida,
    phase: EettPhaseId,
    priority: EettPriority
  ) => void;
  onAddAllWithinScope: () => void;
  onCreateManual: (
    entry: Omit<AddedNewPartidaEntry, 'id' | 'codigo' | 'createdAtIso'>,
    phase: EettPhaseId,
    priority: EettPriority
  ) => void;
  onClose: () => void;
}

export function EettNewPartidaPanel({
  addedNewPartidas,
  onAddFromCatalog,
  onAddAllWithinScope,
  onCreateManual,
  onClose,
}: EettNewPartidaPanelProps) {
  const [mode, setMode] = useState<'catalogo' | 'manual'>('catalogo');
  const [admFilter, setAdmFilter] = useState<'all' | NewPartidaAdmissibility>('all');
  const [chapterFilter, setChapterFilter] = useState<string>('all');

  // Manual form state
  const [capituloCodigo, setCapituloCodigo] = useState<string>('6.8');
  const [descripcion, setDescripcion] = useState('');
  const [alcanceCompleto, setAlcanceCompleto] = useState('');
  const [unidad, setUnidad] = useState('act');
  const [cantidad, setCantidad] = useState('1');
  const [admissibility, setAdmissibility] = useState<NewPartidaAdmissibility>('dentro_alcance');
  const [eettRef, setEettRef] = useState('');
  const [api653Ref, setApi653Ref] = useState('API Std 653');
  const [justificacionTecnica, setJustificacionTecnica] = useState('');
  const [formaPago, setFormaPago] = useState('100% al ejecutar, inspeccionar y aprobar por PDVSA.');
  const [fase, setFase] = useState<EettPhaseId>(getDefaultPhaseForChapter('6.8'));
  const [prioridad, setPrioridad] = useState<EettPriority>('Alta');
  const [formError, setFormError] = useState<string | null>(null);

  const addedByProposedId = useMemo(() => {
    const map = new Map<string, string>();
    addedNewPartidas.forEach((a) => {
      if (a.sourceProposedId) map.set(a.sourceProposedId, a.codigo);
    });
    return map;
  }, [addedNewPartidas]);

  const filteredCatalog = useMemo(
    () =>
      PROPOSED_NEW_PARTIDAS.filter((p) => {
        if (admFilter !== 'all' && p.admissibility !== admFilter) return false;
        if (chapterFilter !== 'all' && p.chapterRef !== chapterFilter) return false;
        return true;
      }),
    [admFilter, chapterFilter]
  );

  const pendingWithinScopeCount = useMemo(
    () =>
      PROPOSED_NEW_PARTIDAS.filter(
        (p) => p.admissibility === 'dentro_alcance' && !addedByProposedId.has(p.id)
      ).length,
    [addedByProposedId]
  );

  const nextManualCode = getNextChronologicalCodeForChapter(capituloCodigo, addedNewPartidas);

  const handleManualSubmit = () => {
    if (!descripcion.trim()) {
      setFormError('Indica la descripción de la nueva partida.');
      return;
    }
    if (!alcanceCompleto.trim()) {
      setFormError('Indica el alcance técnico evaluado según la documentación EETT.');
      return;
    }
    const qty = Number(cantidad.replace(',', '.'));
    if (!Number.isFinite(qty) || qty <= 0) {
      setFormError('La cantidad debe ser un número mayor que cero.');
      return;
    }
    setFormError(null);
    onCreateManual(
      {
        sourceType: 'manual',
        capituloCodigo,
        refEvaluacion: `NUEVA-${nextManualCode}`,
        admissibility,
        descripcion: descripcion.trim(),
        alcanceCompleto: alcanceCompleto.trim(),
        unidad: unidad.trim() || 'act',
        cantidad: qty,
        eettRef: eettRef.trim() || `Evaluación EETT Cap. ${capituloCodigo}`,
        api653Ref: api653Ref.trim() || 'API Std 653',
        medicion: `Se medirá por ${unidad.trim() || 'act'} ejecutada y verificada en sitio.`,
        formaPago: formaPago.trim() || '100% al ejecutar y aprobar.',
        soportesExigidos: [
          'Cómputos métricos firmados por PDVSA y Contratista',
          'Informe técnico / fotográfico de respaldo',
          'Aprobación escrita previa según EETT Secc. 8',
        ],
        normasAplicables: [
          'GTEC-IM-ET-2023-009 Rev. 4',
          api653Ref.trim() || 'API Std 653',
        ],
        justificacionTecnica:
          justificacionTecnica.trim() ||
          `Partida nueva incorporada y evaluada dentro del capítulo ${capituloCodigo} conforme a documentación EETT.`,
      },
      fase,
      prioridad
    );
    setDescripcion('');
    setAlcanceCompleto('');
    setJustificacionTecnica('');
    setEettRef('');
    setCantidad('1');
  };

  return (
    <div className="rounded-xl border-2 border-yellow-400 bg-yellow-50/95 p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-yellow-300 pb-3">
        <div>
          <h4 className="text-sm font-bold text-yellow-950">
            Anexar Nuevas Partidas Evaluadas (Se sombrearán en amarillo)
          </h4>
          <p className="text-xs text-yellow-900/90">
            Cada partida nueva se clasifica en su capítulo EETT (6.1–6.20), se numera cronológicamente a continuación de la última partida del capítulo y queda sombreada en amarillo tanto en pantalla como en Excel.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-md border border-yellow-400 bg-white p-1.5 text-yellow-900 hover:bg-yellow-100"
          aria-label="Cerrar panel de nuevas partidas"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Mode Switch */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg bg-yellow-200/70 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setMode('catalogo')}
            className={`rounded-md px-3 py-1.5 transition-colors ${
              mode === 'catalogo'
                ? 'bg-white text-yellow-950 shadow-xs'
                : 'text-yellow-900 hover:text-yellow-950'
            }`}
          >
            Catálogo Evaluado EETT ({PROPOSED_NEW_PARTIDAS.length})
          </button>
          <button
            type="button"
            onClick={() => setMode('manual')}
            className={`rounded-md px-3 py-1.5 transition-colors ${
              mode === 'manual'
                ? 'bg-white text-yellow-950 shadow-xs'
                : 'text-yellow-900 hover:text-yellow-950'
            }`}
          >
            Crear Partida Manual
          </button>
        </div>

        {mode === 'catalogo' && pendingWithinScopeCount > 0 && (
          <button
            type="button"
            onClick={onAddAllWithinScope}
            className="inline-flex items-center gap-1.5 rounded-lg bg-yellow-500 px-3 py-1.5 text-xs font-bold text-yellow-950 shadow-xs hover:bg-yellow-400"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Agregar todas &ldquo;Dentro de alcance&rdquo; ({pendingWithinScopeCount})</span>
          </button>
        )}
      </div>

      {mode === 'catalogo' ? (
        <div className="mt-3 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={admFilter}
              onChange={(e) => setAdmFilter(e.target.value as 'all' | NewPartidaAdmissibility)}
              className="rounded-md border border-yellow-400 bg-white px-2.5 py-1.5 text-xs text-slate-800"
            >
              <option value="all">Clasificación: Todas</option>
              <option value="dentro_alcance">Dentro del alcance EETT</option>
              <option value="condicional_sec8">Condicional Sec. 8</option>
              <option value="evaluar_gg">Evaluar en GG / Indirectos</option>
            </select>

            <select
              value={chapterFilter}
              onChange={(e) => setChapterFilter(e.target.value)}
              className="rounded-md border border-yellow-400 bg-white px-2.5 py-1.5 text-xs text-slate-800"
            >
              <option value="all">Todos los capítulos</option>
              {COMPUTOS_METRICOS_CHAPTERS.map((ch) => (
                <option key={ch.codigo} value={ch.codigo}>
                  {ch.codigo} · {ch.titulo}
                </option>
              ))}
            </select>
          </div>

          <div className="grid max-h-[360px] gap-2 overflow-y-auto pr-1 md:grid-cols-2">
            {filteredCatalog.map((prop) => {
              const existingCode = addedByProposedId.get(prop.id);
              const nextCode = getNextChronologicalCodeForChapter(prop.chapterRef, addedNewPartidas);
              const meta = ADMISSIBILITY_META[prop.admissibility];
              return (
                <article
                  key={prop.id}
                  className={`flex flex-col justify-between gap-2 rounded-lg border p-3 text-xs ${
                    existingCode
                      ? 'border-yellow-500 bg-yellow-200/80'
                      : 'border-yellow-300 bg-white'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="font-mono text-[10.5px] font-bold text-slate-700">
                        {prop.suggestedCode} · Cap. {prop.chapterRef}
                      </span>
                      <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                        {meta.label}
                      </span>
                    </div>
                    <div className="font-bold text-slate-900">{prop.title}</div>
                    <p className="line-clamp-2 text-[11px] text-slate-600">{prop.description}</p>
                    <div className="text-[10.5px] text-slate-500">
                      <strong>Base:</strong> {prop.eettRef} · {prop.api653Ref} ·{' '}
                      <strong>Cant.:</strong> {prop.defaultQty} {prop.unit}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-yellow-200 pt-2">
                    {existingCode ? (
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-yellow-950">
                        <Check className="h-3.5 w-3.5 text-emerald-700" />
                        Agregada como {existingCode}
                      </span>
                    ) : (
                      <>
                        <span className="font-mono text-[10.5px] text-yellow-950">
                          Se numerará: <strong>{nextCode}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onAddFromCatalog(
                              prop,
                              getDefaultPhaseForChapter(prop.chapterRef),
                              prop.admissibility === 'dentro_alcance' ? 'Alta' : 'Media'
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-md bg-yellow-500 px-2.5 py-1 text-[11px] font-bold text-yellow-950 hover:bg-yellow-400"
                        >
                          <Plus className="h-3 w-3" />
                          Agregar
                        </button>
                      </>
                    )}
                  </div>
                </article>
              );
            })}
            {filteredCatalog.length === 0 && (
              <div className="col-span-full py-6 text-center text-xs text-slate-600">
                No hay partidas propuestas para este filtro.
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="mt-3 space-y-3 rounded-lg border border-yellow-300 bg-white p-3.5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="space-y-1 sm:col-span-2">
              <span className="text-[11px] font-semibold text-slate-700">Capítulo EETT destino</span>
              <select
                value={capituloCodigo}
                onChange={(e) => {
                  setCapituloCodigo(e.target.value);
                  setFase(getDefaultPhaseForChapter(e.target.value));
                }}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              >
                {COMPUTOS_METRICOS_CHAPTERS.map((ch) => (
                  <option key={ch.codigo} value={ch.codigo}>
                    {ch.codigo} · {ch.titulo}
                  </option>
                ))}
              </select>
            </label>

            <div className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-700">Código cronológico</span>
              <div className="rounded-md border border-yellow-400 bg-yellow-200 px-2.5 py-1.5 font-mono text-xs font-bold text-yellow-950">
                {nextManualCode} (auto)
              </div>
            </div>

            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-700">Evaluación EETT</span>
              <select
                value={admissibility}
                onChange={(e) => setAdmissibility(e.target.value as NewPartidaAdmissibility)}
                className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900"
              >
                <option value="dentro_alcance">Dentro del alcance</option>
                <option value="condicional_sec8">Condicional Sec. 8</option>
                <option value="evaluar_gg">Evaluar en GG</option>
              </select>
            </label>

            <label className="space-y-1 sm:col-span-2">
              <span className="text-[11px] font-semibold text-slate-700">Descripción de la partida *</span>
              <input
                type="text"
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
                placeholder="Ej. Prueba de caja de vacío en soldaduras de fondo..."
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
              />
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-700">Unidad *</span>
              <input
                type="text"
                value={unidad}
                onChange={(e) => setUnidad(e.target.value)}
                placeholder="act, m², m, und, kg..."
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
              />
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-700">Cantidad *</span>
              <input
                type="number"
                step="any"
                value={cantidad}
                onChange={(e) => setCantidad(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs font-bold text-slate-900"
              />
            </label>

            <label className="space-y-1 sm:col-span-2">
              <span className="text-[11px] font-semibold text-slate-700">Alcance técnico completo (EETT) *</span>
              <textarea
                rows={2}
                value={alcanceCompleto}
                onChange={(e) => setAlcanceCompleto(e.target.value)}
                placeholder="Describe el alcance técnico, metodología, ensayos y entregables exigidos..."
                className="w-full rounded-md border border-slate-300 p-2 text-xs text-slate-900"
              />
            </label>

            <label className="space-y-1 sm:col-span-2">
              <span className="text-[11px] font-semibold text-slate-700">Justificación técnica / evaluación EETT</span>
              <textarea
                rows={2}
                value={justificacionTecnica}
                onChange={(e) => setJustificacionTecnica(e.target.value)}
                placeholder="Por qué se incorpora esta partida y qué cláusula la respalda..."
                className="w-full rounded-md border border-slate-300 p-2 text-xs text-slate-900"
              />
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-700">Referencia EETT</span>
              <input
                type="text"
                value={eettRef}
                onChange={(e) => setEettRef(e.target.value)}
                placeholder="Secc. 21.6 / Anexo A..."
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
              />
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-700">Norma / API 653</span>
              <input
                type="text"
                value={api653Ref}
                onChange={(e) => setApi653Ref(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
              />
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-700">Fase</span>
              <select
                value={fase}
                onChange={(e) => setFase(e.target.value as EettPhaseId)}
                className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900"
              >
                {EETT_PHASES.map((ph) => (
                  <option key={ph.id} value={ph.id}>
                    {ph.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-700">Prioridad</span>
              <select
                value={prioridad}
                onChange={(e) => setPrioridad(e.target.value as EettPriority)}
                className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900"
              >
                <option value="Alta">Alta</option>
                <option value="Media">Media</option>
                <option value="Baja">Baja</option>
              </select>
            </label>

            <label className="space-y-1 sm:col-span-2 lg:col-span-4">
              <span className="text-[11px] font-semibold text-slate-700">Forma de pago</span>
              <input
                type="text"
                value={formaPago}
                onChange={(e) => setFormaPago(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
              />
            </label>
          </div>

          {formError && (
            <div className="rounded border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-800">
              {formError}
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleManualSubmit}
              className="inline-flex items-center gap-1.5 rounded-lg bg-yellow-500 px-4 py-2 text-xs font-bold text-yellow-950 hover:bg-yellow-400"
            >
              <Plus className="h-4 w-4" />
              <span>Anexar como {nextManualCode} (sombreada en amarillo)</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
