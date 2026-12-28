import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BookOpen,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  ListChecks,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { PROPOSED_NEW_PARTIDAS, ProposedNewPartida } from '../../data/api653EettScopeData';
import { EettNewPartidaPanel } from './EettNewPartidaPanel';
import { COMPUTOS_METRICOS_CHAPTERS } from '../../data/computosMetricosData';
import {
  EETT_EQUIPOS_SIHO,
  EETT_NORMAS_CATEGORIAS,
  EETT_PERSONAL_CLAVE,
  EETT_SECCIONES_RESUMEN,
  EETT_SISTEMAS_PINTURA,
  T2301_DISCREPANCIAS_CONTRACTUALES,
  T2301_EETT_DOC_META,
  T2301_PRECONDICIONES_VALUACION,
} from '../../data/t2301EettValuacionesData';
import {
  AddedNewPartidaEntry,
  DEFAULT_TANK_PARAMS_TK2301,
  EETT_PHASES,
  EETT_PHASE_MAP,
  EettCalcCategory,
  EettPhaseId,
  EettPriority,
  EettTankParams,
  EettVolumetriaStore,
  EnrichedEettPartida,
  PartidaOrgOverride,
  buildDefaultVolumetriaStore,
  buildEnrichedEettPartidas,
  computeChronologicalOrderValue,
  getDefaultPhaseForChapter,
  loadEettVolumetriaStore,
  renumberAddedPartidasChronologically,
  saveEettVolumetriaStore,
} from '../../data/eettVolumetriaCalculations';
import { exportEettVolumetriaExcel } from '../../utils/eettVolumetriaExcelExport';

type SubTabId = 'organizador' | 'calculos' | 'referencia';
type SortMode = 'orden' | 'codigo' | 'fase' | 'prioridad' | 'variacion';

const CALC_CATEGORIES: EettCalcCategory[] = [
  'Geometría de Tanque',
  'Recubrimiento / Preparación',
  'Transporte / Disposición',
  'Peso de Acero',
  'END / Soldadura',
  'Conteo Directo (Planos)',
  'Actividad Global (act)',
];

const PRIORITY_RANK: Record<EettPriority, number> = {
  Alta: 0,
  Media: 1,
  Baja: 2,
};

function fmtNum(val: number, decimals = 2): string {
  return val.toLocaleString('es-VE', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function fmtPct(frac: number): string {
  const pct = frac * 100;
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toLocaleString('es-VE', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}%`;
}

export function Api653EettVolumetriaView() {
  const [store, setStore] = useState<EettVolumetriaStore>(() => loadEettVolumetriaStore());
  const [subTab, setSubTab] = useState<SubTabId>('organizador');
  const [query, setQuery] = useState('');
  const [chapterFilter, setChapterFilter] = useState<string>('all');
  const [phaseFilter, setPhaseFilter] = useState<'all' | EettPhaseId>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | EettPriority>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | EettCalcCategory>('all');
  const [onlyVariances, setOnlyVariances] = useState(false);
  const [onlyIncluded, setOnlyIncluded] = useState(false);
  const [onlyNew, setOnlyNew] = useState(false);
  const [newPanelOpen, setNewPanelOpen] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>('orden');
  const [expandedCode, setExpandedCode] = useState<string | null>(null);
  const [exportOnlyIncluded, setExportOnlyIncluded] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    saveEettVolumetriaStore(store);
  }, [store]);

  const showNotice = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback((cur) => (cur === msg ? null : cur)), 3500);
  };

  const { geometry, partidas } = useMemo(() => buildEnrichedEettPartidas(store), [store]);

  const sortedAllPartidas = useMemo(() => {
    const arr = [...partidas];
    arr.sort((a, b) => {
      if (sortMode === 'orden') {
        return a.org.orden - b.org.orden || a.item.codigo.localeCompare(b.item.codigo, 'es', { numeric: true });
      }
      if (sortMode === 'codigo') {
        return a.item.codigo.localeCompare(b.item.codigo, 'es', { numeric: true });
      }
      if (sortMode === 'fase') {
        const diff = EETT_PHASE_MAP[a.org.fase].order - EETT_PHASE_MAP[b.org.fase].order;
        return diff !== 0 ? diff : a.org.orden - b.org.orden;
      }
      if (sortMode === 'prioridad') {
        const diff = PRIORITY_RANK[a.org.prioridad] - PRIORITY_RANK[b.org.prioridad];
        return diff !== 0 ? diff : a.org.orden - b.org.orden;
      }
      return Math.abs(b.calc.porcentajeDiferencia) - Math.abs(a.calc.porcentajeDiferencia);
    });
    return arr;
  }, [partidas, sortMode]);

  const filteredPartidas = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sortedAllPartidas.filter((p) => {
      if (chapterFilter !== 'all' && p.item.capituloCodigo !== chapterFilter) return false;
      if (phaseFilter !== 'all' && p.org.fase !== phaseFilter) return false;
      if (priorityFilter !== 'all' && p.org.prioridad !== priorityFilter) return false;
      if (categoryFilter !== 'all' && p.calc.categoriaCalculo !== categoryFilter) return false;
      if (onlyVariances && !p.hasSignificantVariance) return false;
      if (onlyIncluded && !p.org.incluida) return false;
      if (onlyNew && !p.isNewPartida) return false;
      if (q) {
        const hay = `${p.item.codigo} ${p.chapterTitle} ${p.item.descripcion} ${p.effectiveAlcance} ${p.calc.formulaSimbolica} ${p.effectiveNote} ${p.refEvaluacion ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [sortedAllPartidas, query, chapterFilter, phaseFilter, priorityFilter, categoryFilter, onlyVariances, onlyIncluded, onlyNew]);

  const calcPartidas = useMemo(
    () =>
      sortedAllPartidas.filter(
        (p) =>
          p.isNewPartida ||
          p.calc.esParametrica ||
          p.calc.categoriaCalculo === 'Peso de Acero' ||
          p.calc.categoriaCalculo === 'Transporte / Disposición' ||
          p.calc.categoriaCalculo === 'END / Soldadura'
      ),
    [sortedAllPartidas]
  );

  const stats = useMemo(() => {
    const included = partidas.filter((p) => p.org.incluida).length;
    const parametric = partidas.filter((p) => p.calc.esParametrica).length;
    const alerts = partidas.filter((p) => p.hasSignificantVariance).length;
    const addedNew = partidas.filter((p) => p.isNewPartida).length;
    const customized = partidas.filter(
      (p) =>
        p.org.cantidadOrganizada !== undefined ||
        Boolean(p.org.alcanceCustom?.trim()) ||
        Boolean(p.org.notaCustom?.trim())
    ).length;
    return { included, parametric, alerts, addedNew, customized };
  }, [partidas]);

  const updateOverride = (code: string, patch: Partial<PartidaOrgOverride>) => {
    setStore((prev) => ({
      ...prev,
      updatedAtIso: new Date().toISOString(),
      overrides: {
        ...prev.overrides,
        [code]: {
          ...prev.overrides[code],
          ...patch,
        },
      },
    }));
  };

  const updateTankParam = (key: keyof EettTankParams, raw: string) => {
    const cleaned = raw.replace(',', '.').trim();
    const num = Number(cleaned);
    if (!Number.isFinite(num) || num < 0) return;
    setStore((prev) => ({
      ...prev,
      updatedAtIso: new Date().toISOString(),
      tankParams: {
        ...prev.tankParams,
        [key]: num,
      },
    }));
  };

  const handleMoveOrder = (code: string, direction: 'up' | 'down') => {
    const ordered = [...partidas].sort((a, b) => a.org.orden - b.org.orden);
    const idx = ordered.findIndex((p) => p.item.codigo === code);
    if (idx < 0) return;
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= ordered.length) return;
    const nextOverrides = { ...store.overrides };
    const aCode = ordered[idx].item.codigo;
    const bCode = ordered[targetIdx].item.codigo;
    const aOrd = nextOverrides[aCode].orden;
    const bOrd = nextOverrides[bCode].orden;
    nextOverrides[aCode] = { ...nextOverrides[aCode], orden: bOrd };
    nextOverrides[bCode] = { ...nextOverrides[bCode], orden: aOrd };
    setStore((prev) => ({
      ...prev,
      updatedAtIso: new Date().toISOString(),
      overrides: nextOverrides,
    }));
  };

  const handleApplyCalculatedToAllParametric = () => {
    const nextOverrides = { ...store.overrides };
    let count = 0;
    partidas.forEach((p) => {
      if (p.calc.esParametrica) {
        nextOverrides[p.item.codigo] = {
          ...nextOverrides[p.item.codigo],
          cantidadOrganizada: p.calc.cantidadCalculada,
        };
        count += 1;
      }
    });
    setStore((prev) => ({
      ...prev,
      updatedAtIso: new Date().toISOString(),
      overrides: nextOverrides,
    }));
    showNotice(`Se aplicaron cantidades calculadas a ${count} partidas paramétricas.`);
  };

  const handleResetStore = () => {
    const fresh = buildDefaultVolumetriaStore();
    setStore(fresh);
    showNotice('Se restauraron los parámetros TK 23-01 y el orden/alcance base EETT.');
  };

  const handleResetTankParams = () => {
    setStore((prev) => ({
      ...prev,
      updatedAtIso: new Date().toISOString(),
      tankParams: { ...DEFAULT_TANK_PARAMS_TK2301 },
    }));
    showNotice('Parámetros geométricos restaurados a TK 23-01 (GTEC-IM-ET-2023-009 Rev. 4).');
  };

  const handleAddFromCatalog = (
    proposed: ProposedNewPartida,
    phase: EettPhaseId,
    priority: EettPriority
  ) => {
    setStore((prev) => {
      if (prev.addedNewPartidas.some((a) => a.sourceProposedId === proposed.id)) return prev;
      const nowIso = new Date().toISOString();
      const draftEntry: AddedNewPartidaEntry = {
        id: proposed.id,
        sourceType: 'eett_catalog',
        sourceProposedId: proposed.id,
        capituloCodigo: proposed.chapterRef,
        codigo: `${proposed.chapterRef}.999`,
        refEvaluacion: proposed.suggestedCode,
        admissibility: proposed.admissibility,
        descripcion: proposed.title,
        alcanceCompleto: proposed.description,
        unidad: proposed.unit,
        cantidad: proposed.defaultQty,
        eettRef: proposed.eettRef,
        api653Ref: proposed.api653Ref,
        medicion: `Medición en ${proposed.unit} verificada en sitio según ${proposed.api653Ref}.`,
        formaPago: proposed.paymentBasis,
        soportesExigidos: proposed.deliverables
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        normasAplicables: ['GTEC-IM-ET-2023-009 Rev. 4', proposed.api653Ref],
        justificacionTecnica: proposed.technicalJustification,
        createdAtIso: nowIso,
      };
      const { addedNewPartidas, overrides } = renumberAddedPartidasChronologically(
        [...prev.addedNewPartidas, draftEntry],
        prev.overrides
      );
      const placed = addedNewPartidas.find((a) => a.id === draftEntry.id);
      if (placed) {
        overrides[placed.codigo] = {
          orden: computeChronologicalOrderValue(placed.codigo, placed.capituloCodigo),
          fase: phase,
          prioridad: priority,
          incluida: true,
        };
      }
      return { ...prev, updatedAtIso: nowIso, addedNewPartidas, overrides };
    });
    showNotice(`Nueva partida ${proposed.suggestedCode} anexada en Cap. ${proposed.chapterRef} (sombreada en amarillo).`);
  };

  const handleAddAllWithinScope = () => {
    setStore((prev) => {
      const existing = new Set(prev.addedNewPartidas.map((a) => a.sourceProposedId).filter(Boolean));
      const baseMs = Date.now();
      const newOnes: AddedNewPartidaEntry[] = PROPOSED_NEW_PARTIDAS.filter(
        (p) => p.admissibility === 'dentro_alcance' && !existing.has(p.id)
      ).map((proposed, idx) => ({
        id: proposed.id,
        sourceType: 'eett_catalog',
        sourceProposedId: proposed.id,
        capituloCodigo: proposed.chapterRef,
        codigo: `${proposed.chapterRef}.${900 + idx}`,
        refEvaluacion: proposed.suggestedCode,
        admissibility: proposed.admissibility,
        descripcion: proposed.title,
        alcanceCompleto: proposed.description,
        unidad: proposed.unit,
        cantidad: proposed.defaultQty,
        eettRef: proposed.eettRef,
        api653Ref: proposed.api653Ref,
        medicion: `Medición en ${proposed.unit} verificada en sitio según ${proposed.api653Ref}.`,
        formaPago: proposed.paymentBasis,
        soportesExigidos: proposed.deliverables
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        normasAplicables: ['GTEC-IM-ET-2023-009 Rev. 4', proposed.api653Ref],
        justificacionTecnica: proposed.technicalJustification,
        createdAtIso: new Date(baseMs + idx).toISOString(),
      }));
      if (newOnes.length === 0) return prev;
      const { addedNewPartidas, overrides } = renumberAddedPartidasChronologically(
        [...prev.addedNewPartidas, ...newOnes],
        prev.overrides
      );
      newOnes.forEach((n) => {
        const placed = addedNewPartidas.find((a) => a.id === n.id);
        if (placed) {
          overrides[placed.codigo] = {
            orden: computeChronologicalOrderValue(placed.codigo, placed.capituloCodigo),
            fase: getDefaultPhaseForChapter(placed.capituloCodigo),
            prioridad: 'Alta',
            incluida: true,
          };
        }
      });
      return {
        ...prev,
        updatedAtIso: new Date().toISOString(),
        addedNewPartidas,
        overrides,
      };
    });
    showNotice('Se anexaron y numeraron cronológicamente todas las partidas "Dentro de alcance" (en amarillo).');
  };

  const handleCreateManualNewPartida = (
    draft: Omit<AddedNewPartidaEntry, 'id' | 'codigo' | 'createdAtIso'>,
    phase: EettPhaseId,
    priority: EettPriority
  ) => {
    const id = `manual-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();
    setStore((prev) => {
      const entry: AddedNewPartidaEntry = {
        ...draft,
        id,
        codigo: `${draft.capituloCodigo}.999`,
        createdAtIso: nowIso,
      };
      const { addedNewPartidas, overrides } = renumberAddedPartidasChronologically(
        [...prev.addedNewPartidas, entry],
        prev.overrides
      );
      const placed = addedNewPartidas.find((a) => a.id === id);
      if (placed) {
        overrides[placed.codigo] = {
          orden: computeChronologicalOrderValue(placed.codigo, placed.capituloCodigo),
          fase: phase,
          prioridad: priority,
          incluida: true,
        };
      }
      return { ...prev, updatedAtIso: nowIso, addedNewPartidas, overrides };
    });
    showNotice(`Nueva partida creada en Cap. ${draft.capituloCodigo} (sombreada en amarillo).`);
  };

  const handleRemoveNewPartida = (newPartidaId: string, code: string) => {
    setStore((prev) => {
      const remaining = prev.addedNewPartidas.filter((a) => a.id !== newPartidaId);
      const nextOverrides = { ...prev.overrides };
      delete nextOverrides[code];
      const { addedNewPartidas, overrides } = renumberAddedPartidasChronologically(
        remaining,
        nextOverrides
      );
      // Keep chronological order values consistent after renumbering
      addedNewPartidas.forEach((a) => {
        if (overrides[a.codigo]) {
          overrides[a.codigo] = {
            ...overrides[a.codigo],
            orden: computeChronologicalOrderValue(a.codigo, a.capituloCodigo),
          };
        }
      });
      return {
        ...prev,
        updatedAtIso: new Date().toISOString(),
        addedNewPartidas,
        overrides,
      };
    });
    setExpandedCode((cur) => (cur === code ? null : cur));
    showNotice(`Partida ${code} eliminada; la numeración del capítulo se reordenó cronológicamente.`);
  };

  const handleExportExcel = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      await exportEettVolumetriaExcel({
        tankParams: store.tankParams,
        geometry,
        partidas: sortedAllPartidas,
        onlyIncluded: exportOnlyIncluded,
      });
      showNotice(
        `Excel descargado (${exportOnlyIncluded ? stats.included : partidas.length} partidas · 5 hojas con fórmulas vivas).`
      );
    } catch {
      showNotice('No se pudo generar el archivo Excel. Intente nuevamente.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Control Strip */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 sm:p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-sky-700">
              {T2301_EETT_DOC_META.codigoDocumento} · {T2301_EETT_DOC_META.revision} · {T2301_EETT_DOC_META.tanque}
            </div>
            <h3 className="text-base font-bold text-slate-900 sm:text-lg">
              Cómputos, Volumetría, Alcance y Memoria de Cálculo EETT
            </h3>
            <p className="text-xs text-slate-600">
              Organiza las 109 partidas contractuales (caps. 6.1–6.20), audita cada fórmula geométrica y descarga el libro Excel corporativo de 5 hojas con fórmulas vivas.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setNewPanelOpen((open) => !open)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-yellow-500 bg-yellow-300 px-3 py-2 text-xs font-bold text-yellow-950 shadow-xs transition-colors hover:bg-yellow-400"
            >
              <Plus className="h-4 w-4" />
              <span>Agregar Nueva Partida</span>
            </button>

            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700">
              <input
                type="checkbox"
                checked={exportOnlyIncluded}
                onChange={(e) => setExportOnlyIncluded(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 accent-sky-700"
              />
              <span>Solo incluidas ({stats.included})</span>
            </label>

            <button
              type="button"
              disabled={exporting}
              onClick={() => void handleExportExcel()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-emerald-800 disabled:opacity-60"
            >
              {exporting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileSpreadsheet className="h-4 w-4" />
              )}
              <span>Descargar Excel (.xlsx)</span>
            </button>
          </div>
        </div>

        {/* KPI Summary Strip */}
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
            <div className="text-[10px] font-semibold uppercase text-slate-500">Partidas EETT</div>
            <div className="font-mono text-sm font-bold text-slate-900 tabular-nums">
              {stats.included} / {partidas.length}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
            <div className="text-[10px] font-semibold uppercase text-slate-500">Paramétricas</div>
            <div className="font-mono text-sm font-bold text-sky-700 tabular-nums">
              {stats.parametric}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
            <div className="text-[10px] font-semibold uppercase text-slate-500">Alertas / Var.</div>
            <div className="font-mono text-sm font-bold text-amber-700 tabular-nums">
              {stats.alerts}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
            <div className="text-[10px] font-semibold uppercase text-slate-500">A_cuerpo (πDH)</div>
            <div className="font-mono text-sm font-bold text-slate-900 tabular-nums">
              {fmtNum(geometry.areaCuerpoM2, 1)} m²
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
            <div className="text-[10px] font-semibold uppercase text-slate-500">A_piso (πR²)</div>
            <div className="font-mono text-sm font-bold text-slate-900 tabular-nums">
              {fmtNum(geometry.areaPisoM2, 1)} m²
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
            <div className="text-[10px] font-semibold uppercase text-slate-500">Vol. Nominal</div>
            <div className="font-mono text-sm font-bold text-slate-900 tabular-nums">
              {fmtNum(geometry.volumenNominalBbl, 0)} bbl
            </div>
          </div>
        </div>

        {/* Sub-tab Switcher */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
          <div className="inline-flex rounded-lg bg-slate-200/80 p-1 text-xs font-semibold">
            {(
              [
                ['organizador', 'Organizador de Partidas', ListChecks],
                ['calculos', 'Memoria de Cálculo', Calculator],
                ['referencia', 'Referencia EETT y Discrepancias', BookOpen],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setSubTab(id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 transition-colors ${
                  subTab === id
                    ? 'bg-white text-sky-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleApplyCalculatedToAllParametric}
              className="inline-flex items-center gap-1 rounded-md border border-sky-300 bg-sky-50 px-2.5 py-1.5 text-[11px] font-semibold text-sky-900 hover:bg-sky-100"
              title="Copia las cantidades geométricas calculadas hacia Cantidad Organizada en todas las partidas paramétricas"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Usar calculadas</span>
            </button>
            <button
              type="button"
              onClick={handleResetStore}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
              title="Restaura orden, fases, cantidades y alcances base del documento EETT"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Restaurar base</span>
            </button>
          </div>
        </div>

        {feedback && (
          <div className="mt-2.5 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}
      </div>

      {/* NEW PARTIDA EVALUATED PICKER & CREATOR */}
      {newPanelOpen && (
        <EettNewPartidaPanel
          addedNewPartidas={store.addedNewPartidas}
          onAddFromCatalog={handleAddFromCatalog}
          onAddAllWithinScope={handleAddAllWithinScope}
          onCreateManual={handleCreateManualNewPartida}
          onClose={() => setNewPanelOpen(false)}
        />
      )}

      {/* SUB-TAB 1: ORGANIZADOR DE PARTIDAS */}
      {subTab === 'organizador' && (
        <div className="space-y-3">
          {/* Filters Toolbar */}
          <div className="grid gap-2 rounded-lg border border-slate-200 bg-white p-3 sm:grid-cols-2 lg:grid-cols-6">
            <div className="relative sm:col-span-2">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar código, descripción, fórmula o alcance..."
                className="w-full rounded-md border border-slate-300 py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
              />
            </div>

            <select
              value={chapterFilter}
              onChange={(e) => setChapterFilter(e.target.value)}
              className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-800 focus:border-sky-600 focus:outline-none"
            >
              <option value="all">Todos los capítulos (20)</option>
              {COMPUTOS_METRICOS_CHAPTERS.map((ch) => (
                <option key={ch.codigo} value={ch.codigo}>
                  {ch.codigo} · {ch.titulo}
                </option>
              ))}
            </select>

            <select
              value={phaseFilter}
              onChange={(e) => setPhaseFilter(e.target.value as 'all' | EettPhaseId)}
              className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-800 focus:border-sky-600 focus:outline-none"
            >
              <option value="all">Todas las fases (7)</option>
              {EETT_PHASES.map((ph) => (
                <option key={ph.id} value={ph.id}>
                  {ph.label}
                </option>
              ))}
            </select>

            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as 'all' | EettPriority)}
              className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-800 focus:border-sky-600 focus:outline-none"
            >
              <option value="all">Prioridad: Todas</option>
              <option value="Alta">Alta</option>
              <option value="Media">Media</option>
              <option value="Baja">Baja</option>
            </select>

            <select
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs font-medium text-slate-800 focus:border-sky-600 focus:outline-none"
            >
              <option value="orden">Orden: Personalizado</option>
              <option value="codigo">Orden: Código (6.1–6.20)</option>
              <option value="fase">Orden: Fase</option>
              <option value="prioridad">Orden: Prioridad</option>
              <option value="variacion">Orden: Mayor variación %</option>
            </select>

            <div className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-6">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as 'all' | EettCalcCategory)}
                className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700"
              >
                <option value="all">Categoría de cálculo: Todas</option>
                {CALC_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={onlyVariances}
                  onChange={(e) => setOnlyVariances(e.target.checked)}
                  className="h-3.5 w-3.5 accent-amber-600"
                />
                <span>Solo con variación / alerta ({stats.alerts})</span>
              </label>

              <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={onlyIncluded}
                  onChange={(e) => setOnlyIncluded(e.target.checked)}
                  className="h-3.5 w-3.5 accent-sky-700"
                />
                <span>Solo incluidas ({stats.included})</span>
              </label>

              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-yellow-400 bg-yellow-200/80 px-2 py-0.5 text-[11px] font-bold text-yellow-950">
                <input
                  type="checkbox"
                  checked={onlyNew}
                  onChange={(e) => setOnlyNew(e.target.checked)}
                  className="h-3.5 w-3.5 accent-yellow-600"
                />
                <span>Nuevas en amarillo ({stats.addedNew})</span>
              </label>

              <span className="ml-auto text-[11px] text-slate-500 tabular-nums">
                Mostrando {filteredPartidas.length} de {partidas.length} · Personalizadas: {stats.customized}
              </span>
            </div>
          </div>

          {/* Partidas Table */}
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full min-w-[980px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-900 text-[11px] font-semibold text-white">
                  <th className="w-10 px-2 py-2.5 text-center">Inc.</th>
                  <th className="w-14 px-2 py-2.5 text-center">Orden</th>
                  <th className="w-20 px-2 py-2.5">Partida</th>
                  <th className="px-2.5 py-2.5">Descripción y Base de Cálculo</th>
                  <th className="w-36 px-2 py-2.5">Fase</th>
                  <th className="w-20 px-2 py-2.5 text-center">Prioridad</th>
                  <th className="w-20 px-2 py-2.5 text-center">Unidad</th>
                  <th className="w-24 px-2 py-2.5 text-right">Contrato</th>
                  <th className="w-24 px-2 py-2.5 text-right">Calculada</th>
                  <th className="w-28 px-2 py-2.5 text-right">Organizada</th>
                  <th className="w-16 px-2 py-2.5 text-center">Detalle</th>
                </tr>
              </thead>
              <tbody>
                {filteredPartidas.map((p: EnrichedEettPartida) => {
                  const isOpen = expandedCode === p.item.codigo;
                  const varAbs = Math.abs(p.calc.porcentajeDiferencia);
                  return (
                    <tr
                      key={p.item.codigo}
                      className={`border-b border-slate-200 align-top transition-colors ${
                        !p.org.incluida
                          ? 'bg-slate-50/70 opacity-65'
                          : p.isNewPartida
                            ? 'border-l-4 border-l-yellow-500 bg-yellow-200/80 hover:bg-yellow-200'
                            : p.hasSignificantVariance
                              ? 'bg-amber-50/45 hover:bg-amber-50/80'
                              : 'hover:bg-slate-50'
                      }`}
                    >
                      <td colSpan={11} className="p-0">
                        <div className="grid grid-cols-[40px_56px_80px_minmax(220px,1fr)_144px_80px_80px_96px_96px_112px_64px] items-center">
                          <div className="flex justify-center px-2 py-2">
                            <input
                              type="checkbox"
                              checked={p.org.incluida}
                              onChange={(e) =>
                                updateOverride(p.item.codigo, { incluida: e.target.checked })
                              }
                              className="h-3.5 w-3.5 accent-sky-700"
                              aria-label={`Incluir partida ${p.item.codigo}`}
                            />
                          </div>

                          <div className="flex items-center justify-center gap-0.5 px-1 py-2">
                            <button
                              type="button"
                              disabled={sortMode !== 'orden'}
                              onClick={() => handleMoveOrder(p.item.codigo, 'up')}
                              className="rounded p-0.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900 disabled:opacity-30"
                              title="Subir en orden"
                            >
                              <ArrowUp className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              disabled={sortMode !== 'orden'}
                              onClick={() => handleMoveOrder(p.item.codigo, 'down')}
                              className="rounded p-0.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900 disabled:opacity-30"
                              title="Bajar en orden"
                            >
                              <ArrowDown className="h-3 w-3" />
                            </button>
                          </div>

                          <div className="px-2 py-2 font-mono text-[11px] font-bold text-sky-900">
                            <div className={p.isNewPartida ? 'text-yellow-950' : 'text-sky-900'}>
                              {p.item.codigo}
                            </div>
                            {p.isNewPartida && (
                              <span className="mt-0.5 inline-block rounded bg-yellow-500 px-1 py-0.2 text-[9px] font-extrabold text-yellow-950">
                                NUEVA
                              </span>
                            )}
                          </div>

                          <div className="min-w-0 px-2.5 py-2">
                            <div className="line-clamp-2 text-[11.5px] font-semibold text-slate-900">
                              {p.item.descripcion}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-slate-600">
                              <span className="font-mono text-sky-800">{p.calc.formulaSimbolica}</span>
                              {p.isNewPartida && p.refEvaluacion && (
                                <span className="font-semibold text-yellow-950">
                                  · Eval. EETT: {p.refEvaluacion}
                                </span>
                              )}
                              {p.hasSignificantVariance && !p.isNewPartida && (
                                <span className="inline-flex items-center gap-0.5 font-semibold text-amber-800">
                                  <AlertTriangle className="h-3 w-3" />
                                  {varAbs > 0.03 ? fmtPct(p.calc.porcentajeDiferencia) : 'Alerta EETT'}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="px-2 py-2">
                            <select
                              value={p.org.fase}
                              onChange={(e) =>
                                updateOverride(p.item.codigo, {
                                  fase: e.target.value as EettPhaseId,
                                })
                              }
                              className="w-full rounded border border-slate-300 bg-white px-1.5 py-1 text-[10.5px] text-slate-800"
                            >
                              {EETT_PHASES.map((ph) => (
                                <option key={ph.id} value={ph.id}>
                                  {ph.shortLabel}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="px-2 py-2">
                            <select
                              value={p.org.prioridad}
                              onChange={(e) =>
                                updateOverride(p.item.codigo, {
                                  prioridad: e.target.value as EettPriority,
                                })
                              }
                              className={`w-full rounded border px-1 py-1 text-[10.5px] font-semibold ${
                                p.org.prioridad === 'Alta'
                                  ? 'border-rose-300 bg-rose-50 text-rose-800'
                                  : p.org.prioridad === 'Baja'
                                    ? 'border-slate-300 bg-slate-50 text-slate-600'
                                    : 'border-sky-300 bg-sky-50 text-sky-800'
                              }`}
                            >
                              <option value="Alta">Alta</option>
                              <option value="Media">Media</option>
                              <option value="Baja">Baja</option>
                            </select>
                          </div>

                          <div className="px-2 py-2 text-center font-mono text-[11px] text-slate-700">
                            {p.effectiveUnit}
                          </div>

                          <div className="px-2 py-2 text-right font-mono text-[11px] text-slate-600 tabular-nums">
                            {fmtNum(p.item.cantidad, p.item.cantidad % 1 === 0 ? 0 : 2)}
                          </div>

                          <div className="px-2 py-2 text-right font-mono text-[11px] font-semibold text-sky-800 tabular-nums">
                            {fmtNum(p.calc.cantidadCalculada, p.calc.cantidadCalculada % 1 === 0 ? 0 : 2)}
                          </div>

                          <div className="px-2 py-1.5">
                            <input
                              type="number"
                              step="any"
                              value={p.effectiveQty}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                if (Number.isFinite(val) && val >= 0) {
                                  updateOverride(p.item.codigo, { cantidadOrganizada: val });
                                }
                              }}
                              className="w-full rounded border border-slate-300 bg-amber-50/70 px-1.5 py-1 text-right font-mono text-[11px] font-bold text-slate-900 tabular-nums focus:border-sky-600 focus:bg-white focus:outline-none"
                            />
                          </div>

                          <div className="flex justify-center px-2 py-2">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedCode((cur) =>
                                  cur === p.item.codigo ? null : p.item.codigo
                                )
                              }
                              className="inline-flex items-center gap-0.5 rounded border border-slate-300 bg-white px-2 py-1 text-[10.5px] font-semibold text-slate-700 hover:border-sky-600 hover:text-sky-700"
                            >
                              {isOpen ? (
                                <ChevronUp className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                        </div>

                        {/* Expanded Engineering & Scope Panel */}
                        {isOpen && (
                          <div className="space-y-3 border-t border-slate-200 bg-slate-50 p-3.5">
                            <div className="grid gap-3 lg:grid-cols-2">
                              {/* Calculation breakdown */}
                              <div className="space-y-2 rounded-lg border border-sky-200 bg-white p-3">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] font-bold uppercase text-sky-800">
                                    Cálculo Detallado ({p.calc.categoriaCalculo})
                                  </span>
                                  <span className="text-[10px] text-slate-500">
                                    {p.calc.referenciaPdf}
                                  </span>
                                </div>
                                <div className="rounded bg-sky-50 px-2.5 py-1.5 font-mono text-xs font-semibold text-sky-900">
                                  {p.calc.formulaSimbolica}
                                </div>
                                <div className="text-xs text-slate-800">
                                  <strong>Sustitución:</strong> {p.calc.sustitucionNumerica}
                                </div>
                                <div className="text-[11px] text-slate-600">
                                  <strong>Criterio:</strong> {p.calc.criterioIngenieria}
                                </div>
                                <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateOverride(p.item.codigo, {
                                        cantidadOrganizada: p.item.cantidad,
                                      })
                                    }
                                    className="rounded border border-slate-300 bg-white px-2 py-1 text-[10.5px] font-semibold text-slate-700 hover:bg-slate-100"
                                  >
                                    Fijar Contrato ({fmtNum(p.item.cantidad, 2)})
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateOverride(p.item.codigo, {
                                        cantidadOrganizada: p.calc.cantidadCalculada,
                                      })
                                    }
                                    className="rounded border border-sky-300 bg-sky-50 px-2 py-1 text-[10.5px] font-semibold text-sky-800 hover:bg-sky-100"
                                  >
                                    Fijar Calculada ({fmtNum(p.calc.cantidadCalculada, 2)})
                                  </button>
                                  <span className="ml-auto font-mono text-[10px] text-slate-500">
                                    Excel: {p.calc.excelFormulaHint}
                                  </span>
                                </div>
                              </div>

                              {/* Editable Scope */}
                              <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] font-bold uppercase text-slate-800">
                                    Alcance Técnico EETT (Editable)
                                  </span>
                                  {p.org.alcanceCustom && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateOverride(p.item.codigo, { alcanceCustom: undefined })
                                      }
                                      className="text-[10px] font-semibold text-sky-700 hover:underline"
                                    >
                                      Restaurar texto EETT
                                    </button>
                                  )}
                                </div>
                                <textarea
                                  rows={3}
                                  value={p.effectiveAlcance}
                                  onChange={(e) =>
                                    updateOverride(p.item.codigo, { alcanceCustom: e.target.value })
                                  }
                                  className="w-full rounded border border-slate-300 p-2 text-xs text-slate-800 focus:border-sky-600 focus:outline-none"
                                />
                                <input
                                  type="text"
                                  value={p.effectiveNote}
                                  onChange={(e) =>
                                    updateOverride(p.item.codigo, { notaCustom: e.target.value })
                                  }
                                  placeholder="Nota técnica / observación de campo para Excel..."
                                  className="w-full rounded border border-slate-300 px-2 py-1 text-[11px] text-slate-800 focus:border-sky-600 focus:outline-none"
                                />
                                {p.isNewPartida && p.newPartidaId && (
                                  <div className="flex items-center justify-between border-t border-yellow-300 pt-2">
                                    <span className="text-[10.5px] font-semibold text-yellow-950">
                                      Nueva partida evaluada ({p.refEvaluacion}) — sombreada en amarillo
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleRemoveNewPartida(p.newPartidaId!, p.item.codigo)
                                      }
                                      className="inline-flex items-center gap-1 rounded border border-rose-300 bg-rose-50 px-2 py-1 text-[10.5px] font-semibold text-rose-800 hover:bg-rose-100"
                                    >
                                      <Trash2 className="h-3 w-3" />
                                      <span>Quitar partida</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="grid gap-3 text-[11px] md:grid-cols-3">
                              <div className="rounded border border-slate-200 bg-white p-2.5">
                                <div className="font-bold text-slate-700">Medición y Forma de Pago</div>
                                <p className="mt-1 text-slate-600">{p.eettDetail.medicion}</p>
                                <p className="mt-1 text-slate-600">{p.eettDetail.formaPago}</p>
                              </div>
                              <div className="rounded border border-slate-200 bg-white p-2.5">
                                <div className="font-bold text-slate-700">Soportes Exigidos</div>
                                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-600">
                                  {p.eettDetail.soportesExigidos.map((s) => (
                                    <li key={s}>{s}</li>
                                  ))}
                                </ul>
                              </div>
                              <div className="rounded border border-slate-200 bg-white p-2.5">
                                <div className="font-bold text-slate-700">Normas y Accesorios</div>
                                <div className="mt-1 text-slate-600">
                                  {p.eettDetail.normasAplicables.join(' · ')}
                                </div>
                                {p.eettDetail.bomAccesorios && p.eettDetail.bomAccesorios.length > 0 && (
                                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-600">
                                    {p.eettDetail.bomAccesorios.slice(0, 4).map((b) => (
                                      <li key={b}>{b}</li>
                                    ))}
                                  </ul>
                                )}
                              </div>
                            </div>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {filteredPartidas.length === 0 && (
                  <tr>
                    <td colSpan={11} className="px-4 py-8 text-center text-xs text-slate-500">
                      No hay partidas que coincidan con los filtros seleccionados.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: MEMORIA DE CÁLCULO */}
      {subTab === 'calculos' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-sky-200 bg-white p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  Parámetros Geométricos y Operativos Editables ({T2301_EETT_DOC_META.tanque})
                </h4>
                <p className="text-xs text-slate-600">
                  Cualquier cambio recalcula al instante todas las áreas, volúmenes, pesos y momentos de transporte de las partidas paramétricas y del archivo Excel.
                </p>
              </div>
              <button
                type="button"
                onClick={handleResetTankParams}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Restaurar TK 23-01</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {(
                [
                  ['diametroM', 'Diámetro D (m)', '0.01'],
                  ['alturaM', 'Altura H (m)', '0.01'],
                  ['pendienteTechoRatio', 'Pendiente techo (m/m)', '0.005'],
                  ['alturaFibraParedM', 'Fibra pared int. (m)', '0.1'],
                  ['espesorPisoMm', 'Espesor piso (mm)', '0.05'],
                  ['espesorTechoMm', 'Espesor techo (mm)', '0.05'],
                  ['densidadAceroKgM3', 'Densidad acero (kg/m³)', '10'],
                  ['volumenLodoM3', 'Volumen lodo (m³)', '1'],
                  ['distanciaLodoKm', 'Distancia lodo (km)', '1'],
                  ['diasCuadrillaLodo', 'Días cuadrilla lodo', '1'],
                  ['areaEscaleraM2', 'Área escalera (m²)', '1'],
                  ['areaBarandaM2', 'Área baranda (m²)', '1'],
                  ['areaTuberiasM2', 'Área tuberías (m²)', '1'],
                  ['areaPlataformaValvM2', 'Área plataforma (m²)', '1'],
                  ['areaTechoIntFactor', 'Factor est. techo int.', '0.1'],
                  ['factorDesperdicioPct', 'Holgura / desp. (%)', '0.5'],
                ] as Array<[keyof EettTankParams, string, string]>
              ).map(([key, label, step]) => (
                <label key={key} className="block space-y-1">
                  <span className="text-[10.5px] font-semibold text-slate-600">{label}</span>
                  <input
                    type="number"
                    step={step}
                    value={store.tankParams[key]}
                    onChange={(e) => updateTankParam(key, e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-amber-50/70 px-2.5 py-1.5 font-mono text-xs font-bold text-slate-900 tabular-nums focus:border-sky-600 focus:bg-white focus:outline-none"
                  />
                </label>
              ))}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 sm:grid-cols-3 lg:grid-cols-5">
              <div className="rounded bg-slate-50 p-2.5">
                <div className="text-[10px] font-semibold text-slate-500">Perímetro P = π·D</div>
                <div className="font-mono text-sm font-bold text-slate-900">{fmtNum(geometry.perimetroM, 2)} m</div>
              </div>
              <div className="rounded bg-slate-50 p-2.5">
                <div className="text-[10px] font-semibold text-slate-500">Generatriz g (cono)</div>
                <div className="font-mono text-sm font-bold text-slate-900">{fmtNum(geometry.generatrizTechoM, 3)} m</div>
              </div>
              <div className="rounded bg-slate-50 p-2.5">
                <div className="text-[10px] font-semibold text-slate-500">Fibra Total (6.10.2)</div>
                <div className="font-mono text-sm font-bold text-sky-800">{fmtNum(geometry.areaFibraTotalM2, 2)} m²</div>
              </div>
              <div className="rounded bg-slate-50 p-2.5">
                <div className="text-[10px] font-semibold text-slate-500">Pintura Ext. Total</div>
                <div className="font-mono text-sm font-bold text-sky-800">{fmtNum(geometry.areaPinturaExtTotalM2, 2)} m²</div>
              </div>
              <div className="rounded bg-slate-50 p-2.5">
                <div className="text-[10px] font-semibold text-slate-500">Volumen Nominal</div>
                <div className="font-mono text-sm font-bold text-slate-900">
                  {fmtNum(geometry.volumenNominalM3, 1)} m³
                </div>
              </div>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {calcPartidas.map((p) => {
              const bigVar = Math.abs(p.calc.porcentajeDiferencia) > 0.03;
              return (
                <article
                  key={p.item.codigo}
                  className={`space-y-2 rounded-lg border p-3.5 ${
                    p.isNewPartida
                      ? 'border-yellow-500 bg-yellow-200/80'
                      : bigVar
                        ? 'border-amber-300 bg-amber-50/50'
                        : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className={`text-[11px] font-bold ${p.isNewPartida ? 'text-yellow-950' : 'text-sky-800'}`}>
                        {p.item.codigo} {p.isNewPartida ? '· NUEVA EETT' : ''} · {p.calc.categoriaCalculo}
                      </div>
                      <div className="text-xs font-semibold text-slate-900">
                        {p.item.descripcion}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded px-2 py-0.5 font-mono text-[10.5px] font-bold tabular-nums ${
                        bigVar
                          ? 'bg-amber-200 text-amber-950'
                          : 'bg-emerald-100 text-emerald-900'
                      }`}
                    >
                      {fmtPct(p.calc.porcentajeDiferencia)}
                    </span>
                  </div>

                  <div className="rounded bg-slate-900 px-2.5 py-1.5 font-mono text-[11px] text-sky-200">
                    {p.calc.formulaSimbolica}
                  </div>
                  <div className="text-xs text-slate-800">{p.calc.sustitucionNumerica}</div>
                  <div className="grid grid-cols-3 gap-2 rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-[11px] tabular-nums">
                    <div>
                      <span className="block text-[9.5px] text-slate-500">Contrato</span>
                      <strong>
                        {fmtNum(p.calc.cantidadContrato, 2)} {p.item.unidad}
                      </strong>
                    </div>
                    <div>
                      <span className="block text-[9.5px] text-slate-500">Calculada</span>
                      <strong className="text-sky-800">
                        {fmtNum(p.calc.cantidadCalculada, 2)} {p.item.unidad}
                      </strong>
                    </div>
                    <div>
                      <span className="block text-[9.5px] text-slate-500">Diferencia</span>
                      <strong>{fmtNum(p.calc.diferencia, 2)}</strong>
                    </div>
                  </div>
                  <p className="text-[11px] leading-relaxed text-slate-600">
                    {p.calc.criterioIngenieria}
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* SUB-TAB 3: REFERENCIA EETT Y DISCREPANCIAS */}
      {subTab === 'referencia' && (
        <div className="space-y-4">
          {/* Discrepancies */}
          <div className="space-y-2 rounded-xl border border-rose-200 bg-rose-50/40 p-4">
            <div className="flex items-center gap-2 text-sm font-bold text-rose-900">
              <ShieldAlert className="h-4 w-4" />
              <span>Discrepancias Contractuales Detectadas en EETT ({T2301_DISCREPANCIAS_CONTRACTUALES.length})</span>
            </div>
            <div className="grid gap-2.5 md:grid-cols-2">
              {T2301_DISCREPANCIAS_CONTRACTUALES.map((d) => (
                <div key={d.id} className="rounded-lg border border-rose-200 bg-white p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-rose-800">{d.severidad}</span>
                    <span className="text-[10.5px] text-slate-500">{d.referencia}</span>
                  </div>
                  <div className="mt-1 font-bold text-slate-900">{d.titulo}</div>
                  <p className="mt-1 text-[11px] text-slate-600">{d.detalle}</p>
                  <p className="mt-1.5 rounded bg-amber-50 px-2 py-1 text-[11px] text-amber-950">
                    <strong>Acción:</strong> {d.accionRecomendada}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Paint Systems */}
          <div className="grid gap-3 md:grid-cols-2">
            {EETT_SISTEMAS_PINTURA.sistemas.map((s) => (
              <div key={s.codigo} className="rounded-lg border border-slate-200 bg-white p-3.5 text-xs">
                <div className="font-bold text-sky-900">{s.codigo}</div>
                <p className="mt-1 text-slate-700">{s.esquema}</p>
                <div className="mt-2 font-mono text-[11px] text-slate-600">
                  Espesor: <strong>{s.espesorTotal}</strong> · Perfil: {s.perfil}
                </div>
                <div className="mt-1 text-[11px] text-slate-600">{s.colores}</div>
              </div>
            ))}
          </div>

          {/* Sections Summary */}
          <div className="rounded-lg border border-slate-200 bg-white p-3.5">
            <h4 className="mb-2 text-xs font-bold uppercase text-slate-700">
              Resumen de Secciones EETT ({T2301_EETT_DOC_META.codigoDocumento})
            </h4>
            <div className="grid gap-2 md:grid-cols-2">
              {EETT_SECCIONES_RESUMEN.map((sec) => (
                <div key={sec.num} className="rounded border border-slate-100 bg-slate-50 p-2.5 text-[11px]">
                  <div className="font-bold text-slate-900">
                    Secc. {sec.num}: {sec.titulo}
                  </div>
                  <p className="mt-0.5 text-slate-600">{sec.resumen}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Personnel & Equipment */}
          <div className="grid gap-3 lg:grid-cols-2">
            <div className="rounded-lg border border-slate-200 bg-white p-3.5">
              <h4 className="mb-2 text-xs font-bold uppercase text-slate-700">Personal Clave Exigido</h4>
              <ul className="space-y-1.5 text-[11px]">
                {EETT_PERSONAL_CLAVE.map((pk) => (
                  <li key={pk.cargo} className="rounded border border-slate-100 bg-slate-50 px-2.5 py-1.5">
                    <strong className="text-slate-900">{pk.cargo}</strong>{' '}
                    <span className="text-sky-700">({pk.clasificacion})</span> — {pk.requisito}
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-3.5">
              <h4 className="mb-2 text-xs font-bold uppercase text-slate-700">Equipos SI-HO Obligatorios</h4>
              <ul className="space-y-1.5 text-[11px]">
                {EETT_EQUIPOS_SIHO.map((eq) => (
                  <li key={eq.item} className="rounded border border-slate-100 bg-slate-50 px-2.5 py-1.5">
                    <strong className="text-slate-900">{eq.item}</strong>{' '}
                    <span className="text-slate-500">[{eq.ref}]</span> — {eq.nota}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Preconditions & Norms */}
          <div className="grid gap-3 lg:grid-cols-2">
            <div className="rounded-lg border border-slate-200 bg-white p-3.5">
              <h4 className="mb-2 text-xs font-bold uppercase text-slate-700">Precondiciones Contractuales</h4>
              <ul className="space-y-1.5 text-[11px] text-slate-700">
                {T2301_PRECONDICIONES_VALUACION.map((pre) => (
                  <li key={pre.id}>
                    <strong>{pre.titulo}:</strong> {pre.detalle}
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-3.5">
              <h4 className="mb-2 text-xs font-bold uppercase text-slate-700">Normas Aplicables</h4>
              <div className="space-y-2 text-[11px]">
                {EETT_NORMAS_CATEGORIAS.map((nc) => (
                  <div key={nc.categoria}>
                    <div className="font-bold text-sky-900">{nc.categoria}</div>
                    <div className="text-slate-600">{nc.normas.join(' · ')}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
