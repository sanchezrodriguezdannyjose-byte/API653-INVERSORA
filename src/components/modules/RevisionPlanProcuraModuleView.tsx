import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  FileDown,
  Layers,
  Loader2,
  PackageCheck,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  ActivityArchetype,
  INSTITUTIONAL_META,
  PHASE_GROUPS,
  PhaseId,
  TankId,
  WorkOrder,
} from '../../data/activitiesData';
import { FieldStateMap } from '../../types/fieldState';
import { TankApi653EvaluationsMap } from '../../utils/api653SystemIntegration';
import { evaluateConsumablesInventory } from '../../utils/consumablesInventory';
import {
  PROCUREMENT_STAGES,
  ProcurementLifecycleStage,
  loadNormativeProcurementItems,
} from '../../utils/procurementNormativeEngine';
import { subscribeCloudStoreUpdated } from '../../utils/cloudSyncBus';
import {
  ArchiveFileRecord,
  generateUniqueArchiveId,
  loadLocalArchiveFiles,
  loadLocalArchiveFolders,
  saveLocalArchiveBlob,
  saveLocalArchiveFiles,
} from '../../utils/archiveStorage';
import {
  PlanProcuraReviewSnapshot,
  ReviewRiskLevel,
  RevisionFindingItem,
  buildPlanProcuraReviewSnapshot,
  buildRevisionPlanProcuraPdfBlob,
  loadRevisionFindings,
  saveRevisionFindings,
} from '../../utils/revisionPlanProcuraEngine';

type ReviewTab = 'resumen' | 'ejecucion' | 'procura' | 'consumibles' | 'minuta';

interface RevisionPlanProcuraModuleViewProps {
  workOrders: WorkOrder[];
  archetypes: ActivityArchetype[];
  fieldStateMap: FieldStateMap;
  tankApi653Evaluations: TankApi653EvaluationsMap;
  consumablesEval: ReturnType<typeof evaluateConsumablesInventory>;
  todayYmd: string;
  activeUserName?: string;
  onNavigateModule: (moduleId: 'planificacion' | 'gestion_procura') => void;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function RiskBadge({ risk, labelOverride }: { risk: ReviewRiskLevel; labelOverride?: string }) {
  if (risk === 'bloqueo') {
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-800">
        <span className="h-1.5 w-1.5 rounded-full bg-rose-600" />
        {labelOverride || 'Bloqueo'}
      </span>
    );
  }
  if (risk === 'atencion') {
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
        {labelOverride || 'Atención'}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
      <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
      {labelOverride || 'Alineado'}
    </span>
  );
}

function formatUsd(value: number): string {
  return `$${Math.round(value).toLocaleString('es-VE')}`;
}

export function RevisionPlanProcuraModuleView({
  workOrders,
  archetypes,
  fieldStateMap,
  tankApi653Evaluations,
  consumablesEval,
  todayYmd,
  activeUserName,
  onNavigateModule,
}: RevisionPlanProcuraModuleViewProps) {
  const [activeTab, setActiveTab] = useState<ReviewTab>('resumen');
  const [refreshTick, setRefreshTick] = useState(0);

  // Global cross-tab filters
  const [tankFilter, setTankFilter] = useState<'Todos' | TankId>('Todos');
  const [phaseFilter, setPhaseFilter] = useState<'Todas' | PhaseId>('Todas');
  const [riskFilter, setRiskFilter] = useState<'todos' | ReviewRiskLevel>('todos');
  const [stageFilter, setStageFilter] = useState<'todas' | ProcurementLifecycleStage>('todas');
  const [searchQuery, setSearchQuery] = useState('');

  // Persistent Review Findings / Minutes state
  const [findings, setFindings] = useState<RevisionFindingItem[]>(() => loadRevisionFindings());
  const [newFinding, setNewFinding] = useState<{
    tipo: RevisionFindingItem['tipo'];
    tanque: TankId | 'General';
    descripcion: string;
    accionCorrectiva: string;
    responsable: string;
    fechaCompromiso: string;
  }>({
    tipo: 'Cruce Plan × Procura',
    tanque: 'General',
    descripcion: '',
    accionCorrectiva: '',
    responsable: '',
    fechaCompromiso: '',
  });

  const [isExporting, setIsExporting] = useState(false);
  const [isArchiving, setIsArchiving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Refresh whenever cloud/local store broadcasts updates
  useEffect(() => {
    const unsub = subscribeCloudStoreUpdated(() => {
      setRefreshTick((t) => t + 1);
      setFindings(loadRevisionFindings());
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(null), 4200);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  const snapshot: PlanProcuraReviewSnapshot = useMemo(() => {
    // Re-read normative items whenever refreshTick changes
    const items = loadNormativeProcurementItems();
    return buildPlanProcuraReviewSnapshot({
      workOrders,
      archetypes,
      fieldStateMap,
      tankApi653Evaluations,
      consumablesEval,
      todayYmd,
      procurementItems: items,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    workOrders,
    archetypes,
    fieldStateMap,
    tankApi653Evaluations,
    consumablesEval,
    todayYmd,
    refreshTick,
  ]);

  // Filtered views
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredOrders = useMemo(() => {
    return snapshot.orderRows.filter((row) => {
      if (tankFilter !== 'Todos' && row.order.tank !== tankFilter) return false;
      if (phaseFilter !== 'Todas' && row.order.phaseId !== phaseFilter) return false;
      if (riskFilter !== 'todos' && row.risk !== riskFilter) return false;
      if (normalizedQuery) {
        const hay = `${row.order.otCode} ${row.order.name} ${row.order.tank} ${row.order.phaseLabel} ${row.riskReason}`.toLowerCase();
        if (!hay.includes(normalizedQuery)) return false;
      }
      return true;
    });
  }, [snapshot.orderRows, tankFilter, phaseFilter, riskFilter, normalizedQuery]);

  const filteredProcurements = useMemo(() => {
    return snapshot.procurementRows.filter((row) => {
      if (tankFilter !== 'Todos' && row.item.tankTag !== 'Todos' && row.item.tankTag !== tankFilter) {
        return false;
      }
      if (phaseFilter !== 'Todas' && row.item.phaseId !== phaseFilter) return false;
      if (riskFilter !== 'todos' && row.risk !== riskFilter) return false;
      if (stageFilter !== 'todas' && row.item.stage !== stageFilter) return false;
      if (normalizedQuery) {
        const hay = `${row.item.code} ${row.item.title} ${row.item.supplierName} ${row.item.ocNumber} ${row.item.linkedOts} ${row.packageShortTitle}`.toLowerCase();
        if (!hay.includes(normalizedQuery)) return false;
      }
      return true;
    });
  }, [snapshot.procurementRows, tankFilter, phaseFilter, riskFilter, stageFilter, normalizedQuery]);

  const filteredBottlenecks = useMemo(() => {
    return snapshot.bottlenecks.filter((b) => {
      if (tankFilter !== 'Todos' && b.tank !== 'Todos' && b.tank !== tankFilter) return false;
      if (riskFilter === 'ok') return false;
      if (riskFilter === 'bloqueo' && b.severity !== 'bloqueo') return false;
      if (riskFilter === 'atencion' && b.severity !== 'atencion') return false;
      if (normalizedQuery) {
        const hay = `${b.codeRef} ${b.title} ${b.detail} ${b.category}`.toLowerCase();
        if (!hay.includes(normalizedQuery)) return false;
      }
      return true;
    });
  }, [snapshot.bottlenecks, tankFilter, riskFilter, normalizedQuery]);

  const filteredConsumables = useMemo(() => {
    return snapshot.consumableItems.filter((c) => {
      if (normalizedQuery) {
        const hay = `${c.def.code} ${c.def.name} ${c.def.category}`.toLowerCase();
        if (!hay.includes(normalizedQuery)) return false;
      }
      if (riskFilter === 'bloqueo' && !c.isBelowReorderPoint) return false;
      if (
        riskFilter === 'atencion' &&
        (c.isBelowReorderPoint || (!c.isNearReorderPoint && c.suggestedOrderUrgency !== 'Próximo'))
      ) {
        return false;
      }
      if (riskFilter === 'ok' && (c.isBelowReorderPoint || c.isNearReorderPoint)) return false;
      return true;
    });
  }, [snapshot.consumableItems, normalizedQuery, riskFilter]);

  const handleExportPdf = useCallback(async () => {
    setIsExporting(true);
    try {
      const blob = buildRevisionPlanProcuraPdfBlob({
        snapshot,
        findings,
        reviewerName: activeUserName,
      });
      const filename = `Revision_Plan_Ejecucion_y_Procura_${todayYmd}.pdf`;
      triggerBlobDownload(blob, filename);
      setFeedback({ type: 'success', text: `Informe PDF descargado: ${filename}` });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'No se pudo generar el PDF de revisión.',
      });
    } finally {
      setIsExporting(false);
    }
  }, [snapshot, findings, activeUserName, todayYmd]);

  const handleArchivePdf = useCallback(async () => {
    setIsArchiving(true);
    try {
      const blob = buildRevisionPlanProcuraPdfBlob({
        snapshot,
        findings,
        reviewerName: activeUserName,
      });
      const filename = `Revision_Plan_Ejecucion_y_Procura_${todayYmd}.pdf`;
      const folders = loadLocalArchiveFolders();
      const targetFolderId = folders[0]?.id || 'folder_reportes';
      const fileId = generateUniqueArchiveId('revplanproc');
      const nowIso = new Date().toISOString();
      const record: ArchiveFileRecord = {
        id: fileId,
        ownerId: 'local_revision_plan_procura',
        folderId: targetFolderId,
        name: filename,
        extension: 'pdf',
        mimeType: 'application/pdf',
        fileCategory: 'document',
        sizeBytes: blob.size,
        chunkCount: 1,
        tankTag: tankFilter === 'Todos' ? 'General' : tankFilter,
        otCode: 'SGM-REV-PLAN-PROC',
        notes: `Revisión Integrada de Plan de Ejecución (${snapshot.realExecutionPct}%) y Procura (${snapshot.audit.releasedPct}% liberada) · ${snapshot.blockedOtsCount} bloqueo(s).`,
        sourceType: 'system_sync',
        uploadedByEmail: '',
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
        syncedToCloud: false,
      };
      await saveLocalArchiveBlob(fileId, blob);
      const existing = loadLocalArchiveFiles();
      saveLocalArchiveFiles([record, ...existing]);
      setFeedback({
        type: 'success',
        text: `Informe archivado en Centro Documental: ${filename}`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'No se pudo archivar el informe.',
      });
    } finally {
      setIsArchiving(false);
    }
  }, [snapshot, findings, activeUserName, todayYmd, tankFilter]);

  const handleAddFinding = (e: FormEvent) => {
    e.preventDefault();
    if (!newFinding.descripcion.trim()) return;
    const item: RevisionFindingItem = {
      id: `revf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      tipo: newFinding.tipo,
      tanque: newFinding.tanque,
      descripcion: newFinding.descripcion.trim(),
      accionCorrectiva: newFinding.accionCorrectiva.trim() || 'Por definir en seguimiento',
      responsable: newFinding.responsable.trim(),
      fechaCompromiso: newFinding.fechaCompromiso,
      estado: 'Pendiente',
      createdAtIso: new Date().toISOString(),
    };
    const next = [item, ...findings];
    setFindings(next);
    saveRevisionFindings(next);
    setNewFinding({
      tipo: 'Cruce Plan × Procura',
      tanque: 'General',
      descripcion: '',
      accionCorrectiva: '',
      responsable: '',
      fechaCompromiso: '',
    });
    setFeedback({ type: 'success', text: 'Hallazgo registrado en la minuta de revisión.' });
  };

  const handleCycleFindingStatus = (id: string) => {
    const order: RevisionFindingItem['estado'][] = ['Pendiente', 'En Proceso', 'Cerrado'];
    const next = findings.map((f) => {
      if (f.id !== id) return f;
      const idx = (order.indexOf(f.estado) + 1) % order.length;
      return { ...f, estado: order[idx] };
    });
    setFindings(next);
    saveRevisionFindings(next);
  };

  const handleDeleteFinding = (id: string) => {
    const next = findings.filter((f) => f.id !== id);
    setFindings(next);
    saveRevisionFindings(next);
  };

  const resetFilters = () => {
    setTankFilter('Todos');
    setPhaseFilter('Todas');
    setRiskFilter('todos');
    setStageFilter('todas');
    setSearchQuery('');
  };

  const hasActiveFilters =
    tankFilter !== 'Todos' ||
    phaseFilter !== 'Todas' ||
    riskFilter !== 'todos' ||
    stageFilter !== 'todas' ||
    searchQuery.trim().length > 0;

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-4 px-2 py-3 sm:px-4">
      {/* HEADER BAR */}
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-[#0F3D56] px-4 py-3.5 text-white shadow-sm">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/15 text-sky-200">
              <ClipboardCheck className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold sm:text-base">
                Revisión de Plan de Ejecución y Procura
              </h1>
              <p className="truncate text-[11px] text-sky-100/80">
                Auditoría cruzada en vivo · Cronograma EDT / Órdenes de Trabajo vs. Suministros Normativos y Consumibles
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setRefreshTick((t) => t + 1)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
            title="Actualizar métricas"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Actualizar</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigateModule('planificacion')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
          >
            <CalendarClock className="h-3.5 w-3.5" />
            <span>Planificación</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigateModule('gestion_procura')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
          >
            <PackageCheck className="h-3.5 w-3.5" />
            <span>Procura</span>
          </button>

          <button
            type="button"
            disabled={isExporting}
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
          >
            {isExporting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileDown className="h-3.5 w-3.5" />
            )}
            <span>PDF Oficial</span>
          </button>

          <button
            type="button"
            disabled={isArchiving}
            onClick={handleArchivePdf}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
          >
            {isArchiving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Archive className="h-3.5 w-3.5" />
            )}
            <span>Archivar</span>
          </button>
        </div>
      </header>

      {/* FEEDBACK BANNER */}
      {feedback && (
        <div
          className={`flex items-center justify-between rounded-lg border px-3.5 py-2 text-xs font-medium ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="ml-3 rounded p-0.5 hover:bg-black/5"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* KPI STRIP */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            <span>Ejecución (HH)</span>
            <TrendingUp className="h-4 w-4 text-sky-600" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold tabular-nums text-slate-900">
              {snapshot.realExecutionPct}%
            </span>
            <span
              className={`text-xs font-bold tabular-nums ${
                snapshot.executionVariancePp >= 0 ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              {snapshot.executionVariancePp >= 0 ? '+' : ''}
              {snapshot.executionVariancePp} pp
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
            Plan: {snapshot.expectedExecutionPct}% · {snapshot.completedOts}/{snapshot.totalOts} OTs comp.
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            <span>Procura Liberada</span>
            <PackageCheck className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold tabular-nums text-slate-900">
              {snapshot.audit.releasedPct}%
            </span>
            <span className="text-xs font-semibold text-slate-500 tabular-nums">
              {snapshot.audit.releasedCount}/{snapshot.audit.totalItems}
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
            QA/MTR aprobado: {snapshot.audit.qaApprovedCount} ítem(s)
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            <span>Riesgo de Bloqueo</span>
            <AlertTriangle
              className={`h-4 w-4 ${
                snapshot.blockedOtsCount > 0 ? 'text-rose-600' : 'text-emerald-600'
              }`}
            />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span
              className={`text-2xl font-bold tabular-nums ${
                snapshot.blockedOtsCount > 0 ? 'text-rose-700' : 'text-emerald-700'
              }`}
            >
              {snapshot.blockedOtsCount}
            </span>
            <span className="text-xs font-semibold text-slate-500">OT(s)</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
            {snapshot.overdueOts} vencida(s) · {snapshot.attentionOtsCount} en atención
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            <span>Consumibles Críticos</span>
            <Layers
              className={`h-4 w-4 ${
                snapshot.criticalConsumablesAlertCount > 0 ? 'text-amber-600' : 'text-emerald-600'
              }`}
            />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span
              className={`text-2xl font-bold tabular-nums ${
                snapshot.criticalConsumablesAlertCount > 0 ? 'text-amber-700' : 'text-slate-900'
              }`}
            >
              {snapshot.criticalConsumablesAlertCount}
            </span>
            <span className="text-xs font-semibold text-slate-500">alerta(s)</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
            {snapshot.shortestCoverDays !== null
              ? `Cobertura mín.: ${snapshot.shortestCoverDays} días`
              : 'Sin consumo crítico 30d'}
          </div>
        </div>

        <div className="col-span-2 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm lg:col-span-1">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            <span>Presupuesto Procura</span>
            <CheckCircle2 className="h-4 w-4 text-sky-700" />
          </div>
          <div className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900">
            {formatUsd(snapshot.audit.committedBudgetUsd)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
            de {formatUsd(snapshot.audit.totalBudgetUsd)} estimado
          </div>
        </div>
      </section>

      {/* TABS + GLOBAL FILTERS */}
      <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
          <nav className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'resumen', label: 'Resumen Ejecutivo' },
                { id: 'ejecucion', label: `Plan de Ejecución (${snapshot.totalOts})` },
                { id: 'procura', label: `Procura (${snapshot.audit.totalItems})` },
                { id: 'consumibles', label: `Consumibles (${snapshot.consumableItems.length})` },
                { id: 'minuta', label: `Hallazgos (${findings.length})` },
              ] as { id: ReviewTab; label: string }[]
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-[#0F3D56] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-semibold text-rose-700 hover:underline"
            >
              Limpiar filtros
            </button>
          )}
        </div>

        {/* Global Filters */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar OT, ítem, proveedor, OC, consumible..."
              className="w-full rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-[#0F3D56] focus:outline-none"
            />
          </div>
          <select
            value={tankFilter}
            onChange={(e) => setTankFilter(e.target.value as 'Todos' | TankId)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#0F3D56] focus:outline-none"
          >
            <option value="Todos">Todos los tanques</option>
            {INSTITUTIONAL_META.tanques.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <select
            value={phaseFilter}
            onChange={(e) => setPhaseFilter(e.target.value as 'Todas' | PhaseId)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#0F3D56] focus:outline-none"
          >
            <option value="Todas">Todas las fases EDT</option>
            {PHASE_GROUPS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.edt} · {p.shortTitle}
              </option>
            ))}
          </select>
          <select
            value={riskFilter}
            onChange={(e) => setRiskFilter(e.target.value as 'todos' | ReviewRiskLevel)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#0F3D56] focus:outline-none"
          >
            <option value="todos">Todos los niveles de riesgo</option>
            <option value="bloqueo">Solo Bloqueos</option>
            <option value="atencion">Solo Atención</option>
            <option value="ok">Solo Alineados (OK)</option>
          </select>
        </div>
      </section>

      {/* ======================================================= */}
      {/* TAB 1: RESUMEN EJECUTIVO                                */}
      {/* ======================================================= */}
      {activeTab === 'resumen' && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          {/* Semáforo por Tanque */}
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm xl:col-span-7">
            <div className="border-b border-slate-200 px-4 py-3">
              <h2 className="text-sm font-bold text-slate-900">
                Semáforo Integrado por Tanque (Ejecución × Procura)
              </h2>
              <p className="text-[11px] text-slate-500">
                Haz clic en un tanque para filtrar el detalle de órdenes, suministros y bloqueos
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 text-[11px] font-bold uppercase tracking-wide text-slate-600">
                    <th className="border-b border-slate-200 px-3 py-2">Tanque</th>
                    <th className="border-b border-slate-200 px-2.5 py-2">API 653</th>
                    <th className="border-b border-slate-200 px-2.5 py-2 text-center">OTs C/E/P</th>
                    <th className="border-b border-slate-200 px-2.5 py-2">Plan vs. Real</th>
                    <th className="border-b border-slate-200 px-2.5 py-2 text-center">Procura Lib.</th>
                    <th className="border-b border-slate-200 px-2.5 py-2 text-center">Bloqueos</th>
                    <th className="border-b border-slate-200 px-3 py-2 text-right">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {snapshot.tankRows.map((row) => {
                    const selected = tankFilter === row.tank;
                    return (
                      <tr
                        key={row.tank}
                        onClick={() => setTankFilter(selected ? 'Todos' : row.tank)}
                        className={`cursor-pointer transition-colors ${
                          selected ? 'bg-sky-50' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="px-3 py-2.5 font-mono font-bold text-[#0F3D56]">
                          {row.tank}
                        </td>
                        <td className="px-2.5 py-2.5">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              row.api653Status === 'NO CUMPLE'
                                ? 'bg-rose-100 text-rose-800'
                                : row.api653Status === 'ADVERTENCIA'
                                  ? 'bg-amber-100 text-amber-800'
                                  : row.api653Status === 'CUMPLE'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {row.api653Status}
                          </span>
                        </td>
                        <td className="px-2.5 py-2.5 text-center font-mono tabular-nums text-slate-700">
                          {row.completedOts}/{row.activeOts}/{row.scheduledOts}
                        </td>
                        <td className="px-2.5 py-2.5">
                          <div className="flex items-center gap-2">
                            <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-200">
                              <div
                                className={`h-full rounded-full ${
                                  row.variancePp >= 0 ? 'bg-emerald-500' : 'bg-sky-600'
                                }`}
                                style={{ width: `${Math.min(100, row.realPct)}%` }}
                              />
                            </div>
                            <span className="font-mono text-[11px] tabular-nums text-slate-800">
                              {row.realPct}% / {row.expectedPct}%
                            </span>
                          </div>
                        </td>
                        <td className="px-2.5 py-2.5 text-center font-mono tabular-nums text-slate-700">
                          {row.procReleased}/{row.procTotal}
                        </td>
                        <td className="px-2.5 py-2.5 text-center font-mono font-bold tabular-nums">
                          <span
                            className={row.blockedOts > 0 ? 'text-rose-700' : 'text-slate-400'}
                          >
                            {row.blockedOts}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <RiskBadge risk={row.risk} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Cuellos de Botella Prioritarios */}
          <section className="flex flex-col rounded-xl border border-slate-200 bg-white shadow-sm xl:col-span-5">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Cuellos de Botella Prioritarios ({filteredBottlenecks.length})
                </h2>
                <p className="text-[11px] text-slate-500">
                  OTs, suministros y consumibles que requieren acción inmediata
                </p>
              </div>
            </div>

            {filteredBottlenecks.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
                <CheckCircle2 className="mb-2 h-8 w-8 text-emerald-500" />
                <p className="text-sm font-bold text-slate-800">Sin bloqueos activos</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  El plan de ejecución y la procura están alineados para el filtro actual.
                </p>
              </div>
            ) : (
              <div className="max-h-[420px] divide-y divide-slate-100 overflow-y-auto">
                {filteredBottlenecks.slice(0, 20).map((b) => (
                  <div
                    key={b.id}
                    className="flex items-start justify-between gap-3 px-4 py-3 hover:bg-slate-50"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <RiskBadge risk={b.severity} />
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                          {b.category}
                        </span>
                        <span className="font-mono text-[10px] font-bold text-slate-500">
                          {b.tank}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-xs font-bold text-slate-900">{b.title}</p>
                      <p className="mt-0.5 text-[11px] text-slate-600">{b.detail}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigateModule(b.actionTarget)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0F3D56] hover:bg-slate-50"
                    >
                      <span>Abrir</span>
                      <ExternalLink className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ======================================================= */}
      {/* TAB 2: PLAN DE EJECUCIÓN                                */}
      {/* ======================================================= */}
      {activeTab === 'ejecucion' && (
        <div className="flex flex-col gap-4">
          {/* Phase Comparison Bars */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900">
                Avance por Fase EDT vs. Disponibilidad de Procura
              </h2>
              <div className="flex items-center gap-3 text-[11px] text-slate-600">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm bg-slate-400" />
                  Planificado
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#0F3D56]" />
                  Ejecutado
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
                  Procura Liberada
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {snapshot.phaseRows.map((p) => {
                const isSelected = phaseFilter === p.phaseId;
                return (
                  <button
                    key={p.phaseId}
                    type="button"
                    onClick={() => setPhaseFilter(isSelected ? 'Todas' : p.phaseId)}
                    className={`rounded-lg border p-3 text-left transition-colors ${
                      isSelected
                        ? 'border-[#0F3D56] bg-sky-50/70'
                        : 'border-slate-200 bg-slate-50/50 hover:bg-slate-100/70'
                    }`}
                  >
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-bold text-slate-900">
                        {p.edt} · {p.shortTitle}
                      </span>
                      <RiskBadge risk={p.risk} />
                    </div>
                    <div className="space-y-1.5 text-[11px]">
                      <div className="flex items-center gap-2">
                        <span className="w-16 text-slate-500">Plan</span>
                        <div className="h-2 flex-1 rounded-full bg-slate-200">
                          <div
                            className="h-full rounded-full bg-slate-500"
                            style={{ width: `${Math.min(100, p.expectedPct)}%` }}
                          />
                        </div>
                        <span className="w-9 text-right font-mono tabular-nums">{p.expectedPct}%</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="w-16 text-slate-500">Real</span>
                        <div className="h-2 flex-1 rounded-full bg-slate-200">
                          <div
                            className="h-full rounded-full bg-[#0F3D56]"
                            style={{ width: `${Math.min(100, p.realPct)}%` }}
                          />
                        </div>
                        <span className="w-9 text-right font-mono font-bold tabular-nums">
                          {p.realPct}%
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="w-16 text-slate-500">Procura</span>
                        <div className="h-2 flex-1 rounded-full bg-slate-200">
                          <div
                            className="h-full rounded-full bg-emerald-500"
                            style={{ width: `${Math.min(100, p.procReadyPct)}%` }}
                          />
                        </div>
                        <span className="w-9 text-right font-mono tabular-nums">
                          {p.procReadyPct}%
                        </span>
                      </div>
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[10px] text-slate-500 tabular-nums">
                      <span>
                        {p.completedOts}/{p.totalOts} OTs comp. · {p.activeOts} ejec.
                      </span>
                      <span>
                        {Math.round(p.earnedHh)}/{Math.round(p.plannedHh)} HH · {p.procReleased}/{p.procTotal} sum.
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Work Orders Review Table */}
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <h2 className="text-sm font-bold text-slate-900">
                Revisión Detallada de Órdenes de Trabajo ({filteredOrders.length})
              </h2>
            </div>
            <div className="max-h-[520px] overflow-auto">
              <table className="w-full min-w-[900px] border-collapse text-left text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50">
                  <tr className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                    <th className="border-b border-slate-200 px-3 py-2">OT</th>
                    <th className="border-b border-slate-200 px-2.5 py-2">Tanque</th>
                    <th className="border-b border-slate-200 px-2.5 py-2">Actividad</th>
                    <th className="border-b border-slate-200 px-2.5 py-2">Fechas</th>
                    <th className="border-b border-slate-200 px-2.5 py-2 text-right">HH</th>
                    <th className="border-b border-slate-200 px-2.5 py-2 text-center">Avance</th>
                    <th className="border-b border-slate-200 px-2.5 py-2 text-center">Estatus OT</th>
                    <th className="border-b border-slate-200 px-2.5 py-2 text-center">Procura Vinculada</th>
                    <th className="border-b border-slate-200 px-3 py-2">Diagnóstico</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredOrders.slice(0, 150).map((row) => (
                    <tr key={row.order.otCode} className="hover:bg-slate-50">
                      <td className="px-3 py-2 font-mono font-bold text-[#0F3D56] whitespace-nowrap">
                        {row.order.otCode}
                      </td>
                      <td className="px-2.5 py-2 font-mono text-slate-700 whitespace-nowrap">
                        {row.order.tank}
                      </td>
                      <td className="px-2.5 py-2 max-w-[260px] truncate text-slate-900">
                        {row.order.name}
                      </td>
                      <td className="px-2.5 py-2 font-mono text-[11px] text-slate-600 whitespace-nowrap tabular-nums">
                        {row.order.startDate} → {row.order.endDate}
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono tabular-nums text-slate-700">
                        {row.order.hh}
                      </td>
                      <td className="px-2.5 py-2 text-center font-mono font-bold tabular-nums">
                        {row.progressPct}%
                      </td>
                      <td className="px-2.5 py-2 text-center">
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold whitespace-nowrap ${
                            row.status === 'Completada'
                              ? 'bg-emerald-100 text-emerald-800'
                              : row.status === 'En Ejecución'
                                ? 'bg-sky-100 text-sky-800'
                                : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {row.status}
                        </span>
                      </td>
                      <td className="px-2.5 py-2 text-center font-mono tabular-nums">
                        {row.linkedProcTotal > 0 ? (
                          <span
                            className={
                              row.linkedProcPending.length > 0
                                ? 'font-bold text-amber-700'
                                : 'text-emerald-700'
                            }
                          >
                            {row.linkedProcReleased}/{row.linkedProcTotal}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <RiskBadge risk={row.risk} />
                          <span className="truncate text-[11px] text-slate-600">
                            {row.riskReason}
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {filteredOrders.length > 150 && (
                <div className="border-t border-slate-200 bg-slate-50 px-4 py-2 text-center text-[11px] text-slate-500">
                  Mostrando las primeras 150 de {filteredOrders.length} órdenes. Usa los filtros para acotar.
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* ======================================================= */}
      {/* TAB 3: PROCURA Y SUMINISTROS                            */}
      {/* ======================================================= */}
      {activeTab === 'procura' && (
        <div className="flex flex-col gap-4">
          {/* 6-Stage Pipeline Strip */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900">
                Flujo de Procura por Etapa (ISO 9001 Cl. 8.4)
              </h2>
              {stageFilter !== 'todas' && (
                <button
                  type="button"
                  onClick={() => setStageFilter('todas')}
                  className="text-xs font-semibold text-rose-700 hover:underline"
                >
                  Mostrar todas las etapas
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              {snapshot.stageSummaries.map((st, idx) => {
                const active = stageFilter === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setStageFilter(active ? 'todas' : st.id)}
                    className={`relative rounded-lg border p-3 text-left transition-colors ${
                      active
                        ? 'border-[#0F3D56] bg-[#0F3D56] text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-[10px] font-bold uppercase ${
                          active ? 'text-sky-200' : 'text-slate-500'
                        }`}
                      >
                        Etapa {st.stepNumber}
                      </span>
                      {idx < PROCUREMENT_STAGES.length - 1 && (
                        <ArrowRight
                          className={`hidden h-3 w-3 lg:block ${
                            active ? 'text-sky-200' : 'text-slate-400'
                          }`}
                        />
                      )}
                    </div>
                    <div className="mt-1 text-xl font-bold tabular-nums">{st.count}</div>
                    <div className="truncate text-xs font-semibold">{st.shortLabel}</div>
                    <div
                      className={`mt-0.5 text-[10px] tabular-nums ${
                        active ? 'text-sky-100' : 'text-slate-500'
                      }`}
                    >
                      {formatUsd(st.budgetUsd)}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Discipline Packages */}
            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {snapshot.packageSummaries.map((pkg) => (
                <div
                  key={pkg.id}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-bold text-slate-900">
                      {pkg.shortTitle}
                    </span>
                    <span className="font-mono text-[11px] font-bold tabular-nums text-[#0F3D56]">
                      {pkg.readyPct}% listo
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{ width: `${Math.min(100, pkg.readyPct)}%` }}
                    />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-500 tabular-nums">
                    <span>
                      {pkg.released}/{pkg.total} liberados · QA {pkg.checklistPct}%
                    </span>
                    <span className={pkg.deficitCount > 0 ? 'font-bold text-rose-700' : ''}>
                      {pkg.deficitCount > 0 ? `${pkg.deficitCount} déficit` : 'Sin déficit'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Normative Procurement Table */}
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <h2 className="text-sm font-bold text-slate-900">
                Matriz de Suministros Normativos ({filteredProcurements.length})
              </h2>
              <button
                type="button"
                onClick={() => onNavigateModule('gestion_procura')}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-[#0F3D56] hover:bg-slate-50"
              >
                <span>Gestionar en Procura</span>
                <ExternalLink className="h-3 w-3" />
              </button>
            </div>
            <div className="max-h-[520px] overflow-auto">
              <table className="w-full min-w-[960px] border-collapse text-left text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50">
                  <tr className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                    <th className="border-b border-slate-200 px-3 py-2">Código</th>
                    <th className="border-b border-slate-200 px-2.5 py-2">Ítem / Paquete</th>
                    <th className="border-b border-slate-200 px-2.5 py-2">Tanque / Fase</th>
                    <th className="border-b border-slate-200 px-2.5 py-2 text-center">Etapa</th>
                    <th className="border-b border-slate-200 px-2.5 py-2 text-center">Stock / Req.</th>
                    <th className="border-b border-slate-200 px-2.5 py-2 text-center">QA</th>
                    <th className="border-b border-slate-200 px-2.5 py-2 text-right">Costo Est.</th>
                    <th className="border-b border-slate-200 px-2.5 py-2">Fecha Meta</th>
                    <th className="border-b border-slate-200 px-3 py-2">Impacto Ejecución</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredProcurements.map((row) => (
                    <tr key={row.item.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2 font-mono font-bold text-[#0F3D56] whitespace-nowrap">
                        {row.item.code}
                      </td>
                      <td className="px-2.5 py-2 max-w-[260px]">
                        <div className="truncate font-semibold text-slate-900">{row.item.title}</div>
                        <div className="truncate text-[10px] text-slate-500">
                          {row.packageShortTitle}
                          {row.item.ocNumber ? ` · OC ${row.item.ocNumber}` : ''}
                        </div>
                      </td>
                      <td className="px-2.5 py-2 text-[11px] text-slate-700 whitespace-nowrap">
                        {row.item.tankTag} · {row.item.phaseId.replace('FASE_', 'F')}
                      </td>
                      <td className="px-2.5 py-2 text-center">
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold whitespace-nowrap ${
                            row.item.stage === 'liberada_obra'
                              ? 'bg-emerald-100 text-emerald-800'
                              : row.stageStep >= 4
                                ? 'bg-sky-100 text-sky-800'
                                : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {row.stageStep}. {row.stageShortLabel}
                        </span>
                      </td>
                      <td className="px-2.5 py-2 text-center font-mono text-[11px] tabular-nums whitespace-nowrap">
                        <span
                          className={
                            row.ctx.hasStockDeficit ? 'font-bold text-rose-700' : 'text-slate-700'
                          }
                        >
                          {row.ctx.availableStock} / {row.item.quantity} {row.item.unit}
                        </span>
                      </td>
                      <td className="px-2.5 py-2 text-center font-mono text-[11px] tabular-nums">
                        {row.checklistPct}%
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {formatUsd(row.item.estimatedCostUsd)}
                      </td>
                      <td className="px-2.5 py-2 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                        {row.item.targetDateYmd || '—'}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <RiskBadge risk={row.risk} />
                          <span className="truncate text-[11px] text-slate-600">
                            {row.riskReason}
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* ======================================================= */}
      {/* TAB 4: CONSUMIBLES CRÍTICOS                             */}
      {/* ======================================================= */}
      {activeTab === 'consumibles' && (
        <div className="flex flex-col gap-4">
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 px-4 py-3">
              <h2 className="text-sm font-bold text-slate-900">
                Estado de Consumibles Críticos y Cobertura ({filteredConsumables.length})
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] border-collapse text-left text-xs">
                <thead className="bg-slate-50">
                  <tr className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                    <th className="border-b border-slate-200 px-3 py-2">Código</th>
                    <th className="border-b border-slate-200 px-2.5 py-2">Consumible</th>
                    <th className="border-b border-slate-200 px-2.5 py-2">Categoría</th>
                    <th className="border-b border-slate-200 px-2.5 py-2 text-right">Stock Actual</th>
                    <th className="border-b border-slate-200 px-2.5 py-2 text-right">Pto. Reorden</th>
                    <th className="border-b border-slate-200 px-2.5 py-2 text-right">Consumo 30d/día</th>
                    <th className="border-b border-slate-200 px-2.5 py-2 text-center">Cobertura</th>
                    <th className="border-b border-slate-200 px-2.5 py-2 text-right">Pedido Sug.</th>
                    <th className="border-b border-slate-200 px-3 py-2 text-center">Urgencia</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredConsumables.map((c) => {
                    const risk: ReviewRiskLevel = c.isBelowReorderPoint
                      ? 'bloqueo'
                      : c.isNearReorderPoint || c.suggestedOrderUrgency === 'Inmediato'
                        ? 'atencion'
                        : 'ok';
                    return (
                      <tr key={c.def.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2 font-mono font-bold text-[#0F3D56] whitespace-nowrap">
                          {c.def.code}
                        </td>
                        <td className="px-2.5 py-2 font-semibold text-slate-900">
                          {c.def.name}
                        </td>
                        <td className="px-2.5 py-2 text-slate-600 whitespace-nowrap">
                          {c.def.category}
                        </td>
                        <td className="px-2.5 py-2 text-right font-mono font-bold tabular-nums whitespace-nowrap">
                          {c.currentStock} {c.def.unit}
                        </td>
                        <td className="px-2.5 py-2 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                          {c.reorderPoint} {c.def.unit}
                        </td>
                        <td className="px-2.5 py-2 text-right font-mono tabular-nums text-slate-600">
                          {c.avgDailyBurn30d.toFixed(1)}
                        </td>
                        <td className="px-2.5 py-2 text-center font-mono tabular-nums">
                          {c.daysOfCover30d !== null ? `${Math.round(c.daysOfCover30d)} d` : '—'}
                        </td>
                        <td className="px-2.5 py-2 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {c.suggestedOrderQty > 0 ? `${c.suggestedOrderQty} ${c.def.unit}` : '—'}
                        </td>
                        <td className="px-3 py-2 text-center">
                          <RiskBadge risk={risk} labelOverride={c.suggestedOrderUrgency} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 px-4 py-3">
              <h2 className="text-sm font-bold text-slate-900">
                Órdenes de Reposición Emitidas ({snapshot.replenishmentOrders.length})
              </h2>
            </div>
            {snapshot.replenishmentOrders.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No hay órdenes de reposición registradas todavía.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] border-collapse text-left text-xs">
                  <thead className="bg-slate-50">
                    <tr className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                      <th className="border-b border-slate-200 px-3 py-2">OC</th>
                      <th className="border-b border-slate-200 px-2.5 py-2">Consumible</th>
                      <th className="border-b border-slate-200 px-2.5 py-2 text-right">Cantidad</th>
                      <th className="border-b border-slate-200 px-2.5 py-2">Fecha Sugerida</th>
                      <th className="border-b border-slate-200 px-3 py-2 text-center">Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {snapshot.replenishmentOrders.map((ord) => (
                      <tr key={ord.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2 font-mono font-bold text-[#0F3D56]">
                          {ord.ocCode}
                        </td>
                        <td className="px-2.5 py-2 text-slate-900">{ord.consumableName}</td>
                        <td className="px-2.5 py-2 text-right font-mono tabular-nums">
                          {ord.orderedQty} {ord.unit}
                        </td>
                        <td className="px-2.5 py-2 font-mono text-[11px] text-slate-600">
                          {ord.suggestedOrderDateYmd}
                        </td>
                        <td className="px-3 py-2 text-center">
                          <span
                            className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                              ord.status === 'Recibida'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-sky-100 text-sky-800'
                            }`}
                          >
                            {ord.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* ======================================================= */}
      {/* TAB 5: HALLAZGOS Y MINUTA DE REVISIÓN                   */}
      {/* ======================================================= */}
      {activeTab === 'minuta' && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <form
            onSubmit={handleAddFinding}
            className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm xl:col-span-4"
          >
            <h2 className="text-sm font-bold text-slate-900">
              Registrar Hallazgo o Acuerdo de Revisión
            </h2>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">Tipo</label>
                <select
                  value={newFinding.tipo}
                  onChange={(e) =>
                    setNewFinding((p) => ({
                      ...p,
                      tipo: e.target.value as RevisionFindingItem['tipo'],
                    }))
                  }
                  className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs"
                >
                  <option value="Cruce Plan × Procura">Cruce Plan × Procura</option>
                  <option value="Plan de Ejecución">Plan de Ejecución</option>
                  <option value="Procura">Procura</option>
                  <option value="Consumibles">Consumibles</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                  Tanque
                </label>
                <select
                  value={newFinding.tanque}
                  onChange={(e) =>
                    setNewFinding((p) => ({
                      ...p,
                      tanque: e.target.value as TankId | 'General',
                    }))
                  }
                  className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs"
                >
                  <option value="General">General</option>
                  {INSTITUTIONAL_META.tanques.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Descripción del hallazgo
              </label>
              <textarea
                rows={3}
                required
                value={newFinding.descripcion}
                onChange={(e) => setNewFinding((p) => ({ ...p, descripcion: e.target.value }))}
                placeholder="Ej. Pendiente liberación QA de electrodos E7018 antes de iniciar Fase III..."
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Acción correctiva / decisión
              </label>
              <textarea
                rows={2}
                value={newFinding.accionCorrectiva}
                onChange={(e) =>
                  setNewFinding((p) => ({ ...p, accionCorrectiva: e.target.value }))
                }
                placeholder="Ej. Agilizar certificado MTR/lote con proveedor..."
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                  Responsable
                </label>
                <input
                  type="text"
                  value={newFinding.responsable}
                  onChange={(e) => setNewFinding((p) => ({ ...p, responsable: e.target.value }))}
                  placeholder="Nombre o cargo"
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                  Fecha compromiso
                </label>
                <input
                  type="date"
                  value={newFinding.fechaCompromiso}
                  onChange={(e) =>
                    setNewFinding((p) => ({ ...p, fechaCompromiso: e.target.value }))
                  }
                  className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-xs"
                />
              </div>
            </div>

            <button
              type="submit"
              className="mt-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0F3D56] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0c3146]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Agregar Hallazgo</span>
            </button>
          </form>

          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm xl:col-span-8">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Minuta de Hallazgos y Seguimiento ({findings.length})
                </h2>
                <p className="text-[11px] text-slate-500">
                  Todos los hallazgos registrados se incluyen automáticamente en el Informe PDF Oficial
                </p>
              </div>
            </div>

            {findings.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500">
                Aún no hay hallazgos registrados. Usa el formulario para documentar los acuerdos de la reunión de revisión.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {findings.map((f) => (
                  <div key={f.id} className="flex items-start justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                          {f.tipo}
                        </span>
                        <span className="font-mono text-[10px] font-bold text-[#0F3D56]">
                          {f.tanque}
                        </span>
                        {f.fechaCompromiso && (
                          <span className="font-mono text-[10px] text-slate-500">
                            Comp.: {f.fechaCompromiso}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs font-bold text-slate-900">{f.descripcion}</p>
                      <p className="mt-0.5 text-[11px] text-slate-600">{f.accionCorrectiva}</p>
                      {f.responsable && (
                        <p className="mt-0.5 text-[10px] text-slate-500">
                          Responsable: {f.responsable}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCycleFindingStatus(f.id)}
                        className={`rounded-md border px-2 py-1 text-[10px] font-bold transition-colors ${
                          f.estado === 'Cerrado'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : f.estado === 'En Proceso'
                              ? 'border-sky-200 bg-sky-50 text-sky-800'
                              : 'border-amber-200 bg-amber-50 text-amber-800'
                        }`}
                        title="Cambiar estado"
                      >
                        {f.estado}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteFinding(f.id)}
                        className="rounded p-1 text-slate-400 hover:bg-rose-100 hover:text-rose-700"
                        title="Eliminar"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
