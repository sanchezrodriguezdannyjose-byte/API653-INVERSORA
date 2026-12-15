import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  BookOpenCheck,
  Calendar,
  Check,
  CheckSquare,
  Clock,
  FileDown,
  HelpCircle,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { INSTITUTIONAL_META, WorkOrder } from '../../data/activitiesData';
import { FieldStateMap, getOrderStatus } from '../../types/fieldState';
import { PersonnelMember } from '../../types/personnel';
import { subscribeCloudStoreUpdated } from '../../utils/cloudSyncBus';
import {
  SIAHO_DAILY_TOPIC_CATALOG,
  SIAHO_TALK_CATEGORIES,
  SiahoDailyTalkLogRecord,
  SiahoTalkCategory,
  formatMmSs,
  generateSihoDailyTalkPdfBlob,
  loadSiahoDailyTalks,
  saveSiahoDailyTalks,
  selectDailySihoTopic,
} from '../../utils/siahoDailyTalks';

interface SiahoDailyTalksModuleViewProps {
  workOrders: WorkOrder[];
  fieldStateMap: FieldStateMap;
  personnelRoster: PersonnelMember[];
  todayYmd: string;
  onSelectWorkOrder?: (wo: WorkOrder) => void;
}

const TOTAL_TALK_SECONDS = 300; // 5 minutes exact

export function SiahoDailyTalksModuleView({
  workOrders,
  fieldStateMap,
  personnelRoster,
  todayYmd,
  onSelectWorkOrder,
}: SiahoDailyTalksModuleViewProps) {
  const [selectedDate, setSelectedDate] = useState<string>(todayYmd);
  const [categoryFilter, setCategoryFilter] = useState<SiahoTalkCategory | 'Todas'>('Todas');
  const [variantOffset, setVariantOffset] = useState<number>(0);

  // 5-Minute Paced Timer State
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [isRunning, setIsRunning] = useState<boolean>(false);

  // Live Pre-Task Checklist & Q&A Toggle
  const [checkedItems, setCheckedItems] = useState<Record<number, boolean>>({});
  const [revealedAnswers, setRevealedAnswers] = useState<Record<number, boolean>>({});

  // Persisted Delivery Logs (Local + Cloud Sync)
  const [talkLogs, setTalkLogs] = useState<SiahoDailyTalkLogRecord[]>(() =>
    loadSiahoDailyTalks()
  );

  // Form State for Recording Briefing Execution
  const [formTank, setFormTank] = useState<string>(INSTITUTIONAL_META.tanques[0]);
  const [formPresenter, setFormPresenter] = useState<string>('Supervisor SIAHO');
  const [formAttendeeCount, setFormAttendeeCount] = useState<string>('5');
  const [formAttendeeNames, setFormAttendeeNames] = useState<string>('');
  const [formObservations, setFormObservations] = useState<string>('');
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [historyQuery, setHistoryQuery] = useState<string>('');

  // Keep synced when remote cloud writes update local store
  useEffect(() => {
    return subscribeCloudStoreUpdated((keys) => {
      if (keys.includes('siaho_daily_talks')) {
        setTalkLogs(loadSiahoDailyTalks());
      }
    });
  }, []);

  // Reset checklist & timer smoothly when topic changes
  const recentTopicIds = useMemo(
    () => talkLogs.slice(0, 10).map((r) => r.topicId),
    [talkLogs]
  );

  const activeTopic = useMemo(
    () =>
      selectDailySihoTopic({
        dateYmd: selectedDate,
        variantOffset,
        categoryFilter,
        recentTopicIds,
      }),
    [selectedDate, variantOffset, categoryFilter, recentTopicIds]
  );

  useEffect(() => {
    setCheckedItems({});
    setRevealedAnswers({});
  }, [activeTopic.id, selectedDate]);

  // Countdown tick
  useEffect(() => {
    if (!isRunning) return;
    const timerId = window.setInterval(() => {
      setElapsedSeconds((prev) => {
        if (prev + 1 >= TOTAL_TALK_SECONDS) {
          setIsRunning(false);
          return TOTAL_TALK_SECONDS;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(timerId);
  }, [isRunning]);

  const remainingSeconds = Math.max(0, TOTAL_TALK_SECONDS - elapsedSeconds);
  const timerPct = Math.min(100, Math.round((elapsedSeconds / TOTAL_TALK_SECONDS) * 100));

  const activeBlockIndex = useMemo(() => {
    if (elapsedSeconds >= TOTAL_TALK_SECONDS) return 3;
    const idx = activeTopic.scriptBlocks.findIndex(
      (b) => elapsedSeconds >= b.startSecond && elapsedSeconds < b.endSecond
    );
    return idx >= 0 ? idx : 0;
  }, [elapsedSeconds, activeTopic.scriptBlocks]);

  // Contextual active OTs for selectedDate or currently In Progress
  const dayContextualOrders = useMemo(() => {
    const active: WorkOrder[] = [];
    for (const wo of workOrders) {
      const state = fieldStateMap[wo.otCode];
      const status = getOrderStatus(state);
      const overlapsDate =
        selectedDate >= wo.startDate && selectedDate <= wo.endDate;
      if (status === 'En Ejecución' || (overlapsDate && status !== 'Completada')) {
        active.push(wo);
      }
      if (active.length >= 6) break;
    }
    return active;
  }, [workOrders, fieldStateMap, selectedDate]);

  // Already logged today?
  const todayLoggedRecords = useMemo(
    () => talkLogs.filter((r) => r.talkDateYmd === selectedDate),
    [talkLogs, selectedDate]
  );

  const filteredLogs = useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    if (!q) return talkLogs;
    return talkLogs.filter(
      (rec) =>
        rec.talkDateYmd.toLowerCase().includes(q) ||
        rec.topicCode.toLowerCase().includes(q) ||
        rec.title.toLowerCase().includes(q) ||
        rec.category.toLowerCase().includes(q) ||
        rec.tank.toLowerCase().includes(q) ||
        rec.presenter.toLowerCase().includes(q) ||
        rec.attendeeNames.toLowerCase().includes(q)
    );
  }, [talkLogs, historyQuery]);

  const handleTogglePersonnelAttendee = (member: PersonnelMember) => {
    const label = `${member.fullName} (${member.cargoEspecifico})`;
    const currentList = formAttendeeNames
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const exists = currentList.includes(label);
    const nextList = exists
      ? currentList.filter((item) => item !== label)
      : [...currentList, label];
    setFormAttendeeNames(nextList.join(', '));
    if (nextList.length > 0) {
      setFormAttendeeCount(String(nextList.length));
    }
  };

  const handleDownloadPdf = (
    topicOverride?: typeof activeTopic,
    logOverride?: SiahoDailyTalkLogRecord | null
  ) => {
    const targetTopic = topicOverride ?? activeTopic;
    const targetDate = logOverride?.talkDateYmd ?? selectedDate;
    const blob = generateSihoDailyTalkPdfBlob({
      topic: targetTopic,
      dateYmd: targetDate,
      log: logOverride ?? todayLoggedRecords[0] ?? null,
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Charla_SIHO_${targetDate}_${targetTopic.code}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleSaveTalkLog = (e: FormEvent) => {
    e.preventDefault();
    const count = Math.max(1, Math.min(200, Number(formAttendeeCount) || 1));
    const newRecord: SiahoDailyTalkLogRecord = {
      id: `talk-${selectedDate.replace(/-/g, '')}-${Date.now().toString(36)}`,
      talkDateYmd: selectedDate,
      topicId: activeTopic.id,
      topicCode: activeTopic.code,
      title: activeTopic.title,
      category: activeTopic.category,
      pdvsaNormRef: activeTopic.pdvsaNormRef,
      api653Ref: activeTopic.api653Ref,
      tank: formTank,
      presenter: formPresenter.trim() || 'Supervisor SIAHO',
      attendeeCount: count,
      attendeeNames:
        formAttendeeNames.trim() ||
        `Cuadrilla operativa de ${count} trabajadores en frente ${formTank}`,
      durationSeconds: elapsedSeconds > 30 ? elapsedSeconds : TOTAL_TALK_SECONDS,
      observations:
        formObservations.trim() ||
        'Charla de 5 minutos socializada antes del inicio de actividades con verificación ART y EPP.',
      createdAt: new Date().toISOString(),
    };

    const next = [newRecord, ...talkLogs];
    setTalkLogs(next);
    saveSiahoDailyTalks(next);
    setFormObservations('');
    setSaveNotice(
      `Charla ${newRecord.topicCode} (${newRecord.talkDateYmd}) guardada y sincronizada en la nube.`
    );
    window.setTimeout(() => setSaveNotice(null), 5000);
  };

  const handleDeleteLog = (id: string) => {
    const next = talkLogs.filter((r) => r.id !== id);
    setTalkLogs(next);
    saveSiahoDailyTalks(next);
  };

  const splitQuestionAnswer = (raw: string): { question: string; answer: string } => {
    const parts = raw.split('— Respuesta clave:');
    return {
      question: parts[0]?.trim() || raw,
      answer: parts[1]?.trim() || '',
    };
  };

  const completedChecksCount = Object.values(checkedItems).filter(Boolean).length;

  return (
    <div className="min-w-0 space-y-5">
      {/* Header & Topic Controls */}
      <section className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" />
              <h3 className="text-sm font-bold text-slate-900 sm:text-base">
                Charlas Diarias de Seguridad SIHO (5 Minutos Pre-Tarea)
              </h3>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Generación automática diaria de tema distinto bajo Normativa PDVSA (SI-S-04 · IR-S-04 · IR-S-17 · HO-H-16 · RACDA) y Estándar API 653 / API 2015
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700">
              <Calendar className="h-3.5 w-3.5 text-slate-500" />
              <input
                type="date"
                aria-label="Fecha de la charla diaria"
                value={selectedDate}
                onChange={(e) => {
                  if (e.target.value) {
                    setSelectedDate(e.target.value);
                    setVariantOffset(0);
                  }
                }}
                className="bg-transparent font-mono text-xs font-bold text-slate-900 tabular-nums focus:outline-none"
              />
            </label>

            <select
              aria-label="Filtrar tema por especialidad SIHO"
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value as SiahoTalkCategory | 'Todas');
                setVariantOffset(0);
              }}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-sky-600 focus:outline-none"
            >
              <option value="Todas">
                Todas las Especialidades ({SIAHO_DAILY_TOPIC_CATALOG.length} Temas)
              </option>
              {SIAHO_TALK_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setVariantOffset((v) => v + 1)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-sky-600 hover:text-sky-800"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Otro Tema del Día
            </button>

            <button
              type="button"
              onClick={() => handleDownloadPdf()}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
            >
              <FileDown className="h-3.5 w-3.5" />
              Descargar Guion / Acta PDF
            </button>
          </div>
        </div>

        {/* Clean Unboxed KPI Summary Strip */}
        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-4">
          <div className="rounded-md border border-slate-200 bg-slate-50/70 px-3 py-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Banco Normativo
            </div>
            <div className="mt-0.5 font-mono text-lg font-bold text-slate-900 tabular-nums">
              {SIAHO_DAILY_TOPIC_CATALOG.length} Temas Únicos
            </div>
            <div className="text-[11px] text-slate-600">Rotación diaria PDVSA + API 653</div>
          </div>

          <div className="rounded-md border border-slate-200 bg-slate-50/70 px-3 py-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Estado de Hoy ({selectedDate})
            </div>
            <div
              className={`mt-0.5 text-lg font-bold tabular-nums ${
                todayLoggedRecords.length > 0 ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {todayLoggedRecords.length > 0
                ? `${todayLoggedRecords.length} Impartida${todayLoggedRecords.length > 1 ? 's' : ''}`
                : 'Pendiente'}
            </div>
            <div className="text-[11px] text-slate-600">
              {todayLoggedRecords.length > 0
                ? `Última: ${todayLoggedRecords[0].topicCode}`
                : 'Lista para exponer en 5 min'}
            </div>
          </div>

          <div className="rounded-md border border-slate-200 bg-slate-50/70 px-3 py-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Charlas Registradas
            </div>
            <div className="mt-0.5 font-mono text-lg font-bold text-slate-900 tabular-nums">
              {talkLogs.length}
            </div>
            <div className="text-[11px] text-slate-600">Guardadas y sincronizadas</div>
          </div>

          <div className="rounded-md border border-slate-200 bg-slate-50/70 px-3 py-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Asistencia Acumulada
            </div>
            <div className="mt-0.5 font-mono text-lg font-bold text-sky-800 tabular-nums">
              {talkLogs.reduce((acc, r) => acc + r.attendeeCount, 0)} Trab.
            </div>
            <div className="text-[11px] text-slate-600">Participaciones en reuniones</div>
          </div>
        </div>
      </section>

      {/* Focal Anchor Card: Active Daily Topic + Live 5:00 Timer */}
      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-col gap-4 border-b border-slate-200 p-4 sm:p-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold text-slate-600">
              <span className="font-mono font-bold text-sky-800 tabular-nums">
                {activeTopic.code}
              </span>
              <span className="text-slate-300">·</span>
              <span className="text-slate-800">{activeTopic.category}</span>
              <span className="text-slate-300">·</span>
              <span className="font-mono text-emerald-800">{activeTopic.pdvsaNormRef}</span>
              <span className="text-slate-300">·</span>
              <span className="font-mono text-slate-700">{activeTopic.api653Ref}</span>
            </div>

            <h2 className="text-lg font-bold leading-snug text-slate-950 sm:text-xl">
              {activeTopic.title}
            </h2>

            <p className="text-xs leading-relaxed text-slate-700 sm:text-sm">
              <span className="font-semibold text-slate-900">Objetivo de la reunión:</span>{' '}
              {activeTopic.objective}
            </p>

            <div className="pt-0.5 text-xs text-slate-600">
              <span className="font-semibold text-slate-800">Frente aplicable:</span>{' '}
              {activeTopic.applicableTanksOrFronts}
            </div>
          </div>

          {/* Interactive 5:00 Timer Module */}
          <div className="w-full shrink-0 rounded-lg border border-slate-200 bg-slate-50 p-3.5 lg:w-72">
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-sky-700" />
                Cronómetro Charla
              </span>
              <span className="font-mono text-slate-700 tabular-nums">
                Bloque {activeBlockIndex + 1} / 4
              </span>
            </div>

            <div className="mt-2 flex items-baseline justify-between">
              <span
                className={`font-mono text-3xl font-extrabold tracking-tight tabular-nums ${
                  remainingSeconds === 0
                    ? 'text-emerald-700'
                    : remainingSeconds <= 45
                      ? 'text-amber-700'
                      : 'text-slate-900'
                }`}
              >
                {formatMmSs(remainingSeconds)}
              </span>
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                {formatMmSs(elapsedSeconds)} / 05:00
              </span>
            </div>

            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-sm bg-slate-200">
              <div
                className={`h-full transition-all duration-300 ${
                  remainingSeconds === 0 ? 'bg-emerald-600' : 'bg-sky-700'
                }`}
                style={{ width: `${timerPct}%` }}
              />
            </div>

            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (elapsedSeconds >= TOTAL_TALK_SECONDS) {
                    setElapsedSeconds(0);
                    setIsRunning(true);
                  } else {
                    setIsRunning((prev) => !prev);
                  }
                }}
                className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold text-white transition-colors ${
                  isRunning
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-emerald-700 hover:bg-emerald-800'
                }`}
              >
                {isRunning ? (
                  <>
                    <Pause className="h-3.5 w-3.5" />
                    Pausar
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" />
                    {elapsedSeconds > 0 && elapsedSeconds < TOTAL_TALK_SECONDS
                      ? 'Reanudar'
                      : 'Iniciar 5:00'}
                  </>
                )}
              </button>

              <button
                type="button"
                aria-label="Reiniciar cronómetro a 5 minutos"
                onClick={() => {
                  setIsRunning(false);
                  setElapsedSeconds(0);
                }}
                className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* 4 Paced Speaking Blocks */}
        <div className="p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
              <BookOpenCheck className="h-4 w-4 text-sky-700" />
              Guion Estructurado para Exponer al Personal en 5 Minutos
            </h4>
            <span className="text-[11px] text-slate-500">
              Haga clic en cualquier bloque para sincronizar el cronómetro a ese tramo
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {activeTopic.scriptBlocks.map((block, idx) => {
              const isCurrent = idx === activeBlockIndex && (isRunning || elapsedSeconds > 0);
              return (
                <button
                  key={block.id}
                  type="button"
                  onClick={() => setElapsedSeconds(block.startSecond)}
                  className={`flex flex-col rounded-md border p-3.5 text-left transition-colors ${
                    isCurrent
                      ? 'border-sky-600 bg-sky-50/70'
                      : 'border-slate-200 bg-slate-50/50 hover:border-slate-300 hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`font-mono text-xs font-bold tabular-nums ${
                        isCurrent ? 'text-sky-800' : 'text-slate-800'
                      }`}
                    >
                      {block.label}
                    </span>
                    {isCurrent && (
                      <span className="text-[11px] font-bold uppercase tracking-wide text-sky-700">
                        En Exposición
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-700 sm:text-[13px]">
                    {block.talkingPoint}
                  </p>
                </button>
              );
            })}
          </div>

          {/* EPP, Checklist & Rapid Verification Questions */}
          <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* EPP + Checklist */}
            <div className="space-y-4 lg:col-span-6">
              <div className="rounded-md border border-slate-200 bg-white p-3.5">
                <h5 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  EPP Obligatorio del Frente
                </h5>
                <ul className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {activeTopic.eppRequired.map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-2 rounded bg-slate-50 px-2.5 py-1.5 text-xs text-slate-800"
                    >
                      <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-md border border-slate-200 bg-white p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <h5 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
                    <CheckSquare className="h-3.5 w-3.5 text-sky-700" />
                    Verificación Pre-Tarea en Sitio
                  </h5>
                  <span className="font-mono text-xs font-semibold text-slate-600 tabular-nums">
                    {completedChecksCount} / {activeTopic.criticalChecklist.length}
                  </span>
                </div>
                <div className="mt-2 space-y-1.5">
                  {activeTopic.criticalChecklist.map((checkText, idx) => {
                    const checked = Boolean(checkedItems[idx]);
                    return (
                      <label
                        key={checkText}
                        className={`flex cursor-pointer items-start gap-2 rounded border px-2.5 py-2 text-xs transition-colors ${
                          checked
                            ? 'border-emerald-300 bg-emerald-50/70 text-emerald-950'
                            : 'border-slate-200 bg-slate-50/40 text-slate-800 hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setCheckedItems((prev) => ({
                              ...prev,
                              [idx]: !prev[idx],
                            }))
                          }
                          className="mt-0.5 h-3.5 w-3.5 accent-emerald-700"
                        />
                        <span>{checkText}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* 3 Verification Questions + Contextual OTs */}
            <div className="space-y-4 lg:col-span-6">
              <div className="rounded-md border border-slate-200 bg-white p-3.5">
                <h5 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
                  <HelpCircle className="h-3.5 w-3.5 text-amber-700" />
                  3 Preguntas Orales para Comprobar Comprensión (4:15 – 5:00)
                </h5>
                <div className="mt-2 space-y-2">
                  {activeTopic.verificationQuestions.map((rawQ, idx) => {
                    const { question, answer } = splitQuestionAnswer(rawQ);
                    const isOpen = Boolean(revealedAnswers[idx]);
                    return (
                      <div
                        key={question}
                        className="rounded border border-slate-200 bg-slate-50/60 p-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-semibold text-slate-900">
                            {idx + 1}. {question}
                          </p>
                          {answer && (
                            <button
                              type="button"
                              onClick={() =>
                                setRevealedAnswers((prev) => ({
                                  ...prev,
                                  [idx]: !prev[idx],
                                }))
                              }
                              className="shrink-0 text-[11px] font-bold text-sky-700 hover:underline"
                            >
                              {isOpen ? 'Ocultar' : 'Ver guía'}
                            </button>
                          )}
                        </div>
                        {isOpen && answer && (
                          <p className="mt-1.5 border-t border-slate-200 pt-1.5 text-xs text-emerald-800">
                            <span className="font-semibold">Respuesta esperada:</span> {answer}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {dayContextualOrders.length > 0 && (
                <div className="rounded-md border border-slate-200 bg-white p-3.5">
                  <h5 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Órdenes Activas en Campo para Vincular Hoy ({selectedDate})
                  </h5>
                  <div className="mt-2 space-y-1.5">
                    {dayContextualOrders.map((wo) => (
                      <div
                        key={wo.otCode}
                        className="flex items-center justify-between gap-2 rounded border border-slate-200 bg-slate-50/50 px-2.5 py-1.5 text-xs"
                      >
                        <div className="min-w-0 truncate">
                          <span className="font-mono font-bold text-slate-900">
                            {wo.otCode}
                          </span>
                          <span className="mx-1.5 text-slate-300">·</span>
                          <span className="font-semibold text-sky-800">{wo.tank}</span>
                          <span className="mx-1.5 text-slate-300">·</span>
                          <span className="text-slate-700">{wo.name}</span>
                        </div>
                        {onSelectWorkOrder && (
                          <button
                            type="button"
                            onClick={() => onSelectWorkOrder(wo)}
                            className="shrink-0 font-semibold text-sky-700 hover:underline"
                          >
                            Abrir OT
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Log Today's Talk & Synchronized Cloud History */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Registration Form */}
        <section className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5 xl:col-span-5">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h4 className="text-sm font-bold text-slate-900">
                Registrar Acta de Charla Impartida
              </h4>
              <p className="text-xs text-slate-600">
                Guarda la asistencia y sincroniza automáticamente en la nube
              </p>
            </div>
            <Users className="h-4 w-4 text-sky-700" />
          </div>

          {saveNotice && (
            <div className="mt-3 flex items-center gap-2 rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900">
              <Check className="h-4 w-4 shrink-0 text-emerald-700" />
              <span>{saveNotice}</span>
            </div>
          )}

          <form onSubmit={handleSaveTalkLog} className="mt-3 space-y-3">
            <div className="rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
              <div className="font-mono font-bold text-sky-800">
                {activeTopic.code} · {selectedDate}
              </div>
              <div className="mt-0.5 font-semibold text-slate-900">{activeTopic.title}</div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-600">
                  Tanque / Frente de Obra
                </label>
                <select
                  value={formTank}
                  onChange={(e) => setFormTank(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-sky-600 focus:outline-none"
                >
                  {INSTITUTIONAL_META.tanques.map((t) => (
                    <option key={t} value={t}>
                      Tanque {t}
                    </option>
                  ))}
                  <option value="Frac Tank T 23-03">Frac Tank T 23-03</option>
                  <option value="Flota / Cisternas">Flota / Cisternas</option>
                  <option value="Planta Guatire (General)">Planta Guatire (General)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-600">
                  N° Trabajadores Asistentes
                </label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={formAttendeeCount}
                  onChange={(e) => setFormAttendeeCount(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-600">
                Expositor (Supervisor / Inspector SIHO)
              </label>
              <input
                type="text"
                list="siho-presenters-list"
                value={formPresenter}
                onChange={(e) => setFormPresenter(e.target.value)}
                placeholder="Nombre del supervisor o inspector SIHO"
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                required
              />
              <datalist id="siho-presenters-list">
                {personnelRoster.map((p) => (
                  <option key={p.id} value={`${p.fullName} (${p.cargoEspecifico})`} />
                ))}
              </datalist>
            </div>

            {personnelRoster.length > 0 && (
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                  Selección Rápida de Nómina ({personnelRoster.length} disponibles)
                </div>
                <div className="mt-1.5 flex max-h-24 flex-wrap gap-1.5 overflow-y-auto rounded border border-slate-200 bg-slate-50/70 p-2">
                  {personnelRoster.slice(0, 18).map((member) => {
                    const label = `${member.fullName} (${member.cargoEspecifico})`;
                    const selected = formAttendeeNames.includes(label);
                    return (
                      <button
                        key={member.id}
                        type="button"
                        onClick={() => handleTogglePersonnelAttendee(member)}
                        className={`rounded border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                          selected
                            ? 'border-emerald-600 bg-emerald-700 text-white'
                            : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400'
                        }`}
                      >
                        {member.fullName}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-600">
                Personal Asistente / Cuadrilla
              </label>
              <textarea
                rows={2}
                value={formAttendeeNames}
                onChange={(e) => setFormAttendeeNames(e.target.value)}
                placeholder="Ej: Cuadrilla de 5 trabajadores — remoción de fibra y saneamiento T-23-02..."
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-600">
                Compromisos y Observaciones del Frente
              </label>
              <textarea
                rows={2}
                value={formObservations}
                onChange={(e) => setFormObservations(e.target.value)}
                placeholder="Acuerdos de seguridad, desvío corregido o verificación de ART..."
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-emerald-700 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-emerald-800"
            >
              <Check className="h-4 w-4" />
              Guardar Registro de Charla Diaria
            </button>
          </form>
        </section>

        {/* Cloud History Table */}
        <section className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5 xl:col-span-7">
          <div className="flex flex-col gap-3 border-b border-slate-100 pb-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h4 className="text-sm font-bold text-slate-900">
                Historial de Charlas Diarias SIHO
              </h4>
              <p className="text-xs text-slate-600">
                Registro histórico multi-dispositivo con exportación individual en PDF
              </p>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={historyQuery}
                onChange={(e) => setHistoryQuery(e.target.value)}
                placeholder="Buscar fecha, tema, tanque..."
                className="w-full rounded-md border border-slate-300 bg-slate-50 py-1.5 pl-8 pr-2.5 text-xs text-slate-900 focus:border-sky-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {filteredLogs.length === 0 ? (
            <div className="mt-4 rounded-md border border-dashed border-slate-300 bg-slate-50/70 px-4 py-10 text-center">
              <p className="text-xs font-semibold text-slate-700">
                {talkLogs.length === 0
                  ? 'Aún no hay charlas diarias registradas para esta campaña.'
                  : 'No se encontraron charlas con ese criterio de búsqueda.'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Exponga el guion de 5 minutos arriba y registre el acta para generar su archivo oficial.
              </p>
            </div>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Fecha</th>
                    <th className="px-3 py-2">Tema / Norma</th>
                    <th className="px-3 py-2">Frente</th>
                    <th className="px-3 py-2">Expositor</th>
                    <th className="px-3 py-2 text-right">Asist.</th>
                    <th className="px-3 py-2 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {filteredLogs.map((rec) => {
                    const matchedTopic =
                      SIAHO_DAILY_TOPIC_CATALOG.find((t) => t.id === rec.topicId) ??
                      selectDailySihoTopic({ dateYmd: rec.talkDateYmd });
                    return (
                      <tr key={rec.id} className="hover:bg-slate-50/70">
                        <td className="whitespace-nowrap px-3 py-2.5 font-mono font-bold text-slate-900 tabular-nums">
                          {rec.talkDateYmd}
                        </td>
                        <td className="max-w-xs px-3 py-2.5">
                          <div className="font-semibold text-slate-900">
                            <span className="font-mono text-sky-800">{rec.topicCode}</span> ·{' '}
                            {rec.title}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            {rec.pdvsaNormRef} · {rec.api653Ref}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 font-semibold text-slate-700">
                          {rec.tank}
                        </td>
                        <td className="px-3 py-2.5 text-slate-700">{rec.presenter}</td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono font-bold text-emerald-700 tabular-nums">
                          {rec.attendeeCount}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              title="Descargar Acta PDF"
                              onClick={() => handleDownloadPdf(matchedTopic, rec)}
                              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-sky-600 hover:text-sky-800"
                            >
                              <FileDown className="h-3.5 w-3.5" />
                              PDF
                            </button>
                            <button
                              type="button"
                              title="Eliminar registro"
                              onClick={() => handleDeleteLog(rec.id)}
                              className="inline-flex items-center rounded border border-slate-200 bg-white p-1 text-slate-400 hover:border-rose-300 hover:text-rose-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
