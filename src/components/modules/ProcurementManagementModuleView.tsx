import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Building2,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardEdit,
  DollarSign,
  FileSpreadsheet,
  FileText,
  FolderArchive,
  GitCompare,
  Layers,
  PackageCheck,
  PackagePlus,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingCart,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import {
  INSTITUTIONAL_META,
  PHASE_GROUPS,
  PhaseId,
  TankId,
  WORK_ORDERS,
  WorkOrder,
  diffDaysYmd,
} from '../../data/activitiesData';
import { FieldStateMap, getOrderStatus } from '../../types/fieldState';
import {
  CRITICAL_CONSUMABLES,
  EvaluatedConsumableStatus,
  ReplenishmentOrderRecord,
  evaluateConsumablesInventory,
  loadBitacoraConsumptionLogs,
  loadConsumablesConfig,
  loadReplenishmentOrders,
  saveReplenishmentOrders,
} from '../../utils/consumablesInventory';
import {
  TankApi653EvaluationsMap,
  loadTankApi653Evaluations,
} from '../../utils/api653SystemIntegration';
import {
  NormativeProcurementItem,
  PROCUREMENT_PACKAGES,
  PROCUREMENT_STAGES,
  ProcurementDisciplinePackageId,
  ProcurementLifecycleStage,
  ProcurementPriority,
  SystemDetectedProcurementAlert,
  buildProcurementMatrixPdfBlob,
  evaluateSystemProcurementNeeds,
  loadNormativeProcurementItems,
  resetNormativeProcurementToZero,
  resolveNormativeItemSystemContext,
  restoreDefaultNormativeProcurements,
  saveNormativeProcurementItems,
  saveProcurementMatrixToArchiver,
} from '../../utils/procurementNormativeEngine';
import {
  buildProcurementConsolidatedXlsxBlob,
  buildXlsxExportFileName,
} from '../../utils/procurementXlsxExport';
import {
  ProcurementLeadTimeScatterPanel,
  resolveItemEstimatedLeadTimeDays,
} from './ProcurementLeadTimeScatterPanel';

interface ProcurementManagementModuleViewProps {
  workOrders?: WorkOrder[];
  fieldStateMap?: FieldStateMap;
  inventoryEval?: ReturnType<typeof evaluateConsumablesInventory>;
  tankApi653Evaluations?: TankApi653EvaluationsMap;
  programEpoch?: number;
  onReceiveRestock?: (consumableId: string, addedQty: number) => void;
  onUpdateReorderPoint?: (consumableId: string, nextReorderPoint: number) => void;
  onOpenPurchaseOrders?: () => void;
}

type ProcuraHubTab = 'variables' | 'comparativa' | 'proveedores' | 'brechas';

function triggerDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1200);
}

export function ProcurementManagementModuleView({
  workOrders = WORK_ORDERS,
  fieldStateMap = {},
  inventoryEval,
  tankApi653Evaluations,
  programEpoch = 0,
  onReceiveRestock,
  onUpdateReorderPoint,
  onOpenPurchaseOrders,
}: ProcurementManagementModuleViewProps) {
  const todayYmd = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const fallbackConsumablesEval = useMemo(() => {
    if (inventoryEval) return inventoryEval;
    return evaluateConsumablesInventory({
      configMap: loadConsumablesConfig(),
      logEntries: loadBitacoraConsumptionLogs(),
      workOrders,
      fieldStateMap,
      todayYmd,
    });
  }, [inventoryEval, workOrders, fieldStateMap, todayYmd]);

  const effectiveTankApi653 = useMemo(
    () => tankApi653Evaluations ?? loadTankApi653Evaluations(),
    [tankApi653Evaluations]
  );

  const [activeTab, setActiveTab] = useState<ProcuraHubTab>('variables');
  const [items, setItems] = useState<NormativeProcurementItem[]>(
    loadNormativeProcurementItems
  );
  const [replenishmentOrders, setReplenishmentOrders] = useState<ReplenishmentOrderRecord[]>(
    loadReplenishmentOrders
  );
  const [pkgFilter, setPkgFilter] = useState<'all' | ProcurementDisciplinePackageId>('all');
  const [stageFilter, setStageFilter] = useState<'all' | ProcurementLifecycleStage>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedItemId, setExpandedItemId] = useState<string | null>(null);
  const [confirmZeroReset, setConfirmZeroReset] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [toast, setToast] = useState<{ tone: 'success' | 'info' | 'warning'; text: string } | null>(
    null
  );
  const [qtyDraftByConsumable, setQtyDraftByConsumable] = useState<Record<string, number>>({});
  const [isExportingXlsx, setIsExportingXlsx] = useState(false);

  // New requisition form state
  const [newTitle, setNewTitle] = useState('');
  const [newPackageId, setNewPackageId] =
    useState<ProcurementDisciplinePackageId>('aceros_mtr');
  const [newPhase, setNewPhase] = useState<PhaseId>('FASE_III');
  const [newTank, setNewTank] = useState<TankId | 'Todos'>(INSTITUTIONAL_META.tanques[0]);
  const [newPriority, setNewPriority] = useState<ProcurementPriority>('Alta');
  const [newQty, setNewQty] = useState('1');
  const [newUnit, setNewUnit] = useState('Lote');
  const [newCostUsd, setNewCostUsd] = useState('1500');
  const [newConsumableId, setNewConsumableId] = useState('');
  const [newManualStock, setNewManualStock] = useState('0');
  const [newSupplier, setNewSupplier] = useState('');
  const [newLinkedOts, setNewLinkedOts] = useState('');
  const [newNorms, setNewNorms] = useState('');
  const [newNotes, setNewNotes] = useState('');

  useEffect(() => {
    if (programEpoch > 0) {
      setItems(loadNormativeProcurementItems());
      setReplenishmentOrders(loadReplenishmentOrders());
    }
  }, [programEpoch]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(t);
  }, [toast]);

  const updateItems = useCallback(
    (updater: (prev: NormativeProcurementItem[]) => NormativeProcurementItem[]) => {
      setItems((prev) => {
        const next = updater(prev);
        saveNormativeProcurementItems(next);
        return next;
      });
    },
    []
  );

  const audit = useMemo(
    () =>
      evaluateSystemProcurementNeeds({
        items,
        workOrders,
        fieldStateMap,
        consumablesEval: fallbackConsumablesEval,
        tankApi653Evaluations: effectiveTankApi653,
      }),
    [items, workOrders, fieldStateMap, fallbackConsumablesEval, effectiveTankApi653]
  );

  const systemCtxByItemId = useMemo(() => {
    const map = new Map<string, ReturnType<typeof resolveNormativeItemSystemContext>>();
    items.forEach((item) => {
      map.set(
        item.id,
        resolveNormativeItemSystemContext({
          item,
          workOrders,
          fieldStateMap,
          consumablesEval: fallbackConsumablesEval,
          tankApi653Evaluations: effectiveTankApi653,
        })
      );
    });
    return map;
  }, [items, workOrders, fieldStateMap, fallbackConsumablesEval, effectiveTankApi653]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (pkgFilter !== 'all' && item.packageId !== pkgFilter) return false;
      if (stageFilter !== 'all' && item.stage !== stageFilter) return false;
      if (!q) return true;
      return (
        item.code.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.normaRefs.toLowerCase().includes(q) ||
        item.supplierName.toLowerCase().includes(q) ||
        item.ocNumber.toLowerCase().includes(q) ||
        item.linkedOts.toLowerCase().includes(q)
      );
    });
  }, [items, pkgFilter, stageFilter, searchQuery]);

  // Linked Purchase Orders per consumable
  const openOcsByConsumable = useMemo(() => {
    const map = new Map<string, ReplenishmentOrderRecord[]>();
    replenishmentOrders.forEach((oc) => {
      const list = map.get(oc.consumableId) ?? [];
      list.push(oc);
      map.set(oc.consumableId, list);
    });
    return map;
  }, [replenishmentOrders]);

  // Supplier tracking summary built from real normative items & OCs
  const supplierSummaryRows = useMemo(() => {
    const map = new Map<
      string,
      {
        supplierName: string;
        items: NormativeProcurementItem[];
        totalUsd: number;
        ocCount: number;
        releasedCount: number;
        qaPctAvg: number;
        nearestTargetDate: string;
      }
    >();

    items.forEach((item) => {
      const key = (item.supplierName || 'Por Adjudicar (ISO Cl. 8.4.1)').trim();
      const existing = map.get(key) ?? {
        supplierName: key,
        items: [],
        totalUsd: 0,
        ocCount: 0,
        releasedCount: 0,
        qaPctAvg: 0,
        nearestTargetDate: item.targetDateYmd || '—',
      };
      existing.items.push(item);
      existing.totalUsd += Math.max(0, Number(item.estimatedCostUsd) || 0);
      if (item.ocNumber.trim() || item.stage === 'oc_emitida') existing.ocCount += 1;
      if (item.stage === 'liberada_obra') existing.releasedCount += 1;
      if (
        item.targetDateYmd &&
        (existing.nearestTargetDate === '—' || item.targetDateYmd < existing.nearestTargetDate)
      ) {
        existing.nearestTargetDate = item.targetDateYmd;
      }
      map.set(key, existing);
    });

    return Array.from(map.values())
      .map((row) => {
        const totalChk = row.items.reduce((s, i) => s + i.checklist.length, 0);
        const doneChk = row.items.reduce(
          (s, i) => s + i.checklist.filter((c) => c.done).length,
          0
        );
        return {
          ...row,
          qaPctAvg: totalChk > 0 ? Math.round((doneChk / totalChk) * 100) : 0,
        };
      })
      .sort((a, b) => b.totalUsd - a.totalUsd);
  }, [items]);

  const supplyGapCount = useMemo(() => {
    return items.filter((item) => {
      if (item.stage === 'liberada_obra') return false;
      const explicitCodes = new Set(
        (item.linkedOts.match(/OT-\d{4}-P\d{2}/gi) ?? []).map((s) => s.toUpperCase())
      );
      const matched =
        explicitCodes.size > 0
          ? workOrders.filter((wo) => explicitCodes.has(wo.otCode.toUpperCase()))
          : workOrders.filter(
              (wo) =>
                (item.tankTag === 'Todos' || wo.tank === item.tankTag) &&
                wo.phaseId === item.phaseId
            );
      const open = matched.filter(
        (wo) => getOrderStatus(fieldStateMap[wo.otCode]) !== 'Completada'
      );
      const nearest = (open.length > 0 ? open : matched).sort((a, b) =>
        a.endDate.localeCompare(b.endDate)
      )[0];
      const dueDate = nearest?.endDate || item.targetDateYmd || todayYmd;
      const daysToDue = diffDaysYmd(todayYmd, dueDate);
      const leadDays = resolveItemEstimatedLeadTimeDays(item).days;
      return leadDays > daysToDue;
    }).length;
  }, [items, workOrders, fieldStateMap, todayYmd]);

  const handlePatchItem = useCallback(
    (itemId: string, patch: Partial<NormativeProcurementItem>) => {
      updateItems((prev) =>
        prev.map((item) =>
          item.id === itemId
            ? { ...item, ...patch, updatedAtIso: new Date().toISOString() }
            : item
        )
      );
    },
    [updateItems]
  );

  const handleToggleChecklist = useCallback(
    (itemId: string, checkId: string) => {
      updateItems((prev) =>
        prev.map((item) => {
          if (item.id !== itemId) return item;
          return {
            ...item,
            checklist: item.checklist.map((c) =>
              c.id === checkId ? { ...c, done: !c.done } : c
            ),
            updatedAtIso: new Date().toISOString(),
          };
        })
      );
    },
    [updateItems]
  );

  const handleEmitLinkedPurchaseOrder = useCallback(
    (item: NormativeProcurementItem) => {
      const ctx = systemCtxByItemId.get(item.id);
      const linkedDef = ctx?.linkedConsumable?.def ?? CRITICAL_CONSUMABLES[0];
      const seq = String(replenishmentOrders.length + 1).padStart(3, '0');
      const ocCode = item.ocNumber.trim() || `${item.code}-OC-${seq}`;
      const qtyToOrder = Math.max(
        1,
        Math.round((ctx?.netRequiredQty && ctx.netRequiredQty > 0 ? ctx.netRequiredQty : item.quantity) || 1)
      );

      const newOc: ReplenishmentOrderRecord = {
        id: `REP-PRO-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        ocCode,
        consumableId: item.linkedConsumableId || linkedDef.id,
        consumableCode: item.code,
        consumableName: item.title,
        unit: item.unit,
        orderedQty: qtyToOrder,
        avgDailyBurn30d: ctx?.linkedConsumable?.avgDailyBurn30d ?? 0,
        suggestedOrderDateYmd: item.targetDateYmd || todayYmd,
        stockoutDateYmd: ctx?.linkedConsumable?.stockoutDateYmd ?? null,
        status: 'Emitida',
        createdAt: new Date().toISOString(),
      };

      const nextOrders = [newOc, ...replenishmentOrders];
      setReplenishmentOrders(nextOrders);
      saveReplenishmentOrders(nextOrders);

      handlePatchItem(item.id, {
        ocNumber: ocCode,
        stage: item.stage === 'solped' || item.stage === 'cotizacion' ? 'oc_emitida' : item.stage,
      });

      setToast({
        tone: 'success',
        text: `Orden de Compra ${ocCode} emitida y enlazada al módulo Órdenes de Compra (${qtyToOrder} ${item.unit}).`,
      });
    },
    [handlePatchItem, replenishmentOrders, systemCtxByItemId, todayYmd]
  );

  const handleAutomatedApi653Replenishment = useCallback(
    (statusItem: EvaluatedConsumableStatus) => {
      const chosenQty = Math.max(
        1,
        Math.round(
          qtyDraftByConsumable[statusItem.def.id] ??
            (statusItem.suggestedOrderQty > 0
              ? statusItem.suggestedOrderQty
              : statusItem.def.recommendedOrderQty)
        )
      );
      const seq = String(replenishmentOrders.length + 1).padStart(3, '0');
      const ocCode = `${statusItem.def.linkedOcCode}-API653-${seq}`;

      // 1. Create OC in Órdenes de Compra storage
      const newOc: ReplenishmentOrderRecord = {
        id: `REP-653-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        ocCode,
        consumableId: statusItem.def.id,
        consumableCode: statusItem.def.code,
        consumableName: statusItem.def.name,
        unit: statusItem.def.unit,
        orderedQty: chosenQty,
        avgDailyBurn30d: statusItem.avgDailyBurn30d,
        suggestedOrderDateYmd: statusItem.suggestedOrderDateYmd ?? todayYmd,
        stockoutDateYmd: statusItem.stockoutDateYmd,
        status: 'Emitida',
        createdAt: new Date().toISOString(),
      };
      const nextOrders = [newOc, ...replenishmentOrders];
      setReplenishmentOrders(nextOrders);
      saveReplenishmentOrders(nextOrders);

      // 2. Create or update linked Normative Procurement item
      const isWelding =
        statusItem.def.category === 'Electrodos' ||
        statusItem.def.category === 'Discos de Desbaste';
      const pkgId: ProcurementDisciplinePackageId = isWelding
        ? 'soldadura_consumibles'
        : 'sellos_recubrimiento';
      const pkg = PROCUREMENT_PACKAGES.find((p) => p.id === pkgId) ?? PROCUREMENT_PACKAGES[3];

      const existingIdx = items.findIndex(
        (it) => it.linkedConsumableId === statusItem.def.id && it.stage !== 'liberada_obra'
      );

      if (existingIdx >= 0) {
        updateItems((prev) =>
          prev.map((it, idx) =>
            idx === existingIdx
              ? {
                  ...it,
                  quantity: chosenQty,
                  ocNumber: ocCode,
                  stage: 'oc_emitida',
                  updatedAtIso: new Date().toISOString(),
                }
              : it
          )
        );
      } else {
        const procSeq = String(items.length + 1).padStart(3, '0');
        const created: NormativeProcurementItem = {
          id: `proc-api653-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          code: `PRO-653-${procSeq}`,
          packageId: pkg.id,
          title: `Reposición API 653: ${statusItem.def.name}`,
          description: `Solicitud automatizada por comparativa de existencia (${statusItem.currentStock} ${statusItem.def.unit} disp. vs punto pedido ${statusItem.reorderPoint} ${statusItem.def.unit}).`,
          phaseId: isWelding ? 'FASE_III' : 'FASE_V',
          tankTag: 'Todos',
          linkedOts: statusItem.def.linkedOcCode,
          normaRefs: pkg.norms,
          quantity: chosenQty,
          unit: statusItem.def.unit,
          estimatedCostUsd: Math.round(chosenQty * 18),
          priority: statusItem.isBelowReorderPoint ? 'Crítica' : 'Alta',
          stage: 'oc_emitida',
          supplierName: 'Proveedor Homologado API 653 / ISO 8.4.1',
          ocNumber: ocCode,
          targetDateYmd: statusItem.suggestedOrderDateYmd ?? todayYmd,
          deliveryLocation: isWelding ? 'Termo Horno 120-150°C' : 'Almacén Obra',
          qaRequirements: pkg.mandatoryDocs,
          preservationSpec: pkg.preservationRule,
          checklist: [
            { id: `chk-${Date.now()}-1`, label: pkg.mandatoryDocs.slice(0, 75), done: false },
            { id: `chk-${Date.now()}-2`, label: pkg.preservationRule.slice(0, 75), done: false },
            { id: `chk-${Date.now()}-3`, label: pkg.holdPointNote.slice(0, 75), done: false },
          ],
          notes: `Reposición automatizada generada desde Comparativa Real vs. Consumibles (OC ${ocCode}).`,
          linkedConsumableId: statusItem.def.id,
          isCustom: true,
          updatedAtIso: new Date().toISOString(),
        };
        updateItems((prev) => [created, ...prev]);
      }

      setToast({
        tone: 'success',
        text: `Solicitud API 653 generada: ${ocCode} por ${chosenQty} ${statusItem.def.unit} (enlazada con Órdenes de Compra).`,
      });
    },
    [items, qtyDraftByConsumable, replenishmentOrders, todayYmd, updateItems]
  );

  const handleSyncAlertToRequisition = useCallback(
    (alert: SystemDetectedProcurementAlert) => {
      const pkg =
        PROCUREMENT_PACKAGES.find((p) => p.id === alert.suggestedPackageId) ??
        PROCUREMENT_PACKAGES[0];
      const seq = String(items.length + 1).padStart(3, '0');
      const created: NormativeProcurementItem = {
        id: `proc-alert-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        code: `PRO-653-${seq}`,
        packageId: pkg.id,
        title: alert.title,
        description: alert.detail,
        phaseId: alert.suggestedPhaseId,
        tankTag: alert.suggestedTank,
        linkedOts: alert.suggestedLinkedOts,
        normaRefs: alert.normaRef,
        quantity: alert.suggestedQuantity,
        unit: alert.suggestedUnit,
        estimatedCostUsd: alert.suggestedCostUsd,
        priority: alert.severity === 'critica' ? 'Crítica' : 'Alta',
        stage: 'solped',
        supplierName: 'Por adjudicar (Evaluación ISO 8.4.1)',
        ocNumber: '',
        targetDateYmd: todayYmd,
        deliveryLocation: 'Almacén Obra',
        qaRequirements: pkg.mandatoryDocs,
        preservationSpec: pkg.preservationRule,
        checklist: [
          { id: `chk-${Date.now()}-1`, label: pkg.mandatoryDocs.slice(0, 75), done: false },
          { id: `chk-${Date.now()}-2`, label: pkg.preservationRule.slice(0, 75), done: false },
          { id: `chk-${Date.now()}-3`, label: pkg.holdPointNote.slice(0, 75), done: false },
        ],
        notes: `Generado desde alerta ${alert.sourceModule}: ${alert.detail}`,
        linkedConsumableId: alert.suggestedConsumableId,
        manualStockAvailable: 0,
        isCustom: true,
        updatedAtIso: new Date().toISOString(),
      };
      updateItems((prev) => [created, ...prev]);
      setExpandedItemId(created.id);
      setToast({
        tone: 'success',
        text: `Requisición ${created.code} creada desde alerta de ${alert.sourceModule}.`,
      });
    },
    [items.length, todayYmd, updateItems]
  );

  const handleCreateCustomRequisition = (e: FormEvent) => {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title) return;
    const pkg =
      PROCUREMENT_PACKAGES.find((p) => p.id === newPackageId) ?? PROCUREMENT_PACKAGES[0];
    const seq = String(items.length + 1).padStart(3, '0');
    const created: NormativeProcurementItem = {
      id: `proc-new-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      code: `PRO-653-${seq}`,
      packageId: pkg.id,
      title,
      description: newNotes.trim() || `${pkg.shortTitle} · ${pkg.mandatoryDocs}`,
      phaseId: newPhase,
      tankTag: newTank,
      linkedOts: newLinkedOts.trim() || `OT-${newTank === 'Todos' ? 'GENERAL' : newTank}`,
      normaRefs: newNorms.trim() || pkg.norms,
      quantity: Math.max(1, Number(newQty) || 1),
      unit: newUnit.trim() || 'Lote',
      estimatedCostUsd: Math.max(0, Number(newCostUsd) || 0),
      priority: newPriority,
      stage: 'solped',
      supplierName: newSupplier.trim() || 'Por adjudicar (ISO Cl. 8.4.1)',
      ocNumber: '',
      targetDateYmd: todayYmd,
      deliveryLocation: 'Almacén Obra',
      qaRequirements: pkg.mandatoryDocs,
      preservationSpec: pkg.preservationRule,
      checklist: [
        { id: `chk-${Date.now()}-1`, label: pkg.mandatoryDocs.slice(0, 75), done: false },
        { id: `chk-${Date.now()}-2`, label: pkg.preservationRule.slice(0, 75), done: false },
        { id: `chk-${Date.now()}-3`, label: pkg.holdPointNote.slice(0, 75), done: false },
      ],
      notes: newNotes.trim() || 'Registro nuevo creado en Gestión de Procura.',
      linkedConsumableId: newConsumableId || undefined,
      manualStockAvailable: newConsumableId ? undefined : Math.max(0, Number(newManualStock) || 0),
      isCustom: true,
      updatedAtIso: new Date().toISOString(),
    };
    updateItems((prev) => [created, ...prev]);
    setExpandedItemId(created.id);
    setShowCreateModal(false);
    setNewTitle('');
    setNewSupplier('');
    setNewNotes('');
    setToast({
      tone: 'success',
      text: `Registro ${created.code} creado y enlazado al inventario del sistema.`,
    });
  };

  return (
    <div className="sgm-page-stack">
      {/* Header Summary & System Link Strip */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 sm:text-base">
              Gestión de Procura Normativa Vinculada a Órdenes de Compra
            </h3>
            <p className="mt-0.5 text-xs text-slate-600">
              Edición integral de variables de insumos, seguimiento de proveedores ISO 9001 Cl. 8.4 y comparativa en tiempo real contra consumibles API 653.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenPurchaseOrders && (
              <button
                type="button"
                onClick={onOpenPurchaseOrders}
                className="sgm-btn-secondary border-sky-300 bg-sky-50 text-sky-900 hover:bg-sky-100"
              >
                <ShoppingCart className="h-3.5 w-3.5" />
                <span>Ver Órdenes de Compra ({replenishmentOrders.length})</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="sgm-btn-primary"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Nuevo Registro</span>
            </button>
          </div>
        </div>

        {/* Clean 4-column KPI Strip */}
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Ítems Procura / Liberados
            </div>
            <div className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
              {audit.releasedCount} / {audit.totalItems} ({audit.releasedPct}%)
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Déficit Real de Stock
            </div>
            <div
              className={`mt-1 font-mono text-lg font-bold tabular-nums ${
                audit.itemsWithStockDeficit > 0 ? 'text-rose-700' : 'text-emerald-700'
              }`}
            >
              {audit.itemsWithStockDeficit} ítems · {fallbackConsumablesEval.belowReorderItems.length} cons. bajos
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Comprometido en OC / Total
            </div>
            <div className="mt-1 font-mono text-lg font-bold text-sky-700 tabular-nums">
              ${audit.committedBudgetUsd.toLocaleString('en-US')} / $
              {audit.totalBudgetUsd.toLocaleString('en-US')}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Cumplimiento QA/QC ISO 8.4
            </div>
            <div className="mt-1 font-mono text-lg font-bold text-emerald-700 tabular-nums">
              {audit.compliancePct}% ({audit.checklistDone}/{audit.checklistTotal})
            </div>
          </div>
        </div>

        {/* Sub-navigation Tabs & Exports */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
          <div className="flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setActiveTab('variables')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition-colors ${
                activeTab === 'variables'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ClipboardEdit className="h-3.5 w-3.5" />
              <span>Variables e Insumos ({items.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('comparativa')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition-colors ${
                activeTab === 'comparativa'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <GitCompare className="h-3.5 w-3.5" />
              <span>
                Comparativa vs. Consumibles ({fallbackConsumablesEval.belowReorderItems.length} alertas)
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('proveedores')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition-colors ${
                activeTab === 'proveedores'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Truck className="h-3.5 w-3.5" />
              <span>Seguimiento Proveedores ({supplierSummaryRows.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('brechas')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition-colors ${
                activeTab === 'brechas'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarClock className="h-3.5 w-3.5 text-rose-700" />
              <span>Dispersión OT vs. Entrega</span>
              {supplyGapCount > 0 && (
                <span className="inline-flex h-4 min-w-4 items-center justify-center rounded bg-rose-600 px-1 font-mono text-[10px] font-bold text-white">
                  {supplyGapCount}
                </span>
              )}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                triggerDownload(
                  buildProcurementMatrixPdfBlob(items, audit),
                  `Gestion_Procura_API653_${todayYmd}.pdf`
                )
              }
              className="sgm-btn-secondary py-1.5"
            >
              <FileText className="h-3.5 w-3.5 text-rose-700" />
              <span>PDF</span>
            </button>
            <button
              type="button"
              disabled={isExportingXlsx}
              onClick={async () => {
                if (isExportingXlsx) return;
                setIsExportingXlsx(true);
                try {
                  const fileName = buildXlsxExportFileName(todayYmd);
                  const xlsxBlob = await buildProcurementConsolidatedXlsxBlob({
                    items,
                    audit,
                    inventoryEval: fallbackConsumablesEval,
                    supplierRows: supplierSummaryRows,
                    replenishmentOrders,
                  });
                  triggerDownload(xlsxBlob, fileName);
                  setToast({
                    tone: 'success',
                    text: `Resumen consolidado exportado en Excel (.xlsx): ${fileName} (5 hojas normativas).`,
                  });
                } catch {
                  setToast({
                    tone: 'warning',
                    text: 'No se pudo generar el libro Excel (.xlsx). Intente nuevamente.',
                  });
                } finally {
                  setIsExportingXlsx(false);
                }
              }}
              title="Exportar resumen consolidado de consumibles, proveedores y alertas de reposición en formato Excel (.xlsx)"
              className="sgm-btn-secondary py-1.5 disabled:opacity-60"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
              <span>{isExportingXlsx ? 'Generando .xlsx...' : 'Excel (.xlsx)'}</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                const fileName = buildXlsxExportFileName(todayYmd);
                const xlsxBlob = await buildProcurementConsolidatedXlsxBlob({
                  items,
                  audit,
                  inventoryEval: fallbackConsumablesEval,
                  supplierRows: supplierSummaryRows,
                  replenishmentOrders,
                });
                await saveProcurementMatrixToArchiver(items, audit, {
                  blob: xlsxBlob,
                  fileName,
                  extension: 'XLSX',
                  mimeType:
                    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                  notes: `Consolidado Excel (.xlsx) de Consumibles (${fallbackConsumablesEval.items.length}), Proveedores (${supplierSummaryRows.length}) y Alertas (${audit.detectedAlerts.length}).`,
                });
                setToast({
                  tone: 'success',
                  text: `Consolidado .xlsx y PDF respaldados en Archivador Global (${fileName}).`,
                });
              }}
              className="sgm-btn-secondary py-1.5"
            >
              <FolderArchive className="h-3.5 w-3.5 text-sky-700" />
              <span>Archivador</span>
            </button>
          </div>
        </div>
      </section>

      {toast && (
        <div
          className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-xs font-semibold ${
            toast.tone === 'success'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
              : toast.tone === 'warning'
                ? 'border-amber-300 bg-amber-50 text-amber-900'
                : 'border-sky-300 bg-sky-50 text-sky-900'
          }`}
        >
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Cerrar aviso"
            className="rounded p-1 hover:bg-black/5"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Automated System Alerts Strip */}
      {audit.detectedAlerts.length > 0 && (
        <section className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-950">
              <AlertTriangle className="h-4 w-4 text-amber-700" />
              <span>
                Brechas Detectadas en Tiempo Real ({audit.detectedAlerts.length}) — Bitácora, Calculadora API 653 y OT Activas
              </span>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {audit.detectedAlerts.slice(0, 4).map((al) => (
              <div
                key={al.id}
                className="flex flex-col justify-between gap-2 rounded-lg border border-amber-200 bg-white p-3 text-xs"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 font-bold text-slate-900">
                    <span>{al.title}</span>
                    <span className="font-mono text-[11px] text-amber-800">{al.sourceModule}</span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-600">{al.detail}</p>
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
                  <span className="font-mono text-[10px] text-slate-500">{al.normaRef}</span>
                  <button
                    type="button"
                    onClick={() => handleSyncAlertToRequisition(al)}
                    className="inline-flex items-center gap-1 rounded-md bg-amber-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-amber-700"
                  >
                    <Plus className="h-3 w-3" />
                    Crear Requisición API 653
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* TAB 1: VARIABLES & REQUISITIONS MATRIX */}
      {activeTab === 'variables' && (
        <section className="space-y-4">
          {/* Search + Filters + Clean Start Controls */}
          <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <div className="relative min-w-[220px] flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar por código, insumo, proveedor, OC, norma u OT..."
                  className="sgm-input pl-8"
                />
              </div>
              <select
                value={pkgFilter}
                onChange={(e) =>
                  setPkgFilter(e.target.value as 'all' | ProcurementDisciplinePackageId)
                }
                aria-label="Filtrar por paquete normativo"
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
              >
                <option value="all">Todos los Paquetes</option>
                {PROCUREMENT_PACKAGES.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.shortTitle}
                  </option>
                ))}
              </select>
              <select
                value={stageFilter}
                onChange={(e) =>
                  setStageFilter(e.target.value as 'all' | ProcurementLifecycleStage)
                }
                aria-label="Filtrar por etapa"
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
              >
                <option value="all">Todas las Etapas</option>
                {PROCUREMENT_STAGES.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.shortLabel}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!confirmZeroReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmZeroReset(true)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Comenzar en Cero</span>
                </button>
              ) : (
                <div className="flex items-center gap-1.5 rounded-md border border-rose-400 bg-rose-50 px-2.5 py-1">
                  <span className="text-[11px] font-bold text-rose-900">¿Limpiar matriz?</span>
                  <button
                    type="button"
                    onClick={() => {
                      setItems(resetNormativeProcurementToZero());
                      setConfirmZeroReset(false);
                      setExpandedItemId(null);
                      setToast({
                        tone: 'info',
                        text: 'Matriz reiniciada en cero. Use "Nuevo Registro" para iniciar desde cero.',
                      });
                    }}
                    className="rounded bg-rose-700 px-2 py-0.5 text-[11px] font-bold text-white hover:bg-rose-800"
                  >
                    Confirmar
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmZeroReset(false)}
                    className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700"
                  >
                    Cancelar
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  const restored = restoreDefaultNormativeProcurements();
                  setItems(restored);
                  setToast({
                    tone: 'info',
                    text: `Guía base API 653 cargada (${restored.length} requisiciones normativas).`,
                  });
                }}
                className="sgm-btn-secondary py-1.5"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Cargar Guía Base</span>
              </button>
            </div>
          </div>

          {filteredItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
              <Layers className="mx-auto h-8 w-8 text-slate-400" />
              <h4 className="mt-2 text-sm font-bold text-slate-900">
                Sin registros en la matriz de procura
              </h4>
              <p className="mt-1 text-xs text-slate-600">
                Cree un nuevo registro de insumo para enlazarlo con existencias reales y Órdenes de Compra, o cargue la guía base API 653.
              </p>
              <div className="mt-4 flex justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(true)}
                  className="sgm-btn-primary"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Crear Primer Registro</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredItems.map((item) => {
                const isExpanded = expandedItemId === item.id;
                const ctx = systemCtxByItemId.get(item.id);
                const doneChecks = item.checklist.filter((c) => c.done).length;
                const stageMeta = PROCUREMENT_STAGES.find((s) => s.id === item.stage);
                return (
                  <div
                    key={item.id}
                    className="overflow-hidden rounded-xl border border-slate-200 bg-white"
                  >
                    <div className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono font-bold text-sky-700">{item.code}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.tankTag}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.phaseId}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-semibold ${
                              item.priority === 'Crítica'
                                ? 'text-rose-700'
                                : item.priority === 'Alta'
                                  ? 'text-amber-700'
                                  : 'text-slate-600'
                            }`}
                          >
                            Prioridad {item.priority}
                          </span>
                          {item.ocNumber && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono font-semibold text-emerald-700">
                                {item.ocNumber}
                              </span>
                            </>
                          )}
                        </div>

                        <h4 className="text-sm font-bold text-slate-900">{item.title}</h4>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 tabular-nums">
                          <span>
                            Requerido: <strong className="text-slate-900">{item.quantity} {item.unit}</strong>
                          </span>
                          <span>
                            Disponible:{' '}
                            <strong
                              className={
                                ctx?.hasStockDeficit ? 'text-rose-700' : 'text-emerald-700'
                              }
                            >
                              {ctx?.availableStock ?? 0} {item.unit}
                            </strong>{' '}
                            ({ctx?.stockSourceLabel ?? 'Obra'})
                          </span>
                          <span>
                            Proveedor: <strong className="text-slate-800">{item.supplierName}</strong>
                          </span>
                          <span>
                            QA: <strong className="font-mono">{doneChecks}/{item.checklist.length}</strong>
                          </span>
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <select
                          value={item.stage}
                          onChange={(e) =>
                            handlePatchItem(item.id, {
                              stage: e.target.value as ProcurementLifecycleStage,
                            })
                          }
                          aria-label={`Etapa de ${item.code}`}
                          className="rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800"
                        >
                          {PROCUREMENT_STAGES.map((st) => (
                            <option key={st.id} value={st.id}>
                              {st.shortLabel}
                            </option>
                          ))}
                        </select>

                        {!item.ocNumber && (
                          <button
                            type="button"
                            onClick={() => handleEmitLinkedPurchaseOrder(item)}
                            className="inline-flex items-center gap-1 rounded-md bg-emerald-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                          >
                            <ShoppingCart className="h-3.5 w-3.5" />
                            <span>Emitir OC</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => setExpandedItemId(isExpanded ? null : item.id)}
                          className="sgm-btn-secondary py-1.5"
                        >
                          {isExpanded ? (
                            <>
                              <ChevronUp className="h-3.5 w-3.5" />
                              <span>Cerrar Editor</span>
                            </>
                          ) : (
                            <>
                              <ChevronDown className="h-3.5 w-3.5" />
                              <span>Editar Variables ({stageMeta?.shortLabel})</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="border-t border-slate-200 bg-slate-50/70 p-4 sm:p-5">
                        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                          {/* Left 7 cols: Full Variable Editor */}
                          <div className="space-y-3 lg:col-span-7">
                            <div className="flex items-center justify-between">
                              <h5 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                                Panel de Edición de Variables de Procura
                              </h5>
                              <button
                                type="button"
                                onClick={() => {
                                  updateItems((prev) => prev.filter((i) => i.id !== item.id));
                                  setExpandedItemId(null);
                                }}
                                className="inline-flex items-center gap-1 rounded border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-50"
                              >
                                <Trash2 className="h-3 w-3" />
                                Eliminar
                              </button>
                            </div>

                            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                              <label className="block sm:col-span-2">
                                <span className="text-[11px] font-semibold text-slate-700">
                                  Nombre / Especificación del Insumo
                                </span>
                                <input
                                  type="text"
                                  value={item.title}
                                  onChange={(e) =>
                                    handlePatchItem(item.id, { title: e.target.value })
                                  }
                                  className="sgm-input mt-0.5 font-semibold"
                                />
                              </label>

                              <label className="block">
                                <span className="text-[11px] font-semibold text-slate-700">
                                  Consumible del Sistema Vinculado (Stock Vivo)
                                </span>
                                <select
                                  value={item.linkedConsumableId || ''}
                                  onChange={(e) =>
                                    handlePatchItem(item.id, {
                                      linkedConsumableId: e.target.value || undefined,
                                    })
                                  }
                                  className="sgm-input mt-0.5"
                                >
                                  <option value="">-- Existencia manual en obra --</option>
                                  {CRITICAL_CONSUMABLES.map((c) => (
                                    <option key={c.id} value={c.id}>
                                      {c.code} · {c.name} ({c.unit})
                                    </option>
                                  ))}
                                </select>
                              </label>

                              {!item.linkedConsumableId ? (
                                <label className="block">
                                  <span className="text-[11px] font-semibold text-slate-700">
                                    Existencia Disponible en Obra
                                  </span>
                                  <input
                                    type="number"
                                    min={0}
                                    value={item.manualStockAvailable ?? 0}
                                    onChange={(e) =>
                                      handlePatchItem(item.id, {
                                        manualStockAvailable: Math.max(0, Number(e.target.value) || 0),
                                      })
                                    }
                                    className="sgm-input mt-0.5 font-mono"
                                  />
                                </label>
                              ) : (
                                <div className="flex items-end">
                                  <div className="w-full rounded-md border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs text-sky-900">
                                    Stock vivo en almacén:{' '}
                                    <strong className="font-mono">
                                      {ctx?.availableStock ?? 0} {item.unit}
                                    </strong>
                                  </div>
                                </div>
                              )}

                              <label className="block">
                                <span className="text-[11px] font-semibold text-slate-700">
                                  Cantidad Requerida
                                </span>
                                <input
                                  type="number"
                                  min={0}
                                  value={item.quantity}
                                  onChange={(e) =>
                                    handlePatchItem(item.id, {
                                      quantity: Math.max(0, Number(e.target.value) || 0),
                                    })
                                  }
                                  className="sgm-input mt-0.5 font-mono font-bold"
                                />
                              </label>

                              <label className="block">
                                <span className="text-[11px] font-semibold text-slate-700">
                                  Unidad
                                </span>
                                <input
                                  type="text"
                                  value={item.unit}
                                  onChange={(e) =>
                                    handlePatchItem(item.id, { unit: e.target.value })
                                  }
                                  className="sgm-input mt-0.5"
                                />
                              </label>

                              <label className="block">
                                <span className="text-[11px] font-semibold text-slate-700">
                                  Proveedor Homologado (ISO Cl. 8.4.1)
                                </span>
                                <input
                                  type="text"
                                  value={item.supplierName}
                                  onChange={(e) =>
                                    handlePatchItem(item.id, { supplierName: e.target.value })
                                  }
                                  className="sgm-input mt-0.5"
                                />
                              </label>

                              <label className="block">
                                <span className="text-[11px] font-semibold text-slate-700">
                                  Número de Orden de Compra (OC)
                                </span>
                                <input
                                  type="text"
                                  value={item.ocNumber}
                                  onChange={(e) =>
                                    handlePatchItem(item.id, { ocNumber: e.target.value })
                                  }
                                  placeholder="Ej. OC-653-2026-014"
                                  className="sgm-input mt-0.5 font-mono"
                                />
                              </label>

                              <label className="block">
                                <span className="text-[11px] font-semibold text-slate-700">
                                  Costo Estimado (USD)
                                </span>
                                <input
                                  type="number"
                                  min={0}
                                  step={50}
                                  value={item.estimatedCostUsd}
                                  onChange={(e) =>
                                    handlePatchItem(item.id, {
                                      estimatedCostUsd: Math.max(0, Number(e.target.value) || 0),
                                    })
                                  }
                                  className="sgm-input mt-0.5 font-mono"
                                />
                              </label>

                              <label className="block">
                                <span className="text-[11px] font-semibold text-slate-700">
                                  Fecha Meta en Sitio
                                </span>
                                <input
                                  type="date"
                                  value={item.targetDateYmd}
                                  onChange={(e) =>
                                    handlePatchItem(item.id, { targetDateYmd: e.target.value })
                                  }
                                  className="sgm-input mt-0.5 font-mono"
                                />
                              </label>

                              <label className="block">
                                <span className="text-[11px] font-semibold text-slate-700">
                                  Tiempo Entrega Proveedor (días)
                                </span>
                                <input
                                  type="number"
                                  min={0}
                                  value={resolveItemEstimatedLeadTimeDays(item).days}
                                  onChange={(e) =>
                                    handlePatchItem(item.id, {
                                      estimatedLeadTimeDays: Math.max(
                                        0,
                                        Number(e.target.value) || 0
                                      ),
                                    })
                                  }
                                  className="sgm-input mt-0.5 font-mono"
                                />
                              </label>

                              <label className="block sm:col-span-2">
                                <span className="text-[11px] font-semibold text-slate-700">
                                  OT(s) Vinculadas y Normas Aplicables
                                </span>
                                <div className="mt-0.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                                  <input
                                    type="text"
                                    value={item.linkedOts}
                                    onChange={(e) =>
                                      handlePatchItem(item.id, { linkedOts: e.target.value })
                                    }
                                    placeholder="OT-23-01-P11..."
                                    className="sgm-input font-mono"
                                  />
                                  <input
                                    type="text"
                                    value={item.normaRefs}
                                    onChange={(e) =>
                                      handlePatchItem(item.id, { normaRefs: e.target.value })
                                    }
                                    placeholder="API 653 / ASME IX..."
                                    className="sgm-input"
                                  />
                                </div>
                              </label>

                              <label className="block sm:col-span-2">
                                <span className="text-[11px] font-semibold text-slate-700">
                                  Observaciones / MTR / Lotes
                                </span>
                                <textarea
                                  rows={2}
                                  value={item.notes}
                                  onChange={(e) =>
                                    handlePatchItem(item.id, { notes: e.target.value })
                                  }
                                  className="sgm-input mt-0.5"
                                />
                              </label>
                            </div>
                          </div>

                          {/* Right 5 cols: Checklist QA/QC & System Integration Actions */}
                          <div className="space-y-3 lg:col-span-5">
                            <div className="rounded-lg border border-slate-200 bg-white p-3.5">
                              <h5 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                                Verificación Normativa QA/QC ({doneChecks}/{item.checklist.length})
                              </h5>
                              <div className="mt-2.5 space-y-2">
                                {item.checklist.map((chk) => (
                                  <label
                                    key={chk.id}
                                    className="flex cursor-pointer items-start gap-2 rounded border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs hover:bg-sky-50"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={chk.done}
                                      onChange={() => handleToggleChecklist(item.id, chk.id)}
                                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-sky-700"
                                    />
                                    <span
                                      className={
                                        chk.done ? 'text-slate-500 line-through' : 'text-slate-800'
                                      }
                                    >
                                      {chk.label}
                                    </span>
                                  </label>
                                ))}
                              </div>
                            </div>

                            <div className="rounded-lg border border-sky-200 bg-sky-50/70 p-3.5 text-xs">
                              <div className="font-bold text-sky-950">
                                Enlace con Órdenes de Compra e Inventario
                              </div>
                              <p className="mt-1 text-[11px] text-slate-700">
                                Déficit neto calculado:{' '}
                                <strong className="font-mono">
                                  {ctx?.netRequiredQty ?? item.quantity} {item.unit}
                                </strong>{' '}
                                · Estado API 653 ({item.tankTag}):{' '}
                                <strong className="font-mono">
                                  {ctx?.api653WorstStatus ?? 'PENDIENTE'}
                                </strong>
                              </p>
                              <div className="mt-2.5 flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleEmitLinkedPurchaseOrder(item)}
                                  className="sgm-btn-primary py-1.5"
                                >
                                  <ShoppingCart className="h-3.5 w-3.5" />
                                  <span>Generar OC en Órdenes de Compra</span>
                                </button>
                                {item.linkedConsumableId && onReceiveRestock && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const qtyAdd = Math.max(1, item.quantity);
                                      onReceiveRestock(item.linkedConsumableId!, qtyAdd);
                                      handlePatchItem(item.id, {
                                        stage: 'liberada_obra',
                                        restockSyncedQty: qtyAdd,
                                      });
                                      setToast({
                                        tone: 'success',
                                        text: `Ingreso de +${qtyAdd} ${item.unit} registrado en Inventario Real y liberado a obra.`,
                                      });
                                    }}
                                    className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                                  >
                                    <PackageCheck className="h-3.5 w-3.5" />
                                    <span>Ingresar Stock (+{item.quantity})</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: LIVE COMPARISON VS REGISTERED CONSUMABLES + AUTOMATED API 653 REPLENISHMENT */}
      {activeTab === 'comparativa' && (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="sgm-section-header">
            <div>
              <h4 className="text-sm font-bold text-slate-900">
                Comparativa en Tiempo Real contra Consumibles Registrados en el Sistema
              </h4>
              <p className="text-xs text-slate-600">
                Cruce vivo entre inventario en almacén, punto de pedido, demanda en Procura Normativa y Órdenes de Compra emitidas.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] border-collapse text-left text-xs">
              <thead>
                <tr className="sgm-table-head">
                  <th className="px-4 py-2.5">Código · Consumible</th>
                  <th className="px-4 py-2.5 text-right">Stock Real</th>
                  <th className="px-4 py-2.5 text-right">Punto Pedido</th>
                  <th className="px-4 py-2.5 text-right">Cobertura 30d</th>
                  <th className="px-4 py-2.5 text-right">OC en Tránsito</th>
                  <th className="px-4 py-2.5 text-right">Cant. Solicitud</th>
                  <th className="px-4 py-2.5 text-right">Reposición API 653</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {fallbackConsumablesEval.items.map((c) => {
                  const linkedOcs = openOcsByConsumable.get(c.def.id) ?? [];
                  const activeOcQty = linkedOcs
                    .filter((o) => o.status === 'Emitida')
                    .reduce((sum, o) => sum + o.orderedQty, 0);
                  const draftQty =
                    qtyDraftByConsumable[c.def.id] ??
                    (c.suggestedOrderQty > 0 ? c.suggestedOrderQty : c.def.recommendedOrderQty);

                  return (
                    <tr
                      key={c.def.id}
                      className={c.isBelowReorderPoint ? 'bg-rose-50/40' : 'hover:bg-slate-50'}
                    >
                      <td className="px-4 py-3">
                        <div className="font-mono text-[11px] font-bold text-sky-700">
                          {c.def.code} · {c.def.category}
                        </div>
                        <div className="font-semibold text-slate-900">{c.def.name}</div>
                        <div className="text-[11px] text-slate-500">
                          OT Base: {c.def.linkedOcCode}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums">
                        <span
                          className={`font-bold ${
                            c.isBelowReorderPoint ? 'text-rose-700' : 'text-emerald-700'
                          }`}
                        >
                          {c.currentStock.toLocaleString('es-VE')} {c.def.unit}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums">
                        {onUpdateReorderPoint ? (
                          <input
                            type="number"
                            min={0}
                            value={c.reorderPoint}
                            onChange={(e) =>
                              onUpdateReorderPoint(
                                c.def.id,
                                Math.max(0, Number(e.target.value) || 0)
                              )
                            }
                            aria-label={`Punto de pedido para ${c.def.name}`}
                            className="w-20 rounded border border-slate-300 bg-white px-2 py-1 text-right font-mono text-xs"
                          />
                        ) : (
                          <span>
                            {c.reorderPoint} {c.def.unit}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums">
                        {c.daysOfCover30d !== null ? `${c.daysOfCover30d} d` : 'Sin consumo'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums">
                        {activeOcQty > 0 ? (
                          <span className="font-bold text-sky-700">
                            +{activeOcQty} {c.def.unit}
                          </span>
                        ) : (
                          <span className="text-slate-400">0</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <input
                          type="number"
                          min={1}
                          value={draftQty}
                          onChange={(e) =>
                            setQtyDraftByConsumable((prev) => ({
                              ...prev,
                              [c.def.id]: Math.max(1, Number(e.target.value) || 1),
                            }))
                          }
                          aria-label={`Cantidad a solicitar de ${c.def.name}`}
                          className="w-20 rounded border border-slate-300 bg-white px-2 py-1 text-right font-mono text-xs font-bold"
                        />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleAutomatedApi653Replenishment(c)}
                          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold text-white transition-colors ${
                            c.isBelowReorderPoint
                              ? 'bg-rose-700 hover:bg-rose-800'
                              : 'bg-sky-700 hover:bg-sky-800'
                          }`}
                        >
                          <PackagePlus className="h-3.5 w-3.5" />
                          <span>Solicitar API 653</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 3: SUPPLIER TRACKING (ISO 9001 CL. 8.4) */}
      {activeTab === 'proveedores' && (
        <section className="space-y-4">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="sgm-section-header">
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  Seguimiento de Proveedores Homologados y Órdenes de Compra (ISO 9001 Cl. 8.4)
                </h4>
                <p className="text-xs text-slate-600">
                  Consolidado por proveedor con monto comprometido, fecha meta más próxima, cumplimiento QA/QC y vínculo directo a Órdenes de Compra.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('brechas')}
                  className="sgm-btn-secondary py-1.5"
                >
                  <CalendarClock className="h-3.5 w-3.5 text-rose-700" />
                  <span>Dispersión OT vs. Entrega ({supplyGapCount} brechas)</span>
                </button>
                {onOpenPurchaseOrders && (
                  <button
                    type="button"
                    onClick={onOpenPurchaseOrders}
                    className="sgm-btn-secondary py-1.5"
                  >
                    <ShoppingCart className="h-3.5 w-3.5" />
                    <span>Gestionar Recepciones en OC</span>
                  </button>
                )}
              </div>
            </div>

            {supplierSummaryRows.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No hay proveedores registrados aún. Cree un registro en Variables e Insumos.
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {supplierSummaryRows.map((sup) => (
                  <div key={sup.supplierName} className="p-4 sm:p-5">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-slate-700">
                          <Building2 className="h-4 w-4" />
                        </div>
                        <div>
                          <div className="text-sm font-bold text-slate-900">{sup.supplierName}</div>
                          <div className="text-xs text-slate-500 tabular-nums">
                            {sup.items.length} requisición(es) · {sup.ocCount} OC · Entrega más próxima: {sup.nearestTargetDate}
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-4 text-xs tabular-nums">
                        <div>
                          <span className="text-slate-500">Comprometido: </span>
                          <strong className="font-mono text-sky-700">
                            ${sup.totalUsd.toLocaleString('en-US')}
                          </strong>
                        </div>
                        <div>
                          <span className="text-slate-500">Cumplimiento QA: </span>
                          <strong className="font-mono text-emerald-700">{sup.qaPctAvg}%</strong>
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2">
                      {sup.items.map((it) => (
                        <div
                          key={it.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-slate-900">
                              <span className="font-mono text-sky-700">{it.code}</span> · {it.title}
                            </div>
                            <div className="font-mono text-[11px] text-slate-500">
                              {it.ocNumber || 'Sin OC'} · {it.quantity} {it.unit} · Meta {it.targetDateYmd}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setActiveTab('variables');
                              setExpandedItemId(it.id);
                            }}
                            className="shrink-0 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:border-sky-600 hover:text-sky-700"
                          >
                            Editar
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* TAB 4: RECHARTS SCATTER PLOT — OT DUE DATE VS SUPPLIER LEAD TIME */}
      {activeTab === 'brechas' && (
        <ProcurementLeadTimeScatterPanel
          items={items}
          workOrders={workOrders}
          fieldStateMap={fieldStateMap}
          todayYmd={todayYmd}
          onSelectProcurementItem={(itemId) => {
            setActiveTab('variables');
            setExpandedItemId(itemId);
          }}
        />
      )}

      {/* Modal: New Procurement Record */}
      {showCreateModal && (
        <div className="sgm-modal-backdrop" onClick={() => setShowCreateModal(false)}>
          <div
            className="sgm-modal-panel max-w-2xl"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Nuevo registro de procura"
          >
            <div className="sgm-modal-header-light">
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  Nuevo Registro de Gestión de Procura (SOLPED / API 653)
                </h4>
                <p className="text-xs text-slate-600">
                  Enlace directo con existencias reales de almacén y Órdenes de Compra
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                aria-label="Cerrar modal"
                className="sgm-close-btn"
              >
                <X className="h-5 w-5 sm:h-4 sm:w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateCustomRequisition} className="sgm-modal-body text-xs">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block sm:col-span-2">
                  <span className="font-semibold text-slate-700">Título del Insumo / Servicio *</span>
                  <input
                    type="text"
                    required
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="Ej. Electrodos E7018 1/8 para soldadura anillo anular T-23-01"
                    className="sgm-input mt-1"
                  />
                </label>

                <label className="block">
                  <span className="font-semibold text-slate-700">Paquete Normativo</span>
                  <select
                    value={newPackageId}
                    onChange={(e) =>
                      setNewPackageId(e.target.value as ProcurementDisciplinePackageId)
                    }
                    className="sgm-input mt-1"
                  >
                    {PROCUREMENT_PACKAGES.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.shortTitle}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="font-semibold text-slate-700">Consumible Enlazado (Opcional)</span>
                  <select
                    value={newConsumableId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNewConsumableId(val);
                      const found = CRITICAL_CONSUMABLES.find((c) => c.id === val);
                      if (found) {
                        setNewUnit(found.unit);
                        if (!newTitle.trim()) setNewTitle(found.name);
                      }
                    }}
                    className="sgm-input mt-1"
                  >
                    <option value="">-- Existencia manual --</option>
                    {CRITICAL_CONSUMABLES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} · {c.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="font-semibold text-slate-700">Tanque</span>
                  <select
                    value={newTank}
                    onChange={(e) => setNewTank(e.target.value as TankId | 'Todos')}
                    className="sgm-input mt-1"
                  >
                    {INSTITUTIONAL_META.tanques.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                    <option value="Todos">Todos</option>
                  </select>
                </label>

                <label className="block">
                  <span className="font-semibold text-slate-700">Fase EDT / Prioridad</span>
                  <div className="mt-1 grid grid-cols-2 gap-1.5">
                    <select
                      value={newPhase}
                      onChange={(e) => setNewPhase(e.target.value as PhaseId)}
                      className="sgm-input"
                    >
                      {PHASE_GROUPS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.roman}
                        </option>
                      ))}
                      <option value="RUTINAS">RUT</option>
                    </select>
                    <select
                      value={newPriority}
                      onChange={(e) => setNewPriority(e.target.value as ProcurementPriority)}
                      className="sgm-input"
                    >
                      <option value="Crítica">Crítica</option>
                      <option value="Alta">Alta</option>
                      <option value="Normal">Normal</option>
                    </select>
                  </div>
                </label>

                <label className="block">
                  <span className="font-semibold text-slate-700">Cantidad Requerida</span>
                  <input
                    type="number"
                    min={1}
                    value={newQty}
                    onChange={(e) => setNewQty(e.target.value)}
                    className="sgm-input mt-1 font-mono"
                  />
                </label>

                <label className="block">
                  <span className="font-semibold text-slate-700">Unidad</span>
                  <input
                    type="text"
                    value={newUnit}
                    onChange={(e) => setNewUnit(e.target.value)}
                    className="sgm-input mt-1"
                  />
                </label>

                {!newConsumableId && (
                  <label className="block">
                    <span className="font-semibold text-slate-700">Existencia Actual en Obra</span>
                    <input
                      type="number"
                      min={0}
                      value={newManualStock}
                      onChange={(e) => setNewManualStock(e.target.value)}
                      className="sgm-input mt-1 font-mono"
                    />
                  </label>
                )}

                <label className="block">
                  <span className="font-semibold text-slate-700">Presupuesto Est. (USD)</span>
                  <input
                    type="number"
                    min={0}
                    value={newCostUsd}
                    onChange={(e) => setNewCostUsd(e.target.value)}
                    className="sgm-input mt-1 font-mono"
                  />
                </label>

                <label className="block">
                  <span className="font-semibold text-slate-700">Proveedor</span>
                  <input
                    type="text"
                    value={newSupplier}
                    onChange={(e) => setNewSupplier(e.target.value)}
                    placeholder="Nombre proveedor homologado"
                    className="sgm-input mt-1"
                  />
                </label>

                <label className="block">
                  <span className="font-semibold text-slate-700">OT(s) Vinculadas</span>
                  <input
                    type="text"
                    value={newLinkedOts}
                    onChange={(e) => setNewLinkedOts(e.target.value)}
                    placeholder="Ej. OT-23-01-P11, OT-23-01-P12"
                    className="sgm-input mt-1 font-mono"
                  />
                </label>

                <label className="block sm:col-span-2">
                  <span className="font-semibold text-slate-700">Normas y Observaciones</span>
                  <input
                    type="text"
                    value={newNorms}
                    onChange={(e) => setNewNorms(e.target.value)}
                    placeholder="Normas (opcional, autocompleta según paquete)"
                    className="sgm-input mt-1"
                  />
                  <textarea
                    rows={2}
                    value={newNotes}
                    onChange={(e) => setNewNotes(e.target.value)}
                    placeholder="Notas técnicas, MTR 3.1, condiciones de preservación..."
                    className="sgm-input mt-2"
                  />
                </label>
              </div>

              <div className="mt-4 flex justify-end gap-2 border-t border-slate-200 pt-3">
                <button type="submit" className="sgm-btn-primary">
                  <Check className="h-3.5 w-3.5" />
                  <span>Guardar Registro</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
