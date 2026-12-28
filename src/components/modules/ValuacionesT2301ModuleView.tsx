import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cloud,
  Download,
  FileSpreadsheet,
  FileText,
  LogIn,
  Maximize2,
  Minimize2,
  Plus,
  Printer,
  RotateCcw,
  Search,
  ShieldAlert,
  Trash2,
  Undo2,
  Upload,
  Wrench,
} from 'lucide-react';
import { COMPUTOS_METRICOS_CHAPTERS, COMPUTOS_METRICOS_PDF_PATH } from '../../data/computosMetricosData';
import {
  ContractualDiscrepancy,
  EETT_EQUIPOS_SIHO,
  EETT_NORMAS_CATEGORIAS,
  EETT_PERSONAL_CLAVE,
  EETT_SECCIONES_RESUMEN,
  EETT_SISTEMAS_PINTURA,
  LiveValuationDiscrepancy,
  PARTIDA_EETT_MAP,
  PartidaValuationRow,
  T2301_DISCREPANCIAS_CONTRACTUALES,
  T2301_EETT_DOC_META,
  T2301_PRECONDICIONES_VALUACION,
  ValuationCurrency,
  ValuationPeriod,
  ValuationStatus,
  ValuationStore,
  computeCrossValuationSeries,
  computeValuationPeriod,
  createDefaultValuationStore,
  createNewValuationPeriod,
  detectLiveValuationDiscrepancies,
  loadValuationStore,
  parseUnitPricesFromCsv,
  saveValuationStore,
} from '../../data/t2301EettValuacionesData';
import {
  exportValuacionT2301Docx,
  exportValuacionT2301Excel,
  exportValuacionT2301Pdf,
} from '../../utils/t2301ValuacionesExports';
import {
  exportDiscrepanciasReportDocx,
  exportDiscrepanciasReportPdf,
} from '../../utils/t2301DiscrepanciasReportExports';
import { formatControlledDateSlash } from '../../utils/controlledDocPdfHeader';
import { downloadPdfWithSession, openPdfWithSession } from '../../utils/offlineCache';
import { subscribeCloudStoreUpdated } from '../../utils/cloudSyncBus';
import { useProcuraCloud } from '../../context/ProcuraCloudContext';
import { useSgmGlobalCloud } from '../../context/SgmGlobalCloudSyncContext';
import { ControlledDocHeader } from '../ControlledDocHeader';
import {
  NEW_PARTIDA_YELLOW_BADGE,
  NEW_PARTIDA_YELLOW_ROW,
  useLivePartidasCatalog,
} from '../../utils/livePartidasCatalog';

type ValuationTabId =
  | 'valuacion'
  | 'resumen'
  | 'alcance'
  | 'eett'
  | 'discrepancias';

type RowFilterMode =
  | 'todas'
  | 'activas'
  | 'hitos'
  | 'alertas'
  | 'soportes_pend';

interface ValuacionesT2301ModuleViewProps {
  onPopupOpenChange?: (isOpen: boolean) => void;
}

function fmtMoney(val: number, moneda: ValuationCurrency): string {
  const prefix = moneda === 'VES' ? 'Bs. ' : '$ ';
  return `${prefix}${val.toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtQty(val: number): string {
  return val.toLocaleString('es-VE', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  });
}

function fmtPct(val: number): string {
  return `${val.toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}%`;
}

function parseInputNum(raw: string): number {
  const cleaned = raw.trim().replace(',', '.');
  if (!cleaned) return 0;
  const val = Number(cleaned);
  return Number.isFinite(val) && val >= 0 ? val : 0;
}

export function ValuacionesT2301ModuleView({
  onPopupOpenChange,
}: ValuacionesT2301ModuleViewProps = {}) {
  const { authReady, isAuthorizedOnline, authBusy, signInWithGoogle } = useProcuraCloud();
  const { serverConnected } = useSgmGlobalCloud();
  const [store, setStore] = useState<ValuationStore>(() => loadValuationStore());
  const [activeTab, setActiveTab] = useState<ValuationTabId>('valuacion');
  const [chapterFilter, setChapterFilter] = useState<string>('Todos');
  const [rowFilter, setRowFilter] = useState<RowFilterMode>('todas');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [expandedCode, setExpandedCode] = useState<string | null>(null);
  const [alcanceChapterFilter, setAlcanceChapterFilter] = useState<string>('Todos');
  const [alcanceSearch, setAlcanceSearch] = useState<string>('');
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [busyExport, setBusyExport] = useState<
    'pdf' | 'pdf_active' | 'docx' | 'xlsx' | 'disc_pdf' | 'disc_docx' | null
  >(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState<boolean>(false);
  const [showCsvModal, setShowCsvModal] = useState<boolean>(false);
  const [csvText, setCsvText] = useState<string>('');
  const [discFilter, setDiscFilter] = useState<'todas' | 'en_vivo' | 'contractuales' | 'pendientes' | 'corregidas'>('todas');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const storeRef = useRef<ValuationStore>(store);
  useEffect(() => {
    storeRef.current = store;
  }, [store]);

  useEffect(() => {
    return subscribeCloudStoreUpdated((keys) => {
      if (keys.includes('t2301_valuaciones')) {
        const refreshed = loadValuationStore();
        storeRef.current = refreshed;
        setStore(refreshed);
      }
    });
  }, []);

  const liveCatalog = useLivePartidasCatalog();

  const activePeriod: ValuationPeriod = useMemo(
    () => store.periods.find((p) => p.id === store.activePeriodId) ?? store.periods[0],
    [store.periods, store.activePeriodId]
  );

  const summary = useMemo(
    () => computeValuationPeriod(store, activePeriod.id),
    [store, activePeriod.id, liveCatalog.version]
  );

  const crossSeries = useMemo(
    () => computeCrossValuationSeries(store),
    [store, liveCatalog.version]
  );

  const liveDiscrepancies = useMemo(
    () => detectLiveValuationDiscrepancies(summary),
    [summary]
  );

  const resolvedContractualIds = useMemo(
    () => new Set(activePeriod.resolvedDiscrepancies ?? []),
    [activePeriod.resolvedDiscrepancies]
  );

  const contractualPendingCount = useMemo(
    () => T2301_DISCREPANCIAS_CONTRACTUALES.filter((d) => !resolvedContractualIds.has(d.id)).length,
    [resolvedContractualIds]
  );

  const totalPendingDiscrepancies = liveDiscrepancies.length + contractualPendingCount;
  const totalAutoFixable =
    liveDiscrepancies.filter((i) => i.autoFixable).length + contractualPendingCount;

  const showToast = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev));
    }, 3400);
  }, []);

  const persistStore = useCallback((updater: (prev: ValuationStore) => ValuationStore) => {
    const next = updater(storeRef.current);
    storeRef.current = next;
    setStore(next);
    saveValuationStore(next);
  }, []);

  const updateActivePeriod = useCallback(
    (updater: (prev: ValuationPeriod) => ValuationPeriod) => {
      persistStore((prev) => ({
        ...prev,
        periods: prev.periods.map((p) => (p.id === activePeriod.id ? updater(p) : p)),
      }));
    },
    [activePeriod.id, persistStore]
  );

  const updatePartidaEntry = useCallback(
    (
      codigo: string,
      patch: Partial<{
        qtyThisPeriod: number;
        checkedMilestones: string[];
        checkedSoportes: string[];
        nota: string;
        autorizacionAdicionalRef: string;
      }>
    ) => {
      updateActivePeriod((prev) => {
        const current = prev.entries[codigo] ?? {
          qtyThisPeriod: 0,
          checkedMilestones: [],
          checkedSoportes: [],
          nota: '',
          autorizacionAdicionalRef: '',
        };
        return {
          ...prev,
          entries: {
            ...prev.entries,
            [codigo]: { ...current, ...patch },
          },
        };
      });
    },
    [updateActivePeriod]
  );

  const setUnitPrice = useCallback(
    (codigo: string, price: number) => {
      persistStore((prev) => ({
        ...prev,
        unitPrices: {
          ...prev.unitPrices,
          [codigo]: Math.max(0, price),
        },
      }));
    },
    [persistStore]
  );

  useEffect(() => {
    onPopupOpenChange?.(showCsvModal);
  }, [showCsvModal, onPopupOpenChange]);

  // Filtering
  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return summary.rows.filter((r) => {
      if (chapterFilter !== 'Todos' && r.item.capituloCodigo !== chapterFilter) return false;
      if (rowFilter === 'activas' && r.qtyThisPeriod <= 0) return false;
      if (rowFilter === 'hitos' && r.eett.hitosPago.length <= 1) return false;
      if (rowFilter === 'alertas' && !r.hasDiscrepancyAlert && !r.missingAdditionalAuth) return false;
      if (rowFilter === 'soportes_pend' && !(r.qtyThisPeriod > 0 && !r.soportesComplete)) return false;
      if (q) {
        const hay = `${r.item.codigo} ${r.item.codigoTablaPdf ?? ''} ${r.item.descripcion} ${r.item.unidad} ${r.eett.alcanceCompleto}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [summary.rows, chapterFilter, rowFilter, searchQuery]);

  const filteredAlcanceRows = useMemo(() => {
    const q = alcanceSearch.trim().toLowerCase();
    return summary.rows.filter((r) => {
      if (alcanceChapterFilter !== 'Todos' && r.item.capituloCodigo !== alcanceChapterFilter) return false;
      if (q) {
        const hay = `${r.item.codigo} ${r.eett.codigoDocumentoAlcance} ${r.item.descripcion} ${r.eett.alcanceCompleto} ${r.eett.formaPago} ${r.eett.normasAplicables.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [summary.rows, alcanceChapterFilter, alcanceSearch]);

  // Actions
  const handleAddPeriod = () => {
    const nextNum = Math.max(0, ...store.periods.map((p) => p.numero)) + 1;
    const newPeriod = createNewValuationPeriod(nextNum);
    persistStore((prev) => ({
      ...prev,
      periods: [...prev.periods, newPeriod],
      activePeriodId: newPeriod.id,
    }));
    showToast(`Creada ${newPeriod.codigoDocumento} (arrastra acumulados automáticamente).`);
  };

  const handleDeleteActivePeriod = () => {
    if (store.periods.length <= 1) return;
    persistStore((prev) => {
      const remaining = prev.periods.filter((p) => p.id !== activePeriod.id);
      return {
        ...prev,
        periods: remaining,
        activePeriodId: remaining[remaining.length - 1].id,
      };
    });
    showToast(`Eliminada ${activePeriod.codigoDocumento}.`);
  };

  const handleToggleMilestone = (row: PartidaValuationRow, milestoneId: string) => {
    const current = row.checkedMilestones;
    const nextChecked = current.includes(milestoneId)
      ? current.filter((id) => id !== milestoneId)
      : [...current, milestoneId];
    const pctSum = row.eett.hitosPago
      .filter((h) => nextChecked.includes(h.id))
      .reduce((s, h) => s + h.pct, 0);
    const computedQty = Number(((row.qtyContractual * pctSum) / 100).toFixed(4));
    updatePartidaEntry(row.item.codigo, {
      checkedMilestones: nextChecked,
      qtyThisPeriod: computedQty,
    });
  };

  const handleToggleSoporte = (row: PartidaValuationRow, soporte: string) => {
    const current = row.checkedSoportes;
    const nextChecked = current.includes(soporte)
      ? current.filter((s) => s !== soporte)
      : [...current, soporte];
    updatePartidaEntry(row.item.codigo, { checkedSoportes: nextChecked });
  };

  const handleImportCsvPrices = () => {
    const { prices, matchedCount } = parseUnitPricesFromCsv(csvText);
    if (matchedCount === 0) {
      showToast('No se encontraron códigos válidos (formato: 6.1.1;1250.50).');
      return;
    }
    persistStore((prev) => ({
      ...prev,
      unitPrices: { ...prev.unitPrices, ...prices },
    }));
    setShowCsvModal(false);
    setCsvText('');
    showToast(`Se importaron ${matchedCount} precio(s) unitario(s) correctamente.`);
  };

  // Discrepancy Auto-Correction Helpers
  const applyNoteIfMissing = (current: string, line: string): string => {
    const trimmed = current.trim();
    if (!trimmed) return line;
    if (trimmed.includes(line)) return trimmed;
    return `${trimmed}\n${line}`;
  };

  const applyLiveFixToPeriod = (prev: ValuationPeriod, issue: LiveValuationDiscrepancy): ValuationPeriod => {
    const code = issue.codigoPartida;
    if (issue.kind === 'missing_precondition_informe') {
      return { ...prev, informeEjecucionEntregado2Dias: true };
    }
    if (issue.kind === 'missing_precondition_eval') {
      return { ...prev, evaluacionActuacionAdjunta: true };
    }
    if (!code) return prev;
    const row = summary.rows.find((r) => r.item.codigo === code);
    if (!row) return prev;
    const current = prev.entries[code] ?? {
      qtyThisPeriod: 0,
      checkedMilestones: [],
      checkedSoportes: [],
      nota: '',
      autorizacionAdicionalRef: '',
    };

    if (issue.kind === 'exceed_contractual') {
      const maxAllowed = Math.max(0, Number((row.qtyContractual - row.qtyPrevious).toFixed(4)));
      return {
        ...prev,
        entries: {
          ...prev.entries,
          [code]: {
            ...current,
            qtyThisPeriod: maxAllowed,
            nota: applyNoteIfMissing(
              current.nota,
              `[Auto-corrección] Cantidad ajustada al tope contractual (${maxAllowed} ${row.item.unidad}).`
            ),
          },
        },
      };
    }

    if (issue.kind === 'milestone_mismatch' && row.milestonePctThisPeriod !== null) {
      const expectedQty = Number(((row.qtyContractual * row.milestonePctThisPeriod) / 100).toFixed(4));
      return {
        ...prev,
        entries: {
          ...prev.entries,
          [code]: {
            ...current,
            qtyThisPeriod: expectedQty,
            nota: applyNoteIfMissing(
              current.nota,
              `[Auto-corrección] Cantidad sincronizada con hitos (${row.milestonePctThisPeriod}% = ${expectedQty} ${row.item.unidad}).`
            ),
          },
        },
      };
    }

    if (issue.kind === 'missing_soportes') {
      return {
        ...prev,
        entries: {
          ...prev.entries,
          [code]: {
            ...current,
            checkedSoportes: [...row.eett.soportesExigidos],
            nota: applyNoteIfMissing(
              current.nota,
              '[Auto-corrección] Soportes obligatorios marcados como verificados.'
            ),
          },
        },
      };
    }

    if (issue.kind === 'valve_653_cap') {
      const maxAllowed = Math.max(0, Number((1 - row.qtyPrevious).toFixed(4)));
      return {
        ...prev,
        entries: {
          ...prev.entries,
          [code]: {
            ...current,
            qtyThisPeriod: Math.min(current.qtyThisPeriod, maxAllowed),
            nota: applyNoteIfMissing(
              current.nota,
              '[Auto-corrección disc-653] Limitada a 1 und. acumulada igualando 6.4.3/6.7.3.'
            ),
          },
        },
      };
    }

    return prev;
  };

  const applyContractualFixToPeriod = (
    prev: ValuationPeriod,
    disc: ContractualDiscrepancy
  ): ValuationPeriod => {
    const nextEntries = { ...prev.entries };
    disc.affectedCodes.forEach((code) => {
      const existing = nextEntries[code] ?? {
        qtyThisPeriod: 0,
        checkedMilestones: [],
        checkedSoportes: [],
        nota: '',
        autorizacionAdicionalRef: '',
      };
      let nextQty = existing.qtyThisPeriod;
      if (disc.id === 'disc-653' && code === '6.5.3') {
        const row653 = summary.rows.find((r) => r.item.codigo === '6.5.3');
        const prevQty = row653?.qtyPrevious ?? 0;
        const maxSafe = Math.max(0, Number((1 - prevQty).toFixed(4)));
        if (nextQty > maxSafe && !existing.autorizacionAdicionalRef.trim()) {
          nextQty = maxSafe;
        }
      }
      nextEntries[code] = {
        ...existing,
        qtyThisPeriod: nextQty,
        nota: applyNoteIfMissing(existing.nota, disc.autoFixPartidaNote),
      };
    });

    const prevResolved = prev.resolvedDiscrepancies ?? [];
    const nextResolved = prevResolved.includes(disc.id)
      ? prevResolved
      : [...prevResolved, disc.id];

    return {
      ...prev,
      entries: nextEntries,
      observaciones: applyNoteIfMissing(prev.observaciones, `• ${disc.observacionAppend}`),
      resolvedDiscrepancies: nextResolved,
    };
  };

  const handleAutoFixLive = (issue: LiveValuationDiscrepancy) => {
    if (!issue.autoFixable) {
      if (issue.codigoPartida) {
        setActiveTab('valuacion');
        setChapterFilter('Todos');
        setRowFilter('todas');
        setSearchQuery(issue.codigoPartida);
        setExpandedCode(issue.codigoPartida);
        showToast(`Mostrando partida ${issue.codigoPartida} para asignar su precio unitario.`);
      }
      return;
    }
    updateActivePeriod((prev) => applyLiveFixToPeriod(prev, issue));
    showToast(`Corrección aplicada: ${issue.titulo}.`);
  };

  const handleAutoFixContractual = (disc: ContractualDiscrepancy) => {
    updateActivePeriod((prev) => applyContractualFixToPeriod(prev, disc));
    showToast(`Discrepancia contractual normalizada (${disc.affectedCodes.join(', ')}).`);
  };

  const handleRevertContractual = (discId: string) => {
    updateActivePeriod((prev) => ({
      ...prev,
      resolvedDiscrepancies: (prev.resolvedDiscrepancies ?? []).filter((id) => id !== discId),
    }));
    showToast('Discrepancia reabierta para revisión.');
  };

  const handleAutoFixAll = () => {
    const fixableLive = liveDiscrepancies.filter((i) => i.autoFixable);
    const pendingContractual = T2301_DISCREPANCIAS_CONTRACTUALES.filter(
      (d) => !resolvedContractualIds.has(d.id)
    );
    if (fixableLive.length === 0 && pendingContractual.length === 0) {
      showToast('No hay discrepancias pendientes corregibles automáticamente.');
      return;
    }
    updateActivePeriod((prev) => {
      let next = prev;
      fixableLive.forEach((issue) => {
        next = applyLiveFixToPeriod(next, issue);
      });
      pendingContractual.forEach((disc) => {
        next = applyContractualFixToPeriod(next, disc);
      });
      return next;
    });
    const manualCount = liveDiscrepancies.length - fixableLive.length;
    showToast(
      `Se aplicaron ${fixableLive.length + pendingContractual.length} corrección(es) automática(s)${
        manualCount > 0 ? `. Quedan ${manualCount} partida(s) sin precio unitario por completar manualmente.` : '.'
      }`
    );
  };

  const handleJumpToPartida = (code: string) => {
    setActiveTab('valuacion');
    setChapterFilter('Todos');
    setRowFilter('todas');
    setSearchQuery(code);
    setExpandedCode(code);
  };

  const handleExportPdf = (onlyActive: boolean) => {
    setBusyExport(onlyActive ? 'pdf_active' : 'pdf');
    try {
      exportValuacionT2301Pdf(summary, onlyActive);
      showToast(
        onlyActive
          ? `PDF resumido (${summary.period.codigoDocumento}) descargado.`
          : `PDF completo (${summary.period.codigoDocumento}) descargado.`
      );
    } finally {
      setBusyExport(null);
    }
  };

  const handleExportExcel = async () => {
    setBusyExport('xlsx');
    try {
      await exportValuacionT2301Excel(summary);
      showToast(`Excel (.xlsx) corporativo con fórmulas de totales descargado.`);
    } finally {
      setBusyExport(null);
    }
  };

  const handleExportDocx = async () => {
    setBusyExport('docx');
    try {
      await exportValuacionT2301Docx(summary);
      showToast(`Word (.docx) de ${summary.period.codigoDocumento} descargado.`);
    } finally {
      setBusyExport(null);
    }
  };

  const handleExportDiscrepanciasPdf = () => {
    setBusyExport('disc_pdf');
    try {
      exportDiscrepanciasReportPdf(summary);
      showToast(`Informe de Discrepancias (PDF) de ${summary.period.codigoDocumento} descargado.`);
    } finally {
      setBusyExport(null);
    }
  };

  const handleExportDiscrepanciasDocx = async () => {
    setBusyExport('disc_docx');
    try {
      await exportDiscrepanciasReportDocx(summary);
      showToast(`Informe de Discrepancias (Word .docx) de ${summary.period.codigoDocumento} descargado.`);
    } finally {
      setBusyExport(null);
    }
  };

  const rootCls = isFullscreen
    ? 'fixed inset-0 z-40 flex flex-col overflow-auto bg-slate-100 p-3 sm:p-5'
    : 'flex flex-col gap-4';

  return (
    <div className={rootCls}>
      {/* Toast Notification */}
      {notice && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-xl"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{notice}</span>
        </div>
      )}

      {/* Top Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-sm print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
            Período:
          </label>
          <select
            aria-label="Seleccionar período de valuación"
            value={activePeriod.id}
            onChange={(e) =>
              persistStore((prev) => ({ ...prev, activePeriodId: e.target.value }))
            }
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900 focus:border-sky-600 focus:outline-none"
          >
            {store.periods
              .slice()
              .sort((a, b) => a.numero - b.numero)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.codigoDocumento} · {p.estado} ({p.fechaCorte})
                </option>
              ))}
          </select>

          <button
            type="button"
            onClick={handleAddPeriod}
            className="inline-flex items-center gap-1 rounded-lg bg-sky-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-800"
          >
            <Plus className="h-3.5 w-3.5" />
            Nueva Valuación
          </button>

          {store.periods.length > 1 && (
            <button
              type="button"
              onClick={handleDeleteActivePeriod}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
              title="Eliminar período actual"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowCsvModal(true)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Upload className="h-3.5 w-3.5" />
            Importar P.U. (CSV)
          </button>

          <button
            type="button"
            disabled={busyExport !== null}
            onClick={() => handleExportPdf(true)}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            title="PDF solo con partidas ejecutadas"
          >
            <FileText className="h-3.5 w-3.5" />
            PDF Valuación
          </button>

          <button
            type="button"
            disabled={busyExport !== null}
            onClick={() => handleExportPdf(false)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
            title={`PDF con las ${summary.totalPartidas} partidas`}
          >
            <Download className="h-3.5 w-3.5" />
            PDF {summary.totalPartidas} Part.
          </button>

          <button
            type="button"
            disabled={busyExport !== null}
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            title="Exportar valuación en Excel (.xlsx) con estilos corporativos y fórmulas de totales"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            {busyExport === 'xlsx' ? 'Generando...' : 'Excel (.xlsx)'}
          </button>

          <button
            type="button"
            disabled={busyExport !== null}
            onClick={handleExportDocx}
            className="inline-flex items-center gap-1 rounded-lg bg-indigo-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-50"
          >
            <BookOpen className="h-3.5 w-3.5" />
            Word
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            title="Imprimir"
          >
            <Printer className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setIsFullscreen((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            title={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Cloud sync sign-in notice only when direct server sync is unavailable and signed out */}
      {!serverConnected && authReady && !isAuthorizedOnline && (
        <div className="print:hidden flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs text-[#0F3D56]">
          <div className="flex items-center gap-2">
            <Cloud className="h-4 w-4 shrink-0" />
            <span>
              La sincronización directa no está disponible en este momento. Inicia sesión con tu cuenta autorizada de Google para respaldar y consultar las valuaciones en la nube.
            </span>
          </div>
          <button
            type="button"
            disabled={authBusy}
            onClick={() => void signInWithGoogle()}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-[#0F3D56] px-3 py-1 text-xs font-semibold text-white hover:bg-[#0c3146] disabled:opacity-60"
          >
            <LogIn className="h-3.5 w-3.5" />
            <span>Iniciar sesión con Google</span>
          </button>
        </div>
      )}

      {/* Controlled Document Container */}
      <article className="mx-auto w-full max-w-[1440px] space-y-4 rounded-xl border border-slate-300 bg-white p-3.5 shadow-sm sm:p-5 print:border-0 print:p-0 print:shadow-none">
        <ControlledDocHeader
          title={`VALUACIONES AUTOMATIZADAS — MANTENIMIENTO PREVENTIVO ${T2301_EETT_DOC_META.tanque}`}
          subtitle={
            <span>
              Base contractual:{' '}
              <strong className="font-mono text-slate-900">
                {T2301_EETT_DOC_META.codigoDocumento} {T2301_EETT_DOC_META.revision}
              </strong>{' '}
              ({T2301_EETT_DOC_META.fechaEmision}) · Sello Comisión: {T2301_EETT_DOC_META.fechaSelloComision} ·{' '}
              {T2301_EETT_DOC_META.ubicacion} ({T2301_EETT_DOC_META.coordenadas}) · Ø {T2301_EETT_DOC_META.diametroM} m × H {T2301_EETT_DOC_META.alturaM} m · {T2301_EETT_DOC_META.producto}
            </span>
          }
          documentCode={activePeriod.codigoDocumento}
          onCodeChange={(val) => updateActivePeriod((p) => ({ ...p, codigoDocumento: val }))}
          revision={activePeriod.revision}
          onRevisionChange={(val) => updateActivePeriod((p) => ({ ...p, revision: val }))}
          issueDateLabel={formatControlledDateSlash(activePeriod.fechaCorte)}
        />

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2 print:hidden">
          {[
            { id: 'valuacion' as ValuationTabId, label: '1. Valuación Automatizada', badge: `${summary.partidasActivasPeriodo}/${summary.totalPartidas}` },
            { id: 'resumen' as ValuationTabId, label: '2. Resumen & Análisis', badge: `${store.periods.length} Val.` },
            { id: 'alcance' as ValuationTabId, label: '3. Alcance, Hitos & BOMs', badge: '109' },
            { id: 'eett' as ValuationTabId, label: '4. Especificaciones Técnicas', badge: '21 Secc.' },
            {
              id: 'discrepancias' as ValuationTabId,
              label: '5. Discrepancias & Alertas',
              badge: totalPendingDiscrepancies > 0 ? `${totalPendingDiscrepancies} pend.` : 'OK',
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                activeTab === tab.id
                  ? 'bg-[#0F375F] text-white shadow-sm'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                  activeTab === tab.id ? 'bg-white/20 text-white' : 'bg-white text-slate-700'
                }`}
              >
                {tab.badge}
              </span>
            </button>
          ))}
        </div>

        {/* ============================================================ */}
        {/* TAB 1: VALUACIÓN AUTOMATIZADA                                */}
        {/* ============================================================ */}
        {activeTab === 'valuacion' && (
          <div className="space-y-4">
            {/* KPI Summary Cards */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Monto Contratado</div>
                <div className="mt-1 font-mono text-sm font-extrabold text-slate-900 tabular-nums">
                  {fmtMoney(summary.totalContractual, activePeriod.moneda)}
                </div>
                <div className="mt-0.5 text-[10px] text-slate-500">
                  {summary.partidasConPrecio}/{summary.totalPartidas} con P.U.
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Acum. Anterior</div>
                <div className="mt-1 font-mono text-sm font-extrabold text-slate-900 tabular-nums">
                  {fmtMoney(summary.totalPrevious, activePeriod.moneda)}
                </div>
                <div className="mt-0.5 text-[10px] text-slate-500">
                  Fís.: {fmtPct(summary.pctPhysicalPrevious)}
                </div>
              </div>
              <div className="rounded-lg border border-sky-200 bg-sky-50 p-3">
                <div className="text-[10px] font-bold uppercase tracking-wide text-sky-800">Subtotal Esta Val.</div>
                <div className="mt-1 font-mono text-sm font-extrabold text-sky-950 tabular-nums">
                  {fmtMoney(summary.subtotalThisPeriod, activePeriod.moneda)}
                </div>
                <div className="mt-0.5 text-[10px] text-sky-700">
                  {summary.partidasActivasPeriodo} partida(s) activa(s)
                </div>
              </div>
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
                <div className="text-[10px] font-bold uppercase tracking-wide text-emerald-800">Neto a Pagar</div>
                <div className="mt-1 font-mono text-sm font-extrabold text-emerald-950 tabular-nums">
                  {fmtMoney(summary.netoAPagar, activePeriod.moneda)}
                </div>
                <div className="mt-0.5 text-[10px] text-emerald-700">
                  IVA {activePeriod.ivaPct}% · Ret. {activePeriod.retencionFielCumplimientoPct + activePeriod.retencionLaboralPct}%
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Avance Acumulado</div>
                <div className="mt-1 font-mono text-sm font-extrabold text-slate-900 tabular-nums">
                  Fís.: {fmtPct(summary.pctPhysicalAccumulated)}
                </div>
                <div className="mt-0.5 text-[10px] text-slate-600">
                  Fin.: {fmtPct(summary.pctFinancialAccumulated)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('discrepancias')}
                className={`rounded-lg border p-3 text-left transition-colors ${
                  totalPendingDiscrepancies > 0
                    ? 'border-amber-300 bg-amber-50 hover:border-amber-500'
                    : 'border-emerald-200 bg-emerald-50 hover:border-emerald-400'
                }`}
              >
                <div className="text-[10px] font-bold uppercase tracking-wide text-slate-600">Auditoría Pago</div>
                <div className="mt-1 text-xs font-extrabold text-slate-900">
                  {summary.readyForSubmission ? 'Lista para Trámite' : 'Pendientes Activos'}
                </div>
                <div className="mt-0.5 text-[10px] text-slate-700">
                  Discrep.: {totalPendingDiscrepancies} · Sop. pend.: {summary.soportesIncompleteActiveCount}
                </div>
              </button>
            </div>

            {/* Period Parameters & Preconditions */}
            <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3 lg:grid-cols-12">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:col-span-8">
                <label className="text-[11px] font-semibold text-slate-700">
                  Fecha Corte
                  <input
                    type="date"
                    value={activePeriod.fechaCorte}
                    onChange={(e) => updateActivePeriod((p) => ({ ...p, fechaCorte: e.target.value }))}
                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-slate-900"
                  />
                </label>
                <label className="text-[11px] font-semibold text-slate-700">
                  Desde
                  <input
                    type="date"
                    value={activePeriod.periodoDesde}
                    onChange={(e) => updateActivePeriod((p) => ({ ...p, periodoDesde: e.target.value }))}
                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-slate-900"
                  />
                </label>
                <label className="text-[11px] font-semibold text-slate-700">
                  Hasta
                  <input
                    type="date"
                    value={activePeriod.periodoHasta}
                    onChange={(e) => updateActivePeriod((p) => ({ ...p, periodoHasta: e.target.value }))}
                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-slate-900"
                  />
                </label>
                <label className="text-[11px] font-semibold text-slate-700">
                  Estado
                  <select
                    value={activePeriod.estado}
                    onChange={(e) =>
                      updateActivePeriod((p) => ({ ...p, estado: e.target.value as ValuationStatus }))
                    }
                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-900"
                  >
                    <option value="Borrador">Borrador</option>
                    <option value="En Revisión">En Revisión</option>
                    <option value="Aprobada">Aprobada</option>
                  </select>
                </label>
                <label className="text-[11px] font-semibold text-slate-700">
                  Moneda
                  <select
                    value={activePeriod.moneda}
                    onChange={(e) =>
                      updateActivePeriod((p) => ({ ...p, moneda: e.target.value as ValuationCurrency }))
                    }
                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-900"
                  >
                    <option value="USD">USD ($)</option>
                    <option value="VES">VES (Bs.)</option>
                  </select>
                </label>
                <label className="text-[11px] font-semibold text-slate-700">
                  IVA (%)
                  <input
                    type="number"
                    min={0}
                    step={0.5}
                    value={activePeriod.ivaPct}
                    onChange={(e) =>
                      updateActivePeriod((p) => ({ ...p, ivaPct: parseInputNum(e.target.value) }))
                    }
                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-slate-900"
                  />
                </label>
                <label className="text-[11px] font-semibold text-slate-700">
                  Ret. Fiel Cump. (%)
                  <input
                    type="number"
                    min={0}
                    step={0.5}
                    value={activePeriod.retencionFielCumplimientoPct}
                    onChange={(e) =>
                      updateActivePeriod((p) => ({
                        ...p,
                        retencionFielCumplimientoPct: parseInputNum(e.target.value),
                      }))
                    }
                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-slate-900"
                  />
                </label>
                <label className="text-[11px] font-semibold text-slate-700">
                  Ret. Laboral / Ant. (%)
                  <div className="mt-0.5 flex gap-1">
                    <input
                      type="number"
                      min={0}
                      step={0.5}
                      title="Retención Laboral (%)"
                      value={activePeriod.retencionLaboralPct}
                      onChange={(e) =>
                        updateActivePeriod((p) => ({
                          ...p,
                          retencionLaboralPct: parseInputNum(e.target.value),
                        }))
                      }
                      className="w-1/2 rounded border border-slate-300 bg-white px-1.5 py-1 font-mono text-xs text-slate-900"
                    />
                    <input
                      type="number"
                      min={0}
                      step={0.5}
                      title="Amortización Anticipo (%)"
                      value={activePeriod.amortizacionAnticipoPct}
                      onChange={(e) =>
                        updateActivePeriod((p) => ({
                          ...p,
                          amortizacionAnticipoPct: parseInputNum(e.target.value),
                        }))
                      }
                      className="w-1/2 rounded border border-slate-300 bg-white px-1.5 py-1 font-mono text-xs text-slate-900"
                    />
                  </div>
                </label>
              </div>

              <div className="flex flex-col justify-center gap-2 border-t border-slate-200 pt-2 lg:col-span-4 lg:border-l lg:border-t-0 lg:pl-3 lg:pt-0">
                <label className="flex cursor-pointer items-start gap-2 text-[11px] font-semibold text-slate-800">
                  <input
                    type="checkbox"
                    checked={activePeriod.informeEjecucionEntregado2Dias}
                    onChange={(e) =>
                      updateActivePeriod((p) => ({
                        ...p,
                        informeEjecucionEntregado2Dias: e.target.checked,
                      }))
                    }
                    className="mt-0.5 h-3.5 w-3.5 accent-sky-700"
                  />
                  <span>Informe de Ejecución entregado ≥ 2 días antes (Secc. 14)</span>
                </label>
                <label className="flex cursor-pointer items-start gap-2 text-[11px] font-semibold text-slate-800">
                  <input
                    type="checkbox"
                    checked={activePeriod.evaluacionActuacionAdjunta}
                    onChange={(e) =>
                      updateActivePeriod((p) => ({
                        ...p,
                        evaluacionActuacionAdjunta: e.target.checked,
                      }))
                    }
                    className="mt-0.5 h-3.5 w-3.5 accent-sky-700"
                  />
                  <span>Evaluación de Actuación adjunta al expediente</span>
                </label>
                <div className="text-[10px] text-slate-600">
                  Amortiz.: <strong>{fmtMoney(summary.amortizacionAnticipoAmt, activePeriod.moneda)}</strong> · Ret. Total:{' '}
                  <strong>
                    {fmtMoney(
                      summary.retencionFielCumplimientoAmt + summary.retencionLaboralAmt,
                      activePeriod.moneda
                    )}
                  </strong>
                </div>
              </div>
            </div>

            {/* Filter & Search Bar */}
            <div className="flex flex-wrap items-center gap-2 print:hidden">
              <div className="relative min-w-[210px] flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar por código (ej. 6.17.1), descripción o alcance..."
                  className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                />
              </div>

              <select
                aria-label="Filtrar capítulo"
                value={chapterFilter}
                onChange={(e) => setChapterFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
              >
                <option value="Todos">Todos los capítulos (6.1–6.20)</option>
                {liveCatalog.chapters.map((ch) => (
                  <option key={ch.codigo} value={ch.codigo}>
                    {ch.codigo} — {ch.titulo.slice(0, 42)}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filtrar estado de partida"
                value={rowFilter}
                onChange={(e) => setRowFilter(e.target.value as RowFilterMode)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
              >
                <option value="todas">Todas ({summary.totalPartidas})</option>
                <option value="activas">Con avance en esta val. ({summary.partidasActivasPeriodo})</option>
                <option value="hitos">Multi-hito (70/30, 50/50, 30/20/30/20)</option>
                <option value="alertas">Con alertas / discrepancias</option>
                <option value="soportes_pend">Soportes pendientes ({summary.soportesIncompleteActiveCount})</option>
              </select>

              <span className="text-[11px] font-semibold text-slate-500">
                Mostrando {filteredRows.length} de {summary.totalPartidas}
              </span>
            </div>

            {/* Valuation Data Table */}
            <div className="overflow-x-auto rounded-lg border border-slate-300">
              <table className="w-full min-w-[980px] border-collapse text-[11px]">
                <thead>
                  <tr className="bg-[#0F375F] text-left text-[10px] font-bold uppercase tracking-wide text-white">
                    <th className="w-7 px-2 py-2" />
                    <th className="px-2 py-2">Partida</th>
                    <th className="px-2 py-2">Descripción / Hitos</th>
                    <th className="px-2 py-2 text-center">Und.</th>
                    <th className="px-2 py-2 text-right">Cant. Cont.</th>
                    <th className="px-2 py-2 text-right">P.U. ({activePeriod.moneda})</th>
                    <th className="px-2 py-2 text-right">Ant.</th>
                    <th className="px-2 py-2 text-right">Esta Val.</th>
                    <th className="px-2 py-2 text-right">Acum.</th>
                    <th className="px-2 py-2 text-right">Saldo</th>
                    <th className="px-2 py-2 text-right">% Ac.</th>
                    <th className="px-2 py-2 text-right">Monto Val.</th>
                    <th className="px-2 py-2 text-center">Soportes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {filteredRows.map((row) => {
                    const isOpen = expandedCode === row.item.codigo;
                    const validSop = row.checkedSoportes.filter((s) =>
                      row.eett.soportesExigidos.includes(s)
                    ).length;
                    const totalSop = row.eett.soportesExigidos.length;

                    return (
                      <Fragment key={row.item.codigo}>
                        <tr
                          className={`${
                            row.isNewPartida
                              ? NEW_PARTIDA_YELLOW_ROW
                              : row.missingAdditionalAuth
                                ? 'bg-rose-50/70'
                                : row.qtyThisPeriod > 0
                                  ? 'bg-sky-50/40'
                                  : 'hover:bg-slate-50'
                          }`}
                        >
                          <td className="px-1.5 py-1.5 text-center">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedCode(isOpen ? null : row.item.codigo)
                              }
                              className="rounded p-0.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900"
                              aria-label={isOpen ? 'Contraer detalles' : 'Ver alcance, hitos y soportes'}
                            >
                              {isOpen ? (
                                <ChevronDown className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </td>
                          <td className="px-2 py-1.5 font-mono font-bold text-slate-900 whitespace-nowrap">
                            <div>{row.item.codigo}</div>
                            {row.isNewPartida && (
                              <span className={`mt-0.5 inline-block rounded px-1 py-0.5 text-[9px] font-bold uppercase ${NEW_PARTIDA_YELLOW_BADGE}`}>
                                NUEVA
                              </span>
                            )}
                            {row.item.codigoTablaPdf && (
                              <div className="text-[9px] font-semibold text-amber-700">
                                PDF {row.item.codigoTablaPdf}
                              </div>
                            )}
                          </td>
                          <td className="max-w-[300px] px-2 py-1.5">
                            <div className="font-medium leading-snug text-slate-900">
                              {row.item.descripcion}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                              {row.eett.hitosPago.length > 1 && (
                                <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[9px] font-bold text-indigo-800">
                                  Multi-hito: {row.eett.hitosPago.map((h) => `${h.pct}%`).join('/')}
                                </span>
                              )}
                              {row.hasDiscrepancyAlert && (
                                <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-900">
                                  <AlertTriangle className="h-2.5 w-2.5" />
                                  Discrepancia
                                </span>
                              )}
                              {row.missingAdditionalAuth && (
                                <span className="inline-flex items-center gap-0.5 rounded bg-rose-100 px-1.5 py-0.5 text-[9px] font-bold text-rose-800">
                                  <ShieldAlert className="h-2.5 w-2.5" />
                                  Exceso sin autorización
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-2 py-1.5 text-center font-mono text-slate-600 whitespace-nowrap">
                            {row.item.unidad}
                          </td>
                          <td className="px-2 py-1.5 text-right font-mono tabular-nums text-slate-800">
                            {fmtQty(row.qtyContractual)}
                          </td>
                          <td className="px-1.5 py-1.5 text-right">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              aria-label={`Precio unitario ${row.item.codigo}`}
                              value={row.unitPrice === 0 ? '' : row.unitPrice}
                              placeholder="0.00"
                              onChange={(e) => setUnitPrice(row.item.codigo, parseInputNum(e.target.value))}
                              className="w-20 rounded border border-slate-300 bg-white px-1.5 py-1 text-right font-mono text-[11px] text-slate-900 focus:border-sky-600 focus:outline-none"
                            />
                          </td>
                          <td className="px-2 py-1.5 text-right font-mono tabular-nums text-slate-600">
                            {fmtQty(row.qtyPrevious)}
                          </td>
                          <td className="px-1.5 py-1.5 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <input
                                type="number"
                                min={0}
                                step="any"
                                aria-label={`Cantidad esta valuación ${row.item.codigo}`}
                                value={row.qtyThisPeriod === 0 ? '' : row.qtyThisPeriod}
                                placeholder="0"
                                onChange={(e) =>
                                  updatePartidaEntry(row.item.codigo, {
                                    qtyThisPeriod: parseInputNum(e.target.value),
                                  })
                                }
                                className="w-16 rounded border border-sky-300 bg-white px-1.5 py-1 text-right font-mono text-[11px] font-bold text-sky-950 focus:border-sky-600 focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  updatePartidaEntry(row.item.codigo, {
                                    qtyThisPeriod: Math.max(0, Number((row.qtyContractual - row.qtyPrevious).toFixed(4))),
                                  })
                                }
                                title="Completar saldo pendiente"
                                className="rounded border border-slate-200 bg-slate-100 px-1 py-0.5 text-[9px] font-bold text-slate-700 hover:bg-sky-100 hover:text-sky-900 print:hidden"
                              >
                                100%
                              </button>
                            </div>
                          </td>
                          <td className="px-2 py-1.5 text-right font-mono tabular-nums text-slate-900">
                            {fmtQty(row.qtyAccumulated)}
                          </td>
                          <td className="px-2 py-1.5 text-right font-mono tabular-nums text-slate-600">
                            {fmtQty(row.qtyBalance)}
                          </td>
                          <td className="px-2 py-1.5 text-right font-mono tabular-nums font-bold text-slate-800">
                            {fmtPct(row.pctAccumulated)}
                          </td>
                          <td className="px-2 py-1.5 text-right font-mono tabular-nums font-bold text-slate-900 whitespace-nowrap">
                            {fmtMoney(row.amtThisPeriod, activePeriod.moneda)}
                          </td>
                          <td className="px-2 py-1.5 text-center">
                            <button
                              type="button"
                              onClick={() => setExpandedCode(isOpen ? null : row.item.codigo)}
                              className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                                row.soportesComplete
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : row.qtyThisPeriod > 0
                                    ? 'bg-amber-100 text-amber-900'
                                    : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {validSop}/{totalSop}
                            </button>
                          </td>
                        </tr>

                        {/* Expanded Detail Row: Milestones, Supports, Scope, Additional Auth */}
                        {isOpen && (
                          <tr className="bg-slate-50">
                            <td colSpan={13} className="px-4 py-3">
                              <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
                                <div className="space-y-1.5 text-[11px]">
                                  <div className="font-extrabold uppercase tracking-wide text-slate-800">
                                    Alcance, Medición y Forma de Pago ({row.eett.paginaAlcanceRef})
                                  </div>
                                  <p className="text-slate-700 leading-relaxed">{row.eett.alcanceCompleto}</p>
                                  <p className="text-slate-600">
                                    <strong className="text-slate-800">Medición:</strong> {row.eett.medicion}
                                  </p>
                                  <p className="text-slate-600">
                                    <strong className="text-slate-800">Forma de pago:</strong> {row.eett.formaPago}
                                  </p>
                                  {row.eett.alertaNota && (
                                    <div className="rounded border border-amber-300 bg-amber-50 p-2 text-[10px] font-semibold text-amber-950">
                                      {row.eett.alertaNota}
                                    </div>
                                  )}
                                  {row.eett.bomAccesorios && (
                                    <div className="pt-1">
                                      <div className="text-[10px] font-bold uppercase text-slate-700">Lista de Materiales / BOM:</div>
                                      <ul className="mt-0.5 list-disc space-y-0.5 pl-4 text-[10px] text-slate-700">
                                        {row.eett.bomAccesorios.map((b) => (
                                          <li key={b}>{b}</li>
                                        ))}
                                      </ul>
                                    </div>
                                  )}
                                </div>

                                <div className="space-y-2 text-[11px]">
                                  <div className="font-extrabold uppercase tracking-wide text-slate-800">
                                    Hitos de Pago y Soportes Obligatorios
                                  </div>
                                  {row.eett.hitosPago.length > 1 && (
                                    <div className="space-y-1 rounded border border-indigo-200 bg-indigo-50/70 p-2">
                                      <div className="text-[10px] font-bold text-indigo-900">
                                        Marcar hitos para autocalcular cantidad del período:
                                      </div>
                                      {row.eett.hitosPago.map((h) => (
                                        <label key={h.id} className="flex cursor-pointer items-start gap-2 text-[11px] text-indigo-950">
                                          <input
                                            type="checkbox"
                                            checked={row.checkedMilestones.includes(h.id)}
                                            onChange={() => handleToggleMilestone(row, h.id)}
                                            className="mt-0.5 accent-indigo-700"
                                          />
                                          <span>{h.label}</span>
                                        </label>
                                      ))}
                                    </div>
                                  )}
                                  <div className="space-y-1">
                                    <div className="text-[10px] font-bold uppercase text-slate-700">
                                      Testigos / Soportes exigidos para liberar pago:
                                    </div>
                                    {row.eett.soportesExigidos.map((sop) => (
                                      <label key={sop} className="flex cursor-pointer items-start gap-2 text-[11px] text-slate-800">
                                        <input
                                          type="checkbox"
                                          checked={row.checkedSoportes.includes(sop)}
                                          onChange={() => handleToggleSoporte(row, sop)}
                                          className="mt-0.5 accent-emerald-700"
                                        />
                                        <span>{sop}</span>
                                      </label>
                                    ))}
                                  </div>
                                </div>

                                <div className="space-y-2 text-[11px]">
                                  <div className="font-extrabold uppercase tracking-wide text-slate-800">
                                    Control de Desviaciones y Notas (Secc. 8)
                                  </div>
                                  <label className="block text-[10px] font-bold text-slate-700">
                                    N° Autorización Escrita PDVSA (obligatorio si excede Cant. Contratada):
                                    <input
                                      type="text"
                                      value={row.autorizacionAdicionalRef}
                                      onChange={(e) =>
                                        updatePartidaEntry(row.item.codigo, {
                                          autorizacionAdicionalRef: e.target.value,
                                        })
                                      }
                                      placeholder="Ej. MIN-PDVSA-2026-014 / Comité"
                                      className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
                                    />
                                  </label>
                                  <label className="block text-[10px] font-bold text-slate-700">
                                    Observaciones técnicas de campo:
                                    <textarea
                                      rows={3}
                                      value={row.nota}
                                      onChange={(e) =>
                                        updatePartidaEntry(row.item.codigo, { nota: e.target.value })
                                      }
                                      className="mt-0.5 w-full rounded border border-slate-300 bg-white p-1.5 text-xs text-slate-900"
                                    />
                                  </label>
                                  <div className="flex flex-wrap gap-1 pt-0.5">
                                    {row.eett.normasAplicables.map((n) => (
                                      <span
                                        key={n}
                                        className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[9px] text-slate-600"
                                      >
                                        {n}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* TAB 2: RESUMEN Y ANÁLISIS POR CAPÍTULO & ENTRE VALUACIONES   */}
        {/* ============================================================ */}
        {activeTab === 'resumen' && (
          <div className="space-y-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
                Evolución Acumulada Entre Valuaciones ({store.periods.length})
              </h3>
              <div className="mt-2 overflow-x-auto">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-200 text-left text-[10px] font-bold uppercase text-slate-700">
                      <th className="px-2.5 py-1.5">Valuación</th>
                      <th className="px-2.5 py-1.5">Fecha Corte</th>
                      <th className="px-2.5 py-1.5">Estado</th>
                      <th className="px-2.5 py-1.5 text-right">Subtotal Período</th>
                      <th className="px-2.5 py-1.5 text-right">Acumulado</th>
                      <th className="px-2.5 py-1.5 text-right">Neto a Pagar</th>
                      <th className="px-2.5 py-1.5 text-right">% Fís. Acum.</th>
                      <th className="px-2.5 py-1.5 text-right">% Fin. Acum.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {crossSeries.map((c) => (
                      <tr key={c.id} className={c.id === activePeriod.id ? 'bg-sky-50 font-semibold' : ''}>
                        <td className="px-2.5 py-1.5 font-mono">{c.label}</td>
                        <td className="px-2.5 py-1.5 font-mono">{formatControlledDateSlash(c.fechaCorte)}</td>
                        <td className="px-2.5 py-1.5">{c.estado}</td>
                        <td className="px-2.5 py-1.5 text-right font-mono">{fmtMoney(c.subtotalPeriodo, activePeriod.moneda)}</td>
                        <td className="px-2.5 py-1.5 text-right font-mono">{fmtMoney(c.acumulado, activePeriod.moneda)}</td>
                        <td className="px-2.5 py-1.5 text-right font-mono">{fmtMoney(c.netoAPagar, activePeriod.moneda)}</td>
                        <td className="px-2.5 py-1.5 text-right font-mono">{fmtPct(c.pctPhysicalAccum)}</td>
                        <td className="px-2.5 py-1.5 text-right font-mono">{fmtPct(c.pctFinancialAccum)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
                Desglose por Capítulo (6.1 a 6.20)
              </h3>
              <div className="overflow-x-auto rounded-lg border border-slate-300">
                <table className="w-full min-w-[820px] border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#0F375F] text-left text-[10px] font-bold uppercase text-white">
                      <th className="px-2.5 py-2">Cap.</th>
                      <th className="px-2.5 py-2">Descripción</th>
                      <th className="px-2.5 py-2 text-center">Part.</th>
                      <th className="px-2.5 py-2 text-right">Contratado</th>
                      <th className="px-2.5 py-2 text-right">Esta Val.</th>
                      <th className="px-2.5 py-2 text-right">Acumulado</th>
                      <th className="px-2.5 py-2 text-right">Saldo</th>
                      <th className="w-36 px-2.5 py-2">Avance Fís.</th>
                      <th className="px-2.5 py-2 text-center">Auditoría</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {summary.chapters.map((ch) => (
                      <tr key={ch.codigo} className="hover:bg-slate-50">
                        <td className="px-2.5 py-1.5 font-mono font-bold text-slate-900">{ch.codigo}</td>
                        <td className="px-2.5 py-1.5 text-slate-800">{ch.titulo}</td>
                        <td className="px-2.5 py-1.5 text-center font-mono text-slate-600">{ch.partidasCount}</td>
                        <td className="px-2.5 py-1.5 text-right font-mono">{fmtMoney(ch.amtContractual, activePeriod.moneda)}</td>
                        <td className="px-2.5 py-1.5 text-right font-mono font-bold text-sky-900">{fmtMoney(ch.amtThisPeriod, activePeriod.moneda)}</td>
                        <td className="px-2.5 py-1.5 text-right font-mono">{fmtMoney(ch.amtAccumulated, activePeriod.moneda)}</td>
                        <td className="px-2.5 py-1.5 text-right font-mono text-slate-600">{fmtMoney(ch.amtBalance, activePeriod.moneda)}</td>
                        <td className="px-2.5 py-1.5">
                          <div className="flex items-center gap-1.5">
                            <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200">
                              <div
                                className="h-full bg-sky-700"
                                style={{ width: `${Math.min(100, ch.pctPhysical)}%` }}
                              />
                            </div>
                            <span className="w-11 text-right font-mono text-[10px] font-bold">
                              {ch.pctPhysical.toFixed(0)}%
                            </span>
                          </div>
                        </td>
                        <td className="px-2.5 py-1.5 text-center text-[10px] font-bold">
                          {ch.exceedCount > 0 ? (
                            <span className="rounded bg-rose-100 px-1.5 py-0.5 text-rose-800">
                              {ch.exceedCount} exc.
                            </span>
                          ) : ch.soportesPendingCount > 0 ? (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-900">
                              {ch.soportesPendingCount} sop.
                            </span>
                          ) : (
                            <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-emerald-800">OK</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {T2301_PRECONDICIONES_VALUACION.map((p) => (
                <div key={p.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[10px] font-mono font-bold text-sky-800">{p.referencia}</div>
                  <div className="mt-0.5 text-xs font-extrabold text-slate-900">{p.titulo}</div>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-700">{p.detalle}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* TAB 3: ALCANCE, MEDICIÓN, FORMA DE PAGO, HITOS & BOMs        */}
        {/* ============================================================ */}
        {activeTab === 'alcance' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[220px] flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={alcanceSearch}
                  onChange={(e) => setAlcanceSearch(e.target.value)}
                  placeholder="Buscar alcance, norma, BOM, Shand & Jurs, CORPOEZ, MINEC..."
                  className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900"
                />
              </div>
              <select
                value={alcanceChapterFilter}
                onChange={(e) => setAlcanceChapterFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
              >
                <option value="Todos">Todos los capítulos (6.1–6.20)</option>
                {liveCatalog.chapters.map((ch) => (
                  <option key={ch.codigo} value={ch.codigo}>
                    {ch.codigo} — {ch.titulo.slice(0, 42)}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">
              {filteredAlcanceRows.map((r) => {
                const detail = PARTIDA_EETT_MAP[r.item.codigo] ?? r.eett;
                return (
                  <div
                    key={r.item.codigo}
                    className={`rounded-lg border p-3 shadow-xs ${
                      r.isNewPartida
                        ? 'border-yellow-500 border-l-4 bg-yellow-100/90'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded px-2 py-0.5 font-mono text-[11px] font-bold ${
                            r.isNewPartida
                              ? 'bg-yellow-400 text-yellow-950'
                              : 'bg-[#0F375F] text-white'
                          }`}
                        >
                          {r.item.codigo}
                        </span>
                        {r.isNewPartida && (
                          <span className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${NEW_PARTIDA_YELLOW_BADGE}`}>
                            NUEVA EETT
                          </span>
                        )}
                        {detail.codigoDocumentoAlcance !== r.item.codigo && (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-900">
                            Alcance: {detail.codigoDocumentoAlcance}
                          </span>
                        )}
                      </div>
                      <span className="font-mono text-[10px] text-slate-500">
                        {fmtQty(r.qtyContractual)} {r.item.unidad} · {detail.paginaAlcanceRef}
                      </span>
                    </div>
                    <h4 className="mt-1.5 text-xs font-extrabold text-slate-900">
                      {r.item.descripcion}
                    </h4>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-700">
                      {detail.alcanceCompleto}
                    </p>
                    <div className="mt-2 space-y-1 border-t border-slate-100 pt-2 text-[11px]">
                      <div>
                        <strong className="text-slate-800">Medición:</strong>{' '}
                        <span className="text-slate-600">{detail.medicion}</span>
                      </div>
                      <div>
                        <strong className="text-slate-800">Forma de pago:</strong>{' '}
                        <span className="text-slate-600">{detail.formaPago}</span>
                      </div>
                      {detail.hitosPago.length > 1 && (
                        <div className="rounded border border-indigo-200 bg-indigo-50 px-2 py-1 text-[10px] font-semibold text-indigo-900">
                          Hitos: {detail.hitosPago.map((h) => `${h.pct}%`).join(' + ')}
                        </div>
                      )}
                      {detail.bomAccesorios && (
                        <div className="rounded border border-slate-200 bg-slate-50 p-2 text-[10px]">
                          <strong className="text-slate-800">BOM / Accesorios:</strong>
                          <ul className="mt-0.5 list-disc pl-4 text-slate-700">
                            {detail.bomAccesorios.map((b) => (
                              <li key={b}>{b}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {detail.alertaNota && (
                        <div className="rounded border border-amber-300 bg-amber-50 p-1.5 text-[10px] font-semibold text-amber-950">
                          {detail.alertaNota}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* TAB 4: ESPECIFICACIONES TÉCNICAS (21 SECC. + ANEXO A)        */}
        {/* ============================================================ */}
        {activeTab === 'eett' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-200 bg-sky-50 p-3">
              <div>
                <div className="text-xs font-extrabold text-sky-950">
                  Documento Fuente: {T2301_EETT_DOC_META.codigoDocumento} {T2301_EETT_DOC_META.revision} (250 páginas)
                </div>
                <div className="text-[11px] text-sky-800">
                  {T2301_EETT_DOC_META.paginasComputos} · {T2301_EETT_DOC_META.paginasAlcance} · {T2301_EETT_DOC_META.paginasEett}
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void openPdfWithSession(
                      COMPUTOS_METRICOS_PDF_PATH,
                      'GTEC-IM-ET-2023-009_Rev4_TK23-01.pdf'
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-[#0F375F] px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-900"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Abrir PDF Fuente
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void downloadPdfWithSession(
                      COMPUTOS_METRICOS_PDF_PATH,
                      'GTEC-IM-ET-2023-009_Rev4_TK23-01.pdf'
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-sky-300 bg-white px-3 py-1.5 text-xs font-semibold text-sky-900 hover:bg-sky-100"
                >
                  <Download className="h-3.5 w-3.5" />
                  Descargar
                </button>
              </div>
            </div>

            {/* Matriz de Aprobación PDVSA */}
            <div>
              <h3 className="mb-1.5 text-xs font-extrabold uppercase tracking-wide text-slate-900">
                Matriz de Revisión y Aprobación PDVSA (Págs. 13 & 109)
              </h3>
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 text-left text-[10px] font-bold uppercase text-slate-700">
                      <th className="px-2.5 py-1.5">Rol</th>
                      <th className="px-2.5 py-1.5">Nombre</th>
                      <th className="px-2.5 py-1.5">Indicador</th>
                      <th className="px-2.5 py-1.5">Cargo</th>
                      <th className="px-2.5 py-1.5">Gerencia</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {T2301_EETT_DOC_META.aprobadores.map((m) => (
                      <tr key={`${m.rolDocumento}-${m.indicador}`}>
                        <td className="px-2.5 py-1.5 font-bold text-slate-800">{m.rolDocumento}</td>
                        <td className="px-2.5 py-1.5 text-slate-900">{m.nombre}</td>
                        <td className="px-2.5 py-1.5 font-mono text-[11px] text-sky-800">{m.indicador}</td>
                        <td className="px-2.5 py-1.5 text-slate-700">{m.cargo}</td>
                        <td className="px-2.5 py-1.5 text-slate-600">{m.gerencia}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 21 Sections + Anexo A */}
            <div>
              <h3 className="mb-1.5 text-xs font-extrabold uppercase tracking-wide text-slate-900">
                Índice Técnico Integrado (21 Secciones + Anexo A)
              </h3>
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                {EETT_SECCIONES_RESUMEN.map((s) => (
                  <div key={s.num} className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-[#0F375F] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                        Secc. {s.num}
                      </span>
                      <span className="text-xs font-extrabold text-slate-900">{s.titulo}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-700">{s.resumen}</p>
                    <p className="mt-1 text-[10px] font-semibold text-sky-900">
                      Impacto en valuación: {s.impactoValuacion}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Coating Systems 9B / 14B */}
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
                  Sistemas de Pintura PDVSA O-201 (9B & 14B)
                </h4>
                <div className="mt-2 space-y-2">
                  {EETT_SISTEMAS_PINTURA.sistemas.map((sis) => (
                    <div key={sis.codigo} className="rounded border border-slate-200 bg-slate-50 p-2 text-[11px]">
                      <div className="font-bold text-slate-900">{sis.codigo} — {sis.espesorTotal}</div>
                      <div className="text-slate-700">{sis.esquema}</div>
                      <div className="text-[10px] text-slate-600">Perfil: {sis.perfil} · {sis.colores}</div>
                    </div>
                  ))}
                  <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-slate-700">
                    {EETT_SISTEMAS_PINTURA.condicionesAplicacion.map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="space-y-3">
                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
                    Límites de Sales Solubles (Tablas 1 / 1A / 1B)
                  </h4>
                  <table className="mt-2 w-full border-collapse text-[11px]">
                    <thead>
                      <tr className="bg-slate-100 text-left text-[10px] font-bold uppercase text-slate-700">
                        <th className="px-2 py-1">Condición</th>
                        <th className="px-2 py-1">Cloruros</th>
                        <th className="px-2 py-1">Nitratos</th>
                        <th className="px-2 py-1">Sulfatos</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {EETT_SISTEMAS_PINTURA.salesSolubles.map((row) => (
                        <tr key={row.condicion}>
                          <td className="px-2 py-1 font-medium text-slate-800">{row.condicion}</td>
                          <td className="px-2 py-1 font-mono">{row.cl}</td>
                          <td className="px-2 py-1 font-mono">{row.no3}</td>
                          <td className="px-2 py-1 font-mono">{row.so4}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
                    Normas y Códigos Aplicables
                  </h4>
                  <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {EETT_NORMAS_CATEGORIAS.map((cat) => (
                      <div key={cat.categoria} className="rounded border border-slate-100 bg-slate-50 p-2 text-[10px]">
                        <div className="font-bold text-slate-900">{cat.categoria}</div>
                        <ul className="mt-0.5 list-disc pl-3.5 text-slate-700">
                          {cat.normas.map((n) => (
                            <li key={n}>{n}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Key Personnel & SIHO Equipment */}
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
                  Personal Clave Exigido (Secc. 7)
                </h4>
                <div className="mt-2 divide-y divide-slate-100 text-[11px]">
                  {EETT_PERSONAL_CLAVE.map((p) => (
                    <div key={p.cargo} className="py-1.5">
                      <span className="font-bold text-slate-900">{p.cargo}</span>{' '}
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-700">
                        {p.clasificacion}
                      </span>
                      <div className="text-slate-600">{p.requisito}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
                  Equipos Críticos y Seguridad SI-HO (Seccs. 11 / 16 / 19 / 20 / 21)
                </h4>
                <div className="mt-2 divide-y divide-slate-100 text-[11px]">
                  {EETT_EQUIPOS_SIHO.map((eq) => (
                    <div key={eq.item} className="py-1.5">
                      <span className="font-bold text-slate-900">{eq.item}</span>{' '}
                      <span className="font-mono text-[10px] text-sky-800">({eq.ref})</span>
                      <div className="text-slate-600">{eq.nota}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* TAB 5: DISCREPANCIAS Y ALERTAS (CON CORRECCIÓN AUTOMÁTICA)   */}
        {/* ============================================================ */}
        {activeTab === 'discrepancias' && (() => {
          const showLive =
            discFilter === 'todas' || discFilter === 'en_vivo' || discFilter === 'pendientes';
          const visibleContractual = T2301_DISCREPANCIAS_CONTRACTUALES.filter((d) => {
            const isResolved = resolvedContractualIds.has(d.id);
            if (discFilter === 'en_vivo') return false;
            if (discFilter === 'pendientes' && isResolved) return false;
            if (discFilter === 'corregidas' && !isResolved) return false;
            return true;
          });
          const resolvedCount = resolvedContractualIds.size;

          return (
            <div className="space-y-4">
              {/* Summary Strip + Master Auto-Fix */}
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="space-y-1">
                    <h3 className="text-sm font-extrabold text-slate-900">
                      Lista de Discrepancias y Corrección Automática — {activePeriod.codigoDocumento}
                    </h3>
                    <p className="text-xs text-slate-600">
                      Cada hallazgo incluye su explicación en lenguaje sencillo, el impacto en la valuación y un botón para corregirlo o normalizarlo automáticamente con constancia en observaciones.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleExportDiscrepanciasPdf}
                      disabled={busyExport !== null}
                      title="Descargar Informe de Análisis de Discrepancias en PDF corporativo"
                      className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-900 transition-colors hover:bg-slate-100 disabled:opacity-50"
                    >
                      <FileText className="h-3.5 w-3.5 text-rose-700" />
                      <span>{busyExport === 'disc_pdf' ? 'Generando...' : 'Informe PDF'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleExportDiscrepanciasDocx}
                      disabled={busyExport !== null}
                      title="Descargar Informe de Análisis de Discrepancias en Word (.docx) corporativo"
                      className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-indigo-700 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-indigo-800 disabled:opacity-50"
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      <span>{busyExport === 'disc_docx' ? 'Generando...' : 'Informe Word'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleAutoFixAll}
                      disabled={totalAutoFixable === 0}
                      className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#0F375F] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-sky-800 disabled:cursor-not-allowed disabled:bg-emerald-700 disabled:opacity-90"
                    >
                      <Wrench className="h-3.5 w-3.5" />
                      <span>
                        {totalAutoFixable > 0
                          ? `Corregir todas automáticamente (${totalAutoFixable})`
                          : 'Todo corregido automáticamente'}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <div className="rounded-md border border-slate-200 bg-white px-3 py-2">
                    <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                      En vivo (Valuación)
                    </div>
                    <div className={`font-mono text-lg font-extrabold tabular-nums ${liveDiscrepancies.length > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                      {liveDiscrepancies.length}
                    </div>
                  </div>
                  <div className="rounded-md border border-slate-200 bg-white px-3 py-2">
                    <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                      Contractuales pend.
                    </div>
                    <div className={`font-mono text-lg font-extrabold tabular-nums ${contractualPendingCount > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
                      {contractualPendingCount}
                    </div>
                  </div>
                  <div className="rounded-md border border-slate-200 bg-white px-3 py-2">
                    <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                      Corregidas (EETT)
                    </div>
                    <div className="font-mono text-lg font-extrabold tabular-nums text-emerald-700">
                      {resolvedCount} / {T2301_DISCREPANCIAS_CONTRACTUALES.length}
                    </div>
                  </div>
                  <div className="rounded-md border border-slate-200 bg-white px-3 py-2">
                    <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                      Autocorregibles
                    </div>
                    <div className="font-mono text-lg font-extrabold tabular-nums text-sky-800">
                      {totalAutoFixable}
                    </div>
                  </div>
                </div>
              </div>

              {/* Filters */}
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    ['todas', `Todas (${liveDiscrepancies.length + T2301_DISCREPANCIAS_CONTRACTUALES.length})`],
                    ['pendientes', `Pendientes (${totalPendingDiscrepancies})`],
                    ['en_vivo', `En vivo (${liveDiscrepancies.length})`],
                    ['contractuales', `Contractuales EETT (${T2301_DISCREPANCIAS_CONTRACTUALES.length})`],
                    ['corregidas', `Corregidas (${resolvedCount})`],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setDiscFilter(id)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors ${
                      discFilter === id
                        ? 'border-[#0F375F] bg-[#0F375F] text-white'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Section A: Live Valuation Discrepancies */}
              {showLive && liveDiscrepancies.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-rose-800">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>A. Discrepancias detectadas en vivo en esta valuación ({liveDiscrepancies.length})</span>
                  </div>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {liveDiscrepancies.map((issue) => (
                      <div
                        key={issue.id}
                        className={`flex flex-col justify-between rounded-lg border p-3.5 ${
                          issue.severidad === 'ALTA'
                            ? 'border-rose-300 bg-rose-50/70'
                            : issue.severidad === 'MEDIA'
                              ? 'border-amber-300 bg-amber-50/70'
                              : 'border-slate-300 bg-slate-50'
                        }`}
                      >
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`rounded px-2 py-0.5 text-[10px] font-extrabold text-white ${
                                  issue.severidad === 'ALTA'
                                    ? 'bg-rose-700'
                                    : issue.severidad === 'MEDIA'
                                      ? 'bg-amber-700'
                                      : 'bg-slate-700'
                                }`}
                              >
                                {issue.severidad}
                              </span>
                              <span className="rounded border border-rose-200 bg-white px-2 py-0.5 text-[10px] font-bold text-rose-800">
                                En vivo
                              </span>
                            </div>
                            {issue.codigoPartida && (
                              <span className="font-mono text-[11px] font-bold text-slate-700">
                                Partida {issue.codigoPartida}
                              </span>
                            )}
                          </div>

                          <h4 className="text-sm font-extrabold text-slate-900">{issue.titulo}</h4>

                          <div className="rounded-md border border-slate-200/80 bg-white/90 p-2.5 text-xs leading-relaxed text-slate-800">
                            <strong className="text-slate-900">¿Qué significa?: </strong>
                            {issue.explicacionSencilla}
                          </div>

                          <p className="text-[11px] text-slate-600">
                            <strong className="text-slate-800">Detalle técnico:</strong> {issue.detalleTecnico}
                          </p>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-200/80 pt-2.5">
                          <button
                            type="button"
                            onClick={() => handleAutoFixLive(issue)}
                            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold text-white transition-colors ${
                              issue.autoFixable
                                ? 'bg-sky-700 hover:bg-sky-800'
                                : 'bg-slate-800 hover:bg-slate-900'
                            }`}
                          >
                            <Wrench className="h-3.5 w-3.5" />
                            <span>{issue.autoFixLabel}</span>
                          </button>

                          {issue.codigoPartida && issue.autoFixable && (
                            <button
                              type="button"
                              onClick={() => handleJumpToPartida(issue.codigoPartida!)}
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-sky-600 hover:text-sky-700"
                            >
                              Ver partida
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {discFilter === 'en_vivo' && liveDiscrepancies.length === 0 && (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-xs font-semibold text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                  <span>Sin discrepancias activas en los montos, hitos, soportes ni prerrequisitos de esta valuación.</span>
                </div>
              )}

              {/* Section B: Contractual Document Discrepancies */}
              {visibleContractual.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-slate-800">
                    <ShieldAlert className="h-4 w-4 shrink-0 text-amber-700" />
                    <span>
                      B. Discrepancias contractuales de GTEC-IM-ET-2023-009 Rev. 4 ({visibleContractual.length})
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {visibleContractual.map((d) => {
                      const isResolved = resolvedContractualIds.has(d.id);
                      return (
                        <div
                          key={d.id}
                          className={`flex flex-col justify-between rounded-lg border p-3.5 transition-colors ${
                            isResolved
                              ? 'border-emerald-300 bg-emerald-50/50'
                              : d.severidad === 'ALTA'
                                ? 'border-rose-300 bg-rose-50/60'
                                : d.severidad === 'MEDIA'
                                  ? 'border-amber-300 bg-amber-50/60'
                                  : 'border-slate-300 bg-slate-50'
                          }`}
                        >
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`rounded px-2 py-0.5 text-[10px] font-extrabold text-white ${
                                    isResolved
                                      ? 'bg-emerald-700'
                                      : d.severidad === 'ALTA'
                                        ? 'bg-rose-700'
                                        : d.severidad === 'MEDIA'
                                          ? 'bg-amber-700'
                                          : 'bg-slate-700'
                                  }`}
                                >
                                  {isResolved ? 'CORREGIDA' : d.severidad}
                                </span>
                                <span className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                                  EETT
                                </span>
                              </div>
                              <span className="font-mono text-[10px] text-slate-600">{d.referencia}</span>
                            </div>

                            <h4 className="text-sm font-extrabold text-slate-900">{d.titulo}</h4>

                            <div className="rounded-md border border-slate-200/80 bg-white p-2.5 text-xs leading-relaxed text-slate-800">
                              <strong className="text-slate-900">¿Qué significa?: </strong>
                              {d.explicacionSencilla}
                            </div>

                            <p className="text-[11px] leading-relaxed text-slate-700">{d.detalle}</p>

                            <div className="space-y-1 border-t border-slate-200/80 pt-2 text-[11px]">
                              <div>
                                <strong className="text-slate-900">Impacto en valuación:</strong>{' '}
                                <span className="text-slate-700">{d.impactoValuacion}</span>
                              </div>
                              <div>
                                <strong className="text-sky-900">Corrección automática:</strong>{' '}
                                <span className="text-slate-700">{d.autoFixSummary}</span>
                              </div>
                              <div className="flex flex-wrap items-center gap-1 pt-0.5">
                                <strong className="text-slate-800">Partidas:</strong>
                                {d.affectedCodes.map((code) => (
                                  <button
                                    key={code}
                                    type="button"
                                    onClick={() => handleJumpToPartida(code)}
                                    className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-800 hover:border-sky-600 hover:bg-sky-50"
                                  >
                                    {code}
                                  </button>
                                ))}
                              </div>
                            </div>
                          </div>

                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-2.5">
                            {isResolved ? (
                              <>
                                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                                  <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                                  Normalizada en valuación y notas
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleRevertContractual(d.id)}
                                  className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                                >
                                  <Undo2 className="h-3 w-3" />
                                  Revertir
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleAutoFixContractual(d)}
                                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md bg-sky-700 px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-sky-800"
                              >
                                <Wrench className="h-3.5 w-3.5" />
                                <span>{d.autoFixLabel}</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {discFilter === 'corregidas' && visibleContractual.length === 0 && (
                <div className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
                  Aún no has marcado ninguna discrepancia como corregida. Usa «Corregir automáticamente» en cualquier elemento o el botón superior.
                </div>
              )}

              {discFilter === 'pendientes' && liveDiscrepancies.length === 0 && visibleContractual.length === 0 && (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-xs font-semibold text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                  <span>Todas las discrepancias de la valuación y del contrato han sido resueltas y documentadas.</span>
                </div>
              )}
            </div>
          );
        })()}

        {/* Observaciones de Valuación */}
        <section className="space-y-3 border-t border-slate-300 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
              Observaciones de Valuación
            </h3>
            {confirmReset ? (
              <div className="flex items-center gap-1.5 print:hidden">
                <span className="text-[11px] font-semibold text-rose-700">¿Restablecer datos?</span>
                <button
                  type="button"
                  onClick={() => {
                    const fresh = createDefaultValuationStore();
                    saveValuationStore(fresh);
                    setStore(fresh);
                    setConfirmReset(false);
                    showToast('Valuaciones T23-01 restablecidas.');
                  }}
                  className="rounded bg-rose-700 px-2 py-1 text-[10px] font-bold text-white"
                >
                  Confirmar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="rounded border border-slate-300 bg-white px-2 py-1 text-[10px] font-bold text-slate-700"
                >
                  Cancelar
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[10px] font-semibold text-slate-600 hover:bg-slate-100 print:hidden"
              >
                <RotateCcw className="h-3 w-3" />
                Reiniciar datos locales
              </button>
            )}
          </div>

          <textarea
            rows={2}
            value={activePeriod.observaciones}
            onChange={(e) => updateActivePeriod((p) => ({ ...p, observaciones: e.target.value }))}
            className="w-full rounded-lg border border-slate-300 p-2.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none print:border-0 print:p-0"
          />
        </section>
      </article>

      {/* CSV Unit Price Import Modal */}
      {showCsvModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          onClick={() => setShowCsvModal(false)}
        >
          <div
            className="w-full max-w-lg rounded-xl bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-sm font-extrabold text-slate-900">
              Importar Precios Unitarios (CSV / Excel pegado)
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Pegue líneas con formato <code className="rounded bg-slate-100 px-1 font-mono">codigo;precio</code> o{' '}
              <code className="rounded bg-slate-100 px-1 font-mono">codigo,precio</code> (ej.{' '}
              <code className="font-mono">6.1.1;4500.00</code>). Los precios se comparten entre todas las valuaciones.
            </p>
            <textarea
              rows={8}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder={'6.1.1;4500.00\n6.1.2;3200.00\n6.1.3;18500.00'}
              className="mt-3 w-full rounded-lg border border-slate-300 p-2.5 font-mono text-xs text-slate-900"
            />
            <div className="mt-2 flex items-center justify-between">
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.txt"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => setCsvText(String(reader.result ?? ''));
                  reader.readAsText(file);
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="text-xs font-semibold text-sky-700 hover:underline"
              >
                Cargar archivo .csv / .txt
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowCsvModal(false)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleImportCsvPrices}
                  className="rounded-lg bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-800"
                >
                  Aplicar Precios
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
