import { useEffect, useMemo, useState } from 'react';
import {
  CheckCheck,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  RotateCcw,
  Search,
} from 'lucide-react';
import {
  API651_653_STORAGE_KEYS,
  API653_C2_CHECKLIST_SECTIONS,
} from '../../data/api651And653SuiteData';
import {
  ChecklistC2Entry,
  ChecklistC2Status,
  exportChecklistC2Excel,
  exportChecklistC2Pdf,
} from '../../utils/api651And653SuiteExports';

export interface ChecklistC2StoredState {
  inspector: string;
  revision: string;
  date: string;
  roofType: 'ambos' | 'fijo' | 'flotante';
  entries: Record<string, ChecklistC2Entry>;
}

function buildDefaultEntries(): Record<string, ChecklistC2Entry> {
  const out: Record<string, ChecklistC2Entry> = {};
  for (const sec of API653_C2_CHECKLIST_SECTIONS) {
    for (const item of sec.items) {
      out[item.id] = { status: item.defaultStatus ?? 'PEND', obs: '' };
    }
  }
  return out;
}

export function loadChecklistC2State(): ChecklistC2StoredState {
  const defaults: ChecklistC2StoredState = {
    inspector: '',
    revision: '0',
    date: new Date().toISOString().slice(0, 10),
    roofType: 'ambos',
    entries: buildDefaultEntries(),
  };
  try {
    const raw = window.localStorage.getItem(API651_653_STORAGE_KEYS.checklistC2State);
    if (!raw) return defaults;
    const p = JSON.parse(raw) as Partial<ChecklistC2StoredState>;
    return {
      inspector: typeof p.inspector === 'string' ? p.inspector : '',
      revision: typeof p.revision === 'string' ? p.revision : '0',
      date: typeof p.date === 'string' ? p.date : defaults.date,
      roofType: p.roofType === 'fijo' || p.roofType === 'flotante' ? p.roofType : 'ambos',
      entries: { ...defaults.entries, ...(p.entries ?? {}) },
    };
  } catch {
    return defaults;
  }
}

interface Api653ChecklistC2TabProps {
  tankId: string;
  state: ChecklistC2StoredState;
  onChangeState: (next: ChecklistC2StoredState) => void;
}

const STATUS_BUTTONS: Array<{ value: ChecklistC2Status; label: string; activeCls: string }> = [
  { value: 'OK', label: 'OK', activeCls: 'bg-emerald-600 text-white border-emerald-600' },
  { value: 'DEF', label: 'DEF', activeCls: 'bg-rose-600 text-white border-rose-600' },
  { value: 'N.A.', label: 'N.A.', activeCls: 'bg-slate-600 text-white border-slate-600' },
  { value: 'PEND', label: 'PEND', activeCls: 'bg-amber-500 text-white border-amber-500' },
];

export function Api653ChecklistC2Tab({
  tankId,
  state,
  onChangeState,
}: Api653ChecklistC2TabProps) {
  const [sectionFilter, setSectionFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ChecklistC2Status>('ALL');
  const [query, setQuery] = useState('');
  const [busyExport, setBusyExport] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(API651_653_STORAGE_KEYS.checklistC2State, JSON.stringify(state));
    } catch {
      // ignore storage errors
    }
  }, [state]);

  const stats = useMemo(() => {
    let total = 0;
    let ok = 0;
    let def = 0;
    let na = 0;
    let pend = 0;
    for (const sec of API653_C2_CHECKLIST_SECTIONS) {
      for (const item of sec.items) {
        if (state.roofType !== 'ambos' && item.appliesTo !== 'ambos' && item.appliesTo !== state.roofType) {
          continue;
        }
        total += 1;
        const st = state.entries[item.id]?.status ?? item.defaultStatus ?? 'PEND';
        if (st === 'OK') ok += 1;
        else if (st === 'DEF') def += 1;
        else if (st === 'N.A.') na += 1;
        else pend += 1;
      }
    }
    const evaluated = total - pend;
    const pct = total > 0 ? Math.round((evaluated / total) * 100) : 0;
    return { total, ok, def, na, pend, evaluated, pct };
  }, [state.entries, state.roofType]);

  const filteredSections = useMemo(() => {
    const q = query.trim().toLowerCase();
    return API653_C2_CHECKLIST_SECTIONS.filter((sec) => sectionFilter === 'ALL' || sec.code === sectionFilter)
      .map((sec) => ({
        ...sec,
        items: sec.items.filter((item) => {
          if (state.roofType !== 'ambos' && item.appliesTo !== 'ambos' && item.appliesTo !== state.roofType) {
            return false;
          }
          const st = state.entries[item.id]?.status ?? item.defaultStatus ?? 'PEND';
          if (statusFilter !== 'ALL' && st !== statusFilter) return false;
          if (!q) return true;
          const obs = (state.entries[item.id]?.obs ?? '').toLowerCase();
          return (
            item.text.toLowerCase().includes(q) ||
            item.sectionCode.toLowerCase().includes(q) ||
            item.itemCode.toLowerCase().includes(q) ||
            obs.includes(q)
          );
        }),
      }))
      .filter((sec) => sec.items.length > 0);
  }, [sectionFilter, statusFilter, query, state.roofType, state.entries]);

  const setItemStatus = (id: string, status: ChecklistC2Status) => {
    const prev = state.entries[id] ?? { status: 'PEND', obs: '' };
    onChangeState({
      ...state,
      entries: { ...state.entries, [id]: { ...prev, status } },
    });
  };

  const setItemObs = (id: string, obs: string) => {
    const prev = state.entries[id] ?? { status: 'PEND', obs: '' };
    onChangeState({
      ...state,
      entries: { ...state.entries, [id]: { ...prev, obs } },
    });
  };

  const markSectionOk = (sectionCode: string) => {
    const sec = API653_C2_CHECKLIST_SECTIONS.find((s) => s.code === sectionCode);
    if (!sec) return;
    const nextEntries = { ...state.entries };
    for (const item of sec.items) {
      if (state.roofType !== 'ambos' && item.appliesTo !== 'ambos' && item.appliesTo !== state.roofType) {
        continue;
      }
      const prev = nextEntries[item.id] ?? { status: 'PEND', obs: '' };
      if (prev.status !== 'N.A.') {
        nextEntries[item.id] = { ...prev, status: 'OK' };
      }
    }
    onChangeState({ ...state, entries: nextEntries });
  };

  const resetAll = () => {
    onChangeState({
      ...state,
      entries: buildDefaultEntries(),
    });
  };

  const handleExportExcel = async () => {
    setBusyExport(true);
    try {
      await exportChecklistC2Excel({
        tankId,
        inspector: state.inspector,
        revision: state.revision,
        date: state.date,
        roofType: state.roofType,
        entries: state.entries,
      });
    } finally {
      setBusyExport(false);
    }
  };

  const handleExportPdf = () => {
    exportChecklistC2Pdf({
      tankId,
      inspector: state.inspector,
      revision: state.revision,
      date: state.date,
      roofType: state.roofType,
      entries: state.entries,
    });
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-teal-700">
            <ClipboardCheck className="h-3.5 w-3.5" />
            <span>API 653 Anexo C.2 · Rev. 0 (02/01/2018) · Secciones C.2.1–C.2.12</span>
          </div>
          <h3 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
            Lista de Chequeo — Tanque Fuera de Servicio
          </h3>
          <p className="mt-0.5 text-sm text-slate-600">
            Inspección interna interactiva para <strong className="text-slate-900">{tankId}</strong> con control de estado por ítem, observaciones y exportación oficial.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={busyExport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Excel
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            PDF
          </button>
          <button
            type="button"
            onClick={resetAll}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            title="Reiniciar checklist"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Metadata & Progress */}
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <label className="block">
            <span className="text-[11px] font-semibold text-slate-600">Inspector API 653</span>
            <input
              value={state.inspector}
              onChange={(e) => onChangeState({ ...state, inspector: e.target.value })}
              placeholder="Nombre y credencial..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-500 focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold text-slate-600">Revisión</span>
            <input
              value={state.revision}
              onChange={(e) => onChangeState({ ...state, revision: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-500 focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold text-slate-600">Fecha de inspección</span>
            <input
              type="date"
              value={state.date}
              onChange={(e) => onChangeState({ ...state, date: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-500 focus:outline-none"
            />
          </label>
          <div>
            <span className="text-[11px] font-semibold text-slate-600">Tipo de techo</span>
            <div className="mt-1 grid grid-cols-3 gap-0.5 rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
              {(['ambos', 'fijo', 'flotante'] as const).map((rt) => (
                <button
                  key={rt}
                  type="button"
                  onClick={() => onChangeState({ ...state, roofType: rt })}
                  className={`rounded-md py-1 font-semibold capitalize transition ${
                    state.roofType === rt ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {rt}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="mt-4 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-800">
              Avance: {stats.evaluated} / {stats.total} ítems evaluados ({stats.pct}%)
            </span>
            <span className="text-slate-600">
              <strong className="text-emerald-700">{stats.ok} OK</strong> ·{' '}
              <strong className="text-rose-700">{stats.def} DEF</strong> ·{' '}
              <strong className="text-slate-600">{stats.na} N.A.</strong> ·{' '}
              <strong className="text-amber-700">{stats.pend} PEND</strong>
            </span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-teal-600 transition-all duration-300"
              style={{ width: `${stats.pct}%` }}
            />
          </div>
        </div>
      </section>

      {/* Filters */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar ítem, sección u observación..."
            className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-teal-500 focus:outline-none"
          />
        </div>
        <select
          value={sectionFilter}
          onChange={(e) => setSectionFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-teal-500 focus:outline-none"
        >
          <option value="ALL">Todas las secciones (C.2.1–C.2.12)</option>
          {API653_C2_CHECKLIST_SECTIONS.map((s) => (
            <option key={s.code} value={s.code}>
              {s.code} — {s.title}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'ALL' | ChecklistC2Status)}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-teal-500 focus:outline-none"
        >
          <option value="ALL">Todos los estados</option>
          <option value="PEND">Pendientes</option>
          <option value="DEF">Defectos (DEF)</option>
          <option value="OK">Conformes (OK)</option>
          <option value="N.A.">No aplica (N.A.)</option>
        </select>
      </div>

      {/* Checklist Sections */}
      <div className="space-y-4">
        {filteredSections.map((sec) => (
          <section key={sec.code} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
              <div>
                <span className="text-xs font-bold text-teal-800">{sec.code}</span>
                <span className="mx-2 text-slate-300">·</span>
                <span className="text-sm font-bold text-slate-900">{sec.title}</span>
                <span className="ml-2 text-[11px] text-slate-500">{sec.pdfPages}</span>
              </div>
              <button
                type="button"
                onClick={() => markSectionOk(sec.code)}
                className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-700 transition hover:bg-emerald-50"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Marcar sección OK
              </button>
            </div>

            <div className="divide-y divide-slate-100">
              {sec.items.map((item) => {
                const entry = state.entries[item.id] ?? { status: item.defaultStatus ?? 'PEND', obs: '' };
                return (
                  <div
                    key={item.id}
                    className={`grid grid-cols-1 gap-2.5 px-4 py-3 lg:grid-cols-12 lg:items-center ${
                      entry.status === 'DEF' ? 'bg-rose-50/40' : ''
                    }`}
                  >
                    <div className="lg:col-span-6">
                      <div className="flex items-start gap-2">
                        <span className="mt-0.5 shrink-0 font-mono text-[11px] font-bold text-slate-500">
                          {item.sectionCode}.{item.itemCode}
                        </span>
                        <p className="text-xs leading-relaxed text-slate-800">{item.text}</p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1 lg:col-span-3 lg:justify-center">
                      {STATUS_BUTTONS.map((btn) => {
                        const active = entry.status === btn.value;
                        return (
                          <button
                            key={btn.value}
                            type="button"
                            onClick={() => setItemStatus(item.id, btn.value)}
                            className={`rounded border px-2 py-1 text-[11px] font-bold transition ${
                              active
                                ? btn.activeCls
                                : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:text-slate-800'
                            }`}
                          >
                            {btn.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="lg:col-span-3">
                      <input
                        value={entry.obs}
                        onChange={(e) => setItemObs(item.id, e.target.value)}
                        placeholder="Observación / hallazgo..."
                        className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-800 focus:border-teal-500 focus:outline-none"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))}

        {filteredSections.length === 0 && (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-xs text-slate-500">
            No se encontraron ítems que coincidan con los filtros actuales.
          </div>
        )}
      </div>

      {/* Note from Page 14 of PDF */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
        <strong className="text-slate-800">Nota documental (Pág. 14 PDF Anexo C.2):</strong>{' '}
        MFL final report Project No. 057-08-31-1199 by Rosen Inspection Technologies B.V. on October 11, 2003.
      </div>
    </div>
  );
}
