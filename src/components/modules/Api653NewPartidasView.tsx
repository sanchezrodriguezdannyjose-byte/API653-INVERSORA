import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckSquare,
  Copy,
  ExternalLink,
  FileDown,
  FilePlus2,
  FileText,
  Filter,
  Loader2,
  Pencil,
  RotateCcw,
  Search,
  ShieldAlert,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  ADMISSIBILITY_META,
  EETT_BOQ_CHAPTERS,
  EETT_CHAPTER_OPTIONS,
  EETT_DISCIPLINE_OPTIONS,
  EETT_DISCREPANCIES,
  EETT_DOCUMENT_SUMMARY,
  EETT_SCOPE_LIMITS,
  EETT_UNIT_OPTIONS,
  PROPOSED_NEW_PARTIDAS,
  PartidaAdmissibility,
  PartidaDiscipline,
  ProposedNewPartida,
} from '../../data/api653EettScopeData';
import {
  ExportPartidaEntry,
  exportNewPartidasProposalDocx,
  exportNewPartidasProposalPdf,
} from '../../utils/api653NewPartidasExports';

type SubTab = 'partidas' | 'resumen' | 'computos' | 'discrepancias';

interface PartidaOverride {
  qty?: number;
  unit?: string;
  notes?: string;
}

interface PersistedState {
  selectedIds: string[];
  overrides: Record<string, PartidaOverride>;
  customPartidas: ProposedNewPartida[];
}

const STORAGE_KEY = 'sgm_api653_new_partidas_v1';

const DEFAULT_SELECTED_IDS = PROPOSED_NEW_PARTIDAS.filter(
  (p) => p.admissibility === 'dentro_alcance'
).map((p) => p.id);

function loadPersistedState(): PersistedState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { selectedIds: DEFAULT_SELECTED_IDS, overrides: {}, customPartidas: [] };
    }
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    return {
      selectedIds: Array.isArray(parsed.selectedIds)
        ? parsed.selectedIds.filter((x): x is string => typeof x === 'string')
        : DEFAULT_SELECTED_IDS,
      overrides:
        parsed.overrides && typeof parsed.overrides === 'object' ? parsed.overrides : {},
      customPartidas: Array.isArray(parsed.customPartidas) ? parsed.customPartidas : [],
    };
  } catch {
    return { selectedIds: DEFAULT_SELECTED_IDS, overrides: {}, customPartidas: [] };
  }
}

interface FormState {
  editingId: string | null;
  chapterRef: string;
  discipline: PartidaDiscipline;
  title: string;
  description: string;
  unit: string;
  defaultQty: string;
  eettRef: string;
  api653Ref: string;
  admissibility: PartidaAdmissibility;
  paymentBasis: string;
  deliverables: string;
  technicalJustification: string;
}

const EMPTY_FORM: FormState = {
  editingId: null,
  chapterRef: '6.10',
  discipline: 'Integridad / API 653',
  title: '',
  description: '',
  unit: 'act',
  defaultQty: '1',
  eettRef: '',
  api653Ref: '',
  admissibility: 'condicional_sec8',
  paymentBasis: '100% contra entrega de informe y acta de conformidad firmada por PDVSA.',
  deliverables: 'Registro fotográfico, protocolo QA/QC y soporte para Dossier API 653.',
  technicalJustification: '',
};

interface Api653NewPartidasViewProps {
  initialQuery?: string;
}

export function Api653NewPartidasView({ initialQuery = '' }: Api653NewPartidasViewProps) {
  const [subTab, setSubTab] = useState<SubTab>('partidas');
  const [state, setState] = useState<PersistedState>(() => loadPersistedState());
  const [search, setSearch] = useState(initialQuery);
  const [boqSearch, setBoqSearch] = useState('');
  const [chapterFilter, setChapterFilter] = useState<string>('all');
  const [admissFilter, setAdmissFilter] = useState<'all' | PartidaAdmissibility>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [exportBusy, setExportBusy] = useState<'pdf' | 'docx' | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [proposalRefLabel, setProposalRefLabel] = useState('Mesa Técnica T23-01 · PD Guatire');

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage errors
    }
  }, [state]);

  useEffect(() => {
    if (initialQuery) setSearch(initialQuery);
  }, [initialQuery]);

  const showToast = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback((cur) => (cur === msg ? null : cur)), 3400);
  };

  const allPartidas = useMemo<ProposedNewPartida[]>(
    () => [...PROPOSED_NEW_PARTIDAS, ...state.customPartidas],
    [state.customPartidas]
  );

  const selectedSet = useMemo(() => new Set(state.selectedIds), [state.selectedIds]);

  const filteredPartidas = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allPartidas.filter((p) => {
      if (chapterFilter !== 'all' && p.chapterRef !== chapterFilter) return false;
      if (admissFilter !== 'all' && p.admissibility !== admissFilter) return false;
      if (!q) return true;
      return (
        p.suggestedCode.toLowerCase().includes(q) ||
        p.title.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.discipline.toLowerCase().includes(q) ||
        p.eettRef.toLowerCase().includes(q) ||
        p.api653Ref.toLowerCase().includes(q) ||
        p.chapterRef.toLowerCase().includes(q)
      );
    });
  }, [allPartidas, chapterFilter, admissFilter, search]);

  const filteredBoq = useMemo(() => {
    const q = boqSearch.trim().toLowerCase();
    if (!q) return EETT_BOQ_CHAPTERS;
    return EETT_BOQ_CHAPTERS.filter(
      (c) =>
        c.chapter.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q) ||
        c.keyQuantities.toLowerCase().includes(q) ||
        c.observations.toLowerCase().includes(q) ||
        c.coatingOrNorm.toLowerCase().includes(q)
    );
  }, [boqSearch]);

  const getEffectiveQty = (p: ProposedNewPartida): number => {
    const ov = state.overrides[p.id]?.qty;
    return typeof ov === 'number' && Number.isFinite(ov) && ov > 0 ? ov : p.defaultQty;
  };

  const getEffectiveUnit = (p: ProposedNewPartida): string => {
    const ov = state.overrides[p.id]?.unit;
    return ov && ov.trim() ? ov : p.unit;
  };

  const getEffectiveNotes = (p: ProposedNewPartida): string => state.overrides[p.id]?.notes ?? '';

  const selectedEntries = useMemo<ExportPartidaEntry[]>(
    () =>
      allPartidas
        .filter((p) => selectedSet.has(p.id))
        .map((p) => ({
          ...p,
          unit: getEffectiveUnit(p),
          qty: getEffectiveQty(p),
          notes: getEffectiveNotes(p) || undefined,
        })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allPartidas, selectedSet, state.overrides]
  );

  const stats = useMemo(() => {
    const sel = selectedEntries;
    return {
      totalCatalog: allPartidas.length,
      customCount: state.customPartidas.length,
      selectedCount: sel.length,
      enAlcance: sel.filter((p) => p.admissibility === 'dentro_alcance').length,
      sec8: sel.filter((p) => p.admissibility === 'condicional_sec8').length,
      gg: sel.filter((p) => p.admissibility === 'evaluar_gg').length,
    };
  }, [allPartidas.length, selectedEntries, state.customPartidas.length]);

  const toggleSelect = (id: string) => {
    setState((prev) => {
      const exists = prev.selectedIds.includes(id);
      return {
        ...prev,
        selectedIds: exists
          ? prev.selectedIds.filter((x) => x !== id)
          : [...prev.selectedIds, id],
      };
    });
  };

  const selectAllFiltered = () => {
    const ids = filteredPartidas.map((p) => p.id);
    setState((prev) => ({
      ...prev,
      selectedIds: Array.from(new Set([...prev.selectedIds, ...ids])),
    }));
  };

  const clearSelection = () => {
    setState((prev) => ({ ...prev, selectedIds: [] }));
  };

  const selectPresetEnAlcance = () => {
    const ids = allPartidas
      .filter((p) => p.admissibility === 'dentro_alcance')
      .map((p) => p.id);
    setState((prev) => ({ ...prev, selectedIds: ids }));
    showToast(`Seleccionadas ${ids.length} partidas «Dentro de alcance EETT».`);
  };

  const updateOverride = (id: string, patch: PartidaOverride) => {
    setState((prev) => ({
      ...prev,
      overrides: {
        ...prev.overrides,
        [id]: { ...prev.overrides[id], ...patch },
      },
    }));
  };

  const nextCustomCode = (): string => {
    const usedNums = allPartidas
      .map((p) => {
        const m = /PN-653-(\d+)/i.exec(p.suggestedCode);
        return m ? Number(m[1]) : 0;
      })
      .filter((n) => n > 0);
    const next = (usedNums.length ? Math.max(...usedNums) : 22) + 1;
    return `PN-653-${String(next).padStart(2, '0')}`;
  };

  const openCreateModal = () => {
    setForm(EMPTY_FORM);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (p: ProposedNewPartida) => {
    setForm({
      editingId: p.isCustom ? p.id : null,
      chapterRef: p.chapterRef,
      discipline: p.discipline,
      title: p.isCustom ? p.title : `${p.title} (Copia)`,
      description: p.description,
      unit: getEffectiveUnit(p),
      defaultQty: String(getEffectiveQty(p)),
      eettRef: p.eettRef,
      api653Ref: p.api653Ref,
      admissibility: p.admissibility,
      paymentBasis: p.paymentBasis,
      deliverables: p.deliverables,
      technicalJustification: p.technicalJustification,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSaveForm = () => {
    if (!form.title.trim()) {
      setFormError('Indica un título descriptivo para la partida nueva.');
      return;
    }
    if (!form.eettRef.trim() || !form.api653Ref.trim()) {
      setFormError(
        'Para mantener la partida dentro de los límites contractuales debes indicar la referencia EETT y la referencia API 653.'
      );
      return;
    }
    if (!form.technicalJustification.trim()) {
      setFormError('Agrega la justificación técnica/contractual que respalda esta partida.');
      return;
    }
    const qtyNum = Number(form.defaultQty);
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      setFormError('La cantidad referencial debe ser un número mayor que 0.');
      return;
    }

    if (form.editingId) {
      setState((prev) => ({
        ...prev,
        customPartidas: prev.customPartidas.map((p) =>
          p.id === form.editingId
            ? {
                ...p,
                chapterRef: form.chapterRef,
                discipline: form.discipline,
                title: form.title.trim(),
                description: form.description.trim() || form.title.trim(),
                unit: form.unit,
                defaultQty: qtyNum,
                eettRef: form.eettRef.trim(),
                api653Ref: form.api653Ref.trim(),
                admissibility: form.admissibility,
                paymentBasis: form.paymentBasis.trim(),
                deliverables: form.deliverables.trim(),
                technicalJustification: form.technicalJustification.trim(),
              }
            : p
        ),
      }));
      showToast('Partida personalizada actualizada.');
    } else {
      const id = `pn-custom-${Date.now()}`;
      const newItem: ProposedNewPartida = {
        id,
        suggestedCode: nextCustomCode(),
        chapterRef: form.chapterRef,
        discipline: form.discipline,
        title: form.title.trim(),
        description: form.description.trim() || form.title.trim(),
        unit: form.unit,
        defaultQty: qtyNum,
        eettRef: form.eettRef.trim(),
        api653Ref: form.api653Ref.trim(),
        admissibility: form.admissibility,
        paymentBasis: form.paymentBasis.trim() || 'A definir según aprobación escrita Sec. 8.',
        deliverables: form.deliverables.trim() || 'Soportes QA/QC y acta de aceptación.',
        technicalJustification: form.technicalJustification.trim(),
        isCustom: true,
      };
      setState((prev) => ({
        ...prev,
        customPartidas: [...prev.customPartidas, newItem],
        selectedIds: [...prev.selectedIds, id],
      }));
      setExpandedId(id);
      showToast(`Partida ${newItem.suggestedCode} creada y añadida a la propuesta.`);
    }
    setModalOpen(false);
  };

  const handleDeleteCustom = (id: string) => {
    setState((prev) => ({
      ...prev,
      customPartidas: prev.customPartidas.filter((p) => p.id !== id),
      selectedIds: prev.selectedIds.filter((x) => x !== id),
    }));
    setDeleteConfirmId(null);
    showToast('Partida personalizada eliminada.');
  };

  const handleResetDefaults = () => {
    setState({ selectedIds: DEFAULT_SELECTED_IDS, overrides: {}, customPartidas: [] });
    setDeleteConfirmId(null);
    showToast('Se restablecieron las partidas y cantidades de referencia.');
  };

  const handleExport = async (format: 'pdf' | 'docx') => {
    if (exportBusy) return;
    if (selectedEntries.length === 0) {
      showToast('Selecciona al menos una partida para exportar la propuesta oficial.');
      return;
    }
    setExportBusy(format);
    try {
      const opts = {
        selectedPartidas: selectedEntries,
        includeDiscrepancies: true,
        includeScopeLimits: true,
        proposalRefLabel: proposalRefLabel.trim() || undefined,
      };
      if (format === 'pdf') {
        exportNewPartidasProposalPdf(opts);
        showToast(`PDF oficial descargado (${selectedEntries.length} partidas).`);
      } else {
        await exportNewPartidasProposalDocx(opts);
        showToast(`Word oficial descargado (${selectedEntries.length} partidas).`);
      }
    } catch {
      showToast('No se pudo generar el documento. Intente nuevamente.');
    } finally {
      setExportBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-sky-800">
              <span>{EETT_DOCUMENT_SUMMARY.code}</span>
              <span aria-hidden="true">·</span>
              <span>{EETT_DOCUMENT_SUMMARY.revision}</span>
              <span aria-hidden="true">·</span>
              <span>Tanque {EETT_DOCUMENT_SUMMARY.tankTag} ({EETT_DOCUMENT_SUMMARY.product})</span>
            </div>
            <h3 className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">
              Actividades y Partidas Nuevas dentro del Alcance EETT + API 653
            </h3>
            <p className="text-xs leading-relaxed text-slate-600">
              Interpretación técnica de las {EETT_DOCUMENT_SUMMARY.totalPdfPages} páginas anexas ({EETT_DOCUMENT_SUMMARY.issueDate}, sello {EETT_DOCUMENT_SUMMARY.commissionStamp}). Selecciona, ajusta cantidades o crea nuevas partidas sustentadas en las cláusulas del documento y API Std 653.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <a
              href={EETT_DOCUMENT_SUMMARY.pdfAssetPath}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[42px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors active:scale-[0.98] hover:border-sky-600 hover:text-sky-700"
            >
              <ExternalLink className="h-4 w-4 text-sky-700" />
              <span>PDF Original Anexo</span>
            </a>
            <button
              type="button"
              onClick={() => void handleExport('pdf')}
              disabled={exportBusy !== null}
              className="inline-flex min-h-[42px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-rose-300 bg-rose-50 px-3 text-xs font-semibold text-rose-800 transition-colors active:scale-[0.98] hover:bg-rose-100 disabled:opacity-60"
            >
              {exportBusy === 'pdf' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
              <span>PDF Oficial ({stats.selectedCount})</span>
            </button>
            <button
              type="button"
              onClick={() => void handleExport('docx')}
              disabled={exportBusy !== null}
              className="inline-flex min-h-[42px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-sky-300 bg-sky-50 px-3 text-xs font-semibold text-sky-900 transition-colors active:scale-[0.98] hover:bg-sky-100 disabled:opacity-60"
            >
              {exportBusy === 'docx' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
              <span>Word Oficial ({stats.selectedCount})</span>
            </button>
          </div>
        </div>

        {/* Compact KPI strip */}
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-md border border-slate-200 bg-white px-3 py-2">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Seleccionadas
            </div>
            <div className="font-mono text-lg font-bold tabular-nums text-slate-900">
              {stats.selectedCount} / {stats.totalCatalog}
            </div>
          </div>
          <div className="rounded-md border border-emerald-200 bg-emerald-50/60 px-3 py-2">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-emerald-800">
              En alcance EETT
            </div>
            <div className="font-mono text-lg font-bold tabular-nums text-emerald-900">
              {stats.enAlcance}
            </div>
          </div>
          <div className="rounded-md border border-amber-200 bg-amber-50/60 px-3 py-2">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-amber-800">
              Condicional Sec. 8
            </div>
            <div className="font-mono text-lg font-bold tabular-nums text-amber-900">
              {stats.sec8}
            </div>
          </div>
          <div className="rounded-md border border-sky-200 bg-sky-50/60 px-3 py-2">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-sky-800">
              Evaluar GG / Propias
            </div>
            <div className="font-mono text-lg font-bold tabular-nums text-sky-900">
              {stats.gg} · {stats.customCount}
            </div>
          </div>
        </div>

        {feedback && (
          <div className="mt-2.5 flex items-center justify-between gap-2 rounded-md border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-medium text-sky-900">
            <span>{feedback}</span>
            <button type="button" onClick={() => setFeedback(null)} aria-label="Cerrar aviso">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Swipeable Snap-Scroll Sub-Navigation */}
      <div className="flex snap-x snap-mandatory gap-1.5 overflow-x-auto rounded-lg bg-slate-100 p-1.5 touch-pan-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {(
          [
            ['partidas', `Partidas Nuevas (${stats.totalCatalog})`],
            ['resumen', 'Resumen EETT Rev. 4'],
            ['computos', 'Cómputos Base (6.1–6.20)'],
            ['discrepancias', `Discrepancias y Límites (${EETT_DISCREPANCIES.length})`],
          ] as const
        ).map(([id, lbl]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`min-h-[42px] shrink-0 snap-center whitespace-nowrap rounded-md px-3.5 text-xs font-semibold transition-colors ${
              subTab === id
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {/* Sec. 8 Mandatory Contractual Boundary Notice */}
      <div className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
        <div>
          <span className="font-bold">Límite contractual (Secc. 8): </span>
          {EETT_DOCUMENT_SUMMARY.sec8ClauseText}
        </div>
      </div>

      {/* TAB 1: PARTIDAS NUEVAS (INTERACTIVE BUILDER) */}
      {subTab === 'partidas' && (
        <div className="space-y-3">
          {/* Toolbar */}
          <div className="space-y-2.5 rounded-lg border border-slate-200 bg-white p-3">
            <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filtrar partidas: UT, TML, Vacuum Box, RT, cloruros, SCI, RACDA..."
                  className="min-h-[42px] w-full rounded-md border border-slate-300 bg-slate-50 pl-9 pr-8 text-xs text-slate-900 placeholder:text-slate-500 focus:border-sky-600 focus:bg-white focus:outline-none"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label="Limpiar filtro"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5">
                  <Filter className="h-3.5 w-3.5 text-slate-400" />
                  <select
                    value={chapterFilter}
                    onChange={(e) => setChapterFilter(e.target.value)}
                    aria-label="Filtrar por capítulo EETT"
                    className="min-h-[42px] rounded-md border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-sky-600 focus:outline-none"
                  >
                    <option value="all">Todos los capítulos</option>
                    {EETT_CHAPTER_OPTIONS.map((ch) => (
                      <option key={ch.code} value={ch.code}>
                        {ch.label}
                      </option>
                    ))}
                  </select>
                </div>

                <select
                  value={admissFilter}
                  onChange={(e) => setAdmissFilter(e.target.value as 'all' | PartidaAdmissibility)}
                  aria-label="Filtrar por condición de alcance"
                  className="min-h-[42px] rounded-md border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-sky-600 focus:outline-none"
                >
                  <option value="all">Todas las condiciones</option>
                  <option value="dentro_alcance">Dentro de alcance EETT</option>
                  <option value="condicional_sec8">Condicional Sec. 8</option>
                  <option value="evaluar_gg">Evaluar GG</option>
                </select>

                <button
                  type="button"
                  onClick={openCreateModal}
                  className="inline-flex min-h-[42px] items-center gap-1.5 whitespace-nowrap rounded-lg bg-sky-700 px-3.5 text-xs font-bold text-white transition-colors active:scale-[0.98] hover:bg-sky-800"
                >
                  <FilePlus2 className="h-4 w-4" />
                  <span>Crear partida nueva</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={selectPresetEnAlcance}
                  className="min-h-[36px] rounded-md border border-emerald-300 bg-emerald-50 px-2.5 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100"
                >
                  Solo en alcance
                </button>
                <button
                  type="button"
                  onClick={selectAllFiltered}
                  className="min-h-[36px] rounded-md border border-slate-300 bg-white px-2.5 text-[11px] font-semibold text-slate-700 hover:border-sky-600"
                >
                  Marcar visibles ({filteredPartidas.length})
                </button>
                <button
                  type="button"
                  onClick={clearSelection}
                  className="min-h-[36px] rounded-md border border-slate-300 bg-white px-2.5 text-[11px] font-semibold text-slate-700 hover:border-slate-500"
                >
                  Desmarcar
                </button>
                <button
                  type="button"
                  onClick={handleResetDefaults}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 text-[11px] font-semibold text-slate-600 hover:text-slate-900"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Restablecer</span>
                </button>
              </div>

              <div className="flex items-center gap-2 text-[11px] text-slate-600">
                <span className="hidden sm:inline">Referencia en portada:</span>
                <input
                  type="text"
                  value={proposalRefLabel}
                  onChange={(e) => setProposalRefLabel(e.target.value)}
                  className="min-h-[36px] w-48 rounded-md border border-slate-200 bg-slate-50 px-2 text-[11px] text-slate-800 focus:border-sky-600 focus:bg-white focus:outline-none sm:w-56"
                  aria-label="Referencia del documento propuesto"
                />
              </div>
            </div>
          </div>

          {/* Partidas List */}
          {filteredPartidas.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500">
              No hay partidas que coincidan con los filtros actuales.
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredPartidas.map((p) => {
                const selected = selectedSet.has(p.id);
                const expanded = expandedId === p.id;
                const qty = getEffectiveQty(p);
                const unit = getEffectiveUnit(p);
                const notes = getEffectiveNotes(p);
                const meta = ADMISSIBILITY_META[p.admissibility];

                return (
                  <article
                    key={p.id}
                    className={`rounded-lg border transition-colors ${
                      selected
                        ? 'border-sky-300 bg-white'
                        : 'border-slate-200 bg-slate-50/40'
                    }`}
                  >
                    <div className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex min-w-0 flex-1 items-start gap-2.5">
                        <button
                          type="button"
                          onClick={() => toggleSelect(p.id)}
                          aria-label={selected ? `Quitar ${p.suggestedCode}` : `Incluir ${p.suggestedCode}`}
                          className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white text-sky-700 hover:border-sky-600 active:scale-[0.96]"
                        >
                          {selected ? (
                            <CheckSquare className="h-5 w-5" />
                          ) : (
                            <Square className="h-5 w-5 text-slate-400" />
                          )}
                        </button>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className="font-mono font-bold text-slate-900">
                              {p.suggestedCode}
                            </span>
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                              Cap. {p.chapterRef}
                            </span>
                            <span className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}>
                              {meta.shortLabel}
                            </span>
                            {p.isCustom && (
                              <span className="rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-800">
                                Personalizada
                              </span>
                            )}
                          </div>

                          <h4 className="mt-1 text-xs font-bold text-slate-900 sm:text-sm">
                            {p.title}
                          </h4>

                          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-600">
                            <span>
                              <strong className="text-slate-800">EETT:</strong> {p.eettRef}
                            </span>
                            <span>
                              <strong className="text-slate-800">API:</strong> {p.api653Ref}
                            </span>
                            <span>
                              <strong className="text-slate-800">Disciplina:</strong> {p.discipline}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Inline qty + unit controls + expand */}
                      <div className="flex flex-wrap items-center justify-end gap-2 pl-11 sm:pl-0">
                        <div className="flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1">
                          <label htmlFor={`qty-${p.id}`} className="sr-only">
                            Cantidad {p.suggestedCode}
                          </label>
                          <input
                            id={`qty-${p.id}`}
                            type="number"
                            min={0.01}
                            step="any"
                            value={qty}
                            onChange={(e) => {
                              const n = Number(e.target.value);
                              if (Number.isFinite(n) && n > 0) updateOverride(p.id, { qty: n });
                            }}
                            className="w-16 bg-transparent text-right font-mono text-xs font-bold tabular-nums text-slate-900 focus:outline-none"
                          />
                          <select
                            value={unit}
                            onChange={(e) => updateOverride(p.id, { unit: e.target.value })}
                            aria-label={`Unidad ${p.suggestedCode}`}
                            className="bg-transparent text-[11px] font-semibold text-slate-600 focus:outline-none"
                          >
                            {EETT_UNIT_OPTIONS.map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                          </select>
                        </div>

                        <button
                          type="button"
                          onClick={() => setExpandedId(expanded ? null : p.id)}
                          className="min-h-[38px] rounded-md border border-slate-300 bg-white px-2.5 text-[11px] font-semibold text-slate-700 hover:border-sky-600 hover:text-sky-700"
                        >
                          {expanded ? 'Ocultar detalle' : 'Ver sustento'}
                        </button>
                      </div>
                    </div>

                    {expanded && (
                      <div className="space-y-3 border-t border-slate-200 bg-slate-50/70 p-3.5 text-xs">
                        <p className="leading-relaxed text-slate-700">{p.description}</p>

                        <div className="grid gap-2.5 sm:grid-cols-3">
                          <div className="rounded-md border border-slate-200 bg-white p-2.5">
                            <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                              Justificación contractual
                            </div>
                            <p className="mt-1 leading-relaxed text-slate-700">
                              {p.technicalJustification}
                            </p>
                          </div>
                          <div className="rounded-md border border-slate-200 bg-white p-2.5">
                            <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                              Medición y forma de pago
                            </div>
                            <p className="mt-1 leading-relaxed text-slate-700">
                              {p.paymentBasis}
                            </p>
                          </div>
                          <div className="rounded-md border border-slate-200 bg-white p-2.5">
                            <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                              Entregables y soportes
                            </div>
                            <p className="mt-1 leading-relaxed text-slate-700">
                              {p.deliverables}
                            </p>
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor={`notes-${p.id}`}
                            className="block text-[11px] font-semibold text-slate-700"
                          >
                            Observación / nota para el informe oficial (opcional)
                          </label>
                          <input
                            id={`notes-${p.id}`}
                            type="text"
                            value={notes}
                            onChange={(e) => updateOverride(p.id, { notes: e.target.value })}
                            placeholder="Ej. Sujeto a conteo final conjunto en campo con Operaciones Guatire..."
                            className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
                          />
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <span className="text-[11px] text-slate-500">{meta.description}</span>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openEditModal(p)}
                              className="inline-flex min-h-[38px] items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 text-[11px] font-semibold text-slate-700 hover:border-sky-600 hover:text-sky-700"
                            >
                              {p.isCustom ? <Pencil className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                              <span>{p.isCustom ? 'Editar' : 'Duplicar como nueva'}</span>
                            </button>

                            {p.isCustom && (
                              deleteConfirmId === p.id ? (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteCustom(p.id)}
                                    className="min-h-[38px] rounded-md bg-rose-700 px-2.5 text-[11px] font-bold text-white hover:bg-rose-800"
                                  >
                                    Confirmar eliminar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeleteConfirmId(null)}
                                    className="min-h-[38px] rounded-md border border-slate-300 bg-white px-2.5 text-[11px] font-semibold text-slate-600"
                                  >
                                    Cancelar
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setDeleteConfirmId(p.id)}
                                  className="inline-flex min-h-[38px] items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2.5 text-[11px] font-semibold text-rose-800 hover:bg-rose-100"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  <span>Eliminar</span>
                                </button>
                              )
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: RESUMEN INTERPRETADO DEL DOCUMENTO */}
      {subTab === 'resumen' && (
        <div className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {[
              ['Código y Revisión', `${EETT_DOCUMENT_SUMMARY.code} · ${EETT_DOCUMENT_SUMMARY.revision}`],
              ['Fecha / Sello Comisión', `${EETT_DOCUMENT_SUMMARY.issueDate} · ${EETT_DOCUMENT_SUMMARY.commissionStamp}`],
              ['Tanque / Servicio', `${EETT_DOCUMENT_SUMMARY.tankTag} · ${EETT_DOCUMENT_SUMMARY.product} (Techo ${EETT_DOCUMENT_SUMMARY.roofType})`],
              ['Geometría Principal', `Ø ${EETT_DOCUMENT_SUMMARY.diameterM} m × H ${EETT_DOCUMENT_SUMMARY.heightM} m`],
              ['Coordenadas / Ubicación', `${EETT_DOCUMENT_SUMMARY.coordinates} · ${EETT_DOCUMENT_SUMMARY.location}`],
              ['Plazo y Garantía', `${EETT_DOCUMENT_SUMMARY.durationMonths} meses · Garantía ${EETT_DOCUMENT_SUMMARY.warrantyMonths} meses`],
            ].map(([k, v]) => (
              <div key={k} className="rounded-lg border border-slate-200 bg-white p-3">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                  {k}
                </div>
                <div className="mt-1 text-xs font-bold text-slate-900">{v}</div>
              </div>
            ))}
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <h4 className="text-sm font-bold text-slate-900">
              Estructura del documento anexo ({EETT_DOCUMENT_SUMMARY.totalPdfPages} páginas)
            </h4>
            <div className="mt-2.5 grid gap-2.5 md:grid-cols-3">
              {EETT_DOCUMENT_SUMMARY.structureSummary.map((s) => (
                <div key={s.range} className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs">
                  <div className="font-mono text-[11px] font-bold text-sky-700">{s.range}</div>
                  <div className="mt-0.5 font-bold text-slate-900">{s.title}</div>
                  <p className="mt-1 leading-relaxed text-slate-600">{s.notes}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-900">
              Sistemas de recubrimiento exigidos (PDVSA O-201)
            </div>
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <tr>
                  <th className="px-3 py-2">Sistema</th>
                  <th className="px-3 py-2">Servicio</th>
                  <th className="px-3 py-2">Preparación</th>
                  <th className="px-3 py-2">Esquema / EPS</th>
                  <th className="px-3 py-2">Límite Cloruros</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {EETT_DOCUMENT_SUMMARY.coatingSystems.map((cs) => (
                  <tr key={cs.code}>
                    <td className="whitespace-nowrap px-3 py-2.5 font-bold text-slate-900">{cs.code}</td>
                    <td className="px-3 py-2.5 text-slate-700">{cs.service}</td>
                    <td className="px-3 py-2.5 text-slate-700">{cs.surfacePrep}</td>
                    <td className="px-3 py-2.5 text-slate-700">
                      {cs.layers} — <strong>{cs.totalDft}</strong>
                      <div className="text-[11px] text-slate-500">{cs.color}</div>
                    </td>
                    <td className="px-3 py-2.5 text-slate-700">{cs.chlorideLimit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-900">
              Matriz de firmas y aprobaciones de la especificación técnica
            </div>
            <table className="w-full min-w-[540px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <tr>
                  <th className="px-3 py-2">Etapa</th>
                  <th className="px-3 py-2">Responsables</th>
                  <th className="px-3 py-2">Cargo / Gerencia</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {EETT_DOCUMENT_SUMMARY.approvals.map((a) => (
                  <tr key={a.stage}>
                    <td className="whitespace-nowrap px-3 py-2 font-semibold text-sky-800">{a.stage}</td>
                    <td className="px-3 py-2 font-medium text-slate-900">{a.name}</td>
                    <td className="px-3 py-2 text-slate-600">{a.role}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: CÓMPUTOS BASE 6.1–6.20 */}
      {subTab === 'computos' && (
        <div className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-600">
              Consulta rápida de los 20 capítulos ya incluidos en el BOQ (págs. 1–11) para evitar duplicar partidas existentes.
            </p>
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={boqSearch}
                onChange={(e) => setBoqSearch(e.target.value)}
                placeholder="Buscar capítulo o partida base..."
                className="min-h-[40px] w-full rounded-md border border-slate-300 bg-white pl-9 pr-3 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <tr>
                  <th className="px-3 py-2.5">Cap.</th>
                  <th className="px-3 py-2.5">Título / Rango</th>
                  <th className="px-3 py-2.5">Cant. / Alcance Principal</th>
                  <th className="px-3 py-2.5">Norma / Sistema</th>
                  <th className="px-3 py-2.5">Brechas / Observaciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredBoq.map((ch) => (
                  <tr key={ch.chapter} className="align-top hover:bg-slate-50">
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono font-bold text-sky-800">
                      {ch.chapter}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-bold text-slate-900">{ch.title}</div>
                      <div className="font-mono text-[10px] text-slate-500">
                        {ch.itemRange} ({ch.itemCount} ítems · {ch.keyUnits})
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-slate-700">{ch.keyQuantities}</td>
                    <td className="px-3 py-2.5 text-slate-600">{ch.coatingOrNorm}</td>
                    <td className="px-3 py-2.5 text-amber-900">{ch.observations}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: DISCREPANCIAS Y LÍMITES */}
      {subTab === 'discrepancias' && (
        <div className="space-y-4">
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-900">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              <span>Discrepancias documentales y vacíos detectados en el PDF anexo</span>
            </div>
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <tr>
                  <th className="px-3 py-2">Referencia</th>
                  <th className="px-3 py-2">Prioridad</th>
                  <th className="px-3 py-2">Hallazgo</th>
                  <th className="px-3 py-2">Impacto</th>
                  <th className="px-3 py-2">Acción Recomendada</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {EETT_DISCREPANCIES.map((d) => (
                  <tr key={d.id} className="align-top hover:bg-slate-50">
                    <td className="px-3 py-2.5">
                      <div className="font-bold text-slate-900">{d.ref}</div>
                      <div className="font-mono text-[10px] text-slate-500">{d.locationInPdf}</div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      <span
                        className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${
                          d.severity === 'alta'
                            ? 'border-rose-300 bg-rose-50 text-rose-800'
                            : d.severity === 'media'
                            ? 'border-amber-300 bg-amber-50 text-amber-800'
                            : 'border-slate-300 bg-slate-100 text-slate-700'
                        }`}
                      >
                        {d.severity}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-slate-700">{d.finding}</td>
                    <td className="px-3 py-2.5 text-slate-600">{d.impactOnScope}</td>
                    <td className="px-3 py-2.5 font-medium text-sky-900">{d.recommendedAction}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-900">
              Matriz de límites: Dentro vs. Fuera de alcance (API 653 + Sec. 8)
            </div>
            <table className="w-full min-w-[740px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <tr>
                  <th className="px-3 py-2">Área / Disciplina</th>
                  <th className="px-3 py-2 text-emerald-800">Dentro de alcance admisible</th>
                  <th className="px-3 py-2 text-rose-800">Fuera de alcance (Req. Adendum)</th>
                  <th className="px-3 py-2">Cláusula</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {EETT_SCOPE_LIMITS.map((l) => (
                  <tr key={l.id} className="align-top hover:bg-slate-50">
                    <td className="px-3 py-2.5 font-bold text-slate-900">{l.area}</td>
                    <td className="px-3 py-2.5 text-emerald-950">{l.dentroAlcance}</td>
                    <td className="px-3 py-2.5 text-rose-950">{l.fueraAlcance}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[10px] text-slate-600">
                      {l.clauseRef}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: Create / Edit Custom Partida Nueva */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-[75] flex items-end justify-center bg-slate-950/60 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={form.editingId ? 'Editar partida nueva' : 'Crear partida nueva'}
          onClick={() => setModalOpen(false)}
        >
          <div
            className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-xl sm:rounded-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-slate-900 px-4 py-3 text-white">
              <div>
                <h4 className="text-sm font-bold">
                  {form.editingId ? 'Editar partida personalizada' : 'Crear nueva partida dentro del alcance'}
                </h4>
                <p className="text-[11px] text-slate-300">
                  Vincula la actividad a una cláusula de {EETT_DOCUMENT_SUMMARY.code} y a API 653.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-800 text-white hover:bg-slate-700"
                aria-label="Cerrar formulario"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 overflow-y-auto p-4 text-xs">
              {formError && (
                <div className="rounded-md border border-rose-300 bg-rose-50 px-3 py-2 font-medium text-rose-900">
                  {formError}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1">
                  <span className="font-semibold text-slate-700">Capítulo EETT asociado *</span>
                  <select
                    value={form.chapterRef}
                    onChange={(e) => setForm((f) => ({ ...f, chapterRef: e.target.value }))}
                    className="min-h-[42px] w-full rounded-md border border-slate-300 bg-white px-2.5 text-xs focus:border-sky-600 focus:outline-none"
                  >
                    {EETT_CHAPTER_OPTIONS.map((ch) => (
                      <option key={ch.code} value={ch.code}>
                        {ch.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-slate-700">Disciplina técnica *</span>
                  <select
                    value={form.discipline}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, discipline: e.target.value as PartidaDiscipline }))
                    }
                    className="min-h-[42px] w-full rounded-md border border-slate-300 bg-white px-2.5 text-xs focus:border-sky-600 focus:outline-none"
                  >
                    {EETT_DISCIPLINE_OPTIONS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block space-y-1">
                <span className="font-semibold text-slate-700">Título de la partida nueva *</span>
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="Ej. Mapeo UT en zona crítica de la 1ra virola..."
                  className="min-h-[42px] w-full rounded-md border border-slate-300 bg-white px-3 text-xs focus:border-sky-600 focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-semibold text-slate-700">Descripción técnica y alcance</span>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="Describe exactamente qué incluye la ejecución, materiales, equipos y criterio técnico."
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs focus:border-sky-600 focus:outline-none"
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-3">
                <label className="space-y-1">
                  <span className="font-semibold text-slate-700">Unidad *</span>
                  <select
                    value={form.unit}
                    onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))}
                    className="min-h-[42px] w-full rounded-md border border-slate-300 bg-white px-2.5 text-xs focus:border-sky-600 focus:outline-none"
                  >
                    {EETT_UNIT_OPTIONS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-slate-700">Cantidad ref. *</span>
                  <input
                    type="number"
                    min={0.01}
                    step="any"
                    value={form.defaultQty}
                    onChange={(e) => setForm((f) => ({ ...f, defaultQty: e.target.value }))}
                    className="min-h-[42px] w-full rounded-md border border-slate-300 bg-white px-3 font-mono text-xs focus:border-sky-600 focus:outline-none"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-slate-700">Condición *</span>
                  <select
                    value={form.admissibility}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        admissibility: e.target.value as PartidaAdmissibility,
                      }))
                    }
                    className="min-h-[42px] w-full rounded-md border border-slate-300 bg-white px-2.5 text-xs focus:border-sky-600 focus:outline-none"
                  >
                    <option value="dentro_alcance">Dentro de alcance</option>
                    <option value="condicional_sec8">Condicional Sec. 8</option>
                    <option value="evaluar_gg">Evaluar GG</option>
                  </select>
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1">
                  <span className="font-semibold text-slate-700">Referencia EETT (cláusula / pág.) *</span>
                  <input
                    type="text"
                    value={form.eettRef}
                    onChange={(e) => setForm((f) => ({ ...f, eettRef: e.target.value }))}
                    placeholder="Ej. Secc. 21.15.2.1 (pág. 243)"
                    className="min-h-[42px] w-full rounded-md border border-slate-300 bg-white px-3 text-xs focus:border-sky-600 focus:outline-none"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-slate-700">Referencia API 653 / Norma *</span>
                  <input
                    type="text"
                    value={form.api653Ref}
                    onChange={(e) => setForm((f) => ({ ...f, api653Ref: e.target.value }))}
                    placeholder="Ej. API 653 Sec. 4.3 / 12.1"
                    className="min-h-[42px] w-full rounded-md border border-slate-300 bg-white px-3 text-xs focus:border-sky-600 focus:outline-none"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="font-semibold text-slate-700">Justificación técnica / contractual *</span>
                <textarea
                  rows={2}
                  value={form.technicalJustification}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, technicalJustification: e.target.value }))
                  }
                  placeholder="Explica por qué no está cubierta en los cómputos base 6.1–6.20 y cómo respeta los límites del contrato."
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs focus:border-sky-600 focus:outline-none"
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1">
                  <span className="font-semibold text-slate-700">Medición y forma de pago</span>
                  <input
                    type="text"
                    value={form.paymentBasis}
                    onChange={(e) => setForm((f) => ({ ...f, paymentBasis: e.target.value }))}
                    className="min-h-[42px] w-full rounded-md border border-slate-300 bg-white px-3 text-xs focus:border-sky-600 focus:outline-none"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-slate-700">Entregables y soportes</span>
                  <input
                    type="text"
                    value={form.deliverables}
                    onChange={(e) => setForm((f) => ({ ...f, deliverables: e.target.value }))}
                    className="min-h-[42px] w-full rounded-md border border-slate-300 bg-white px-3 text-xs focus:border-sky-600 focus:outline-none"
                  />
                </label>
              </div>
            </div>

            <div className="flex shrink-0 items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSaveForm}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-sky-700 px-4 text-xs font-bold text-white hover:bg-sky-800"
              >
                <Check className="h-4 w-4" />
                <span>{form.editingId ? 'Guardar cambios' : 'Agregar a la propuesta'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
