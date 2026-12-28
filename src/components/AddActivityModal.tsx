import { FormEvent, useMemo, useState } from 'react';
import { Plus, Sparkles, X } from 'lucide-react';
import {
  INSTITUTIONAL_META,
  Modality,
  PHASE_GROUPS,
  PhaseId,
  Priority,
  TankId,
} from '../data/activitiesData';
import {
  ALL_COMPUTOS_METRICOS_ITEMS,
  COMPUTOS_METRICOS_CHAPTERS,
} from '../data/computosMetricosData';
import { useLivePartidasCatalog } from '../utils/livePartidasCatalog';
import {
  buildActivityPresetFromGtec,
  getGtecProfileForChapter,
} from '../data/gtecCorrectiveIntegration';
import {
  MM001_PROGRAM_LABELS,
  MM001_SYSTEM_LABELS,
  MmProgramCode,
  MmSystemCode,
  resolveMm001Binding,
} from '../data/mmMantApi001Catalog';
import { CustomActivityRecord } from '../types/fieldState';
import { DesignerCredit } from './DesignerCredit';

interface AddActivityModalProps {
  isOpen: boolean;
  defaultModality?: Modality;
  defaultStartDate?: string;
  existingCodes: string[];
  onSave: (record: CustomActivityRecord) => void;
  onClose: () => void;
}

export function AddActivityModal({
  isOpen,
  defaultModality = 'Preventivo',
  defaultStartDate = INSTITUTIONAL_META.inicioCampana,
  existingCodes,
  onSave,
  onClose,
}: AddActivityModalProps) {
  const [modality, setModality] = useState<Modality>(defaultModality);
  const [priority, setPriority] = useState<Priority>('Alta');
  const [phaseId, setPhaseId] = useState<PhaseId>('FASE_III');
  const [edt, setEdt] = useState<string>('3.5');
  const [code, setCode] = useState<string>(() => {
    const prefix = defaultModality === 'Predictivo' ? 'CBM' : 'PRV';
    let num = 1;
    while (existingCodes.includes(`${prefix}-${String(num).padStart(2, '0')}`)) {
      num += 1;
    }
    return `${prefix}-${String(num).padStart(2, '0')}`;
  });
  const [name, setName] = useState<string>('');
  const [norma, setNorma] = useState<string>('API 653 / ASME Sec. IX');
  const [formatoNormativo, setFormatoNormativo] = useState<string>('FMT-SGM-MEC-653');
  const [startDateBase, setStartDateBase] = useState<string>(defaultStartDate);
  const [days, setDays] = useState<number>(2);
  const [hh, setHh] = useState<number>(32);
  const [headcount, setHeadcount] = useState<number>(2);
  const [turno, setTurno] = useState<string>('Diurno (07:00-15:00)');
  const [cuadrilla, setCuadrilla] = useState<string>('1 Supervisor + 2 Técnicos Especialistas');
  const [permitType, setPermitType] = useState<string>('Trabajo en Frío');
  const [limitesSiaho, setLimitesSiaho] = useState<string>(
    'O₂ 19.5–23.5% · LEL = 0% · H₂S < 10 ppm · Bloqueo LOTO verificado.'
  );
  const [equipos, setEquipos] = useState<string>(
    'Equipos portátiles certificados Ex y andamios inspeccionados según frente.'
  );
  const [materiales, setMateriales] = useState<string>(
    'Consumibles y repuestos certificados ASTM / API según especificación técnica.'
  );
  const [criterioQaQc, setCriterioQaQc] = useState<string>(
    'Inspección visual, dimensional y funcional aprobada por QA/QC conforme a API 653.'
  );
  const [stepsText, setStepsText] = useState<string>(
    'Participar en charla ART pre-jornada, verificar permiso de trabajo vigente y aislamiento LOTO.\nEjecutar inspección preliminar y medición de parámetros base en campo.\nRealizar la actividad técnica conforme a norma API 653 y procedimiento aprobado.\nVerificar limpieza final FME, documentar resultados y liberar frente con QA/QC.'
  );
  const [assignedTanks, setAssignedTanks] = useState<TankId[]>(() => [
    ...INSTITUTIONAL_META.tanques,
  ]);
  const [useFastTrackingStagger, setUseFastTrackingStagger] = useState<boolean>(true);
  const [mmSystemGroup, setMmSystemGroup] = useState<MmSystemCode>('Sistema 100');
  const [mmProgramCode, setMmProgramCode] = useState<MmProgramCode>('MEC-01');
  const [mmFrequencyCode, setMmFrequencyCode] = useState<string>('M / T');
  const [gtecChapter, setGtecChapter] = useState<string>('6.1');
  const [gtecPartida, setGtecPartida] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const livePartidasCatalog = useLivePartidasCatalog();

  const gtecChapterItems = useMemo(
    () => livePartidasCatalog.items.filter((it) => it.capituloCodigo === gtecChapter),
    [gtecChapter, livePartidasCatalog.items]
  );

  const handleApplyGtecPreset = () => {
    const preset = buildActivityPresetFromGtec(gtecChapter, gtecPartida || undefined);
    const prof = getGtecProfileForChapter(gtecChapter);
    setModality(preset.modality);
    setPhaseId(preset.phaseId);
    setEdt(preset.edt);
    setName(preset.name);
    setNorma(preset.norma);
    setFormatoNormativo(prof.linkedFmtSgmCodes[0] ?? 'FMT-SGM-MEC-653');
    setPermitType(preset.permitType);
    setLimitesSiaho(preset.limitesSiaho);
    setCriterioQaQc(preset.criterioQaQc);
    setEquipos(preset.equipos);
    setMateriales(preset.materiales);
    setCuadrilla(
      prof.modality === 'Preventivo'
        ? '1 Sup. Mecánico / Limpieza e Inspección + 3 Técnicos + Insp. QA/QC'
        : '1 Supervisor + 2 Técnicos Especialistas'
    );
    setHh(Math.max(16, prof.pieMatrix.length * 16));
    setDays(Math.max(2, prof.pieMatrix.length));
    setStepsText(preset.nivel4Steps.join('\n'));
    setError(null);
  };

  if (!isOpen) return null;

  const toggleTank = (t: TankId) => {
    setAssignedTanks((prev) =>
      prev.includes(t) ? prev.filter((item) => item !== t) : [...prev, t]
    );
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanCode = code.trim().toUpperCase().replace(/\s+/g, '-');
    const cleanName = name.trim();

    if (!cleanCode) {
      setError('Ingrese un código identificador para la actividad.');
      return;
    }
    if (existingCodes.includes(cleanCode)) {
      setError(`El código ${cleanCode} ya existe. Ingrese un código único.`);
      return;
    }
    if (!cleanName) {
      setError('Ingrese el nombre descriptivo de la actividad.');
      return;
    }
    if (assignedTanks.length === 0) {
      setError('Seleccione al menos un tanque de Planta Guatire (T-23-01 a T-23-08).');
      return;
    }

    const phaseMeta = PHASE_GROUPS.find((p) => p.id === phaseId);
    const steps = stepsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    const resolvedMm = resolveMm001Binding(cleanCode, {
      phaseId,
      modality,
      name: cleanName,
      mmSystemGroup,
      mmProgramCodes: [mmProgramCode],
      mmFrequencyCode,
    });

    const record: CustomActivityRecord = {
      isCustom: true,
      code: cleanCode,
      edt: edt.trim() || 'EXT',
      phaseId,
      phaseLabel: `${phaseMeta?.roman ?? 'EXT'} (${edt.trim() || 'EXT'})`,
      name: cleanName,
      shortName: cleanName.length > 68 ? `${cleanName.slice(0, 65)}...` : cleanName,
      norma: norma.trim() || 'API 653',
      formatoNormativo: formatoNormativo.trim() || 'FMT-SGM-EXT',
      formatoDescripcion: `Actividad Complementaria ${modality} registrada en Planificación SGM API 653 (${mmProgramCode})`,
      bannerTipo: phaseId === 'RUTINAS' ? 'RUTINA EN SERVICIO' : 'COMPLEMENTARIA PLANIFICACIÓN',
      modality,
      priority,
      days: Math.max(1, Number(days) || 1),
      predecessors: phaseMeta?.edt ?? '—',
      hh: Math.max(1, Number(hh) || 8),
      headcount: Math.max(1, Number(headcount) || 1),
      turno: turno.trim() || 'Diurno (07:00-15:00)',
      permitType,
      permitCodeSuffix: cleanCode,
      cuadrilla: cuadrilla.trim() || '1 Supervisor + 1 Técnico',
      t2303StartOffsetDays: 0,
      mmSystemGroup: resolvedMm.mmSystemGroup,
      mmProgramCodes: resolvedMm.mmProgramCodes,
      mmSopSection: resolvedMm.mmSopSection,
      mmSopId: resolvedMm.mmSopId,
      mmFrequencyCode: resolvedMm.mmFrequencyCode,
      equipos: equipos.trim() || 'Equipos certificados según frente.',
      herramientas: 'Herramientas calibradas y antichispa según requerimiento de frente.',
      instrumentos: 'Explosímetro multigas calibrado e instrumentos de verificación dimensional.',
      materiales: materiales.trim() || 'Consumibles certificados según norma aplicable.',
      limitesSiaho: limitesSiaho.trim() || 'O₂ 19.5–23.5% · LEL = 0% · H₂S < 1 ppm.',
      eppEspecializado: 'EPP Básico FRC + protección específica según permiso SIAHO asignado.',
      nivel4RoleTitle: cuadrilla.trim() || 'Cuadrilla Especializada',
      nivel4Steps:
        steps.length > 0
          ? steps
          : [
              'Verificar permiso de trabajo vigente, ART y aislamiento LOTO antes de iniciar.',
              `Ejecutar actividad "${cleanName}" conforme a ${norma.trim() || 'API 653'}.`,
              'Registrar mediciones, limpieza FME y liberación con QA/QC.',
            ],
      criterioQaQc:
        criterioQaQc.trim() || 'Aceptación QA/QC documentada y firmada en dossier.',
      assignedTanks,
      useFastTrackingStagger,
      startDateBase,
      createdAt: new Date().toISOString(),
    };

    onSave(record);
    onClose();
  };

  return (
    <div
      className="sgm-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Agregar Nueva Actividad de Mantenimiento"
    >
      <div className="sgm-modal-panel max-w-3xl">
        <div className="sgm-modal-header-light items-center">
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-900 sm:text-base">
              Agregar Actividad Complementaria de Mantenimiento
            </h2>
            <p className="text-xs text-slate-600">
              Se integrará automáticamente al Programa, Planificación EDT/Gantt, Indicadores y
              Seguimiento (guardado persistente local).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="sgm-close-btn"
            aria-label="Cerrar formulario"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="sgm-modal-body overflow-x-hidden text-xs">
          {error && (
            <div className="rounded-md border border-red-300 bg-red-50 px-3.5 py-2 font-medium text-red-800">
              {error}
            </div>
          )}

          <div className="rounded-lg border border-sky-200 bg-sky-50/70 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-bold text-sky-950">
                <Sparkles className="h-3.5 w-3.5 text-sky-700" />
                <span>Cargar Automáticamente desde GTEC-IM-ET-2023-009 (Cap. 6.1–6.20)</span>
              </div>
              <button
                type="button"
                onClick={handleApplyGtecPreset}
                className="rounded-md bg-sky-700 px-3 py-1 text-[11px] font-bold text-white hover:bg-sky-800"
              >
                Auto-llenar Campos
              </button>
            </div>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <select
                value={gtecChapter}
                onChange={(e) => {
                  setGtecChapter(e.target.value);
                  setGtecPartida('');
                }}
                aria-label="Capítulo GTEC-IM-ET-2023-009"
                className="w-full rounded border border-sky-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
              >
                {livePartidasCatalog.chapters.map((ch) => (
                  <option key={ch.codigo} value={ch.codigo}>
                    {ch.codigo} — {ch.titulo} ({ch.items.length})
                  </option>
                ))}
              </select>
              <select
                value={gtecPartida}
                onChange={(e) => setGtecPartida(e.target.value)}
                aria-label="Partida específica GTEC"
                className={`w-full rounded border px-2.5 py-1.5 text-xs ${
                  gtecPartida && livePartidasCatalog.isNewCode(gtecPartida)
                    ? 'border-yellow-500 bg-yellow-100 font-semibold text-yellow-950'
                    : 'border-sky-300 bg-white text-slate-900'
                }`}
              >
                <option value="">Capítulo {gtecChapter} completo</option>
                {gtecChapterItems.map((it) => (
                  <option key={it.codigo} value={it.codigo}>
                    {it.codigo}
                    {livePartidasCatalog.isNewCode(it.codigo) ? ' [NUEVA]' : ''} —{' '}
                    {it.descripcion.slice(0, 72)} ({it.unidad})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block font-semibold text-slate-700">Modalidad</label>
              <select
                value={modality}
                onChange={(e) => setModality(e.target.value as Modality)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-semibold text-slate-900"
              >
                <option value="Preventivo">Preventivo</option>
                <option value="Predictivo">Predictivo</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700">Fase EDT</label>
              <select
                value={phaseId}
                onChange={(e) => setPhaseId(e.target.value as PhaseId)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-semibold text-slate-900"
              >
                {PHASE_GROUPS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.isRoutine ? 'Rutinas / CBM' : `${p.edt} ${p.roman}`} — {p.shortTitle}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700">Prioridad</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as Priority)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-semibold text-slate-900"
              >
                <option value="Crítica">Crítica</option>
                <option value="Alta">Alta</option>
                <option value="Media">Media</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[130px_100px_1fr]">
            <div>
              <label className="block font-semibold text-slate-700">Código</label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="PRV-01"
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono font-bold text-slate-900 uppercase"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700">Ítem EDT</label>
              <input
                type="text"
                value={edt}
                onChange={(e) => setEdt(e.target.value)}
                placeholder="3.5"
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-slate-900"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700">
                Nombre de la Actividad de Mantenimiento *
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej: Calibración de transmisores de nivel radar e interfaz en techo"
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block font-semibold text-slate-700">Norma Aplicable</label>
              <input
                type="text"
                value={norma}
                onChange={(e) => setNorma(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-slate-900"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700">Formato Normativo</label>
              <input
                type="text"
                value={formatoNormativo}
                onChange={(e) => setFormatoNormativo(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-slate-900"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700">Permiso SIAHO</label>
              <select
                value={permitType}
                onChange={(e) => setPermitType(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-semibold text-slate-900"
              >
                <option value="Trabajo en Frío">Trabajo en Frío</option>
                <option value="Trabajo en Caliente">Trabajo en Caliente</option>
                <option value="Espacio Confinado">Espacio Confinado</option>
                <option value="Trabajo en Altura">Trabajo en Altura</option>
              </select>
            </div>
          </div>

          {/* MM-MANT-API-001 Classification */}
          <div className="grid grid-cols-1 gap-3 rounded-lg border border-sky-200 bg-sky-50/50 p-3 sm:grid-cols-3">
            <div>
              <label className="block font-semibold text-sky-950">Sistema (MM-MANT-API-001)</label>
              <select
                value={mmSystemGroup}
                onChange={(e) => setMmSystemGroup(e.target.value as MmSystemCode)}
                className="mt-1 w-full rounded-md border border-sky-300 bg-white px-2.5 py-1.5 font-semibold text-slate-900"
              >
                {(Object.keys(MM001_SYSTEM_LABELS) as MmSystemCode[]).map((sys) => (
                  <option key={sys} value={sys}>
                    {MM001_SYSTEM_LABELS[sys]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-sky-950">Programa MM-001 / SOP</label>
              <select
                value={mmProgramCode}
                onChange={(e) => setMmProgramCode(e.target.value as MmProgramCode)}
                className="mt-1 w-full rounded-md border border-sky-300 bg-white px-2.5 py-1.5 font-semibold text-slate-900"
              >
                {(Object.keys(MM001_PROGRAM_LABELS) as MmProgramCode[]).map((codeKey) => (
                  <option key={codeKey} value={codeKey}>
                    {MM001_PROGRAM_LABELS[codeKey]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-sky-950">Frecuencia MM-001</label>
              <select
                value={mmFrequencyCode}
                onChange={(e) => setMmFrequencyCode(e.target.value)}
                className="mt-1 w-full rounded-md border border-sky-300 bg-white px-2.5 py-1.5 font-mono font-semibold text-slate-900"
              >
                <option value="S">S · Semanal (7d)</option>
                <option value="M">M · Mensual (30d)</option>
                <option value="M / T">M / T · Mensual y Trimestral</option>
                <option value="T">T · Trimestral (90d)</option>
                <option value="SM">SM · Semestral (180d)</option>
                <option value="A">A · Anual (365d)</option>
                <option value="PM">PM · Parada Mayor API 653</option>
              </select>
            </div>
          </div>

          {/* Tanks & Fast-Tracking Schedule */}
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-bold text-slate-900">Tanques Asignados</div>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {INSTITUTIONAL_META.tanques.map((tId) => {
                    const checked = assignedTanks.includes(tId);
                    return (
                      <label
                        key={tId}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono font-semibold ${
                          checked
                            ? 'border-sky-700 bg-sky-700 text-white'
                            : 'border-slate-300 bg-white text-slate-700'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleTank(tId)}
                          className="sr-only"
                        />
                        {tId}
                      </label>
                    );
                  })}
                </div>
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 text-slate-800">
                <input
                  type="checkbox"
                  checked={useFastTrackingStagger}
                  onChange={(e) => setUseFastTrackingStagger(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-sky-700"
                />
                <span>Aplicar desfase Fast-Tracking (+14d escalonado por frente Guatire)</span>
              </label>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <label className="block font-semibold text-slate-700">Inicio Base (T-23-01)</label>
                <input
                  type="date"
                  value={startDateBase}
                  onChange={(e) => setStartDateBase(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-slate-900"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700">Duración (días)</label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={days}
                  onChange={(e) => setDays(Number(e.target.value))}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-slate-900"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700">Carga HH / Tanque</label>
                <input
                  type="number"
                  min={1}
                  value={hh}
                  onChange={(e) => setHh(Number(e.target.value))}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-slate-900"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700">Personas Cuadrilla</label>
                <input
                  type="number"
                  min={1}
                  value={headcount}
                  onChange={(e) => setHeadcount(Number(e.target.value))}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-slate-900"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block font-semibold text-slate-700">Cuadrilla Asignada</label>
              <input
                type="text"
                value={cuadrilla}
                onChange={(e) => setCuadrilla(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-slate-900"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700">Turno de Trabajo</label>
              <input
                type="text"
                value={turno}
                onChange={(e) => setTurno(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block font-semibold text-slate-700">Equipos Requeridos</label>
              <input
                type="text"
                value={equipos}
                onChange={(e) => setEquipos(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-slate-900"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700">Materiales / Repuestos</label>
              <input
                type="text"
                value={materiales}
                onChange={(e) => setMateriales(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block font-semibold text-slate-700">
                Límites Atmosféricos y Seguridad SIAHO
              </label>
              <input
                type="text"
                value={limitesSiaho}
                onChange={(e) => setLimitesSiaho(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-slate-900"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700">
                Criterio de Aceptación QA/QC
              </label>
              <input
                type="text"
                value={criterioQaQc}
                onChange={(e) => setCriterioQaQc(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-slate-900"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700">
              Pasos Operativos Nivel IV (un paso por línea)
            </label>
            <textarea
              rows={4}
              value={stepsText}
              onChange={(e) => setStepsText(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 p-2.5 text-slate-900"
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-slate-300 bg-white px-4 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-md bg-sky-700 px-4 py-1.5 font-semibold text-white hover:bg-sky-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Guardar Actividad en Planificación
            </button>
          </div>
        </form>
        <DesignerCredit />
      </div>
    </div>
  );
}
