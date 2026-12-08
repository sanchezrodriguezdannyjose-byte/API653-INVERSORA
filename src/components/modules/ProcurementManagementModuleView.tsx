import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Boxes,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Cloud,
  CloudUpload,
  FileSpreadsheet,
  Globe2,
  Lock,
  LogOut,
  PackageCheck,
  ShoppingCart,
  Upload,
  Users,
} from 'lucide-react';
import { WorkOrder } from '../../data/activitiesData';
import { FieldStateMap } from '../../types/fieldState';
import { evaluateConsumablesInventory } from '../../utils/consumablesInventory';
import { TankApi653EvaluationsMap } from '../../utils/api653SystemIntegration';
import {
  BcvRateSnapshot,
  fetchLiveBcvRate,
  getCaracasTodayYmd,
  loadCachedBcvRate,
} from '../../utils/bcvRateService';
import {
  PROCURA_CORPORATE_META,
  ProcuraCatalogConfig,
  ProcuraMasterItem,
  ProcuraPurchaseOrderDoc,
  ProcuraRequisitionDoc,
  ProcuraSupplierRecord,
  allocateNextPurchaseOrderCode,
  computeProcuraMasterKpis,
  computeRequisitionLineBestUnitUsd,
  loadProcuraCatalogs,
  loadProcuraMasterItems,
  loadProcuraPurchaseOrders,
  loadProcuraRequisitions,
  loadProcuraSuppliers,
  loadSavedOcCorrelative,
  recalculateMasterItem,
  saveOcCorrelative,
  saveProcuraCatalogs,
  saveProcuraMasterItems,
  saveProcuraPurchaseOrders,
  saveProcuraRequisitions,
  saveProcuraSuppliers,
  syncServerOcCorrelative,
} from '../../utils/procuraMasterStorage';
import {
  exportProcuraSuiteXlsx,
  importProcuraWorkbookFromXlsx,
} from '../../utils/procuraExports';
import { ProcuraMasterKpisTab } from './ProcuraMasterKpisTab';
import { ProcuraRequisitionTab } from './ProcuraRequisitionTab';
import { ProcuraPurchaseOrderTab } from './ProcuraPurchaseOrderTab';
import { ProcuraSuppliersTab } from './ProcuraSuppliersTab';
import { ProcuraGeneralInventoryTab } from './ProcuraGeneralInventoryTab';
import { OfficialLogo } from '../OfficialLogo';
import {
  GeneralInventoryItem,
  loadGeneralInventory,
  saveGeneralInventory,
  matchRequirementAgainstInventory,
} from '../../utils/generalInventoryStorage';
import { useProcuraCloud } from '../../context/ProcuraCloudContext';
import { ProcuraAuthorizedUsersModal } from './ProcuraAuthorizedUsersModal';
import {
  TrackedCollectionState,
  allocateCloudOcSequence,
  createEmptyTrackedState,
  pushLocalSnapshotToCloud,
  saveCatalogConfigToFirestore,
  subscribeCatalogConfig,
  subscribeCloudOcSequence,
  subscribeWorkspaceCollection,
  syncMasterItemsToFirestore,
  syncPurchaseOrdersToFirestore,
  syncRequisitionsToFirestore,
  syncSuppliersToFirestore,
} from '../../utils/firebaseProcuraSync';

export interface ProcurementManagementModuleViewProps {
  workOrders?: WorkOrder[];
  fieldStateMap?: FieldStateMap;
  inventoryEval?: ReturnType<typeof evaluateConsumablesInventory>;
  generalInventory?: GeneralInventoryItem[];
  onChangeGeneralInventory?: (next: GeneralInventoryItem[]) => void;
  tankApi653Evaluations?: TankApi653EvaluationsMap;
  programEpoch?: number;
  initialTab?: ProcuraSuiteTab;
  onReceiveRestock?: (consumableId: string, addedQty: number) => void;
  onUpdateReorderPoint?: (consumableId: string, nextReorderPoint: number) => void;
  onOpenPurchaseOrders?: () => void;
  onLockModule?: () => void;
}

export type ProcuraSuiteTab =
  | 'kpis'
  | 'requisiciones'
  | 'ordenes_compra'
  | 'proveedores'
  | 'inventario_general';

export function ProcurementManagementModuleView({
  inventoryEval,
  generalInventory: externalGeneralInventory,
  onChangeGeneralInventory,
  initialTab = 'kpis',
  onOpenPurchaseOrders,
  onLockModule,
}: ProcurementManagementModuleViewProps) {
  const {
    authReady,
    member,
    actor,
    isAuthorizedOnline,
    canWriteOnline,
    isAdminOnline,
    signInWithGoogle,
    signOutGoogle,
  } = useProcuraCloud();

  const [activeTab, setActiveTab] = useState<ProcuraSuiteTab>(initialTab);
  const [masterItems, setMasterItems] = useState<ProcuraMasterItem[]>(loadProcuraMasterItems);
  const [requisitions, setRequisitions] = useState<ProcuraRequisitionDoc[]>(loadProcuraRequisitions);
  const [purchaseOrders, setPurchaseOrders] = useState<ProcuraPurchaseOrderDoc[]>(loadProcuraPurchaseOrders);
  const [suppliers, setSuppliers] = useState<ProcuraSupplierRecord[]>(loadProcuraSuppliers);
  const [catalogs, setCatalogs] = useState<ProcuraCatalogConfig>(loadProcuraCatalogs);
  const [localGeneralInventory, setLocalGeneralInventory] = useState<GeneralInventoryItem[]>(
    loadGeneralInventory
  );
  const resolvedGeneralInventory = externalGeneralInventory ?? localGeneralInventory;
  const handleUpdateGeneralInventory = (next: GeneralInventoryItem[]) => {
    if (isAuthorizedOnline && !canWriteOnline) {
      notify('err', 'Tu usuario tiene acceso de Solo Lectura; no puede modificar el inventario.');
      return;
    }
    if (onChangeGeneralInventory) {
      onChangeGeneralInventory(next);
    } else {
      setLocalGeneralInventory(next);
      saveGeneralInventory(next);
    }
  };
  const [selectedOcIdForJump, setSelectedOcIdForJump] = useState<string | null>(null);
  const [liveBcvRate, setLiveBcvRate] = useState<BcvRateSnapshot | null>(loadCachedBcvRate);
  const [bcvRefreshing, setBcvRefreshing] = useState(false);
  const [toast, setToast] = useState<{ tone: 'ok' | 'err'; message: string } | null>(null);
  const [usersModalOpen, setUsersModalOpen] = useState(false);
  const [cloudSyncedOnce, setCloudSyncedOnce] = useState(false);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [lastRemoteEditor, setLastRemoteEditor] = useState<string | null>(null);
  const [cloudHasMasterDocs, setCloudHasMasterDocs] = useState(true);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Tracked remote cloud state (used to compute minimal diff writes and avoid write-back loops)
  const trackedMasterRef = useRef<TrackedCollectionState>(createEmptyTrackedState());
  const trackedReqRef = useRef<TrackedCollectionState>(createEmptyTrackedState());
  const trackedOcRef = useRef<TrackedCollectionState>(createEmptyTrackedState());
  const trackedSupRef = useRef<TrackedCollectionState>(createEmptyTrackedState());
  const catalogExistsInCloudRef = useRef<boolean>(false);

  const syncTimersRef = useRef<Record<string, number>>({});

  const scheduleCloudSync = useCallback((key: string, fn: () => Promise<void>) => {
    const existingTimer = syncTimersRef.current[key];
    if (existingTimer) {
      window.clearTimeout(existingTimer);
    }
    syncTimersRef.current[key] = window.setTimeout(() => {
      delete syncTimersRef.current[key];
      setCloudSyncing(true);
      void fn()
        .catch((err) => {
          console.error(`Cloud sync error (${key}):`, err);
        })
        .finally(() => {
          setCloudSyncing(false);
        });
    }, 1000);
  }, []);

  const kpis = computeProcuraMasterKpis(masterItems);

  const notify = (tone: 'ok' | 'err', message: string) => {
    setToast({ tone, message });
    window.setTimeout(() => {
      setToast((curr) => (curr?.message === message ? null : curr));
    }, 5000);
  };

  const applyBcvSnapshotToModule = (snap: BcvRateSnapshot) => {
    setLiveBcvRate(snap);
    setCatalogs((prevCat) => {
      const nextCat: ProcuraCatalogConfig = {
        ...prevCat,
        defaultBcvRateVes: snap.rateVes,
        defaultBcvDateYmd: snap.effectiveDateYmd,
      };
      saveProcuraCatalogs(nextCat);
      return nextCat;
    });
    setPurchaseOrders((prevOcs) => {
      let changed = false;
      const nextOcs = prevOcs.map((oc) => {
        const autoSync = oc.autoSyncBcv !== false;
        const isActiveStatus = oc.status === 'Emitida' || oc.status === 'Aprobada';
        if (!autoSync || !isActiveStatus) return oc;
        if (oc.bcvRateVes === snap.rateVes && oc.bcvRateDateYmd === snap.effectiveDateYmd) {
          return oc;
        }
        changed = true;
        return {
          ...oc,
          autoSyncBcv: true,
          bcvRateVes: snap.rateVes,
          bcvRateDateYmd: snap.effectiveDateYmd,
        };
      });
      if (changed) {
        saveProcuraPurchaseOrders(nextOcs);
      }
      return changed ? nextOcs : prevOcs;
    });
  };

  const handleRefreshBcvRate = async (
    force = true,
    silent = false
  ): Promise<BcvRateSnapshot | null> => {
    setBcvRefreshing(true);
    try {
      const snap = await fetchLiveBcvRate(force);
      if (snap) {
        applyBcvSnapshotToModule(snap);
        if (!silent) {
          notify(
            'ok',
            `Tasa BCV actualizada al ${snap.effectiveDateYmd}: ${snap.rateVes.toFixed(2)} Bs/$.`
          );
        }
        return snap;
      }
      if (!silent) {
        notify('err', 'No se pudo consultar la tasa BCV en línea; se mantiene el último valor.');
      }
      return null;
    } finally {
      setBcvRefreshing(false);
    }
  };

  const [, setOcSeqVersion] = useState(0);

  useEffect(() => {
    let active = true;
    void fetchLiveBcvRate(false).then((snap) => {
      if (active && snap) {
        applyBcvSnapshotToModule(snap);
      }
    });
    void syncServerOcCorrelative('sync', loadSavedOcCorrelative(purchaseOrders)).then(() => {
      if (active) setOcSeqVersion((v) => v + 1);
    });
    return () => {
      active = false;
    };
    // Run once on mount to keep BCV rate and OC correlative synced to current date
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Real-time Firestore subscriptions for global multi-device sync
  useEffect(() => {
    if (!authReady || !isAuthorizedOnline || !member?.uid) {
      setCloudSyncedOnce(false);
      return;
    }

    let hadRemoteMaster = false;
    let hadRemoteReqs = false;
    let hadRemoteOcs = false;
    let hadRemoteSups = false;

    const unsubMaster = subscribeWorkspaceCollection<ProcuraMasterItem>({
      collectionName: 'procura_master_items',
      tracked: trackedMasterRef.current,
      onData: (remoteItems, meta) => {
        setCloudSyncedOnce(true);
        setCloudHasMasterDocs(remoteItems.length > 0);
        if (meta.lastEditorName) setLastRemoteEditor(meta.lastEditorName);
        if (remoteItems.length > 0 || hadRemoteMaster) {
          if (remoteItems.length > 0) hadRemoteMaster = true;
          const sorted = [...remoteItems]
            .map(recalculateMasterItem)
            .sort((a, b) => a.itemNumber - b.itemNumber);
          setMasterItems(sorted);
          saveProcuraMasterItems(sorted);
        }
      },
    });

    const unsubReqs = subscribeWorkspaceCollection<ProcuraRequisitionDoc>({
      collectionName: 'procura_requisitions',
      tracked: trackedReqRef.current,
      onData: (remoteReqs, meta) => {
        setCloudSyncedOnce(true);
        if (meta.lastEditorName) setLastRemoteEditor(meta.lastEditorName);
        if (remoteReqs.length > 0 || hadRemoteReqs) {
          if (remoteReqs.length > 0) hadRemoteReqs = true;
          const sorted = [...remoteReqs].sort((a, b) => a.code.localeCompare(b.code));
          setRequisitions(sorted);
          saveProcuraRequisitions(sorted);
        }
      },
    });

    const unsubOcs = subscribeWorkspaceCollection<ProcuraPurchaseOrderDoc>({
      collectionName: 'procura_purchase_orders',
      tracked: trackedOcRef.current,
      onData: (remoteOcs, meta) => {
        setCloudSyncedOnce(true);
        if (meta.lastEditorName) setLastRemoteEditor(meta.lastEditorName);
        if (remoteOcs.length > 0 || hadRemoteOcs) {
          if (remoteOcs.length > 0) hadRemoteOcs = true;
          const sorted = [...remoteOcs].sort((a, b) => a.ocNumber.localeCompare(b.ocNumber));
          setPurchaseOrders(sorted);
          saveProcuraPurchaseOrders(sorted);
        }
      },
    });

    const unsubSups = subscribeWorkspaceCollection<ProcuraSupplierRecord>({
      collectionName: 'procura_suppliers',
      tracked: trackedSupRef.current,
      onData: (remoteSups, meta) => {
        setCloudSyncedOnce(true);
        if (meta.lastEditorName) setLastRemoteEditor(meta.lastEditorName);
        if (remoteSups.length > 0 || hadRemoteSups) {
          if (remoteSups.length > 0) hadRemoteSups = true;
          const sorted = [...remoteSups].sort((a, b) => a.code.localeCompare(b.code));
          setSuppliers(sorted);
          saveProcuraSuppliers(sorted);
        }
      },
    });

    const unsubCat = subscribeCatalogConfig({
      onExistsChange: (exists) => {
        catalogExistsInCloudRef.current = exists;
      },
      onData: (remoteCat) => {
        setCatalogs(remoteCat);
        saveProcuraCatalogs(remoteCat);
      },
    });

    const unsubSeq = subscribeCloudOcSequence({
      onSeq: (remoteSeq) => {
        saveOcCorrelative(remoteSeq);
        setOcSeqVersion((v) => v + 1);
      },
    });

    return () => {
      unsubMaster();
      unsubReqs();
      unsubOcs();
      unsubSups();
      unsubCat();
      unsubSeq();
      Object.values(syncTimersRef.current).forEach((t) => window.clearTimeout(t));
      syncTimersRef.current = {};
    };
  }, [authReady, isAuthorizedOnline, member?.uid]);

  useEffect(() => {
    if (activeTab !== 'ordenes_compra' && activeTab !== 'proveedores') return;
    const todayYmd = getCaracasTodayYmd();
    if (!liveBcvRate || liveBcvRate.effectiveDateYmd !== todayYmd) {
      void handleRefreshBcvRate(false, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  const handleChangeMasterItems = (next: ProcuraMasterItem[]) => {
    if (isAuthorizedOnline && !canWriteOnline) {
      notify('err', 'Tu cuenta es de Solo Lectura. No puedes editar Control Maestro.');
      return;
    }
    setMasterItems(next);
    saveProcuraMasterItems(next);
    if (isAuthorizedOnline && canWriteOnline && actor) {
      const currentActor = actor;
      scheduleCloudSync('master', () =>
        syncMasterItemsToFirestore(next, trackedMasterRef.current, currentActor)
      );
    }
  };

  const mapReqStatusToMaster = (
    reqStatus: ProcuraRequisitionDoc['lines'][number]['status'],
    currentMasterStatus: ProcuraMasterItem['status']
  ): ProcuraMasterItem['status'] => {
    if (reqStatus === 'Cancelado') return 'Cancelado';
    if (reqStatus === 'Adjudicado') {
      return currentMasterStatus === 'Recibido' || currentMasterStatus === 'Suministrado PDVSA'
        ? currentMasterStatus
        : 'Aprobado / OC';
    }
    if (reqStatus === 'Cotizado') {
      return currentMasterStatus === 'Aprobado / OC' ||
        currentMasterStatus === 'Entrega Parcial' ||
        currentMasterStatus === 'Recibido' ||
        currentMasterStatus === 'Suministrado PDVSA'
        ? currentMasterStatus
        : 'Cotizado';
    }
    return 'En Cotización';
  };

  const handleChangeRequisitions = (next: ProcuraRequisitionDoc[]) => {
    if (isAuthorizedOnline && !canWriteOnline) {
      notify('err', 'Tu cuenta es de Solo Lectura. No puedes editar Requisiciones.');
      return;
    }
    setRequisitions(next);
    saveProcuraRequisitions(next);
    if (isAuthorizedOnline && canWriteOnline && actor) {
      const currentActor = actor;
      scheduleCloudSync('requisitions', () =>
        syncRequisitionsToFirestore(next, trackedReqRef.current, currentActor)
      );
    }

    // Real-time sync of matching Control Maestro items with updated quotes, quantities, units, suppliers & status
    const today = new Date().toISOString().slice(0, 10);
    const lineLookup = new Map<string, ProcuraRequisitionDoc['lines'][number]>();
    next.forEach((reqDoc) => {
      reqDoc.lines.forEach((line) => {
        const key = `${line.requisitionRef.trim().toLowerCase()}||${line.description.trim().toLowerCase()}`;
        lineLookup.set(key, line);
      });
    });

    let masterChanged = false;
    const nextMaster = masterItems.map((it) => {
      const key = `${it.requisitionNumber.trim().toLowerCase()}||${it.description.trim().toLowerCase()}`;
      const matched = lineLookup.get(key);
      if (!matched) return it;

      const hasAnyQuote =
        matched.quote1UnitUsd > 0 || matched.quote2UnitUsd > 0 || matched.quote3UnitUsd > 0;
      const nextStatus = mapReqStatusToMaster(matched.status, it.status);
      const nextSupplier =
        matched.awardedSupplier && matched.awardedSupplier !== 'Por Definir'
          ? matched.awardedSupplier
          : it.selectedSupplier;
      const nextRespDate = !it.responseDateYmd && hasAnyQuote ? today : it.responseDateYmd;

      if (
        it.quantity === matched.quantity &&
        it.unit === matched.unit &&
        it.category === matched.category &&
        it.quote1Usd === matched.quote1UnitUsd &&
        it.quote2Usd === matched.quote2UnitUsd &&
        it.quote3Usd === matched.quote3UnitUsd &&
        it.status === nextStatus &&
        it.selectedSupplier === nextSupplier &&
        it.responseDateYmd === nextRespDate
      ) {
        return it;
      }

      masterChanged = true;
      return recalculateMasterItem({
        ...it,
        category: matched.category,
        quantity: matched.quantity,
        unit: matched.unit,
        quote1Usd: matched.quote1UnitUsd,
        quote2Usd: matched.quote2UnitUsd,
        quote3Usd: matched.quote3UnitUsd,
        status: nextStatus,
        selectedSupplier: nextSupplier,
        responseDateYmd: nextRespDate,
      });
    });

    if (masterChanged) {
      handleChangeMasterItems(nextMaster);
    }
  };

  const handlePushRequisitionToMaster = (req: ProcuraRequisitionDoc) => {
    const existingKeys = new Set(
      masterItems.map(
        (it) => `${it.requisitionNumber.trim().toLowerCase()}||${it.description.trim().toLowerCase()}`
      )
    );
    let cursor = masterItems.reduce((m, it) => Math.max(m, it.itemNumber), 0);
    const additions: ProcuraMasterItem[] = [];

    req.lines.forEach((line) => {
      const key = `${line.requisitionRef.trim().toLowerCase()}||${line.description.trim().toLowerCase()}`;
      if (existingKeys.has(key)) return;
      existingKeys.add(key);
      cursor += 1;
      const hasAnyQuote = line.quote1UnitUsd > 0 || line.quote2UnitUsd > 0 || line.quote3UnitUsd > 0;
      additions.push(
        recalculateMasterItem({
          id: `m-item-sync-${Date.now()}-${cursor}`,
          itemNumber: cursor,
          requisitionNumber: line.requisitionRef || req.code,
          department: req.requestingArea,
          category: line.category,
          description: line.description,
          priority: req.priority,
          requestDateYmd: req.issueDateYmd,
          responseDateYmd: hasAnyQuote ? new Date().toISOString().slice(0, 10) : '',
          quantity: line.quantity,
          unit: line.unit,
          quote1Usd: line.quote1UnitUsd,
          quote2Usd: line.quote2UnitUsd,
          quote3Usd: line.quote3UnitUsd,
          totalEstimatedUsd: 0,
          status: mapReqStatusToMaster(line.status, 'Pendiente'),
          selectedSupplier:
            line.awardedSupplier && line.awardedSupplier !== 'Por Definir'
              ? line.awardedSupplier
              : 'Por Adjudicar',
          observations: `Sincronizado desde ${req.code}`,
        })
      );
    });

    if (additions.length === 0) {
      notify('ok', `Todos los ítems de ${req.code} ya están sincronizados con Control Maestro.`);
      return;
    }

    handleChangeMasterItems([...masterItems, ...additions]);
    notify('ok', `${additions.length} ítem(s) nuevo(s) de ${req.code} registrados en Control Maestro KPIs.`);
  };

  const handleChangePurchaseOrders = (next: ProcuraPurchaseOrderDoc[]) => {
    if (isAuthorizedOnline && !canWriteOnline) {
      notify('err', 'Tu cuenta es de Solo Lectura. No puedes editar Órdenes de Compra.');
      return;
    }
    setPurchaseOrders(next);
    saveProcuraPurchaseOrders(next);
    if (isAuthorizedOnline && canWriteOnline && actor) {
      const currentActor = actor;
      scheduleCloudSync('purchase_orders', () =>
        syncPurchaseOrdersToFirestore(next, trackedOcRef.current, currentActor)
      );
    }

    // Sync OC status back to matching items in Control Maestro
    const today = new Date().toISOString().slice(0, 10);
    const ocLineStatus = new Map<
      string,
      { status: ProcuraMasterItem['status']; supplier: string }
    >();
    next.forEach((oc) => {
      const mappedStatus: ProcuraMasterItem['status'] =
        oc.status === 'Entregada' || oc.status === 'Cerrada'
          ? 'Recibido'
          : oc.status === 'Anulada'
            ? 'Cotizado'
            : 'Aprobado / OC';
      oc.lines.forEach((l) => {
        const descKey = l.description.trim().toLowerCase();
        if (descKey) {
          ocLineStatus.set(descKey, { status: mappedStatus, supplier: oc.supplierName });
        }
      });
    });

    let masterChanged = false;
    const nextMaster = masterItems.map((it) => {
      const match = ocLineStatus.get(it.description.trim().toLowerCase());
      if (!match) return it;
      const nextResp = it.responseDateYmd || today;
      if (it.status === match.status && it.selectedSupplier === match.supplier && it.responseDateYmd === nextResp) {
        return it;
      }
      masterChanged = true;
      return recalculateMasterItem({
        ...it,
        status: match.status,
        selectedSupplier: match.supplier,
        responseDateYmd: nextResp,
      });
    });

    if (masterChanged) {
      handleChangeMasterItems(nextMaster);
    }
  };

  const handleChangeSuppliers = (next: ProcuraSupplierRecord[]) => {
    if (isAuthorizedOnline && !canWriteOnline) {
      notify('err', 'Tu cuenta es de Solo Lectura. No puedes editar Proveedores.');
      return;
    }
    setSuppliers(next);
    saveProcuraSuppliers(next);
    if (isAuthorizedOnline && canWriteOnline && actor) {
      const currentActor = actor;
      scheduleCloudSync('suppliers', () =>
        syncSuppliersToFirestore(next, trackedSupRef.current, currentActor)
      );
    }

    // Keep linked open Purchase Orders updated when supplier profile details change
    const byId = new Map(next.map((s) => [s.id, s]));
    let ocChanged = false;
    const nextOcs = purchaseOrders.map((oc) => {
      if (!oc.supplierId || oc.status === 'Cerrada' || oc.status === 'Anulada') return oc;
      const sup = byId.get(oc.supplierId);
      if (!sup) return oc;
      const nextPhoneEmail = `${sup.phone} / ${sup.email}`;
      const nextBank = `${sup.bankName} ${sup.bankAccount}`.trim();
      const nextHolder = sup.mobilePayInfo;
      if (
        oc.supplierName === sup.businessName &&
        oc.supplierRif === sup.rif &&
        oc.supplierFiscalAddress === sup.fiscalAddress &&
        oc.supplierContact === sup.contactName &&
        oc.supplierPhoneEmail === nextPhoneEmail &&
        oc.paymentCondition === sup.paymentTerms &&
        oc.bankAccountToTransfer === nextBank
      ) {
        return oc;
      }
      ocChanged = true;
      return {
        ...oc,
        supplierName: sup.businessName,
        supplierRif: sup.rif,
        supplierFiscalAddress: sup.fiscalAddress,
        supplierContact: sup.contactName,
        supplierPhoneEmail: nextPhoneEmail,
        paymentCondition: sup.paymentTerms,
        bankAccountToTransfer: nextBank || oc.bankAccountToTransfer,
        bankHolderOrMobilePay: nextHolder || oc.bankHolderOrMobilePay,
      };
    });

    if (ocChanged) {
      setPurchaseOrders(nextOcs);
      saveProcuraPurchaseOrders(nextOcs);
      if (isAuthorizedOnline && canWriteOnline && actor) {
        const currentActor = actor;
        scheduleCloudSync('purchase_orders', () =>
          syncPurchaseOrdersToFirestore(nextOcs, trackedOcRef.current, currentActor)
        );
      }
    }
  };

  const handleChangeCatalogs = (next: ProcuraCatalogConfig) => {
    if (isAuthorizedOnline && !canWriteOnline) {
      notify('err', 'Tu cuenta es de Solo Lectura. No puedes editar Catálogos.');
      return;
    }
    setCatalogs(next);
    saveProcuraCatalogs(next);
    if (isAuthorizedOnline && canWriteOnline && actor) {
      const currentActor = actor;
      scheduleCloudSync('catalogs', () =>
        saveCatalogConfigToFirestore(next, catalogExistsInCloudRef.current, currentActor)
      );
    }
  };

  const handleAllocateGlobalOcCode = async (): Promise<{ code: string; seq: number }> => {
    const floorSeq = loadSavedOcCorrelative(purchaseOrders);
    if (isAuthorizedOnline && canWriteOnline && actor) {
      const allocated = await allocateCloudOcSequence(floorSeq, actor);
      saveOcCorrelative(allocated.seq);
      void syncServerOcCorrelative('allocate', allocated.seq);
      return allocated;
    }
    const localAllocated = allocateNextPurchaseOrderCode(purchaseOrders);
    void syncServerOcCorrelative('allocate', localAllocated.seq);
    return localAllocated;
  };

  const handleGeneratePurchaseOrderFromReq = async (
    req: ProcuraRequisitionDoc,
    supplierName: string
  ) => {
    if (isAuthorizedOnline && !canWriteOnline) {
      notify('err', 'Tu cuenta es de Solo Lectura. No puedes emitir Órdenes de Compra.');
      return;
    }
    const matchingLines = req.lines.filter(
      (l) => l.status !== 'Cancelado' && l.awardedSupplier.toLowerCase() === supplierName.toLowerCase()
    );
    if (matchingLines.length === 0) {
      notify('err', `No hay ítems adjudicados a ${supplierName} en ${req.code}.`);
      return;
    }

    const linesToBuy = matchingLines
      .map((l) => {
        const match = matchRequirementAgainstInventory({
          description: l.description,
          partNumber: l.requisitionRef,
          requiredQty: l.quantity,
          generalItems: resolvedGeneralInventory,
          criticalConsumables: inventoryEval?.items ?? [],
        });
        return { line: l, match };
      })
      .filter((entry) => entry.match.netToBuyQty > 0);

    const skippedCoveredCount = matchingLines.length - linesToBuy.length;
    const partialAdjustedCount = linesToBuy.filter((e) => e.match.coveredQty > 0).length;

    if (linesToBuy.length === 0) {
      notify(
        'err',
        `Compra bloqueada: todos los ítems adjudicados a ${supplierName} ya están cubiertos en existencia en el Inventario. Solo se compra lo que realmente falta.`
      );
      return;
    }

    const sup = suppliers.find(
      (s) => s.businessName.toLowerCase() === supplierName.toLowerCase()
    );
    const { code: nextCode } = await handleAllocateGlobalOcCode();
    const todayYmd = getCaracasTodayYmd();
    const activeBcvVes = liveBcvRate?.rateVes ?? catalogs.defaultBcvRateVes;
    const activeBcvDate = liveBcvRate?.effectiveDateYmd ?? catalogs.defaultBcvDateYmd ?? todayYmd;

    const created: ProcuraPurchaseOrderDoc = {
      id: `oc-${Date.now()}`,
      ocNumber: nextCode,
      requisitionCode: req.code,
      supplierId: sup?.id ?? '',
      supplierName: sup?.businessName ?? supplierName,
      supplierRif: sup?.rif ?? 'J-000000000',
      supplierFiscalAddress: sup?.fiscalAddress ?? 'Guatire, Edo. Miranda',
      supplierContact: sup?.contactName ?? 'Contacto Comercial',
      supplierPhoneEmail: sup ? `${sup.phone} / ${sup.email}` : '—',
      paymentCondition: sup?.paymentTerms ?? catalogs.defaultPaymentTerms,
      deliveryAddress: PROCURA_CORPORATE_META.lugarEntrega,
      companyReceiver: PROCURA_CORPORATE_META.receptorEmpresa,
      issueDateYmd: todayYmd,
      bankAccountToTransfer: sup ? `${sup.bankName} ${sup.bankAccount}` : 'Por Confirmar',
      bankHolderOrMobilePay: sup?.mobilePayInfo ?? '',
      supplierQuoteRef: req.code,
      currency: req.currency || 'USD ($)',
      bcvRateVes: activeBcvVes,
      bcvRateDateYmd: activeBcvDate,
      autoSyncBcv: true,
      status: 'Emitida',
      deliveryDeadline: catalogs.defaultDeliveryDeadline,
      freightUsd: 0,
      applyIva: req.applyIva,
      billingClause: `Facturación fiscal obligatoria a nombre de ${PROCURA_CORPORATE_META.empresa}, RIF ${PROCURA_CORPORATE_META.rif}, indicando el N° de OC (${nextCode}) y Contrato ${PROCURA_CORPORATE_META.contrato}.`,
      warrantyClause:
        'Garantía y verificación técnica conforme a especificaciones de la requisición al recibir en almacén Terrinca.',
      lines: linesToBuy.map(({ line: l, match }, idx) => ({
        id: `oc-gen-${Date.now()}-${idx}`,
        itemNumber: idx + 1,
        partNumber: l.requisitionRef,
        description: l.description,
        equipmentApplication: `Tanques PD Guatire (${l.category})`,
        quantity: match.netToBuyQty,
        unit: l.unit,
        unitPriceUsd: computeRequisitionLineBestUnitUsd(l),
        discountPct: 0,
      })),
    };

    const nextOcs = [...purchaseOrders, created];
    handleChangePurchaseOrders(nextOcs);

    // Sync matching items in Control Maestro to "Aprobado / OC" & selected supplier
    const matchedRefs = new Set(linesToBuy.map((e) => e.line.requisitionRef.trim().toLowerCase()));
    const matchedDescs = new Set(linesToBuy.map((e) => e.line.description.trim().toLowerCase()));
    const today = new Date().toISOString().slice(0, 10);
    let syncedMaster = 0;
    const updatedMaster = masterItems.map((it) => {
      const refMatch = matchedRefs.has(it.requisitionNumber.trim().toLowerCase());
      const descMatch = matchedDescs.has(it.description.trim().toLowerCase());
      if (refMatch || descMatch) {
        syncedMaster += 1;
        return recalculateMasterItem({
          ...it,
          status: 'Aprobado / OC',
          selectedSupplier: sup?.businessName ?? supplierName,
          responseDateYmd: it.responseDateYmd || today,
        });
      }
      return it;
    });
    if (syncedMaster > 0) {
      handleChangeMasterItems(updatedMaster);
    }

    setSelectedOcIdForJump(created.id);
    setActiveTab('ordenes_compra');
    const stockNote =
      skippedCoveredCount > 0 || partialAdjustedCount > 0
        ? ` (Descontado inventario existente: ${skippedCoveredCount} omitido(s) por existencia completa, ${partialAdjustedCount} ajustado(s) a faltante neto)`
        : '';
    notify(
      'ok',
      `Orden de Compra ${nextCode} generada desde ${req.code} para ${supplierName}${stockNote}${
        syncedMaster > 0 ? ` · ${syncedMaster} ítem(s) en Control Maestro.` : '.'
      }`
    );
  };

  const handleExportFullXlsx = () => {
    void exportProcuraSuiteXlsx({
      masterItems,
      requisitions,
      purchaseOrders,
      suppliers,
      catalogs,
    })
      .then(() => {
        notify('ok', 'Libro completo Excel (.xlsx) descargado con las 7 hojas corporativas y KPIs.');
      })
      .catch(() => {
        notify('err', 'No se pudo generar el archivo Excel.');
      });
  };

  const handleImportXlsx = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const imported = await importProcuraWorkbookFromXlsx(file);
      if (imported.masterItems) handleChangeMasterItems(imported.masterItems);
      if (imported.requisitions) handleChangeRequisitions(imported.requisitions);
      if (imported.purchaseOrders) handleChangePurchaseOrders(imported.purchaseOrders);
      if (imported.suppliers) handleChangeSuppliers(imported.suppliers);
      if (imported.catalogs) handleChangeCatalogs(imported.catalogs);
      notify(
        'ok',
        `Excel "${file.name}" importado sin pérdida de datos (hojas: ${imported.importedSheets.join(', ')}).`
      );
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Error al importar el archivo Excel.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Corporate Procura Header */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex items-start gap-4">
            <div className="shrink-0 rounded-xl border border-slate-200 bg-white p-2 shadow-2xs">
              <OfficialLogo framed={false} heightPx={46} />
            </div>
            <div>
              <div className="text-[11px] font-extrabold uppercase tracking-widest text-sky-800">
                {PROCURA_CORPORATE_META.empresa} · RIF: {PROCURA_CORPORATE_META.rif} · Contrato {PROCURA_CORPORATE_META.contrato}
              </div>
              <h2 className="mt-0.5 text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">
                SISTEMA INTEGRAL DE PROCURA Y LOGÍSTICA — PD GUATIRE
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                {PROCURA_CORPORATE_META.proyecto} · {kpis.totalItems} ítems · {kpis.uniqueRequisitions} requisiciones · {purchaseOrders.length} OC(s) emitida(s)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx"
              onChange={(e) => void handleImportXlsx(e)}
              className="hidden"
            />

            {isAuthorizedOnline && member ? (
              <div className="inline-flex h-9 items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 text-xs font-bold text-emerald-900">
                <Cloud className="h-3.5 w-3.5 text-emerald-700" />
                <span>
                  {member.fullName} ({member.role === 'admin' ? 'Admin' : member.role === 'editor' ? 'Editor' : 'Lectura'})
                </span>
                <span className="text-[10px] font-semibold text-emerald-700">
                  {cloudSyncing ? '· Guardando en línea...' : '· En línea'}
                </span>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-amber-300 bg-amber-50 px-3 text-xs font-bold text-amber-900 hover:bg-amber-100"
              >
                <Globe2 className="h-3.5 w-3.5" />
                Conectar en Línea
              </button>
            )}

            {isAdminOnline && (
              <button
                type="button"
                onClick={() => setUsersModalOpen(true)}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-sky-700 bg-sky-700 px-3 text-xs font-bold text-white hover:bg-sky-800"
              >
                <Users className="h-3.5 w-3.5" />
                Usuarios Autorizados
              </button>
            )}

            {isAuthorizedOnline &&
              canWriteOnline &&
              cloudSyncedOnce &&
              !cloudHasMasterDocs &&
              (masterItems.length > 0 ||
                purchaseOrders.length > 0 ||
                requisitions.length > 0 ||
                suppliers.length > 0 ||
                resolvedGeneralInventory.length > 0) && (
                <button
                  type="button"
                  disabled={cloudSyncing}
                  onClick={() => {
                    if (!actor) return;
                    setCloudSyncing(true);
                    void pushLocalSnapshotToCloud({
                      masterItems,
                      requisitions,
                      purchaseOrders,
                      suppliers,
                      generalInventory: resolvedGeneralInventory,
                      catalogs,
                      ocSeqFloor: loadSavedOcCorrelative(purchaseOrders),
                      actor,
                      tracked: {
                        master: trackedMasterRef.current,
                        req: trackedReqRef.current,
                        oc: trackedOcRef.current,
                        sup: trackedSupRef.current,
                        inv: createEmptyTrackedState(),
                      },
                    })
                      .then((count) => {
                        setCloudHasMasterDocs(true);
                        notify(
                          'ok',
                          `${count} registro(s) publicados en la nube y visibles desde cualquier dispositivo.`
                        );
                      })
                      .catch((err) => {
                        notify(
                          'err',
                          err instanceof Error ? err.message : 'No se pudo subir el respaldo inicial.'
                        );
                      })
                      .finally(() => setCloudSyncing(false));
                  }}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-indigo-700 px-3 text-xs font-bold text-white hover:bg-indigo-800 disabled:opacity-60"
                >
                  <CloudUpload className="h-3.5 w-3.5" />
                  Publicar Locales en Nube
                </button>
              )}

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 text-xs font-bold text-slate-800 hover:bg-slate-50"
            >
              <Upload className="h-3.5 w-3.5 text-sky-700" />
              Importar Excel (.xlsx)
            </button>

            <button
              type="button"
              onClick={handleExportFullXlsx}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-emerald-700 px-3 text-xs font-bold text-white hover:bg-emerald-800"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Exportar Libro (.xlsx)
            </button>

            {onOpenPurchaseOrders && (
              <button
                type="button"
                onClick={onOpenPurchaseOrders}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-sky-300 bg-sky-50 px-3 text-xs font-bold text-sky-900 hover:bg-sky-100"
              >
                <PackageCheck className="h-3.5 w-3.5" />
                Almacén y QR
              </button>
            )}

            {(onLockModule || isAuthorizedOnline) && (
              <button
                type="button"
                onClick={() => {
                  if (isAuthorizedOnline) {
                    void signOutGoogle();
                  }
                  onLockModule?.();
                }}
                title="Cerrar sesión y bloquear módulo de Procura"
                className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-800"
              >
                {isAuthorizedOnline ? <LogOut className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                {isAuthorizedOnline ? 'Salir' : 'Bloquear'}
              </button>
            )}
          </div>
        </div>

        {isAuthorizedOnline && lastRemoteEditor && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 text-[11px] text-emerald-900">
            <span>
              Sincronización mundial activa · Última modificación en línea por: <strong>{lastRemoteEditor}</strong>
            </span>
            {!canWriteOnline && (
              <span className="font-bold text-amber-800">
                Modo Solo Lectura (consulta y descargas habilitadas)
              </span>
            )}
          </div>
        )}

        {/* 4-Module Switcher */}
        <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-200 pt-3">
          <button
            type="button"
            onClick={() => setActiveTab('kpis')}
            className={`inline-flex items-center gap-2 whitespace-nowrap rounded-lg border px-3.5 py-2 text-xs font-bold transition-colors ${
              activeTab === 'kpis'
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100'
            }`}
          >
            <BarChart3 className="h-4 w-4" />
            1. Control Maestro e Indicadores KPIs ({kpis.totalItems})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('requisiciones')}
            className={`inline-flex items-center gap-2 whitespace-nowrap rounded-lg border px-3.5 py-2 text-xs font-bold transition-colors ${
              activeTab === 'requisiciones'
                ? 'border-sky-700 bg-sky-700 text-white'
                : 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100'
            }`}
          >
            <ClipboardCheck className="h-4 w-4" />
            2. Requisiciones y Análisis ({requisitions.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('ordenes_compra')}
            className={`inline-flex items-center gap-2 whitespace-nowrap rounded-lg border px-3.5 py-2 text-xs font-bold transition-colors ${
              activeTab === 'ordenes_compra'
                ? 'border-emerald-700 bg-emerald-700 text-white'
                : 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100'
            }`}
          >
            <ShoppingCart className="h-4 w-4" />
            3. Órdenes de Compra / Servicio ({purchaseOrders.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('proveedores')}
            className={`inline-flex items-center gap-2 whitespace-nowrap rounded-lg border px-3.5 py-2 text-xs font-bold transition-colors ${
              activeTab === 'proveedores'
                ? 'border-indigo-700 bg-indigo-700 text-white'
                : 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100'
            }`}
          >
            <Building2 className="h-4 w-4" />
            4. Proveedores y Catálogos ({suppliers.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('inventario_general')}
            className={`inline-flex items-center gap-2 whitespace-nowrap rounded-lg border px-3.5 py-2 text-xs font-bold transition-colors ${
              activeTab === 'inventario_general'
                ? 'border-teal-700 bg-teal-700 text-white'
                : 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100'
            }`}
          >
            <Boxes className="h-4 w-4" />
            5. Almacén e Inventario ({resolvedGeneralInventory.length})
          </button>
        </div>

        {toast && (
          <div
            className={`mt-3 flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold ${
              toast.tone === 'ok'
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                : 'border-rose-300 bg-rose-50 text-rose-900'
            }`}
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{toast.message}</span>
          </div>
        )}
      </section>

      {activeTab === 'kpis' && (
        <ProcuraMasterKpisTab
          items={masterItems}
          suppliers={suppliers}
          catalogs={catalogs}
          generalInventory={resolvedGeneralInventory}
          criticalConsumables={inventoryEval?.items ?? []}
          onChangeItems={handleChangeMasterItems}
          onExportXlsx={handleExportFullXlsx}
          onNotify={notify}
        />
      )}

      {activeTab === 'requisiciones' && (
        <ProcuraRequisitionTab
          requisitions={requisitions}
          masterItems={masterItems}
          suppliers={suppliers}
          catalogs={catalogs}
          generalInventory={resolvedGeneralInventory}
          criticalConsumables={inventoryEval?.items ?? []}
          onChangeRequisitions={handleChangeRequisitions}
          onPushRequisitionToMaster={handlePushRequisitionToMaster}
          onGeneratePurchaseOrderFromReq={(req, sup) => void handleGeneratePurchaseOrderFromReq(req, sup)}
          onNotify={notify}
        />
      )}

      {activeTab === 'ordenes_compra' && (
        <ProcuraPurchaseOrderTab
          purchaseOrders={purchaseOrders}
          suppliers={suppliers}
          catalogs={catalogs}
          activeOrderIdFromParent={selectedOcIdForJump}
          liveBcvRate={liveBcvRate}
          bcvRefreshing={bcvRefreshing}
          onRefreshBcvRate={handleRefreshBcvRate}
          onAllocateOcCode={handleAllocateGlobalOcCode}
          onChangePurchaseOrders={handleChangePurchaseOrders}
          onNotify={notify}
        />
      )}

      {activeTab === 'proveedores' && (
        <ProcuraSuppliersTab
          suppliers={suppliers}
          catalogs={catalogs}
          liveBcvRate={liveBcvRate}
          bcvRefreshing={bcvRefreshing}
          onRefreshBcvRate={handleRefreshBcvRate}
          onChangeSuppliers={handleChangeSuppliers}
          onChangeCatalogs={handleChangeCatalogs}
          onNotify={notify}
        />
      )}

      {activeTab === 'inventario_general' && (
        <ProcuraGeneralInventoryTab
          items={resolvedGeneralInventory}
          onChangeItems={handleUpdateGeneralInventory}
          onNotify={notify}
          readOnly={isAuthorizedOnline && !canWriteOnline}
        />
      )}

      {isAdminOnline && member && (
        <ProcuraAuthorizedUsersModal
          open={usersModalOpen}
          onClose={() => setUsersModalOpen(false)}
          currentUserUid={member.uid}
          onNotify={notify}
        />
      )}
    </div>
  );
}
