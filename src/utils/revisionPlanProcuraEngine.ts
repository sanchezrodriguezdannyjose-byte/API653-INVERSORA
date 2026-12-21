import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  ActivityArchetype,
  INSTITUTIONAL_META,
  PHASE_GROUPS,
  PhaseId,
  TankId,
  WorkOrder,
} from '../data/activitiesData';
import {
  FieldStateMap,
  OrderStatus,
  getOrderProgress,
  getOrderStatus,
} from '../types/fieldState';
import {
  TankApi653EvaluationsMap,
  summarizeTankApi653Status,
} from './api653SystemIntegration';
import {
  EvaluatedConsumableStatus,
  ReplenishmentOrderRecord,
  evaluateConsumablesInventory,
  loadBitacoraConsumptionLogs,
  loadConsumablesConfig,
  loadReplenishmentOrders,
} from './consumablesInventory';
import {
  NormativeItemSystemContext,
  NormativeProcurementItem,
  PROCUREMENT_PACKAGES,
  PROCUREMENT_STAGES,
  ProcurementDisciplinePackageId,
  ProcurementLifecycleStage,
  SystemProcurementAudit,
  evaluateSystemProcurementNeeds,
  loadNormativeProcurementItems,
  resolveNormativeItemSystemContext,
} from './procurementNormativeEngine';
import {
  drawControlledDocHeader,
  drawControlledSectionHeading,
  drawControlledSignatureStrip,
  stampControlledDocPaginationAndFooter,
} from './controlledDocPdfHeader';

export type ReviewRiskLevel = 'bloqueo' | 'atencion' | 'ok';

export interface RevisionFindingItem {
  id: string;
  tipo: 'Plan de Ejecución' | 'Procura' | 'Consumibles' | 'Cruce Plan × Procura';
  tanque: TankId | 'General';
  descripcion: string;
  accionCorrectiva: string;
  responsable: string;
  fechaCompromiso: string;
  estado: 'Pendiente' | 'En Proceso' | 'Cerrado';
  createdAtIso: string;
}

export const REVISION_FINDINGS_STORAGE_KEY = 'sgm_revision_plan_procura_findings_v1';

export function loadRevisionFindings(): RevisionFindingItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(REVISION_FINDINGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RevisionFindingItem =>
        Boolean(item) && typeof item === 'object' && typeof (item as RevisionFindingItem).id === 'string'
    );
  } catch {
    return [];
  }
}

export function saveRevisionFindings(items: RevisionFindingItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(REVISION_FINDINGS_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota issues
  }
}

export interface TankReviewRow {
  tank: TankId;
  api653Status: 'CUMPLE' | 'ADVERTENCIA' | 'NO CUMPLE' | 'PENDIENTE';
  totalOts: number;
  completedOts: number;
  activeOts: number;
  scheduledOts: number;
  overdueOts: number;
  plannedHh: number;
  earnedHh: number;
  expectedPct: number;
  realPct: number;
  variancePp: number;
  procTotal: number;
  procReleased: number;
  procPendingCritical: number;
  blockedOts: number;
  risk: ReviewRiskLevel;
}

export interface PhaseReviewRow {
  phaseId: PhaseId;
  edt: string;
  shortTitle: string;
  title: string;
  totalOts: number;
  completedOts: number;
  activeOts: number;
  overdueOts: number;
  plannedHh: number;
  earnedHh: number;
  expectedPct: number;
  realPct: number;
  variancePp: number;
  procTotal: number;
  procReleased: number;
  procReadyPct: number;
  blockedOts: number;
  risk: ReviewRiskLevel;
}

export interface OrderReviewRow {
  order: WorkOrder;
  status: OrderStatus;
  progressPct: number;
  earnedHh: number;
  expectedPct: number;
  isOverdue: boolean;
  daysUntilStart: number;
  linkedProcTotal: number;
  linkedProcReleased: number;
  linkedProcPending: NormativeProcurementItem[];
  risk: ReviewRiskLevel;
  riskReason: string;
}

export interface ProcurementReviewRow {
  item: NormativeProcurementItem;
  ctx: NormativeItemSystemContext;
  checklistPct: number;
  packageShortTitle: string;
  stageStep: number;
  stageShortLabel: string;
  risk: ReviewRiskLevel;
  riskReason: string;
}

export interface StageSummaryRow {
  id: ProcurementLifecycleStage;
  stepNumber: number;
  shortLabel: string;
  label: string;
  isoClause: string;
  count: number;
  budgetUsd: number;
  criticalCount: number;
}

export interface PackageSummaryRow {
  id: ProcurementDisciplinePackageId;
  shortTitle: string;
  title: string;
  norms: string;
  total: number;
  released: number;
  readyPct: number;
  checklistPct: number;
  budgetUsd: number;
  deficitCount: number;
}

export interface BottleneckAlert {
  id: string;
  severity: 'bloqueo' | 'atencion';
  category: 'Ejecución × Procura' | 'Procura' | 'Consumibles' | 'Cronograma';
  tank: TankId | 'Todos';
  codeRef: string;
  title: string;
  detail: string;
  actionTarget: 'planificacion' | 'gestion_procura';
}

export interface PlanProcuraReviewSnapshot {
  generatedAtYmd: string;
  totalOts: number;
  completedOts: number;
  activeOts: number;
  scheduledOts: number;
  overdueOts: number;
  totalPlannedHh: number;
  totalEarnedHh: number;
  realExecutionPct: number;
  expectedExecutionPct: number;
  executionVariancePp: number;
  blockedOtsCount: number;
  attentionOtsCount: number;
  audit: SystemProcurementAudit;
  criticalConsumablesAlertCount: number;
  shortestCoverDays: number | null;
  replenishmentOrders: ReplenishmentOrderRecord[];
  consumableItems: EvaluatedConsumableStatus[];
  tankRows: TankReviewRow[];
  phaseRows: PhaseReviewRow[];
  orderRows: OrderReviewRow[];
  procurementRows: ProcurementReviewRow[];
  stageSummaries: StageSummaryRow[];
  packageSummaries: PackageSummaryRow[];
  bottlenecks: BottleneckAlert[];
}

function parseYmdMs(ymd: string): number {
  const m = (ymd || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return NaN;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function diffDays(fromYmd: string, toYmd: string): number {
  const a = parseYmdMs(fromYmd);
  const b = parseYmdMs(toYmd);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 999;
  return Math.round((b - a) / 86_400_000);
}

function computeOrderExpectedPct(order: WorkOrder, todayYmd: string): number {
  const todayMs = parseYmdMs(todayYmd);
  const startMs = parseYmdMs(order.startDate);
  const endMs = parseYmdMs(order.endDate);
  if (!Number.isFinite(todayMs) || !Number.isFinite(startMs) || !Number.isFinite(endMs)) return 0;
  if (todayMs < startMs) return 0;
  if (todayMs >= endMs) return 100;
  const span = Math.max(86_400_000, endMs - startMs);
  return Math.round(((todayMs - startMs) / span) * 100);
}

function matchesOrderToProcurement(order: WorkOrder, item: NormativeProcurementItem): boolean {
  const explicitCodes = (item.linkedOts.match(/OT-\d{2,4}-[A-Z0-9-]+/gi) ?? []).map((s) =>
    s.toUpperCase()
  );
  if (explicitCodes.length > 0 && explicitCodes.includes(order.otCode.toUpperCase())) {
    return true;
  }
  const tankMatch = item.tankTag === 'Todos' || item.tankTag === order.tank;
  return tankMatch && item.phaseId === order.phaseId;
}

export function buildPlanProcuraReviewSnapshot(params: {
  workOrders: WorkOrder[];
  archetypes: ActivityArchetype[];
  fieldStateMap: FieldStateMap;
  tankApi653Evaluations: TankApi653EvaluationsMap;
  todayYmd: string;
  consumablesEval?: ReturnType<typeof evaluateConsumablesInventory>;
  procurementItems?: NormativeProcurementItem[];
}): PlanProcuraReviewSnapshot {
  const { workOrders, archetypes, fieldStateMap, tankApi653Evaluations, todayYmd } = params;

  const archetypeByCode = new Map<string, ActivityArchetype>();
  archetypes.forEach((a) => archetypeByCode.set(a.code, a));

  const procurementItems = params.procurementItems ?? loadNormativeProcurementItems();
  const consumablesEval =
    params.consumablesEval ??
    evaluateConsumablesInventory({
      configMap: loadConsumablesConfig(),
      logEntries: loadBitacoraConsumptionLogs(),
      workOrders,
      fieldStateMap,
      todayYmd,
    });
  const replenishmentOrders = loadReplenishmentOrders();

  const audit = evaluateSystemProcurementNeeds({
    items: procurementItems,
    workOrders,
    fieldStateMap,
    consumablesEval,
    tankApi653Evaluations,
  });

  // Lookup helpers for package/stage
  const stageById = new Map(PROCUREMENT_STAGES.map((s) => [s.id, s]));
  const pkgById = new Map(PROCUREMENT_PACKAGES.map((p) => [p.id, p]));

  // 1. Evaluate every WorkOrder crossed against Procurement items
  const orderRows: OrderReviewRow[] = workOrders.map((order) => {
    const rec = fieldStateMap[order.otCode];
    const status = getOrderStatus(rec);
    const arch = archetypeByCode.get(order.archetypeCode);

    let progressPct = 0;
    if (status === 'Completada') {
      progressPct = 100;
    } else if (arch) {
      const prog = getOrderProgress(arch, rec);
      if (prog.total > 0) {
        progressPct = Math.round((prog.checked / prog.total) * 100);
      } else if (prog.signatures > 0) {
        progressPct = Math.round((prog.signatures / 4) * 100);
      }
    } else if (rec?.checkedSteps) {
      const doneCount = Object.values(rec.checkedSteps).filter(Boolean).length;
      if (doneCount > 0) progressPct = Math.min(95, doneCount * 20);
    }

    const expectedPct = computeOrderExpectedPct(order, todayYmd);
    const earnedHh = (order.hh * progressPct) / 100;
    const daysUntilStart = diffDays(todayYmd, order.startDate);
    const isOverdue = status !== 'Completada' && diffDays(order.endDate, todayYmd) > 0;

    const linkedProcAll = procurementItems.filter((item) =>
      matchesOrderToProcurement(order, item)
    );
    const linkedProcPending = linkedProcAll.filter((i) => i.stage !== 'liberada_obra');
    const linkedProcReleased = linkedProcAll.length - linkedProcPending.length;

    let risk: ReviewRiskLevel = 'ok';
    let riskReason = 'Plan y procura alineados';

    if (status !== 'Completada') {
      const hasCriticalPending = linkedProcPending.some((p) => p.priority === 'Crítica');
      if ((status === 'En Ejecución' || daysUntilStart <= 7) && hasCriticalPending) {
        risk = 'bloqueo';
        riskReason = `${linkedProcPending.filter((p) => p.priority === 'Crítica').length} ítem(s) crítico(s) sin liberar`;
      } else if (isOverdue) {
        risk = 'bloqueo';
        riskReason = `Vencida (${diffDays(order.endDate, todayYmd)} d de atraso)`;
      } else if (daysUntilStart <= 14 && linkedProcPending.length > 0) {
        risk = 'atencion';
        riskReason = `${linkedProcPending.length} suministro(s) pendiente(s) (inicia en ${Math.max(0, daysUntilStart)} d)`;
      } else if (expectedPct - progressPct >= 20) {
        risk = 'atencion';
        riskReason = `Desviación de avance: -${expectedPct - progressPct} pp vs. plan`;
      }
    }

    return {
      order,
      status,
      progressPct,
      earnedHh,
      expectedPct,
      isOverdue,
      daysUntilStart,
      linkedProcTotal: linkedProcAll.length,
      linkedProcReleased,
      linkedProcPending,
      risk,
      riskReason,
    };
  });

  // 2. Evaluate every Procurement item crossed against live Execution
  const procurementRows: ProcurementReviewRow[] = procurementItems.map((item) => {
    const ctx = resolveNormativeItemSystemContext({
      item,
      workOrders,
      fieldStateMap,
      consumablesEval,
      tankApi653Evaluations,
    });
    const chkTotal = item.checklist.length;
    const chkDone = item.checklist.filter((c) => c.done).length;
    const checklistPct = chkTotal > 0 ? Math.round((chkDone / chkTotal) * 100) : 100;
    const pkg = pkgById.get(item.packageId);
    const st = stageById.get(item.stage);

    let risk: ReviewRiskLevel = 'ok';
    let riskReason = 'Liberado / sin alerta';

    if (item.stage !== 'liberada_obra') {
      const targetDays = item.targetDateYmd ? diffDays(todayYmd, item.targetDateYmd) : 999;
      if (ctx.activeOtsCount > 0 && item.priority === 'Crítica') {
        risk = 'bloqueo';
        riskReason = `${ctx.activeOtsCount} OT en ejecución esperando liberación`;
      } else if (targetDays < 0) {
        risk = 'bloqueo';
        riskReason = `Fecha meta vencida (${Math.abs(targetDays)} d)`;
      } else if (ctx.hasStockDeficit && item.priority === 'Crítica') {
        risk = 'bloqueo';
        riskReason = `Déficit crítico: faltan ${ctx.netRequiredQty} ${item.unit}`;
      } else if (ctx.activeOtsCount > 0 || targetDays <= 14 || ctx.hasStockDeficit) {
        risk = 'atencion';
        riskReason =
          targetDays <= 14 && targetDays >= 0
            ? `Vence en ${targetDays} d`
            : ctx.hasStockDeficit
              ? `Déficit de ${ctx.netRequiredQty} ${item.unit}`
              : 'OT vinculadas activas';
      }
    }

    return {
      item,
      ctx,
      checklistPct,
      packageShortTitle: pkg?.shortTitle ?? item.packageId,
      stageStep: st?.stepNumber ?? 1,
      stageShortLabel: st?.shortLabel ?? item.stage,
      risk,
      riskReason,
    };
  });

  // 3. Tank-by-tank matrix
  const tankRows: TankReviewRow[] = INSTITUTIONAL_META.tanques.map((tank) => {
    const tOrders = orderRows.filter((r) => r.order.tank === tank);
    const plannedHh = tOrders.reduce((s, r) => s + r.order.hh, 0);
    const earnedHh = tOrders.reduce((s, r) => s + r.earnedHh, 0);
    const expectedHh = tOrders.reduce((s, r) => s + (r.order.hh * r.expectedPct) / 100, 0);
    const realPct = plannedHh > 0 ? Math.round((earnedHh / plannedHh) * 100) : 0;
    const expectedPct = plannedHh > 0 ? Math.round((expectedHh / plannedHh) * 100) : 0;

    const tProcs = procurementRows.filter(
      (p) => p.item.tankTag === tank || p.item.tankTag === 'Todos'
    );
    const procReleased = tProcs.filter((p) => p.item.stage === 'liberada_obra').length;
    const procPendingCritical = tProcs.filter(
      (p) => p.item.stage !== 'liberada_obra' && p.item.priority === 'Crítica'
    ).length;

    const blockedOts = tOrders.filter((r) => r.risk === 'bloqueo').length;
    const overdueOts = tOrders.filter((r) => r.isOverdue).length;
    const apiSummary = summarizeTankApi653Status(tankApi653Evaluations[tank]);

    const risk: ReviewRiskLevel =
      blockedOts > 0 || overdueOts > 0 || apiSummary.status === 'NO CUMPLE'
        ? 'bloqueo'
        : tOrders.some((r) => r.risk === 'atencion') ||
            procPendingCritical > 0 ||
            apiSummary.status === 'ADVERTENCIA'
          ? 'atencion'
          : 'ok';

    return {
      tank,
      api653Status: apiSummary.status,
      totalOts: tOrders.length,
      completedOts: tOrders.filter((r) => r.status === 'Completada').length,
      activeOts: tOrders.filter((r) => r.status === 'En Ejecución').length,
      scheduledOts: tOrders.filter((r) => r.status === 'Programada').length,
      overdueOts,
      plannedHh,
      earnedHh,
      expectedPct,
      realPct,
      variancePp: realPct - expectedPct,
      procTotal: tProcs.length,
      procReleased,
      procPendingCritical,
      blockedOts,
      risk,
    };
  });

  // 4. Phase-by-phase breakdown
  const phaseRows: PhaseReviewRow[] = PHASE_GROUPS.map((pg) => {
    const pOrders = orderRows.filter((r) => r.order.phaseId === pg.id);
    const plannedHh = pOrders.reduce((s, r) => s + r.order.hh, 0);
    const earnedHh = pOrders.reduce((s, r) => s + r.earnedHh, 0);
    const expectedHh = pOrders.reduce((s, r) => s + (r.order.hh * r.expectedPct) / 100, 0);
    const realPct = plannedHh > 0 ? Math.round((earnedHh / plannedHh) * 100) : 0;
    const expectedPct = plannedHh > 0 ? Math.round((expectedHh / plannedHh) * 100) : 0;

    const pProcs = procurementRows.filter((p) => p.item.phaseId === pg.id);
    const procReleased = pProcs.filter((p) => p.item.stage === 'liberada_obra').length;
    const procReadyPct =
      pProcs.length > 0 ? Math.round((procReleased / pProcs.length) * 100) : 100;
    const blockedOts = pOrders.filter((r) => r.risk === 'bloqueo').length;

    const risk: ReviewRiskLevel =
      blockedOts > 0
        ? 'bloqueo'
        : pOrders.some((r) => r.risk === 'atencion') || (pProcs.length > 0 && procReadyPct < 70)
          ? 'atencion'
          : 'ok';

    return {
      phaseId: pg.id,
      edt: pg.edt,
      shortTitle: pg.shortTitle,
      title: pg.title,
      totalOts: pOrders.length,
      completedOts: pOrders.filter((r) => r.status === 'Completada').length,
      activeOts: pOrders.filter((r) => r.status === 'En Ejecución').length,
      overdueOts: pOrders.filter((r) => r.isOverdue).length,
      plannedHh,
      earnedHh,
      expectedPct,
      realPct,
      variancePp: realPct - expectedPct,
      procTotal: pProcs.length,
      procReleased,
      procReadyPct,
      blockedOts,
      risk,
    };
  });

  // 5. Pipeline Stage & Discipline Package summaries
  const stageSummaries: StageSummaryRow[] = PROCUREMENT_STAGES.map((st) => {
    const matched = procurementItems.filter((i) => i.stage === st.id);
    return {
      id: st.id,
      stepNumber: st.stepNumber,
      shortLabel: st.shortLabel,
      label: st.label,
      isoClause: st.isoClause,
      count: matched.length,
      budgetUsd: matched.reduce((s, i) => s + (Number(i.estimatedCostUsd) || 0), 0),
      criticalCount: matched.filter((i) => i.priority === 'Crítica').length,
    };
  });

  const packageSummaries: PackageSummaryRow[] = PROCUREMENT_PACKAGES.map((pkg) => {
    const matched = procurementRows.filter((p) => p.item.packageId === pkg.id);
    const released = matched.filter((p) => p.item.stage === 'liberada_obra').length;
    const avgChk =
      matched.length > 0
        ? Math.round(matched.reduce((s, p) => s + p.checklistPct, 0) / matched.length)
        : 100;
    return {
      id: pkg.id,
      shortTitle: pkg.shortTitle,
      title: pkg.title,
      norms: pkg.norms,
      total: matched.length,
      released,
      readyPct: matched.length > 0 ? Math.round((released / matched.length) * 100) : 100,
      checklistPct: avgChk,
      budgetUsd: matched.reduce((s, p) => s + (Number(p.item.estimatedCostUsd) || 0), 0),
      deficitCount: matched.filter((p) => p.ctx.hasStockDeficit).length,
    };
  });

  // 6. Prioritized Bottleneck Alerts
  const bottlenecks: BottleneckAlert[] = [];

  orderRows
    .filter((r) => r.risk === 'bloqueo')
    .slice(0, 12)
    .forEach((r) => {
      bottlenecks.push({
        id: `bn-ot-${r.order.otCode}`,
        severity: 'bloqueo',
        category: r.linkedProcPending.length > 0 ? 'Ejecución × Procura' : 'Cronograma',
        tank: r.order.tank,
        codeRef: r.order.otCode,
        title: `${r.order.otCode} — ${r.order.name}`,
        detail: r.riskReason,
        actionTarget: r.linkedProcPending.length > 0 ? 'gestion_procura' : 'planificacion',
      });
    });

  procurementRows
    .filter((p) => p.risk === 'bloqueo')
    .slice(0, 10)
    .forEach((p) => {
      bottlenecks.push({
        id: `bn-proc-${p.item.id}`,
        severity: 'bloqueo',
        category: 'Procura',
        tank: p.item.tankTag,
        codeRef: p.item.code,
        title: `${p.item.code} — ${p.item.title}`,
        detail: `${p.stageShortLabel} · ${p.riskReason}`,
        actionTarget: 'gestion_procura',
      });
    });

  consumablesEval.items
    .filter((c) => c.isBelowReorderPoint || c.suggestedOrderUrgency === 'Inmediato')
    .forEach((c) => {
      bottlenecks.push({
        id: `bn-cons-${c.def.id}`,
        severity: c.isBelowReorderPoint ? 'bloqueo' : 'atencion',
        category: 'Consumibles',
        tank: 'Todos',
        codeRef: c.def.code,
        title: `${c.def.name} (${c.currentStock} ${c.def.unit})`,
        detail: `Punto de reorden: ${c.reorderPoint} ${c.def.unit}${
          c.daysOfCover30d !== null ? ` · Cobertura: ${Math.round(c.daysOfCover30d)} d` : ''
        }`,
        actionTarget: 'gestion_procura',
      });
    });

  // Sort bloqueos first
  bottlenecks.sort((a, b) => {
    if (a.severity === b.severity) return 0;
    return a.severity === 'bloqueo' ? -1 : 1;
  });

  // Global KPI totals
  const totalPlannedHh = orderRows.reduce((s, r) => s + r.order.hh, 0);
  const totalEarnedHh = orderRows.reduce((s, r) => s + r.earnedHh, 0);
  const totalExpectedHh = orderRows.reduce((s, r) => s + (r.order.hh * r.expectedPct) / 100, 0);
  const realExecutionPct = totalPlannedHh > 0 ? Math.round((totalEarnedHh / totalPlannedHh) * 100) : 0;
  const expectedExecutionPct =
    totalPlannedHh > 0 ? Math.round((totalExpectedHh / totalPlannedHh) * 100) : 0;

  const criticalConsumablesAlertCount = consumablesEval.items.filter(
    (c) => c.isBelowReorderPoint || c.suggestedOrderUrgency === 'Inmediato'
  ).length;
  const finiteCovers = consumablesEval.items
    .map((c) => c.daysOfCover30d)
    .filter((d): d is number => typeof d === 'number' && Number.isFinite(d) && d >= 0);
  const shortestCoverDays =
    finiteCovers.length > 0 ? Math.round(Math.min(...finiteCovers)) : null;

  return {
    generatedAtYmd: todayYmd,
    totalOts: orderRows.length,
    completedOts: orderRows.filter((r) => r.status === 'Completada').length,
    activeOts: orderRows.filter((r) => r.status === 'En Ejecución').length,
    scheduledOts: orderRows.filter((r) => r.status === 'Programada').length,
    overdueOts: orderRows.filter((r) => r.isOverdue).length,
    totalPlannedHh,
    totalEarnedHh,
    realExecutionPct,
    expectedExecutionPct,
    executionVariancePp: realExecutionPct - expectedExecutionPct,
    blockedOtsCount: orderRows.filter((r) => r.risk === 'bloqueo').length,
    attentionOtsCount: orderRows.filter((r) => r.risk === 'atencion').length,
    audit,
    criticalConsumablesAlertCount,
    shortestCoverDays,
    replenishmentOrders,
    consumableItems: consumablesEval.items,
    tankRows,
    phaseRows,
    orderRows,
    procurementRows,
    stageSummaries,
    packageSummaries,
    bottlenecks,
  };
}

/**
 * Generates an official controlled PDF report summarizing the live cross-audit
 * of Execution Plan vs. Procurement & Critical Consumables, following the exact
 * header, section, signature strip, and pagination standard of Reports & Minutas.
 */
export function buildRevisionPlanProcuraPdfBlob(params: {
  snapshot: PlanProcuraReviewSnapshot;
  findings?: RevisionFindingItem[];
  reviewerName?: string;
}): Blob {
  const { snapshot, reviewerName } = params;
  const findings = params.findings ?? loadRevisionFindings();

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'letter',
    compress: true,
  });

  const docCode = 'SGM-REV-PLAN-PROC-001';
  const dateLabel = snapshot.generatedAtYmd.split('-').reverse().join('/');

  const geom = drawControlledDocHeader(doc, {
    title: 'REVISIÓN INTEGRADA DE PLAN DE EJECUCIÓN Y PROCURA',
    subtitle: `${INSTITUTIONAL_META.planta} · Cruce en vivo de Órdenes de Trabajo, Suministros Normativos y Consumibles`,
    documentCode: docCode,
    revision: '00',
    issueDateLabel: dateLabel,
    compact: true,
  });

  const pagesWithHeader: number[] = [1];
  let y = geom.contentTopY;

  // 1. Resumen Ejecutivo KPIs
  y = drawControlledSectionHeading(doc, y, '1. Indicadores Consolidados de Revisión', geom.marginX, geom.usableW, {
    compact: true,
  });
  autoTable(doc, {
    startY: y,
    margin: { left: geom.marginX, right: geom.marginX },
    theme: 'grid',
    headStyles: { fillColor: [15, 61, 86], textColor: 255, fontSize: 7.5 },
    bodyStyles: { fontSize: 8, textColor: [15, 23, 42] },
    head: [[
      'Avance Ejecución (Real / Plan)',
      'Órdenes (Comp. / Ejec. / Prog.)',
      'OTs con Riesgo de Bloqueo',
      'Procura Liberada',
      'Presupuesto Comprometido',
      'Alertas Consumibles',
    ]],
    body: [[
      `${snapshot.realExecutionPct}% / ${snapshot.expectedExecutionPct}% (${snapshot.executionVariancePp >= 0 ? '+' : ''}${snapshot.executionVariancePp} pp)`,
      `${snapshot.completedOts} / ${snapshot.activeOts} / ${snapshot.scheduledOts} (Total ${snapshot.totalOts})`,
      `${snapshot.blockedOtsCount} bloqueo(s) · ${snapshot.overdueOts} vencida(s)`,
      `${snapshot.audit.releasedCount}/${snapshot.audit.totalItems} (${snapshot.audit.releasedPct}%)`,
      `$${Math.round(snapshot.audit.committedBudgetUsd).toLocaleString('es-VE')} / $${Math.round(snapshot.audit.totalBudgetUsd).toLocaleString('es-VE')}`,
      `${snapshot.criticalConsumablesAlertCount} crítica(s)${snapshot.shortestCoverDays !== null ? ` · Mín ${snapshot.shortestCoverDays} d` : ''}`,
    ]],
  });
  y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 18) + 4;

  // 2. Matriz por Tanque
  y = drawControlledSectionHeading(doc, y, '2. Semáforo Integrado por Tanque (Ejecución vs. Procura)', geom.marginX, geom.usableW, {
    compact: true,
  });
  autoTable(doc, {
    startY: y,
    margin: { left: geom.marginX, right: geom.marginX },
    theme: 'grid',
    headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 7.2 },
    bodyStyles: { fontSize: 7.2, textColor: [15, 23, 42] },
    head: [['Tanque', 'API 653', 'OTs (C/E/P)', 'HH Plan / Ganadas', 'Plan %', 'Real %', 'Var.', 'Procura Lib.', 'Bloqueos', 'Semáforo']],
    body: snapshot.tankRows.map((r) => [
      r.tank,
      r.api653Status,
      `${r.completedOts}/${r.activeOts}/${r.scheduledOts}`,
      `${Math.round(r.plannedHh)} / ${Math.round(r.earnedHh)}`,
      `${r.expectedPct}%`,
      `${r.realPct}%`,
      `${r.variancePp >= 0 ? '+' : ''}${r.variancePp} pp`,
      `${r.procReleased}/${r.procTotal}`,
      String(r.blockedOts),
      r.risk === 'bloqueo' ? 'BLOQUEO' : r.risk === 'atencion' ? 'ATENCIÓN' : 'OK',
    ]),
  });
  y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 40) + 4;

  // 3. Fases EDT
  if (y > 152) {
    doc.addPage();
    pagesWithHeader.push(doc.getNumberOfPages());
    y = drawControlledDocHeader(doc, {
      title: 'REVISIÓN INTEGRADA DE PLAN DE EJECUCIÓN Y PROCURA',
      subtitle: 'Desglose por Fases EDT y Cuellos de Botella',
      documentCode: docCode,
      revision: '00',
      issueDateLabel: dateLabel,
      compact: true,
    }).contentTopY;
  }

  y = drawControlledSectionHeading(doc, y, '3. Desempeño por Fase del Plan de Ejecución', geom.marginX, geom.usableW, {
    compact: true,
  });
  autoTable(doc, {
    startY: y,
    margin: { left: geom.marginX, right: geom.marginX },
    theme: 'grid',
    headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 7.2 },
    bodyStyles: { fontSize: 7.2, textColor: [15, 23, 42] },
    head: [['EDT', 'Fase', 'OTs', 'Comp.', 'Ejec.', 'Venc.', 'Plan %', 'Real %', 'Procura Lista %', 'Semáforo']],
    body: snapshot.phaseRows.map((p) => [
      p.edt,
      p.shortTitle,
      String(p.totalOts),
      String(p.completedOts),
      String(p.activeOts),
      String(p.overdueOts),
      `${p.expectedPct}%`,
      `${p.realPct}%`,
      `${p.procReadyPct}% (${p.procReleased}/${p.procTotal})`,
      p.risk === 'bloqueo' ? 'BLOQUEO' : p.risk === 'atencion' ? 'ATENCIÓN' : 'OK',
    ]),
  });
  y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 40) + 4;

  // 4. Cuellos de Botella Prioritarios
  if (snapshot.bottlenecks.length > 0) {
    if (y > 148) {
      doc.addPage();
      y = geom.marginX + 6;
    }
    y = drawControlledSectionHeading(doc, y, '4. Cuellos de Botella Prioritarios (Plan × Procura)', geom.marginX, geom.usableW, {
      compact: true,
    });
    autoTable(doc, {
      startY: y,
      margin: { left: geom.marginX, right: geom.marginX },
      theme: 'grid',
      headStyles: { fillColor: [153, 27, 27], textColor: 255, fontSize: 7.2 },
      bodyStyles: { fontSize: 7.0, textColor: [15, 23, 42] },
      head: [['Nivel', 'Categoría', 'Tanque', 'Código', 'Descripción', 'Motivo / Alerta']],
      body: snapshot.bottlenecks.slice(0, 18).map((b) => [
        b.severity === 'bloqueo' ? 'BLOQUEO' : 'ATENCIÓN',
        b.category,
        b.tank,
        b.codeRef,
        b.title,
        b.detail,
      ]),
    });
    y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 40) + 4;
  }

  // 5. Acuerdos / Hallazgos de Revisión
  if (findings.length > 0) {
    if (y > 148) {
      doc.addPage();
      y = geom.marginX + 6;
    }
    y = drawControlledSectionHeading(doc, y, '5. Minuta de Hallazgos y Compromisos de Revisión', geom.marginX, geom.usableW, {
      compact: true,
    });
    autoTable(doc, {
      startY: y,
      margin: { left: geom.marginX, right: geom.marginX },
      theme: 'grid',
      headStyles: { fillColor: [15, 61, 86], textColor: 255, fontSize: 7.2 },
      bodyStyles: { fontSize: 7.0, textColor: [15, 23, 42] },
      head: [['Tipo', 'Tanque', 'Hallazgo', 'Acción Correctiva', 'Responsable', 'Compromiso', 'Estado']],
      body: findings.map((f) => [
        f.tipo,
        f.tanque,
        f.descripcion,
        f.accionCorrectiva,
        f.responsable || '-',
        f.fechaCompromiso || '-',
        f.estado,
      ]),
    });
    y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 32) + 6;
  }

  if (y > geom.pageH - 46) {
    doc.addPage();
    y = geom.marginX + 6;
  }

  drawControlledSignatureStrip(doc, y, geom.marginX, geom.usableW, [
    {
      label: 'Elaborado / Revisado Por',
      name: reviewerName || INSTITUTIONAL_META.planificador,
      role: 'Planificación y Control',
      organization: INSTITUTIONAL_META.empresa,
    },
    {
      label: 'Validado Por',
      name: INSTITUTIONAL_META.residente,
      role: 'Ingeniero Residente',
      organization: INSTITUTIONAL_META.empresa,
    },
    {
      label: 'Aprobado Por',
      name: 'Coordinación de Procura',
      role: 'Suministros / Almacén',
      organization: INSTITUTIONAL_META.empresa,
    },
  ], { boxH: 22 });

  stampControlledDocPaginationAndFooter(doc, {
    geom,
    documentCode: docCode,
    revision: '00',
    dateLabel,
    pageNumbersWithHeader: pagesWithHeader,
  });

  return doc.output('blob');
}
