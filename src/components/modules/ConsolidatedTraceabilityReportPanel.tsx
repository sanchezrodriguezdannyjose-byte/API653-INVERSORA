import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  ArrowUpRight,
  CalendarRange,
  CheckCircle2,
  Download,
  FileSignature,
  FileSpreadsheet,
  Filter,
  Printer,
  ShieldCheck,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  CorrectiveMaintenanceReportRecord,
  formatM3,
  formatPctVe,
} from '../../utils/correctiveReportsHistory';
import {
  TRACEABILITY_CONTRACT_META,
  TraceabilityAssetFilter,
  TraceabilityMetaState,
  buildConsolidatedTraceabilityData,
  exportConsolidatedTraceabilityDocx,
  exportConsolidatedTraceabilityPdf,
  loadTraceabilityMeta,
  saveTraceabilityMeta,
} from '../../utils/consolidatedTraceabilityReport';
import { DigitalSignatureRecord, normalizeSignerName } from '../../data/cierreT2307Data';
import { ControlledDocHeader, ControlledSignatureStrip } from '../ControlledDocHeader';
import { SignatureModalTarget, SignaturePadModal } from '../SignaturePadModal';
import {
  RemoteSignShareModal,
  RemoteSignShareTarget,
  RemoteSignaturesBar,
} from '../RemoteSignShareModal';
import {
  RemoteSignatureDocRecord,
  clearRemoteSignSlotFromUrl,
  readRemoteSignDeepLink,
  remoteDocToDigitalSignature,
  sanitizeRemoteKey,
  useRemoteDocumentSignatures,
} from '../../utils/remoteSignatureSync';

interface ConsolidatedTraceabilityReportPanelProps {
  reports: CorrectiveMaintenanceReportRecord[];
  onSelectReport: (reportId: string) => void;
}

const ASSET_FILTERS: TraceabilityAssetFilter[] = [
  'Todos',
  'T23-01',
  'T23-07',
  'T23-04',
  'Flota / Equipos',
  'SIHO / Gestión',
];

const TONE_BADGE_CLASS: Record<'ok' | 'progress' | 'alert' | 'neutral', string> = {
  ok: 'border-emerald-300 bg-emerald-50 text-emerald-800',
  progress: 'border-sky-300 bg-sky-50 text-sky-800',
  alert: 'border-amber-300 bg-amber-50 text-amber-800',
  neutral: 'border-slate-300 bg-slate-100 text-slate-700',
};

export function ConsolidatedTraceabilityReportPanel({
  reports,
  onSelectReport,
}: ConsolidatedTraceabilityReportPanelProps) {
  const [assetFilter, setAssetFilter] = useState<TraceabilityAssetFilter>('Todos');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [meta, setMeta] = useState<TraceabilityMetaState>(() => loadTraceabilityMeta());
  const [busyDocx, setBusyDocx] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [signatureTarget, setSignatureTarget] = useState<SignatureModalTarget | null>(null);
  const [shareTarget, setShareTarget] = useState<RemoteSignShareTarget | null>(null);

  const TRACE_DOC_KEY = 'consolidated_traceability';
  const TRACE_DOC_TITLE = 'Reporte Consolidado de Trazabilidad';

  const data = useMemo(
    () => buildConsolidatedTraceabilityData(reports, assetFilter, dateFrom || undefined, dateTo || undefined),
    [assetFilter, dateFrom, dateTo, reports]
  );

  const orderedRows = useMemo(
    () => (sortOrder === 'asc' ? data.rows : [...data.rows].reverse()),
    [data.rows, sortOrder]
  );

  const signedCount = useMemo(
    () => meta.signatures.filter((s) => Boolean(s.signature?.dataUrl)).length,
    [meta.signatures]
  );

  const persistMeta = useCallback((next: TraceabilityMetaState) => {
    setMeta(next);
    saveTraceabilityMeta(next);
  }, []);

  const applyIncomingRemoteSigs = useCallback(
    (bySlot: Record<string, RemoteSignatureDocRecord>) => {
      if (Object.keys(bySlot).length === 0) return;
      setMeta((prev) => {
        let changed = false;
        const nextSignatures = prev.signatures.map((sig) => {
          const remote = bySlot[sanitizeRemoteKey(sig.id, 80)];
          if (!remote) return sig;
          const localTime = sig.signature?.signedAt ? Date.parse(sig.signature.signedAt) : 0;
          const remoteTime = Date.parse(remote.signedAtIso || '') || 0;
          if (!sig.signature || remoteTime >= localTime) {
            if (sig.signature?.dataUrl !== remote.dataUrl || sig.signature?.signedAt !== remote.signedAtIso) {
              changed = true;
              return { ...sig, signature: remoteDocToDigitalSignature(remote) };
            }
          }
          return sig;
        });
        if (!changed) return prev;
        const next = { ...prev, signatures: nextSignatures };
        saveTraceabilityMeta(next);
        return next;
      });
    },
    []
  );

  const remoteSigs = useRemoteDocumentSignatures(TRACE_DOC_KEY, applyIncomingRemoteSigs);

  const remoteSyncedIds = useMemo<Record<string, boolean>>(() => {
    const map: Record<string, boolean> = {};
    Object.keys(remoteSigs.remoteBySlot).forEach((k) => {
      map[k] = true;
    });
    return map;
  }, [remoteSigs.remoteBySlot]);

  const localPendingSignatures = useMemo(
    () =>
      meta.signatures
        .filter((s) => s.signature?.dataUrl && !remoteSigs.remoteBySlot[sanitizeRemoteKey(s.id, 80)])
        .map((s) => ({
          docTitle: TRACE_DOC_TITLE,
          slotKey: sanitizeRemoteKey(s.id, 80),
          slotKind: 'approval' as const,
          slotLabel: s.label,
          signerName: s.name,
          signerRole: s.role,
          signerOrg: s.organization,
          record: s.signature!,
        })),
    [meta.signatures, remoteSigs.remoteBySlot]
  );

  useEffect(() => {
    if (!feedbackMsg) return;
    const t = window.setTimeout(() => setFeedbackMsg(null), 4000);
    return () => window.clearTimeout(t);
  }, [feedbackMsg]);

  const openSignSlot = useCallback(
    (slotId: string) => {
      const slot = meta.signatures.find((s) => s.id === slotId);
      if (!slot) return;
      const targetNorm = normalizeSignerName(slot.name);
      const matchingCount = meta.signatures.filter((s) => normalizeSignerName(s.name) === targetNorm).length;
      setSignatureTarget({
        kind: 'approval',
        id: slot.id,
        label: slot.label,
        name: slot.name,
        role: slot.role,
        organization: slot.organization,
        contextTitle: `${meta.docCode} · Consolidado de Trazabilidad`,
        existing: slot.signature,
        matchingCount,
      });
    },
    [meta.docCode, meta.signatures]
  );

  const handleSaveSignature = useCallback(
    (sigRecord: DigitalSignatureRecord, syncMatchingName: boolean) => {
      if (!signatureTarget) return;
      const targetNorm = normalizeSignerName(signatureTarget.name);
      const toUpload = meta.signatures
        .filter((s) => {
          const exact = s.id === signatureTarget.id;
          const match = syncMatchingName && targetNorm && normalizeSignerName(s.name) === targetNorm;
          return exact || match;
        })
        .map((s) => ({
          docTitle: TRACE_DOC_TITLE,
          slotKey: sanitizeRemoteKey(s.id, 80),
          slotKind: 'approval' as const,
          slotLabel: s.label,
          signerName: s.name,
          signerRole: s.role,
          signerOrg: s.organization,
          record: sigRecord,
        }));

      persistMeta({
        ...meta,
        signatures: meta.signatures.map((s) => {
          const exact = s.id === signatureTarget.id;
          const match = syncMatchingName && targetNorm && normalizeSignerName(s.name) === targetNorm;
          return exact || match ? { ...s, signature: sigRecord } : s;
        }),
      });
      if (remoteSigs.canWriteCloud && toUpload.length > 0) {
        void remoteSigs.syncBatchToCloud(toUpload);
      }
      setSignatureTarget(null);
      setFeedbackMsg(
        remoteSigs.canWriteCloud
          ? `Firma digital registrada y sincronizada para ${signatureTarget.name}.`
          : `Firma digital registrada para ${signatureTarget.name}.`
      );
    },
    [meta, persistMeta, remoteSigs, signatureTarget]
  );

  const handleClearSignature = useCallback(
    (syncMatchingName: boolean) => {
      if (!signatureTarget) return;
      const targetNorm = normalizeSignerName(signatureTarget.name);
      const toDelete = meta.signatures
        .filter((s) => {
          const exact = s.id === signatureTarget.id;
          const match = syncMatchingName && targetNorm && normalizeSignerName(s.name) === targetNorm;
          return exact || match;
        })
        .map((s) => sanitizeRemoteKey(s.id, 80));

      persistMeta({
        ...meta,
        signatures: meta.signatures.map((s) => {
          const exact = s.id === signatureTarget.id;
          const match = syncMatchingName && targetNorm && normalizeSignerName(s.name) === targetNorm;
          return exact || match ? { ...s, signature: undefined } : s;
        }),
      });
      if (remoteSigs.canWriteCloud) {
        toDelete.forEach((slotKey) => void remoteSigs.removeSignatureFromCloud(slotKey));
      }
      setSignatureTarget(null);
      setFeedbackMsg('Firma eliminada.');
    },
    [meta, persistMeta, remoteSigs, signatureTarget]
  );

  useEffect(() => {
    const link = readRemoteSignDeepLink();
    if (!link || link.docKey !== TRACE_DOC_KEY || !link.slotKey) return;
    clearRemoteSignSlotFromUrl();
    const slot = meta.signatures.find((s) => sanitizeRemoteKey(s.id, 80) === link.slotKey);
    if (slot) openSignSlot(slot.id);
  }, [meta.signatures, openSignSlot]);

  const handleExportPdf = () => {
    try {
      exportConsolidatedTraceabilityPdf(data, meta);
      setFeedbackMsg('Reporte Consolidado exportado en PDF (formato horizontal controlado).');
    } catch {
      setFeedbackMsg('No se pudo generar el PDF consolidado.');
    }
  };

  const handleExportDocx = async () => {
    setBusyDocx(true);
    try {
      await exportConsolidatedTraceabilityDocx(data, meta);
      setFeedbackMsg('Reporte Consolidado exportado en Word (.docx).');
    } catch {
      setFeedbackMsg('No se pudo generar el documento Word consolidado.');
    } finally {
      setBusyDocx(false);
    }
  };

  const clearFilters = () => {
    setAssetFilter('Todos');
    setDateFrom('');
    setDateTo('');
  };

  return (
    <div className="space-y-4 text-slate-900">
      {/* Filter & Export Bar */}
      <section className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm print:hidden">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 lg:flex-1 lg:max-w-2xl">
            <label className="space-y-1 text-[11px] font-bold text-slate-700">
              <span className="inline-flex items-center gap-1">
                <Filter className="h-3 w-3 text-[#0F375F]" />
                Filtrar por Activo / Frente
              </span>
              <select
                value={assetFilter}
                onChange={(e) => setAssetFilter(e.target.value as TraceabilityAssetFilter)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-[#0F375F] focus:outline-none"
              >
                {ASSET_FILTERS.map((f) => (
                  <option key={f} value={f}>
                    {f === 'Todos' ? 'Todos los frentes y tanques' : f}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-[11px] font-bold text-slate-700">
              <span className="inline-flex items-center gap-1">
                <CalendarRange className="h-3 w-3 text-[#0F375F]" />
                Desde fecha
              </span>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-[#0F375F] focus:outline-none"
              />
            </label>
            <label className="space-y-1 text-[11px] font-bold text-slate-700">
              <span>Hasta fecha</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-[#0F375F] focus:outline-none"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(assetFilter !== 'Todos' || dateFrom || dateTo) && (
              <button
                type="button"
                onClick={clearFilters}
                className="cursor-pointer rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                Limpiar filtros
              </button>
            )}
            <button
              type="button"
              onClick={handleExportPdf}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-800 hover:bg-rose-100"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Exportar PDF</span>
            </button>
            <button
              type="button"
              disabled={busyDocx}
              onClick={() => void handleExportDocx()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-blue-300 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-800 hover:bg-blue-100 disabled:opacity-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>{busyDocx ? 'Generando...' : 'Exportar Word'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Imprimir</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const next = meta.signatures.find((s) => !s.signature?.dataUrl) ?? meta.signatures[0];
                if (next) openSignSlot(next.id);
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
            >
              <FileSignature className="h-3.5 w-3.5" />
              <span>
                Firmar ({signedCount}/{meta.signatures.length})
              </span>
            </button>
          </div>
        </div>

        {feedbackMsg && (
          <div className="mt-3 flex items-center justify-between rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
              {feedbackMsg}
            </span>
            <button
              type="button"
              onClick={() => setFeedbackMsg(null)}
              className="cursor-pointer rounded p-0.5 hover:bg-emerald-100"
              aria-label="Cerrar"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </section>

      {/* Official Controlled Document Canvas */}
      <section className="space-y-5 rounded-xl border border-slate-300 bg-white p-4 shadow-sm sm:p-6 print:border-0 print:p-0 print:shadow-none">
        <ControlledDocHeader
          title="Reporte Consolidado de Trazabilidad y Avances por Fecha"
          subtitle={`Período: ${data.dateRangeLabel} · Filtro: ${data.assetFilter} · Proyecto ${TRACEABILITY_CONTRACT_META.projectCode} · ${TRACEABILITY_CONTRACT_META.specCode}`}
          documentCode={meta.docCode}
          onCodeChange={(docCode) => persistMeta({ ...meta, docCode })}
          revision={meta.revision}
          onRevisionChange={(revision) => persistMeta({ ...meta, revision })}
          issueDateLabel={data.generatedAtLabel}
          companyName={TRACEABILITY_CONTRACT_META.company}
          companyRif={TRACEABILITY_CONTRACT_META.rif}
        />

        {/* Editable Executive Note */}
        <div className="rounded-lg border border-amber-300 bg-amber-50/70 p-3 text-xs">
          <div className="mb-1 flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-amber-950">
            <ShieldCheck className="h-3.5 w-3.5 text-amber-800" />
            <span>Síntesis Ejecutiva y Trazabilidad Contractual</span>
          </div>
          <textarea
            rows={2}
            value={meta.executiveNote}
            onChange={(e) => persistMeta({ ...meta, executiveNote: e.target.value })}
            className="w-full rounded border border-amber-200/80 bg-white/80 px-2.5 py-1.5 text-xs leading-relaxed text-slate-800 focus:bg-white focus:outline-none print:border-0 print:bg-transparent print:p-0"
          />
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="text-[10px] font-bold uppercase text-slate-500">Reportes Consolidados</div>
            <div className="mt-1 font-mono text-lg font-black text-slate-900 tabular-nums">
              {data.totalReports}
            </div>
            <div className="text-[11px] text-slate-600">
              {data.totalActiveDays} días · {data.totalActivities} actividades
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="text-[10px] font-bold uppercase text-slate-500">Evidencia Documental</div>
            <div className="mt-1 font-mono text-lg font-black text-[#0F375F] tabular-nums">
              {data.totalPhotos} fotos
            </div>
            <div className="text-[11px] text-slate-600">
              {data.totalVideos > 0 ? `${data.totalVideos} video testigo HD` : 'Sin video en rango'}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="text-[10px] font-bold uppercase text-slate-500">Avance Fibra T23-01</div>
            <div className="mt-1 font-mono text-lg font-black text-sky-800 tabular-nums">
              {data.latestT2301ProgressLabel}
            </div>
            <div className="text-[11px] text-slate-600">Diagrama ref. 17/12 (conciliar)</div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="text-[10px] font-bold uppercase text-slate-500">Balance Lodos (T23-01)</div>
            <div className="mt-1 font-mono text-lg font-black text-emerald-700 tabular-nums">
              {formatPctVe(data.sludgeDisposedPct)}
            </div>
            <div className="text-[11px] text-slate-600 tabular-nums">
              {formatM3(data.sludgeDisposedM3)} / {formatM3(data.sludgeExtractedM3)} ({formatM3(data.sludgeRemainingM3)} pend.)
            </div>
          </div>
          <div className="col-span-2 rounded-lg border border-slate-200 bg-slate-50 p-3 lg:col-span-1">
            <div className="text-[10px] font-bold uppercase text-slate-500">Tanque T23-07</div>
            <div className="mt-1 text-sm font-black text-emerald-800">Cerrado 100%</div>
            <div className="text-[11px] text-slate-600">17/12/2026 · 1 obs. palanca Ø 6"</div>
          </div>
        </div>

        {/* T23-01 Chronological Fiber Progress Curve */}
        {data.fiberCurve.length > 0 && (
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-[#0F375F]" />
                <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
                  Evolución de Remoción de Fibra de Vidrio — Tanque T23-01
                </h3>
              </div>
              <span className="text-[10px] font-semibold text-amber-800">
                Nota: 17/12 (~86,9% textual) vs. 18/12 (~83,5% diagrama ref. 17/12) — sujeto a conciliación métrica
              </span>
            </div>
            <div className="space-y-2">
              {data.fiberCurve.map((pt) => (
                <div key={pt.dateYmd} className="grid grid-cols-12 items-center gap-2 text-xs">
                  <div className="col-span-3 sm:col-span-2 font-mono text-[11px] font-bold text-slate-800">
                    {pt.dateSlash}
                  </div>
                  <div className="col-span-6 sm:col-span-7">
                    <div className="h-4 w-full overflow-hidden rounded bg-slate-200">
                      <div
                        className={`flex h-full items-center justify-end pr-1.5 font-mono text-[10px] font-bold text-white transition-all ${
                          pt.dateYmd === '2026-12-18'
                            ? 'bg-amber-600'
                            : 'bg-[#0F375F]'
                        }`}
                        style={{ width: `${Math.min(100, Math.max(8, pt.pct))}%` }}
                      >
                        {formatPctVe(pt.pct)}
                      </div>
                    </div>
                  </div>
                  <div className="col-span-3 truncate text-[10px] text-slate-600" title={pt.note || pt.code}>
                    {pt.note || pt.code}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Section 1: Chronological Traceability Matrix */}
        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
              1. Matriz Cronológica Consolidada — Actividades por Fecha y Avances ({orderedRows.length} Reportes)
            </h3>
            <button
              type="button"
              onClick={() => setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
              className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50 print:hidden"
            >
              <ArrowUpDown className="h-3 w-3" />
              <span>{sortOrder === 'asc' ? 'Cronológico (antiguo → reciente)' : 'Más reciente primero'}</span>
            </button>
          </div>
          <div className="overflow-x-auto rounded-lg border border-slate-300">
            <table className="w-full min-w-[920px] border-collapse text-left text-xs">
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="w-24 border-r border-slate-700 px-2.5 py-2 text-center font-bold">Fecha</th>
                  <th className="w-36 border-r border-slate-700 px-2.5 py-2 text-center font-bold">Código / Rev.</th>
                  <th className="w-44 border-r border-slate-700 px-2.5 py-2 font-bold">Frentes / Activos</th>
                  <th className="border-r border-slate-700 px-2.5 py-2 font-bold">Resumen Ejecutivo de Actividades Logradas</th>
                  <th className="w-36 border-r border-slate-700 px-2.5 py-2 text-center font-bold">Hito / Avance</th>
                  <th className="w-24 border-r border-slate-700 px-2 py-2 text-center font-bold">Evidencia</th>
                  <th className="w-32 border-r border-slate-700 px-2 py-2 text-center font-bold">Normativa</th>
                  <th className="w-20 px-2 py-2 text-center font-bold print:hidden">Detalle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {orderedRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-xs text-slate-500">
                      No hay reportes registrados para los filtros seleccionados.
                    </td>
                  </tr>
                ) : (
                  orderedRows.map((row) => (
                    <tr key={row.reportId} className="align-top hover:bg-slate-50/80">
                      <td className="border-r border-slate-200 px-2.5 py-2.5 text-center font-mono text-[11px] font-bold text-slate-900">
                        {row.dateSlash}
                      </td>
                      <td className="border-r border-slate-200 px-2 py-2.5 text-center font-mono text-[10px] font-semibold text-slate-800">
                        <div>{row.code}</div>
                        <div className="text-slate-500">Rev. {row.revision}</div>
                      </td>
                      <td className="border-r border-slate-200 px-2.5 py-2.5 text-[11px] font-semibold text-slate-900">
                        {row.assetsLabel}
                      </td>
                      <td className="border-r border-slate-200 px-2.5 py-2.5 text-[11px] leading-relaxed text-slate-700">
                        <p>{row.summary}</p>
                        {row.keyMilestones.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {row.keyMilestones.slice(0, 3).map((m, i) => (
                              <span
                                key={i}
                                className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[9px] font-medium text-slate-700"
                              >
                                {m.length > 52 ? `${m.slice(0, 50)}...` : m}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="border-r border-slate-200 px-2 py-2.5 text-center">
                        <span
                          className={`inline-block rounded border px-2 py-0.5 text-[10px] font-extrabold ${TONE_BADGE_CLASS[row.tone]}`}
                        >
                          {row.progressBadge}
                        </span>
                      </td>
                      <td className="border-r border-slate-200 px-2 py-2.5 text-center font-mono text-[10px] text-slate-700">
                        <div className="font-bold">{row.activitiesCount} act.</div>
                        <div>{row.photosCount} fotos</div>
                        {row.videosCount > 0 && (
                          <div className="font-bold text-[#0F375F]">{row.videosCount} video</div>
                        )}
                      </td>
                      <td className="border-r border-slate-200 px-2 py-2.5 text-center">
                        <div className="flex flex-wrap justify-center gap-1">
                          {row.normTags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[9px] font-bold text-slate-700"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-2 py-2.5 text-center print:hidden">
                        <button
                          type="button"
                          onClick={() => onSelectReport(row.reportId)}
                          className="inline-flex cursor-pointer items-center gap-0.5 rounded border border-[#0F375F]/30 bg-sky-50 px-2 py-1 text-[10px] font-bold text-[#0F375F] hover:bg-sky-100"
                          title="Abrir reporte diario completo"
                        >
                          <span>Abrir</span>
                          <ArrowUpRight className="h-3 w-3" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Section 2: Asset Summary Matrix */}
        {data.assetSummaries.length > 0 && (
          <div>
            <h3 className="mb-2 text-xs font-extrabold uppercase tracking-wide text-slate-900">
              2. Resumen Consolidado por Activo / Frente
            </h3>
            <div className="overflow-x-auto rounded-lg border border-slate-300">
              <table className="w-full min-w-[760px] border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-slate-900 text-white">
                    <th className="w-48 border-r border-slate-700 px-3 py-2 font-bold">Activo / Frente</th>
                    <th className="w-36 border-r border-slate-700 px-2.5 py-2 text-center font-bold">Cobertura</th>
                    <th className="w-40 border-r border-slate-700 px-2.5 py-2 text-center font-bold">Estado Actual</th>
                    <th className="border-r border-slate-700 px-3 py-2 font-bold">Logros Consolidados</th>
                    <th className="px-3 py-2 font-bold">Pendientes / Seguimiento</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {data.assetSummaries.map((a) => (
                    <tr key={a.assetKey} className="align-top">
                      <td className="border-r border-slate-200 px-3 py-2 font-bold text-slate-900">
                        <div>{a.displayName}</div>
                        <div className="mt-0.5 font-mono text-[10px] font-normal text-slate-500">
                          {a.photosCount} fotos{a.videosCount > 0 ? ` · ${a.videosCount} video` : ''}
                        </div>
                      </td>
                      <td className="border-r border-slate-200 px-2.5 py-2 text-center font-mono text-[10px] text-slate-700">
                        <div>{a.firstDateSlash}</div>
                        <div>→ {a.lastDateSlash}</div>
                        <div className="font-bold text-slate-900">({a.reportsCount} rep.)</div>
                      </td>
                      <td className="border-r border-slate-200 px-2.5 py-2 text-center text-[11px] font-bold text-[#0F375F]">
                        {a.latestStatus}
                      </td>
                      <td className="border-r border-slate-200 px-3 py-2 text-[11px] leading-relaxed text-slate-700">
                        {a.keyAchievements}
                      </td>
                      <td className="px-3 py-2 text-[11px] leading-relaxed text-slate-700">
                        {a.pendingActions}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Section 3: Open Pending Controls */}
        <div>
          <h3 className="mb-2 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-slate-900">
            <AlertTriangle className="h-3.5 w-3.5 text-amber-700" />
            <span>3. Pendientes Abiertos y Trazabilidad de Control</span>
          </h3>
          <div className="overflow-x-auto rounded-lg border border-slate-300">
            <table className="w-full min-w-[740px] border-collapse text-left text-xs">
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="w-28 border-r border-slate-700 px-2.5 py-2 text-center font-bold">Activo</th>
                  <th className="border-r border-slate-700 px-3 py-2 font-bold">Descripción del Control Pendiente</th>
                  <th className="w-36 border-r border-slate-700 px-2.5 py-2 font-bold">Norma</th>
                  <th className="w-24 border-r border-slate-700 px-2 py-2 text-center font-bold">Prioridad</th>
                  <th className="w-24 border-r border-slate-700 px-2 py-2 text-center font-bold">Origen</th>
                  <th className="w-36 px-2 py-2 text-center font-bold">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {data.pendingItems.map((p) => (
                  <tr key={p.id}>
                    <td className="border-r border-slate-200 px-2.5 py-2 text-center font-mono text-[11px] font-bold text-slate-900">
                      {p.asset}
                    </td>
                    <td className="border-r border-slate-200 px-3 py-2 text-[11px] text-slate-800">
                      {p.item}
                    </td>
                    <td className="border-r border-slate-200 px-2.5 py-2 font-mono text-[10px] text-slate-700">
                      {p.normRef}
                    </td>
                    <td className="border-r border-slate-200 px-2 py-2 text-center">
                      <span
                        className={`inline-block rounded border px-2 py-0.5 text-[10px] font-extrabold ${
                          p.priority === 'Alta'
                            ? 'border-rose-300 bg-rose-50 text-rose-800'
                            : p.priority === 'Media'
                              ? 'border-amber-300 bg-amber-50 text-amber-800'
                              : 'border-slate-300 bg-slate-100 text-slate-700'
                        }`}
                      >
                        {p.priority}
                      </span>
                    </td>
                    <td className="border-r border-slate-200 px-2 py-2 text-center font-mono text-[10px] text-slate-600">
                      {p.originDateSlash}
                    </td>
                    <td className="px-2 py-2 text-center text-[11px] font-semibold text-slate-700">
                      {p.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Section 4: Normative Traceability Framework */}
        <div>
          <h3 className="mb-2 text-xs font-extrabold uppercase tracking-wide text-slate-900">
            4. Marco Normativo de Reportes y Trazabilidad Aplicada
          </h3>
          <div className="overflow-x-auto rounded-lg border border-slate-300">
            <table className="w-full min-w-[740px] border-collapse text-left text-xs">
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="w-48 border-r border-slate-700 px-3 py-2 font-bold">Norma / Especificación</th>
                  <th className="w-52 border-r border-slate-700 px-3 py-2 font-bold">Alcance</th>
                  <th className="border-r border-slate-700 px-3 py-2 font-bold">Requisito de Trazabilidad</th>
                  <th className="px-3 py-2 font-bold">Evidencia en Reportes Consolidados</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {data.normativeRows.map((n) => (
                  <tr key={n.code}>
                    <td className="border-r border-slate-200 px-3 py-2 font-mono text-[11px] font-bold text-[#0F375F]">
                      {n.code}
                    </td>
                    <td className="border-r border-slate-200 px-3 py-2 text-[11px] font-semibold text-slate-900">
                      {n.title}
                    </td>
                    <td className="border-r border-slate-200 px-3 py-2 text-[11px] text-slate-700">
                      {n.traceabilityRequirement}
                    </td>
                    <td className="px-3 py-2 text-[11px] text-slate-700">{n.evidencedInLogs}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Section 5: Approval Signatures Strip */}
        <div className="space-y-2.5">
          <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
            5. Control de Aprobación y Firmas
          </h3>
          <RemoteSignaturesBar
            cloudActive={remoteSigs.cloudActive}
            canWriteCloud={remoteSigs.canWriteCloud}
            isLoading={remoteSigs.isLoading}
            isSyncing={remoteSigs.isSyncing}
            lastError={remoteSigs.lastError}
            remoteCount={Object.keys(remoteSigs.remoteBySlot).length}
            localPendingCount={localPendingSignatures.length}
            onShareDocument={() =>
              setShareTarget({ docKey: TRACE_DOC_KEY, docTitle: TRACE_DOC_TITLE })
            }
            onUploadLocalPending={() => void remoteSigs.syncBatchToCloud(localPendingSignatures)}
          />
          <ControlledSignatureStrip
            signatures={meta.signatures}
            remoteSyncedIds={remoteSyncedIds}
            onSignClick={(slot) => slot.id && openSignSlot(slot.id)}
            onShareClick={(slot) =>
              setShareTarget({
                docKey: TRACE_DOC_KEY,
                docTitle: TRACE_DOC_TITLE,
                slotKey: slot.id,
                slotLabel: slot.label,
                signerName: slot.name,
              })
            }
            onClearClick={(slot) => {
              if (!slot.id) return;
              persistMeta({
                ...meta,
                signatures: meta.signatures.map((s) =>
                  s.id === slot.id ? { ...s, signature: undefined } : s
                ),
              });
              if (remoteSigs.canWriteCloud) {
                void remoteSigs.removeSignatureFromCloud(sanitizeRemoteKey(slot.id, 80));
              }
            }}
          />
        </div>
      </section>

      <SignaturePadModal
        target={signatureTarget}
        onClose={() => setSignatureTarget(null)}
        onSave={handleSaveSignature}
        onClear={handleClearSignature}
      />

      <RemoteSignShareModal target={shareTarget} onClose={() => setShareTarget(null)} />
    </div>
  );
}
