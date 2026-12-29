import {
  ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { INSTITUTIONAL_META, TankId } from '../data/activitiesData';
import {
  CustomActivityRecord,
  FieldStateMap,
} from '../types/fieldState';
import {
  PersonnelMember,
  RealHhOverrideMap,
  loadPersonnelRoster,
  loadRealHhOverrides,
  savePersonnelRoster,
  saveRealHhOverrides,
} from '../types/personnel';
import {
  EppInspectionRecord,
  SiahoIncidentRecord,
  UnsafeActRecord,
  saveEppInspections,
  saveSiahoIncidents,
  saveUnsafeActs,
} from '../types/siaho';
import {
  TankApi653EvaluationsMap,
  createDefaultTankEvaluationsMap,
  saveTankApi653Evaluations,
} from '../utils/api653SystemIntegration';
import {
  deleteLocalArchiveBlob,
  loadAllLocalArchiveBlobs,
  loadArchiveMovements,
  loadDeletedSystemFolderIds,
  loadLocalArchiveFiles,
  loadLocalArchiveFolders,
  saveArchiveMovements,
  saveDeletedSystemFolderIds,
  saveLocalArchiveBlob,
  saveLocalArchiveFiles,
  saveLocalArchiveFolders,
} from '../utils/archiveStorage';
import {
  loadBrochureProfile,
  loadBrochureTextOverrides,
  saveBrochureProfile,
  saveBrochureTextOverrides,
} from '../utils/brochureDefaults';
import {
  SgmStoreKey,
  emitCloudStoreUpdated,
  runWithoutCloudNotify,
  runWithoutCloudNotifyAsync,
  subscribeLocalStoreChanged,
} from '../utils/cloudSyncBus';
import {
  DailyConsumptionLogEntry,
  loadBitacoraConsumptionLogs,
  loadMaterialReceiptLogs,
  loadReplenishmentOrders,
  saveBitacoraConsumptionLogs,
  saveMaterialReceiptLogs,
  saveReplenishmentOrders,
} from '../utils/consumablesInventory';
import {
  SEED_CORRECTIVE_REPORTS,
  loadCorrectiveReportsHistory,
  saveCorrectiveReportsHistory,
} from '../utils/correctiveReportsHistory';
import {
  deleteEvidence,
  listAllEvidences,
  saveEvidence,
} from '../utils/evidenceStorage';
import {
  SgmTrackedCollectionState,
  SgmWorkspaceConfigPayload,
  base64ToBlob,
  blobToBase64,
  canonicalJson,
  createSgmTrackedState,
  hydrateArchiveBlobFromDoc,
  hydrateArchiveFileFromDoc,
  hydrateArchiveFolderFromDoc,
  hydrateArchiveMovementFromDoc,
  hydrateAttendanceFromDoc,
  hydrateConsumableLogFromDoc,
  hydrateCorrectiveReportFromDoc,
  hydrateCustomActivityFromDoc,
  hydrateHydrostaticReportFromDoc,
  hydrateMaterialReceiptFromDoc,
  hydrateNormativeProcurementFromDoc,
  hydrateOperationalFormatFromDoc,
  hydrateOtEvidenceFromDoc,
  hydratePersonnelFromDoc,
  hydrateQaReportFromDoc,
  hydrateReplenishmentOrderFromDoc,
  hydrateScadaAlarmTankFromDoc,
  hydrateSiahoDailyTalkFromDoc,
  hydrateSiahoEppFromDoc,
  hydrateSiahoIncidentFromDoc,
  hydrateSiahoUnsafeActFromDoc,
  hydrateTankEvaluationFromDoc,
  hydrateWorkOrderFromDoc,
  prepareEvidencesForCloudSync,
  sanitizeArchiveBlobPayload,
  sanitizeArchiveFilePayload,
  sanitizeArchiveFolderPayload,
  sanitizeArchiveMovementPayload,
  sanitizeAttendancePayload,
  sanitizeConsumableLogPayload,
  sanitizeCorrectiveReportPayload,
  sanitizeCustomActivityPayload,
  sanitizeHydrostaticReportPayload,
  sanitizeMaterialReceiptPayload,
  sanitizeNormativeProcurementPayload,
  sanitizeOperationalFormatPayload,
  sanitizeOtEvidencePayload,
  sanitizePersonnelPayload,
  sanitizeQaReportPayload,
  sanitizeReplenishmentOrderPayload,
  sanitizeSiahoDailyTalkPayload,
  sanitizeSiahoEppPayload,
  sanitizeSiahoIncidentPayload,
  sanitizeSiahoUnsafeActPayload,
  saveSgmTpmAuditToFirestore,
  saveSgmWorkspaceConfigToFirestore,
  subscribeSgmCollection,
  subscribeSgmTpmAudit,
  subscribeSgmWorkspaceConfig,
  syncScadaAlarmsMapToFirestore,
  syncSgmCollectionDiff,
  syncTankEvaluationsMapToFirestore,
  syncWorkOrdersMapToFirestore,
} from '../utils/firebaseSgmGlobalSync';
import {
  loadHydrostaticReports,
  saveHydrostaticReports,
} from '../utils/hydrostaticTestReports';
import {
  loadOperationalPackages,
  saveOperationalPackages,
} from '../utils/operationalFormatsData';
import {
  loadNormativeProcurementItems,
  saveNormativeProcurementItems,
} from '../utils/procurementNormativeEngine';
import {
  QaQualityReportRecord,
  saveQaQualityReports,
} from '../utils/qaReportPdf';
import {
  PersonnelAttendanceRecord,
  saveAttendanceRecords,
} from '../utils/qrAttendance';
import {
  ScadaAlarmHistoryRecord,
  createEmptyScadaAlarmHistory,
  loadScadaAlarmHistory,
  saveScadaAlarmHistory,
} from '../utils/scadaAlarmHeatmap';
import {
  loadSiahoDailyTalks,
  saveSiahoDailyTalks,
} from '../utils/siahoDailyTalks';
import {
  loadTpmAuditState,
  saveTpmAuditState,
} from '../utils/tpmAuditStorage';
import {
  BudgetRates,
  DailyHhOverrideMap,
  loadBudgetRates,
  loadDailyHhOverrides,
  loadProcurementState,
  saveBudgetRates,
  saveDailyHhOverrides,
  saveProcurementState,
} from '../utils/workspaceLocalStorageHelpers';
import {
  loadValuationStore,
  saveValuationStore,
} from '../data/t2301EettValuacionesData';
import {
  loadLibroObrasFolioAnchor,
  loadLibroObrasRecords,
  loadLibroObrasWatermarksConfig,
  loadPermanentWatermarkDefaults,
  saveLibroObrasFolioAnchor,
  saveLibroObrasRecords,
  saveLibroObrasWatermarksConfig,
  savePermanentWatermarkDefaults,
} from '../utils/libroObrasData';
import {
  hydrateLibroObrasPageFromDoc,
  mergeLibroObrasRecords,
  prepareLibroObrasRecordsForCloud,
  sanitizeLibroObrasPagePayload,
  saveSgmLibroObrasConfigToFirestore,
  saveSgmT2301ValuacionesToFirestore,
  subscribeSgmLibroObrasConfig,
  subscribeSgmT2301Valuaciones,
} from '../utils/firebaseLibroObrasAndValuacionesSync';
import {
  SERVER_SHARED_GENERIC_KEYS,
  fetchServerLibroObrasPages,
  fetchServerSharedBatch,
  fetchServerSharedStore,
  fetchServerSyncSnapshot,
  isServerSyncRateLimited,
  mergeServerAndLocalLibroPages,
  pushServerLibroObrasPages,
  pushServerSharedStore,
  subscribeServerSyncEvents,
} from '../utils/serverSharedSync';
import type { ProgramStartState } from '../components/ProgramStartModal';
import { useProcuraCloud } from './ProcuraCloudContext';
import { useSgmWorkspace } from './SgmWorkspaceContext';

export type SgmCloudSyncStatus = 'offline' | 'idle' | 'syncing' | 'synced' | 'error';

export interface SgmAppCloudBridge {
  programStartState: ProgramStartState;
  hiddenModules: string[];
  hiddenExtraTiles: string[];
  customActivities: CustomActivityRecord[];
  personnelRoster: PersonnelMember[];
  attendanceRecords: PersonnelAttendanceRecord[];
  siahoIncidents: SiahoIncidentRecord[];
  siahoUnsafeActs: UnsafeActRecord[];
  siahoEppInspections: EppInspectionRecord[];
  qaReports: QaQualityReportRecord[];
  tankApi653Evaluations: TankApi653EvaluationsMap;
  bitacoraLogs: DailyConsumptionLogEntry[];
  applyRemoteProgramStartState: (next: ProgramStartState) => void;
  applyRemoteHiddenModules: (next: string[]) => void;
  applyRemoteHiddenExtraTiles: (next: string[]) => void;
  applyRemoteCustomActivities: (next: CustomActivityRecord[]) => void;
  applyRemotePersonnelRoster: (next: PersonnelMember[]) => void;
  applyRemoteAttendanceRecords: (next: PersonnelAttendanceRecord[]) => void;
  applyRemoteSiahoIncidents: (next: SiahoIncidentRecord[]) => void;
  applyRemoteSiahoUnsafeActs: (next: UnsafeActRecord[]) => void;
  applyRemoteSiahoEppInspections: (next: EppInspectionRecord[]) => void;
  applyRemoteQaReports: (next: QaQualityReportRecord[]) => void;
  applyRemoteTankApi653Evaluations: (next: TankApi653EvaluationsMap) => void;
  applyRemoteBitacoraLogs: (next: DailyConsumptionLogEntry[]) => void;
}

export interface SgmGlobalCloudContextValue {
  syncStatus: SgmCloudSyncStatus;
  serverConnected: boolean;
  lastSyncedAtIso: string | null;
  lastRemoteEditor: string | null;
  pendingCount: number;
  cloudError: string | null;
  forceSyncNow: () => Promise<void>;
  syncStoreKeysNow: (keys: SgmStoreKey[]) => Promise<void>;
  registerAppBridge: (bridge: SgmAppCloudBridge | null) => void;
}

const SgmGlobalCloudContext = createContext<SgmGlobalCloudContextValue | null>(null);

function normalizeWorkspaceSyncKey(key: SgmStoreKey): SgmStoreKey {
  if (
    key === 'procurement_map' ||
    key === 'budget_rates' ||
    key === 'real_hh_overrides' ||
    key === 'daily_hh_overrides' ||
    key === 'brochure_config'
  ) {
    return 'workspace_config';
  }
  return key;
}

const WORKSPACE_CONFIG_MIRROR_KEYS: SgmStoreKey[] = [
  'workspace_config',
  'procurement_map',
  'budget_rates',
  'real_hh_overrides',
  'daily_hh_overrides',
  'brochure_config',
];

function getDefaultProgramStartState(): ProgramStartState {
  return {
    isStarted: false,
    startDate: INSTITUTIONAL_META.inicioCampana,
    startedAt: null,
  };
}

export function SgmGlobalCloudSyncProvider({ children }: { children: ReactNode }) {
  const {
    authReady,
    isAuthorizedOnline,
    canWriteOnline,
    isAdminOnline,
    member,
    actor,
  } = useProcuraCloud();
  const { fieldStateMap, replaceFieldStateMap } = useSgmWorkspace();

  const [syncStatus, setSyncStatus] = useState<SgmCloudSyncStatus>('idle');
  const [serverConnected, setServerConnected] = useState<boolean>(false);
  const [lastSyncedAtIso, setLastSyncedAtIso] = useState<string | null>(null);
  const [lastRemoteEditor, setLastRemoteEditor] = useState<string | null>(null);
  const [pendingCount, setPendingCount] = useState<number>(0);
  const [cloudError, setCloudError] = useState<string | null>(null);

  const bridgeRef = useRef<SgmAppCloudBridge | null>(null);
  const fieldStateMapRef = useRef<FieldStateMap>(fieldStateMap);
  const replaceFieldStateMapRef = useRef(replaceFieldStateMap);
  const canWriteOnlineRef = useRef(canWriteOnline);
  const isAdminOnlineRef = useRef(isAdminOnline);
  const actorRef = useRef(actor);

  useEffect(() => {
    fieldStateMapRef.current = fieldStateMap;
  }, [fieldStateMap]);

  useEffect(() => {
    replaceFieldStateMapRef.current = replaceFieldStateMap;
  }, [replaceFieldStateMap]);

  useEffect(() => {
    canWriteOnlineRef.current = canWriteOnline;
    isAdminOnlineRef.current = isAdminOnline;
    actorRef.current = actor;
  }, [canWriteOnline, isAdminOnline, actor]);

  // Tracked states for all collections
  const trackedRef = useRef({
    work_orders: createSgmTrackedState(),
    custom_activities: createSgmTrackedState(),
    personnel: createSgmTrackedState(),
    attendance: createSgmTrackedState(),
    siaho_incidents: createSgmTrackedState(),
    siaho_unsafe_acts: createSgmTrackedState(),
    siaho_epp: createSgmTrackedState(),
    siaho_daily_talks: createSgmTrackedState(),
    tank_evaluations: createSgmTrackedState(),
    qa_reports: createSgmTrackedState(),
    operational_formats: createSgmTrackedState(),
    scada_alarms: createSgmTrackedState(),
    consumable_logs: createSgmTrackedState(),
    replenishment_orders: createSgmTrackedState(),
    material_receipts: createSgmTrackedState(),
    normative_procurement: createSgmTrackedState(),
    corrective_reports: createSgmTrackedState(),
    hydrostatic_reports: createSgmTrackedState(),
    archive_folders: createSgmTrackedState(),
    archive_files: createSgmTrackedState(),
    archive_blobs: createSgmTrackedState(),
    archive_movements: createSgmTrackedState(),
    ot_evidences: createSgmTrackedState(),
    libro_obras_pages: createSgmTrackedState(),
  });

  const workspaceConfigInCloudRef = useRef(false);
  const workspaceConfigFpRef = useRef<string | null>(null);
  const tpmAuditInCloudRef = useRef(false);
  const tpmAuditFpRef = useRef<string | null>(null);
  const libroObrasConfigInCloudRef = useRef(false);
  const libroObrasConfigFpRef = useRef<string | null>(null);
  const t2301ValuacionesInCloudRef = useRef(false);
  const t2301ValuacionesFpRef = useRef<string | null>(null);

  // Fingerprints of last hydrated/pushed React-level values to avoid echo loops
  const lastReactFpsRef = useRef<Map<string, string>>(new Map());
  const remoteHydratingKeysRef = useRef<Set<string>>(new Set());

  const previousEvidenceCloudIdsRef = useRef<Set<string>>(new Set());
  const previousArchiveBlobCloudIdsRef = useRef<Set<string>>(new Set());
  const previousLibroObrasCloudIdsRef = useRef<Set<string>>(new Set());

  const dirtyKeysRef = useRef<Set<SgmStoreKey>>(new Set());
  const flushTimerRef = useRef<number | null>(null);
  const flushingPromiseRef = useRef<Promise<void> | null>(null);
  const initialConnectSeededRef = useRef(false);

  const serverDirtyKeysRef = useRef<Set<SgmStoreKey>>(new Set());
  const serverFlushTimerRef = useRef<number | null>(null);
  const serverFlushingRef = useRef<Promise<void> | null>(null);
  const serverInitDoneRef = useRef(false);

  const isCloudActive = Boolean(authReady && isAuthorizedOnline && member?.uid);

  const buildCurrentWorkspaceConfigPayload = useCallback((): SgmWorkspaceConfigPayload => {
    const bridge = bridgeRef.current;
    return {
      programStartState: bridge?.programStartState ?? getDefaultProgramStartState(),
      hiddenModules: bridge?.hiddenModules ?? [],
      hiddenExtraTiles: bridge?.hiddenExtraTiles ?? [],
      realHhOverrides: loadRealHhOverrides(),
      dailyHhOverrides: loadDailyHhOverrides(),
      procurementMap: loadProcurementState(),
      budgetRates: loadBudgetRates(),
      brochureProfile: loadBrochureProfile(),
      brochureTextOverrides: loadBrochureTextOverrides(),
      archiveDeletedSystemFolderIds: Array.from(loadDeletedSystemFolderIds()),
    };
  }, []);

  const syncSingleStoreKey = useCallback(
    async (rawKey: SgmStoreKey) => {
      const key = normalizeWorkspaceSyncKey(rawKey);
      const currentActor = actorRef.current;
      if (!canWriteOnlineRef.current || !currentActor) return;
      const isAdmin = isAdminOnlineRef.current;
      const bridge = bridgeRef.current;
      const t = trackedRef.current;

      switch (key) {
        case 'workspace_config': {
          const payload = buildCurrentWorkspaceConfigPayload();
          const fp = await saveSgmWorkspaceConfigToFirestore(
            payload,
            currentActor,
            workspaceConfigInCloudRef.current
          );
          workspaceConfigInCloudRef.current = true;
          workspaceConfigFpRef.current = fp;
          break;
        }
        case 'work_orders': {
          await syncWorkOrdersMapToFirestore(
            fieldStateMapRef.current,
            t.work_orders,
            currentActor,
            isAdmin
          );
          break;
        }
        case 'custom_activities': {
          const items = bridge?.customActivities ?? [];
          await syncSgmCollectionDiff({
            collectionName: 'sgm_custom_activities',
            items,
            tracked: t.custom_activities,
            actor: currentActor,
            isAdminOnline: isAdmin,
            allowDelete: true,
            sanitize: sanitizeCustomActivityPayload,
          });
          break;
        }
        case 'personnel': {
          const items = bridge?.personnelRoster ?? loadPersonnelRoster();
          await syncSgmCollectionDiff({
            collectionName: 'sgm_personnel',
            items,
            tracked: t.personnel,
            actor: currentActor,
            isAdminOnline: isAdmin,
            allowDelete: true,
            sanitize: sanitizePersonnelPayload,
          });
          break;
        }
        case 'attendance': {
          const items = bridge?.attendanceRecords ?? [];
          await syncSgmCollectionDiff({
            collectionName: 'sgm_attendance',
            items,
            tracked: t.attendance,
            actor: currentActor,
            isAdminOnline: isAdmin,
            allowDelete: true,
            sanitize: sanitizeAttendancePayload,
          });
          break;
        }
        case 'siaho_incidents': {
          const items = bridge?.siahoIncidents ?? [];
          await syncSgmCollectionDiff({
            collectionName: 'sgm_siaho_incidents',
            items,
            tracked: t.siaho_incidents,
            actor: currentActor,
            isAdminOnline: isAdmin,
            allowDelete: true,
            sanitize: sanitizeSiahoIncidentPayload,
          });
          break;
        }
        case 'siaho_unsafe_acts': {
          const items = bridge?.siahoUnsafeActs ?? [];
          await syncSgmCollectionDiff({
            collectionName: 'sgm_siaho_unsafe_acts',
            items,
            tracked: t.siaho_unsafe_acts,
            actor: currentActor,
            isAdminOnline: isAdmin,
            allowDelete: true,
            sanitize: sanitizeSiahoUnsafeActPayload,
          });
          break;
        }
        case 'siaho_epp': {
          const items = bridge?.siahoEppInspections ?? [];
          await syncSgmCollectionDiff({
            collectionName: 'sgm_siaho_epp',
            items,
            tracked: t.siaho_epp,
            actor: currentActor,
            isAdminOnline: isAdmin,
            allowDelete: true,
            sanitize: sanitizeSiahoEppPayload,
          });
          break;
        }
        case 'siaho_daily_talks': {
          const items = loadSiahoDailyTalks();
          await syncSgmCollectionDiff({
            collectionName: 'sgm_siaho_daily_talks',
            items,
            tracked: t.siaho_daily_talks,
            actor: currentActor,
            isAdminOnline: isAdmin,
            allowDelete: true,
            sanitize: sanitizeSiahoDailyTalkPayload,
          });
          break;
        }
        case 'tank_evaluations': {
          const map = bridge?.tankApi653Evaluations ?? createDefaultTankEvaluationsMap();
          await syncTankEvaluationsMapToFirestore(map, t.tank_evaluations, currentActor);
          break;
        }
        case 'qa_reports': {
          const items = bridge?.qaReports ?? [];
          await syncSgmCollectionDiff({
            collectionName: 'sgm_qa_reports',
            items,
            tracked: t.qa_reports,
            actor: currentActor,
            isAdminOnline: isAdmin,
            allowDelete: true,
            sanitize: sanitizeQaReportPayload,
          });
          break;
        }
        case 'operational_formats': {
          const items = loadOperationalPackages();
          await syncSgmCollectionDiff({
            collectionName: 'sgm_operational_formats',
            items,
            tracked: t.operational_formats,
            actor: currentActor,
            isAdminOnline: isAdmin,
            allowDelete: true,
            sanitize: sanitizeOperationalFormatPayload,
          });
          break;
        }
        case 'scada_alarms': {
          const map = loadScadaAlarmHistory();
          await syncScadaAlarmsMapToFirestore(map, t.scada_alarms, currentActor);
          break;
        }
        case 'consumable_logs': {
          const items = bridge?.bitacoraLogs ?? loadBitacoraConsumptionLogs();
          await syncSgmCollectionDiff({
            collectionName: 'sgm_consumable_logs',
            items,
            tracked: t.consumable_logs,
            actor: currentActor,
            isAdminOnline: isAdmin,
            allowDelete: true,
            sanitize: sanitizeConsumableLogPayload,
          });
          break;
        }
        case 'replenishment_orders': {
          const items = loadReplenishmentOrders();
          await syncSgmCollectionDiff({
            collectionName: 'sgm_replenishment_orders',
            items,
            tracked: t.replenishment_orders,
            actor: currentActor,
            isAdminOnline: isAdmin,
            allowDelete: true,
            sanitize: sanitizeReplenishmentOrderPayload,
          });
          break;
        }
        case 'material_receipts': {
          const items = loadMaterialReceiptLogs();
          await syncSgmCollectionDiff({
            collectionName: 'sgm_material_receipts',
            items,
            tracked: t.material_receipts,
            actor: currentActor,
            isAdminOnline: isAdmin,
            allowDelete: true,
            sanitize: sanitizeMaterialReceiptPayload,
          });
          break;
        }
        case 'normative_procurement': {
          const items = loadNormativeProcurementItems();
          await syncSgmCollectionDiff({
            collectionName: 'sgm_normative_procurement',
            items,
            tracked: t.normative_procurement,
            actor: currentActor,
            isAdminOnline: isAdmin,
            allowDelete: true,
            sanitize: sanitizeNormativeProcurementPayload,
          });
          break;
        }
        case 'corrective_reports': {
          const items = loadCorrectiveReportsHistory();
          await syncSgmCollectionDiff({
            collectionName: 'sgm_corrective_reports',
            items,
            tracked: t.corrective_reports,
            actor: currentActor,
            isAdminOnline: isAdmin,
            allowDelete: true,
            sanitize: sanitizeCorrectiveReportPayload,
          });
          break;
        }
        case 'hydrostatic_reports': {
          const items = loadHydrostaticReports();
          await syncSgmCollectionDiff({
            collectionName: 'sgm_hydrostatic_reports',
            items,
            tracked: t.hydrostatic_reports,
            actor: currentActor,
            isAdminOnline: isAdmin,
            allowDelete: true,
            sanitize: sanitizeHydrostaticReportPayload,
          });
          break;
        }
        case 'tpm_audit': {
          const roster = bridge?.personnelRoster ?? loadPersonnelRoster();
          const audit = loadTpmAuditState(roster);
          const fp = await saveSgmTpmAuditToFirestore(
            audit,
            currentActor,
            tpmAuditInCloudRef.current
          );
          tpmAuditInCloudRef.current = true;
          tpmAuditFpRef.current = fp;
          break;
        }
        case 'archive_folders': {
          const items = loadLocalArchiveFolders();
          await syncSgmCollectionDiff({
            collectionName: 'sgm_archive_folders',
            items,
            tracked: t.archive_folders,
            actor: currentActor,
            isAdminOnline: isAdmin,
            allowDelete: true,
            sanitize: sanitizeArchiveFolderPayload,
          });
          break;
        }
        case 'archive_files': {
          const items = loadLocalArchiveFiles();
          await syncSgmCollectionDiff({
            collectionName: 'sgm_archive_files',
            items,
            tracked: t.archive_files,
            actor: currentActor,
            isAdminOnline: isAdmin,
            allowDelete: true,
            sanitize: sanitizeArchiveFilePayload,
          });
          break;
        }
        case 'archive_blobs': {
          const blobs = await loadAllLocalArchiveBlobs();
          const cloudEligible: Array<{
            fileId: string;
            mimeType: string;
            dataBase64: string;
          }> = [];
          for (const row of blobs) {
            if (row.blob.size > 540_000) continue;
            const b64 = await blobToBase64(row.blob);
            if (!b64 || b64.length > 760_000) continue;
            cloudEligible.push({
              fileId: row.id,
              mimeType: row.blob.type || 'application/octet-stream',
              dataBase64: b64,
            });
          }
          await syncSgmCollectionDiff({
            collectionName: 'sgm_archive_blobs',
            items: cloudEligible,
            tracked: t.archive_blobs,
            actor: currentActor,
            isAdminOnline: isAdmin,
            allowDelete: true,
            sanitize: sanitizeArchiveBlobPayload,
          });
          break;
        }
        case 'archive_movements': {
          const items = loadArchiveMovements();
          await syncSgmCollectionDiff({
            collectionName: 'sgm_archive_movements',
            items,
            tracked: t.archive_movements,
            actor: currentActor,
            isAdminOnline: isAdmin,
            allowDelete: true,
            sanitize: sanitizeArchiveMovementPayload,
          });
          break;
        }
        case 'ot_evidences': {
          const allLocal = await listAllEvidences();
          const cloudItems = await prepareEvidencesForCloudSync(allLocal);
          await syncSgmCollectionDiff({
            collectionName: 'sgm_ot_evidences',
            items: cloudItems,
            tracked: t.ot_evidences,
            actor: currentActor,
            isAdminOnline: isAdmin,
            allowDelete: true,
            sanitize: sanitizeOtEvidencePayload,
          });
          break;
        }
        case 'libro_obras_pages': {
          const localPages = loadLibroObrasRecords();
          const cloudPages = await prepareLibroObrasRecordsForCloud(localPages);
          await syncSgmCollectionDiff({
            collectionName: 'sgm_libro_obras_pages',
            items: cloudPages,
            tracked: t.libro_obras_pages,
            actor: currentActor,
            isAdminOnline: isAdmin,
            // Explicit deletions use deleteSgmLibroObrasPage so stale tabs never wipe other devices' pages
            allowDelete: false,
            sanitize: sanitizeLibroObrasPagePayload,
          });
          break;
        }
        case 'libro_obras_config': {
          const perm = loadPermanentWatermarkDefaults();
          const currentWm = loadLibroObrasWatermarksConfig();
          const anchor = loadLibroObrasFolioAnchor() ?? 0;
          const activePage = loadLibroObrasRecords()[0];
          const fp = await saveSgmLibroObrasConfigToFirestore(
            {
              config: perm?.config ?? currentWm,
              mostrarMarcasDeAgua:
                perm?.mostrarMarcasDeAgua ?? activePage?.mostrarMarcasDeAgua ?? true,
              opacidadMarcaAgua:
                perm?.opacidadMarcaAgua ?? activePage?.opacidadMarcaAgua ?? 0.25,
              hasPermanentDefaults: Boolean(perm),
              permanentSavedAt: perm?.savedAt ?? '',
              folioAnchor: anchor,
            },
            currentActor,
            libroObrasConfigInCloudRef.current
          );
          libroObrasConfigInCloudRef.current = true;
          libroObrasConfigFpRef.current = fp;
          break;
        }
        case 't2301_valuaciones': {
          const store = loadValuationStore();
          const fp = await saveSgmT2301ValuacionesToFirestore(
            store,
            currentActor,
            t2301ValuacionesInCloudRef.current
          );
          t2301ValuacionesInCloudRef.current = true;
          t2301ValuacionesFpRef.current = fp;
          break;
        }
      }
    },
    [buildCurrentWorkspaceConfigPayload]
  );

  const flushDirtyQueue = useCallback(async () => {
    if (!canWriteOnlineRef.current || !actorRef.current) return;
    if (dirtyKeysRef.current.size === 0) return;

    if (flushingPromiseRef.current) {
      await flushingPromiseRef.current;
      if (dirtyKeysRef.current.size === 0) return;
    }

    const keysToSync = Array.from(dirtyKeysRef.current);
    dirtyKeysRef.current.clear();
    setPendingCount(0);
    setSyncStatus('syncing');

    const run = (async () => {
      try {
        for (const key of keysToSync) {
          await syncSingleStoreKey(key);
        }
        setCloudError(null);
        setLastSyncedAtIso(new Date().toISOString());
        setSyncStatus('synced');
      } catch (err) {
        keysToSync.forEach((k) => dirtyKeysRef.current.add(k));
        setPendingCount(dirtyKeysRef.current.size);
        setSyncStatus('error');
        setCloudError(
          err instanceof Error
            ? err.message
            : 'Error sincronizando cambios automáticos en la nube.'
        );
      }
    })();

    flushingPromiseRef.current = run;
    try {
      await run;
    } finally {
      flushingPromiseRef.current = null;
    }
  }, [syncSingleStoreKey]);

  const queueDirtyKeys = useCallback(
    (keys: SgmStoreKey[], immediate = false) => {
      if (!canWriteOnlineRef.current) return;
      keys.forEach((raw) => dirtyKeysRef.current.add(normalizeWorkspaceSyncKey(raw)));
      setPendingCount(dirtyKeysRef.current.size);

      if (flushTimerRef.current) {
        window.clearTimeout(flushTimerRef.current);
        flushTimerRef.current = null;
      }

      if (immediate) {
        void flushDirtyQueue();
        return;
      }

      flushTimerRef.current = window.setTimeout(() => {
        flushTimerRef.current = null;
        void flushDirtyQueue();
      }, 1200);
    },
    [flushDirtyQueue]
  );

  const readLocalStoreForServer = useCallback(
    (key: SgmStoreKey): unknown => {
      const bridge = bridgeRef.current;
      switch (key) {
        case 'workspace_config':
          return buildCurrentWorkspaceConfigPayload();
        case 'work_orders':
          return fieldStateMapRef.current;
        case 'custom_activities':
          return bridge?.customActivities ?? [];
        case 'personnel':
          return bridge?.personnelRoster ?? loadPersonnelRoster();
        case 'attendance':
          return bridge?.attendanceRecords ?? [];
        case 'siaho_incidents':
          return bridge?.siahoIncidents ?? [];
        case 'siaho_unsafe_acts':
          return bridge?.siahoUnsafeActs ?? [];
        case 'siaho_epp':
          return bridge?.siahoEppInspections ?? [];
        case 'siaho_daily_talks':
          return loadSiahoDailyTalks();
        case 'tank_evaluations':
          return bridge?.tankApi653Evaluations ?? createDefaultTankEvaluationsMap();
        case 'qa_reports':
          return bridge?.qaReports ?? [];
        case 'operational_formats':
          return loadOperationalPackages();
        case 'scada_alarms':
          return loadScadaAlarmHistory();
        case 'consumable_logs':
          return bridge?.bitacoraLogs ?? loadBitacoraConsumptionLogs();
        case 'replenishment_orders':
          return loadReplenishmentOrders();
        case 'material_receipts':
          return loadMaterialReceiptLogs();
        case 'normative_procurement':
          return loadNormativeProcurementItems();
        case 'corrective_reports':
          return loadCorrectiveReportsHistory();
        case 'hydrostatic_reports':
          return loadHydrostaticReports();
        case 'tpm_audit': {
          const roster = bridge?.personnelRoster ?? loadPersonnelRoster();
          return loadTpmAuditState(roster);
        }
        case 'archive_folders':
          return loadLocalArchiveFolders();
        case 'archive_files':
          return loadLocalArchiveFiles();
        case 'archive_movements':
          return loadArchiveMovements();
        case 'libro_obras_config': {
          const perm = loadPermanentWatermarkDefaults();
          const currentWm = loadLibroObrasWatermarksConfig();
          const anchor = loadLibroObrasFolioAnchor() ?? 0;
          const activePage = loadLibroObrasRecords()[0];
          return {
            config: perm?.config ?? currentWm,
            mostrarMarcasDeAgua:
              perm?.mostrarMarcasDeAgua ?? activePage?.mostrarMarcasDeAgua ?? true,
            opacidadMarcaAgua:
              perm?.opacidadMarcaAgua ?? activePage?.opacidadMarcaAgua ?? 0.25,
            hasPermanentDefaults: Boolean(perm),
            permanentSavedAt: perm?.savedAt ?? '',
            folioAnchor: anchor,
          };
        }
        case 't2301_valuaciones':
          return loadValuationStore();
        default:
          return null;
      }
    },
    [buildCurrentWorkspaceConfigPayload]
  );

  const hasMeaningfulLocalStoreData = useCallback((key: SgmStoreKey, data: unknown): boolean => {
    if (!data) return false;
    if (Array.isArray(data)) return data.length > 0;
    if (typeof data !== 'object') return false;
    const obj = data as Record<string, unknown>;
    if (key === 'libro_obras_config') {
      const cfg = obj.config as { civ?: { dataUrl?: string | null }; fjja?: { dataUrl?: string | null } } | undefined;
      return Boolean(obj.hasPermanentDefaults || cfg?.civ?.dataUrl || cfg?.fjja?.dataUrl || Number(obj.folioAnchor || 0) > 0);
    }
    if (key === 't2301_valuaciones') {
      const unitPrices = obj.unitPrices as Record<string, unknown> | undefined;
      const periods = Array.isArray(obj.periods) ? (obj.periods as Array<Record<string, unknown>>) : [];
      return Boolean(
        (unitPrices && Object.keys(unitPrices).length > 0) ||
          periods.some(
            (p) =>
              (p.entries && typeof p.entries === 'object' && Object.keys(p.entries as object).length > 0) ||
              (Array.isArray(p.resolvedDiscrepancies) && p.resolvedDiscrepancies.length > 0) ||
              (typeof p.observaciones === 'string' && p.observaciones.trim().length > 0)
          )
      );
    }
    return Object.keys(obj).length > 0;
  }, []);

  const applyServerStorePayload = useCallback((key: SgmStoreKey, data: unknown) => {
    if (!data || typeof data !== 'object') return;
    const bridge = bridgeRef.current;
    switch (key) {
      case 'workspace_config': {
        const cfg = data as Partial<SgmWorkspaceConfigPayload>;
        runWithoutCloudNotify(() => {
          if (cfg.realHhOverrides) saveRealHhOverrides(cfg.realHhOverrides);
          if (cfg.dailyHhOverrides) saveDailyHhOverrides(cfg.dailyHhOverrides as DailyHhOverrideMap);
          if (cfg.procurementMap) saveProcurementState(cfg.procurementMap);
          if (cfg.budgetRates) saveBudgetRates(cfg.budgetRates as BudgetRates);
          if (cfg.brochureProfile) saveBrochureProfile(cfg.brochureProfile);
          if (cfg.brochureTextOverrides) saveBrochureTextOverrides(cfg.brochureTextOverrides);
          if (Array.isArray(cfg.archiveDeletedSystemFolderIds)) {
            saveDeletedSystemFolderIds(new Set(cfg.archiveDeletedSystemFolderIds));
          }
        });
        if (bridge && cfg.programStartState && Array.isArray(cfg.hiddenModules) && Array.isArray(cfg.hiddenExtraTiles)) {
          const nextFp = canonicalJson({
            programStartState: cfg.programStartState,
            hiddenModules: cfg.hiddenModules,
            hiddenExtraTiles: cfg.hiddenExtraTiles,
          });
          if (lastReactFpsRef.current.get('workspace_config') !== nextFp) {
            remoteHydratingKeysRef.current.add('workspace_config');
            lastReactFpsRef.current.set('workspace_config', nextFp);
            bridge.applyRemoteProgramStartState(cfg.programStartState);
            bridge.applyRemoteHiddenModules(cfg.hiddenModules);
            bridge.applyRemoteHiddenExtraTiles(cfg.hiddenExtraTiles);
          }
        }
        emitCloudStoreUpdated([...WORKSPACE_CONFIG_MIRROR_KEYS, 'archive_folders']);
        break;
      }
      case 'work_orders': {
        const map = data as FieldStateMap;
        const nextFp = canonicalJson(map);
        if (lastReactFpsRef.current.get('work_orders') !== nextFp) {
          remoteHydratingKeysRef.current.add('work_orders');
          lastReactFpsRef.current.set('work_orders', nextFp);
          replaceFieldStateMapRef.current(map);
          emitCloudStoreUpdated(['work_orders']);
        }
        break;
      }
      case 'custom_activities': {
        if (!Array.isArray(data)) break;
        const list = data as CustomActivityRecord[];
        const nextFp = canonicalJson(list);
        if (bridge && lastReactFpsRef.current.get('custom_activities') !== nextFp) {
          remoteHydratingKeysRef.current.add('custom_activities');
          lastReactFpsRef.current.set('custom_activities', nextFp);
          bridge.applyRemoteCustomActivities(list);
          emitCloudStoreUpdated(['custom_activities']);
        }
        break;
      }
      case 'personnel': {
        if (!Array.isArray(data)) break;
        const list = data as PersonnelMember[];
        runWithoutCloudNotify(() => savePersonnelRoster(list));
        if (bridge) {
          const nextFp = canonicalJson(list);
          if (lastReactFpsRef.current.get('personnel') !== nextFp) {
            remoteHydratingKeysRef.current.add('personnel');
            lastReactFpsRef.current.set('personnel', nextFp);
            bridge.applyRemotePersonnelRoster(list);
          }
        }
        emitCloudStoreUpdated(['personnel']);
        break;
      }
      case 'attendance': {
        if (!Array.isArray(data)) break;
        const list = data as PersonnelAttendanceRecord[];
        runWithoutCloudNotify(() => saveAttendanceRecords(list));
        if (bridge) {
          remoteHydratingKeysRef.current.add('attendance');
          lastReactFpsRef.current.set('attendance', canonicalJson(list));
          bridge.applyRemoteAttendanceRecords(list);
        }
        emitCloudStoreUpdated(['attendance']);
        break;
      }
      case 'siaho_incidents': {
        if (!Array.isArray(data)) break;
        const list = data as SiahoIncidentRecord[];
        runWithoutCloudNotify(() => saveSiahoIncidents(list));
        if (bridge) {
          remoteHydratingKeysRef.current.add('siaho_incidents');
          lastReactFpsRef.current.set('siaho_incidents', canonicalJson(list));
          bridge.applyRemoteSiahoIncidents(list);
        }
        emitCloudStoreUpdated(['siaho_incidents']);
        break;
      }
      case 'siaho_unsafe_acts': {
        if (!Array.isArray(data)) break;
        const list = data as UnsafeActRecord[];
        runWithoutCloudNotify(() => saveUnsafeActs(list));
        if (bridge) {
          remoteHydratingKeysRef.current.add('siaho_unsafe_acts');
          lastReactFpsRef.current.set('siaho_unsafe_acts', canonicalJson(list));
          bridge.applyRemoteSiahoUnsafeActs(list);
        }
        emitCloudStoreUpdated(['siaho_unsafe_acts']);
        break;
      }
      case 'siaho_epp': {
        if (!Array.isArray(data)) break;
        const list = data as EppInspectionRecord[];
        runWithoutCloudNotify(() => saveEppInspections(list));
        if (bridge) {
          remoteHydratingKeysRef.current.add('siaho_epp');
          lastReactFpsRef.current.set('siaho_epp', canonicalJson(list));
          bridge.applyRemoteSiahoEppInspections(list);
        }
        emitCloudStoreUpdated(['siaho_epp']);
        break;
      }
      case 'siaho_daily_talks':
        if (Array.isArray(data)) {
          runWithoutCloudNotify(() => saveSiahoDailyTalks(data as ReturnType<typeof loadSiahoDailyTalks>));
          emitCloudStoreUpdated(['siaho_daily_talks']);
        }
        break;
      case 'tank_evaluations': {
        const map = data as TankApi653EvaluationsMap;
        runWithoutCloudNotify(() => saveTankApi653Evaluations(map));
        if (bridge) {
          remoteHydratingKeysRef.current.add('tank_evaluations');
          lastReactFpsRef.current.set('tank_evaluations', canonicalJson(map));
          bridge.applyRemoteTankApi653Evaluations(map);
        }
        emitCloudStoreUpdated(['tank_evaluations']);
        break;
      }
      case 'qa_reports': {
        if (!Array.isArray(data)) break;
        const list = data as QaQualityReportRecord[];
        runWithoutCloudNotify(() => saveQaQualityReports(list));
        if (bridge) {
          remoteHydratingKeysRef.current.add('qa_reports');
          lastReactFpsRef.current.set('qa_reports', canonicalJson(list));
          bridge.applyRemoteQaReports(list);
        }
        emitCloudStoreUpdated(['qa_reports']);
        break;
      }
      case 'operational_formats':
        if (Array.isArray(data)) {
          runWithoutCloudNotify(() => saveOperationalPackages(data as ReturnType<typeof loadOperationalPackages>));
          emitCloudStoreUpdated(['operational_formats']);
        }
        break;
      case 'scada_alarms':
        runWithoutCloudNotify(() => saveScadaAlarmHistory(data as ReturnType<typeof loadScadaAlarmHistory>));
        emitCloudStoreUpdated(['scada_alarms']);
        break;
      case 'consumable_logs': {
        if (!Array.isArray(data)) break;
        const list = data as DailyConsumptionLogEntry[];
        runWithoutCloudNotify(() => saveBitacoraConsumptionLogs(list));
        if (bridge) {
          remoteHydratingKeysRef.current.add('consumable_logs');
          lastReactFpsRef.current.set('consumable_logs', canonicalJson(list));
          bridge.applyRemoteBitacoraLogs(list);
        }
        emitCloudStoreUpdated(['consumable_logs']);
        break;
      }
      case 'replenishment_orders':
        if (Array.isArray(data)) {
          runWithoutCloudNotify(() => saveReplenishmentOrders(data as ReturnType<typeof loadReplenishmentOrders>));
          emitCloudStoreUpdated(['replenishment_orders']);
        }
        break;
      case 'material_receipts':
        if (Array.isArray(data)) {
          runWithoutCloudNotify(() => saveMaterialReceiptLogs(data as ReturnType<typeof loadMaterialReceiptLogs>));
          emitCloudStoreUpdated(['material_receipts']);
        }
        break;
      case 'normative_procurement':
        if (Array.isArray(data)) {
          runWithoutCloudNotify(() => saveNormativeProcurementItems(data as ReturnType<typeof loadNormativeProcurementItems>));
          emitCloudStoreUpdated(['normative_procurement']);
        }
        break;
      case 'corrective_reports':
        if (Array.isArray(data)) {
          runWithoutCloudNotify(() => saveCorrectiveReportsHistory(data as ReturnType<typeof loadCorrectiveReportsHistory>));
          emitCloudStoreUpdated(['corrective_reports']);
        }
        break;
      case 'hydrostatic_reports':
        if (Array.isArray(data)) {
          runWithoutCloudNotify(() => saveHydrostaticReports(data as ReturnType<typeof loadHydrostaticReports>));
          emitCloudStoreUpdated(['hydrostatic_reports']);
        }
        break;
      case 'tpm_audit':
        runWithoutCloudNotify(() => saveTpmAuditState(data as ReturnType<typeof loadTpmAuditState>));
        emitCloudStoreUpdated(['tpm_audit']);
        break;
      case 'archive_folders':
        if (Array.isArray(data)) {
          runWithoutCloudNotify(() => saveLocalArchiveFolders(data as ReturnType<typeof loadLocalArchiveFolders>));
          emitCloudStoreUpdated(['archive_folders']);
        }
        break;
      case 'archive_files':
        if (Array.isArray(data)) {
          runWithoutCloudNotify(() => saveLocalArchiveFiles(data as ReturnType<typeof loadLocalArchiveFiles>));
          emitCloudStoreUpdated(['archive_files']);
        }
        break;
      case 'archive_movements':
        if (Array.isArray(data)) {
          runWithoutCloudNotify(() => saveArchiveMovements(data as ReturnType<typeof loadArchiveMovements>));
          emitCloudStoreUpdated(['archive_movements']);
        }
        break;
      case 'libro_obras_config': {
        const payload = data as {
          config?: ReturnType<typeof loadLibroObrasWatermarksConfig>;
          mostrarMarcasDeAgua?: boolean;
          opacidadMarcaAgua?: number;
          hasPermanentDefaults?: boolean;
          folioAnchor?: number;
        };
        if (payload.config) {
          runWithoutCloudNotify(() => {
            if (payload.hasPermanentDefaults) {
              savePermanentWatermarkDefaults(
                payload.config!,
                typeof payload.mostrarMarcasDeAgua === 'boolean' ? payload.mostrarMarcasDeAgua : true,
                typeof payload.opacidadMarcaAgua === 'number' ? payload.opacidadMarcaAgua : 0.25
              );
            } else {
              saveLibroObrasWatermarksConfig(payload.config!);
            }
            if (typeof payload.folioAnchor === 'number' && payload.folioAnchor > 0) {
              saveLibroObrasFolioAnchor(payload.folioAnchor);
            }
          });
          emitCloudStoreUpdated(['libro_obras_config']);
        }
        break;
      }
      case 't2301_valuaciones':
        runWithoutCloudNotify(() => saveValuationStore(data as ReturnType<typeof loadValuationStore>));
        emitCloudStoreUpdated(['t2301_valuaciones']);
        break;
      default:
        break;
    }
  }, []);

  const pullServerKeys = useCallback(
    async (keys: SgmStoreKey[], allowSeedFromLocal = false) => {
      if (isServerSyncRateLimited()) return;
      const normalizedKeys = Array.from(
        new Set(keys.map((k) => normalizeWorkspaceSyncKey(k)))
      ).filter(
        (key) => key === 'libro_obras_pages' || SERVER_SHARED_GENERIC_KEYS.has(key)
      );
      if (normalizedKeys.length === 0) return;

      // Batch into a single HTTP request whenever pulling more than 1 key
      if (normalizedKeys.length > 1) {
        const batch = await fetchServerSharedBatch(normalizedKeys);
        if (batch?.ok) {
          setServerConnected(true);
          for (const key of normalizedKeys) {
            if (isServerSyncRateLimited()) break;
            if (key === 'libro_obras_pages' && batch.libroObras?.ok) {
              const localPages = loadLibroObrasRecords();
              const { merged, hasLocalNewer } = mergeServerAndLocalLibroPages(
                batch.libroObras.pages,
                localPages,
                batch.libroObras.deletedIds || {}
              );
              if (merged.length > 0 || Object.keys(batch.libroObras.deletedIds || {}).length > 0) {
                runWithoutCloudNotify(() => saveLibroObrasRecords(merged));
                emitCloudStoreUpdated(['libro_obras_pages']);
              }
              if (allowSeedFromLocal && hasLocalNewer) {
                const compacted = await prepareLibroObrasRecordsForCloud(merged);
                await pushServerLibroObrasPages(compacted);
              }
              continue;
            }
            if (!SERVER_SHARED_GENERIC_KEYS.has(key)) continue;
            if (serverDirtyKeysRef.current.has(key)) continue;
            const entry = batch.stores?.[key];
            if (!entry) continue;
            if (entry.exists && entry.data != null) {
              applyServerStorePayload(key, entry.data);
            } else if (allowSeedFromLocal) {
              const localData = readLocalStoreForServer(key);
              if (hasMeaningfulLocalStoreData(key, localData)) {
                await pushServerSharedStore(key, localData);
                await new Promise((r) => window.setTimeout(r, 150));
              }
            }
          }
          setLastSyncedAtIso(new Date().toISOString());
          setSyncStatus((prev) => (prev === 'syncing' ? prev : 'synced'));
          return;
        }
      }

      for (const key of normalizedKeys) {
        if (isServerSyncRateLimited()) break;
        if (key === 'libro_obras_pages') {
          const resp = await fetchServerLibroObrasPages();
          if (!resp?.ok) continue;
          const localPages = loadLibroObrasRecords();
          const { merged, hasLocalNewer } = mergeServerAndLocalLibroPages(
            resp.pages,
            localPages,
            resp.deletedIds || {}
          );
          if (merged.length > 0 || Object.keys(resp.deletedIds || {}).length > 0) {
            runWithoutCloudNotify(() => saveLibroObrasRecords(merged));
            emitCloudStoreUpdated(['libro_obras_pages']);
          }
          if (allowSeedFromLocal && hasLocalNewer) {
            const compacted = await prepareLibroObrasRecordsForCloud(merged);
            await pushServerLibroObrasPages(compacted);
          }
          setLastSyncedAtIso(new Date().toISOString());
          setSyncStatus((prev) => (prev === 'syncing' ? prev : 'synced'));
          continue;
        }
        if (!SERVER_SHARED_GENERIC_KEYS.has(key)) continue;
        if (serverDirtyKeysRef.current.has(key)) continue;
        const resp = await fetchServerSharedStore(key);
        if (!resp?.ok) continue;
        if (resp.exists && resp.data != null) {
          applyServerStorePayload(key, resp.data);
          setLastSyncedAtIso(new Date().toISOString());
          setSyncStatus((prev) => (prev === 'syncing' ? prev : 'synced'));
        } else if (allowSeedFromLocal) {
          const localData = readLocalStoreForServer(key);
          if (hasMeaningfulLocalStoreData(key, localData)) {
            await pushServerSharedStore(key, localData);
          }
        }
      }
    },
    [applyServerStorePayload, hasMeaningfulLocalStoreData, readLocalStoreForServer]
  );

  const flushServerDirtyQueue = useCallback(async () => {
    if (serverDirtyKeysRef.current.size === 0) return;
    if (serverFlushingRef.current) {
      await serverFlushingRef.current;
      if (serverDirtyKeysRef.current.size === 0) return;
    }

    const keysToPush = Array.from(serverDirtyKeysRef.current);
    serverDirtyKeysRef.current.clear();
    setSyncStatus('syncing');

    const run = (async () => {
      try {
        for (const key of keysToPush) {
          if (key === 'libro_obras_pages') {
            const localPages = loadLibroObrasRecords();
            const compacted = await prepareLibroObrasRecordsForCloud(localPages);
            const resp = await pushServerLibroObrasPages(compacted);
            if (resp?.ok) {
              setServerConnected(true);
              const { merged } = mergeServerAndLocalLibroPages(
                resp.pages,
                loadLibroObrasRecords(),
                resp.deletedIds || {}
              );
              runWithoutCloudNotify(() => saveLibroObrasRecords(merged));
              emitCloudStoreUpdated(['libro_obras_pages']);
            }
          } else if (SERVER_SHARED_GENERIC_KEYS.has(key)) {
            const data = readLocalStoreForServer(key);
            if (data != null) {
              const res = await pushServerSharedStore(key, data);
              if (res) setServerConnected(true);
            }
          }
        }
        setLastSyncedAtIso(new Date().toISOString());
        setSyncStatus('synced');
      } catch (err) {
        setCloudError(err instanceof Error ? err.message : 'Error sincronizando con el servidor.');
        setSyncStatus('error');
      }
    })();

    serverFlushingRef.current = run;
    try {
      await run;
    } finally {
      serverFlushingRef.current = null;
    }
  }, [readLocalStoreForServer]);

  const queueServerDirtyKeys = useCallback(
    (keys: SgmStoreKey[], immediate = false) => {
      let added = false;
      keys.forEach((raw) => {
        const key = normalizeWorkspaceSyncKey(raw);
        if (key === 'libro_obras_pages' || SERVER_SHARED_GENERIC_KEYS.has(key)) {
          serverDirtyKeysRef.current.add(key);
          added = true;
        }
      });
      if (!added) return;
      if (serverFlushTimerRef.current) {
        window.clearTimeout(serverFlushTimerRef.current);
        serverFlushTimerRef.current = null;
      }
      if (immediate) {
        void flushServerDirtyQueue();
        return;
      }
      serverFlushTimerRef.current = window.setTimeout(() => {
        serverFlushTimerRef.current = null;
        void flushServerDirtyQueue();
      }, 500);
    },
    [flushServerDirtyQueue]
  );

  // Direct Server Multi-Device Sync (ALWAYS active, NO Google Sign-In required)
  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      // Single batched request replaces 26+ individual HTTP GETs on boot
      const batch = await fetchServerSharedBatch();
      if (!active) return;
      if (batch?.ok) {
        setServerConnected(true);
        if (batch.libroObras?.ok) {
          const localPages = loadLibroObrasRecords();
          const { merged, hasLocalNewer } = mergeServerAndLocalLibroPages(
            batch.libroObras.pages,
            localPages,
            batch.libroObras.deletedIds || {}
          );
          if (merged.length > 0 || Object.keys(batch.libroObras.deletedIds || {}).length > 0) {
            runWithoutCloudNotify(() => saveLibroObrasRecords(merged));
            emitCloudStoreUpdated(['libro_obras_pages']);
          }
          if (hasLocalNewer && !isServerSyncRateLimited()) {
            const compacted = await prepareLibroObrasRecordsForCloud(merged);
            await pushServerLibroObrasPages(compacted);
          }
        }
        const storeEntries = Object.entries(batch.stores || {});
        for (const [rawKey, entry] of storeEntries) {
          if (!active || isServerSyncRateLimited()) break;
          const key = normalizeWorkspaceSyncKey(rawKey as SgmStoreKey);
          if (!SERVER_SHARED_GENERIC_KEYS.has(key) || serverDirtyKeysRef.current.has(key)) continue;
          if (entry?.exists && entry.data != null) {
            applyServerStorePayload(key, entry.data);
          } else {
            const localData = readLocalStoreForServer(key);
            if (hasMeaningfulLocalStoreData(key, localData)) {
              await pushServerSharedStore(key, localData);
              await new Promise((r) => window.setTimeout(r, 150));
            }
          }
        }
        if (active) {
          setLastSyncedAtIso(new Date().toISOString());
          serverInitDoneRef.current = true;
          setSyncStatus((prev) => (prev === 'error' ? prev : 'synced'));
        }
        return;
      }

      // Fallback when /batch is unavailable
      const snap = await fetchServerSyncSnapshot();
      if (!active) return;
      if (snap?.ok) {
        setServerConnected(true);
        const initialKeys: SgmStoreKey[] = [
          'libro_obras_pages',
          'libro_obras_config',
          't2301_valuaciones',
          ...(Object.keys(snap.versions || {}).filter(
            (k) =>
              k !== 'libro_obras_pages' &&
              k !== 'libro_obras_config' &&
              k !== 't2301_valuaciones' &&
              SERVER_SHARED_GENERIC_KEYS.has(k as SgmStoreKey)
          ) as SgmStoreKey[]),
        ];
        await pullServerKeys(initialKeys, true);
      }
      if (active) {
        serverInitDoneRef.current = true;
        setSyncStatus((prev) => (prev === 'error' ? prev : 'synced'));
      }
    };
    void bootstrap();

    const unsubEvents = subscribeServerSyncEvents({
      onConnectionChange: (connected) => {
        if (active) setServerConnected(connected);
      },
      onKeysUpdated: (keys) => {
        if (!active) return;
        void pullServerKeys(keys, false);
      },
    });

    return () => {
      active = false;
      unsubEvents();
      if (serverFlushTimerRef.current) {
        window.clearTimeout(serverFlushTimerRef.current);
        serverFlushTimerRef.current = null;
      }
    };
  }, [pullServerKeys]);

  const forceSyncNow = useCallback(async () => {
    const allKeys: SgmStoreKey[] = [
      'workspace_config',
      'work_orders',
      'custom_activities',
      'personnel',
      'attendance',
      'siaho_incidents',
      'siaho_unsafe_acts',
      'siaho_epp',
      'siaho_daily_talks',
      'tank_evaluations',
      'qa_reports',
      'operational_formats',
      'scada_alarms',
      'consumable_logs',
      'replenishment_orders',
      'material_receipts',
      'normative_procurement',
      'corrective_reports',
      'hydrostatic_reports',
      'tpm_audit',
      'archive_folders',
      'archive_files',
      'archive_blobs',
      'archive_movements',
      'ot_evidences',
      'libro_obras_pages',
      'libro_obras_config',
      't2301_valuaciones',
    ];
    queueServerDirtyKeys(allKeys, true);
    await pullServerKeys(['libro_obras_pages', 'libro_obras_config', 't2301_valuaciones'], false);
    if (!canWriteOnlineRef.current || !actorRef.current) return;
    allKeys.forEach((k) => dirtyKeysRef.current.add(k));
    if (flushTimerRef.current) {
      window.clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }
    await flushDirtyQueue();
  }, [flushDirtyQueue, pullServerKeys, queueServerDirtyKeys]);

  const syncStoreKeysNow = useCallback(
    async (keys: SgmStoreKey[]) => {
      if (keys.length === 0) return;
      queueServerDirtyKeys(keys, true);
      if (!canWriteOnlineRef.current || !actorRef.current) return;
      keys.forEach((raw) => dirtyKeysRef.current.add(normalizeWorkspaceSyncKey(raw)));
      setPendingCount(dirtyKeysRef.current.size);
      if (flushTimerRef.current) {
        window.clearTimeout(flushTimerRef.current);
        flushTimerRef.current = null;
      }
      await flushDirtyQueue();
    },
    [flushDirtyQueue, queueServerDirtyKeys]
  );

  // Listen to all standalone store mutations (push to server always, and Firestore when signed in)
  useEffect(() => {
    return subscribeLocalStoreChanged((storeKey) => {
      queueServerDirtyKeys([storeKey]);
      if (!canWriteOnlineRef.current) return;
      queueDirtyKeys([storeKey]);
    });
  }, [queueDirtyKeys, queueServerDirtyKeys]);

  // Flush pending writes when user switches tab / closes window
  useEffect(() => {
    const handleBackgroundFlush = () => {
      if (serverDirtyKeysRef.current.size > 0) {
        if (serverFlushTimerRef.current) {
          window.clearTimeout(serverFlushTimerRef.current);
          serverFlushTimerRef.current = null;
        }
        void flushServerDirtyQueue();
      }
      if (dirtyKeysRef.current.size > 0 && canWriteOnlineRef.current) {
        if (flushTimerRef.current) {
          window.clearTimeout(flushTimerRef.current);
          flushTimerRef.current = null;
        }
        void flushDirtyQueue();
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        handleBackgroundFlush();
      }
    };
    window.addEventListener('pagehide', handleBackgroundFlush);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('pagehide', handleBackgroundFlush);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [flushDirtyQueue, flushServerDirtyQueue]);

  // Watch SgmWorkspace fieldStateMap changes & push diffs to server + Firestore
  useEffect(() => {
    const fp = canonicalJson(fieldStateMap);
    const prevFp = lastReactFpsRef.current.get('work_orders');
    if (prevFp === fp) return;
    lastReactFpsRef.current.set('work_orders', fp);

    if (remoteHydratingKeysRef.current.has('work_orders')) {
      remoteHydratingKeysRef.current.delete('work_orders');
      return;
    }
    if (serverInitDoneRef.current) {
      queueServerDirtyKeys(['work_orders']);
    }
    if (initialConnectSeededRef.current && canWriteOnlineRef.current) {
      queueDirtyKeys(['work_orders']);
    }
  }, [fieldStateMap, queueDirtyKeys, queueServerDirtyKeys]);

  const registerAppBridge = useCallback(
    (nextBridge: SgmAppCloudBridge | null) => {
      bridgeRef.current = nextBridge;
      if (!nextBridge) return;

      const checks: Array<{ key: SgmStoreKey; fp: string }> = [
        {
          key: 'workspace_config',
          fp: canonicalJson({
            programStartState: nextBridge.programStartState,
            hiddenModules: nextBridge.hiddenModules,
            hiddenExtraTiles: nextBridge.hiddenExtraTiles,
          }),
        },
        { key: 'custom_activities', fp: canonicalJson(nextBridge.customActivities) },
        { key: 'personnel', fp: canonicalJson(nextBridge.personnelRoster) },
        { key: 'attendance', fp: canonicalJson(nextBridge.attendanceRecords) },
        { key: 'siaho_incidents', fp: canonicalJson(nextBridge.siahoIncidents) },
        { key: 'siaho_unsafe_acts', fp: canonicalJson(nextBridge.siahoUnsafeActs) },
        { key: 'siaho_epp', fp: canonicalJson(nextBridge.siahoEppInspections) },
        { key: 'qa_reports', fp: canonicalJson(nextBridge.qaReports) },
        { key: 'tank_evaluations', fp: canonicalJson(nextBridge.tankApi653Evaluations) },
        { key: 'consumable_logs', fp: canonicalJson(nextBridge.bitacoraLogs) },
      ];

      const changedKeys: SgmStoreKey[] = [];
      checks.forEach(({ key, fp }) => {
        const prev = lastReactFpsRef.current.get(key);
        if (prev === undefined) {
          lastReactFpsRef.current.set(key, fp);
          return;
        }
        if (prev !== fp) {
          lastReactFpsRef.current.set(key, fp);
          if (remoteHydratingKeysRef.current.has(key)) {
            remoteHydratingKeysRef.current.delete(key);
            return;
          }
          changedKeys.push(key);
        }
      });

      if (changedKeys.length > 0) {
        if (serverInitDoneRef.current) {
          queueServerDirtyKeys(changedKeys);
        }
        if (initialConnectSeededRef.current && canWriteOnlineRef.current) {
          queueDirtyKeys(changedKeys);
        }
      }
    },
    [queueDirtyKeys, queueServerDirtyKeys]
  );

  // Master Firestore Real-Time Listeners for all 24 SGM Collections
  useEffect(() => {
    if (!isCloudActive) {
      initialConnectSeededRef.current = false;
      previousLibroObrasCloudIdsRef.current = new Set();
      return;
    }

    setSyncStatus('idle');
    setCloudError(null);
    initialConnectSeededRef.current = true;

    const recordSynced = (editorName: string | null) => {
      if (editorName) setLastRemoteEditor(editorName);
      setLastSyncedAtIso(new Date().toISOString());
      setSyncStatus((prev) => (prev === 'syncing' ? prev : 'synced'));
    };

    const scheduleSeedIfWritable = (key: SgmStoreKey) => {
      if (!canWriteOnlineRef.current) return;
      window.setTimeout(() => {
        queueDirtyKeys([key]);
      }, 150);
    };

    const unsubscribers: Array<() => void> = [];
    const t = trackedRef.current;

    // 1. sgm_workspace_config
    unsubscribers.push(
      subscribeSgmWorkspaceConfig({
        onData: (config, meta) => {
          workspaceConfigInCloudRef.current = meta.exists;
          if (!meta.exists || !config) {
            scheduleSeedIfWritable('workspace_config');
            return;
          }
          if (meta.fingerprint && workspaceConfigFpRef.current === meta.fingerprint) {
            return;
          }
          workspaceConfigFpRef.current = meta.fingerprint;

          const bridge = bridgeRef.current;
          const nextBridgeFp = canonicalJson({
            programStartState: config.programStartState,
            hiddenModules: config.hiddenModules,
            hiddenExtraTiles: config.hiddenExtraTiles,
          });

          runWithoutCloudNotify(() => {
            saveRealHhOverrides(config.realHhOverrides);
            saveDailyHhOverrides(config.dailyHhOverrides as DailyHhOverrideMap);
            saveProcurementState(config.procurementMap);
            saveBudgetRates(config.budgetRates as BudgetRates);
            saveBrochureProfile(config.brochureProfile);
            saveBrochureTextOverrides(config.brochureTextOverrides);
            saveDeletedSystemFolderIds(new Set(config.archiveDeletedSystemFolderIds));
          });

          if (bridge) {
            const currFp = lastReactFpsRef.current.get('workspace_config');
            if (currFp !== nextBridgeFp) {
              remoteHydratingKeysRef.current.add('workspace_config');
              lastReactFpsRef.current.set('workspace_config', nextBridgeFp);
              bridge.applyRemoteProgramStartState(config.programStartState);
              bridge.applyRemoteHiddenModules(config.hiddenModules);
              bridge.applyRemoteHiddenExtraTiles(config.hiddenExtraTiles);
            }
          }

          emitCloudStoreUpdated([...WORKSPACE_CONFIG_MIRROR_KEYS, 'archive_folders']);
          recordSynced(meta.lastEditorName);
        },
        onError: (err) => setCloudError(err instanceof Error ? err.message : 'Error workspace'),
      })
    );

    // 2. sgm_work_orders
    unsubscribers.push(
      subscribeSgmCollection({
        collectionName: 'sgm_work_orders',
        tracked: t.work_orders,
        fromFirestore: hydrateWorkOrderFromDoc,
        onData: (items, meta) => {
          if (items.length === 0 && meta.isInitialSnapshot) {
            if (Object.keys(fieldStateMapRef.current).length > 0) {
              scheduleSeedIfWritable('work_orders');
            }
            return;
          }
          const nextMap: FieldStateMap = { ...fieldStateMapRef.current };
          let changed = false;
          items.forEach(({ otCode, state }) => {
            if (canonicalJson(nextMap[otCode]) !== canonicalJson(state)) {
              nextMap[otCode] = state;
              changed = true;
            }
          });

          if (changed) {
            const nextFp = canonicalJson(nextMap);
            remoteHydratingKeysRef.current.add('work_orders');
            lastReactFpsRef.current.set('work_orders', nextFp);
            replaceFieldStateMapRef.current(nextMap);
            emitCloudStoreUpdated(['work_orders']);
          }
          recordSynced(meta.lastEditorName);
        },
      })
    );

    // 3. sgm_custom_activities
    unsubscribers.push(
      subscribeSgmCollection({
        collectionName: 'sgm_custom_activities',
        tracked: t.custom_activities,
        fromFirestore: hydrateCustomActivityFromDoc,
        onData: (items, meta) => {
          const bridge = bridgeRef.current;
          if (items.length === 0 && meta.isInitialSnapshot) {
            if ((bridge?.customActivities.length ?? 0) > 0) {
              scheduleSeedIfWritable('custom_activities');
            }
            return;
          }
          const sorted = [...items].sort((a, b) => a.code.localeCompare(b.code));
          const nextFp = canonicalJson(sorted);
          if (bridge && lastReactFpsRef.current.get('custom_activities') !== nextFp) {
            remoteHydratingKeysRef.current.add('custom_activities');
            lastReactFpsRef.current.set('custom_activities', nextFp);
            bridge.applyRemoteCustomActivities(sorted);
            emitCloudStoreUpdated(['custom_activities']);
          }
          recordSynced(meta.lastEditorName);
        },
      })
    );

    // 4. sgm_personnel
    unsubscribers.push(
      subscribeSgmCollection({
        collectionName: 'sgm_personnel',
        tracked: t.personnel,
        fromFirestore: hydratePersonnelFromDoc,
        onData: (items, meta) => {
          const bridge = bridgeRef.current;
          if (items.length === 0 && meta.isInitialSnapshot) {
            if ((bridge?.personnelRoster.length ?? loadPersonnelRoster().length) > 0) {
              scheduleSeedIfWritable('personnel');
            }
            return;
          }
          const sorted = [...items].sort((a, b) => a.fullName.localeCompare(b.fullName, 'es'));
          const nextFp = canonicalJson(sorted);
          runWithoutCloudNotify(() => savePersonnelRoster(sorted));
          if (bridge && lastReactFpsRef.current.get('personnel') !== nextFp) {
            remoteHydratingKeysRef.current.add('personnel');
            lastReactFpsRef.current.set('personnel', nextFp);
            bridge.applyRemotePersonnelRoster(sorted);
          }
          emitCloudStoreUpdated(['personnel']);
          recordSynced(meta.lastEditorName);
        },
      })
    );

    // 5. sgm_attendance
    unsubscribers.push(
      subscribeSgmCollection({
        collectionName: 'sgm_attendance',
        tracked: t.attendance,
        isTerminalDoc: (raw) => raw.status === 'Completada',
        fromFirestore: hydrateAttendanceFromDoc,
        onData: (items, meta) => {
          const bridge = bridgeRef.current;
          if (items.length === 0 && meta.isInitialSnapshot) {
            if ((bridge?.attendanceRecords.length ?? 0) > 0) {
              scheduleSeedIfWritable('attendance');
            }
            return;
          }
          const sorted = [...items].sort((a, b) => b.checkInAt.localeCompare(a.checkInAt));
          const nextFp = canonicalJson(sorted);
          runWithoutCloudNotify(() => saveAttendanceRecords(sorted));
          if (bridge && lastReactFpsRef.current.get('attendance') !== nextFp) {
            remoteHydratingKeysRef.current.add('attendance');
            lastReactFpsRef.current.set('attendance', nextFp);
            bridge.applyRemoteAttendanceRecords(sorted);
          }
          emitCloudStoreUpdated(['attendance']);
          recordSynced(meta.lastEditorName);
        },
      })
    );

    // 6. sgm_siaho_incidents
    unsubscribers.push(
      subscribeSgmCollection({
        collectionName: 'sgm_siaho_incidents',
        tracked: t.siaho_incidents,
        isTerminalDoc: (raw) => raw.status === 'Cerrado',
        fromFirestore: hydrateSiahoIncidentFromDoc,
        onData: (items, meta) => {
          const bridge = bridgeRef.current;
          if (items.length === 0 && meta.isInitialSnapshot) {
            if ((bridge?.siahoIncidents.length ?? 0) > 0) {
              scheduleSeedIfWritable('siaho_incidents');
            }
            return;
          }
          const sorted = [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          const nextFp = canonicalJson(sorted);
          runWithoutCloudNotify(() => saveSiahoIncidents(sorted));
          if (bridge && lastReactFpsRef.current.get('siaho_incidents') !== nextFp) {
            remoteHydratingKeysRef.current.add('siaho_incidents');
            lastReactFpsRef.current.set('siaho_incidents', nextFp);
            bridge.applyRemoteSiahoIncidents(sorted);
          }
          emitCloudStoreUpdated(['siaho_incidents']);
          recordSynced(meta.lastEditorName);
        },
      })
    );

    // 7. sgm_siaho_unsafe_acts
    unsubscribers.push(
      subscribeSgmCollection({
        collectionName: 'sgm_siaho_unsafe_acts',
        tracked: t.siaho_unsafe_acts,
        isTerminalDoc: (raw) => raw.status === 'Corregido',
        fromFirestore: hydrateSiahoUnsafeActFromDoc,
        onData: (items, meta) => {
          const bridge = bridgeRef.current;
          if (items.length === 0 && meta.isInitialSnapshot) {
            if ((bridge?.siahoUnsafeActs.length ?? 0) > 0) {
              scheduleSeedIfWritable('siaho_unsafe_acts');
            }
            return;
          }
          const sorted = [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          const nextFp = canonicalJson(sorted);
          runWithoutCloudNotify(() => saveUnsafeActs(sorted));
          if (bridge && lastReactFpsRef.current.get('siaho_unsafe_acts') !== nextFp) {
            remoteHydratingKeysRef.current.add('siaho_unsafe_acts');
            lastReactFpsRef.current.set('siaho_unsafe_acts', nextFp);
            bridge.applyRemoteSiahoUnsafeActs(sorted);
          }
          emitCloudStoreUpdated(['siaho_unsafe_acts']);
          recordSynced(meta.lastEditorName);
        },
      })
    );

    // 8. sgm_siaho_epp
    unsubscribers.push(
      subscribeSgmCollection({
        collectionName: 'sgm_siaho_epp',
        tracked: t.siaho_epp,
        fromFirestore: hydrateSiahoEppFromDoc,
        onData: (items, meta) => {
          const bridge = bridgeRef.current;
          if (items.length === 0 && meta.isInitialSnapshot) {
            if ((bridge?.siahoEppInspections.length ?? 0) > 0) {
              scheduleSeedIfWritable('siaho_epp');
            }
            return;
          }
          const sorted = [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          const nextFp = canonicalJson(sorted);
          runWithoutCloudNotify(() => saveEppInspections(sorted));
          if (bridge && lastReactFpsRef.current.get('siaho_epp') !== nextFp) {
            remoteHydratingKeysRef.current.add('siaho_epp');
            lastReactFpsRef.current.set('siaho_epp', nextFp);
            bridge.applyRemoteSiahoEppInspections(sorted);
          }
          emitCloudStoreUpdated(['siaho_epp']);
          recordSynced(meta.lastEditorName);
        },
      })
    );

    // 8b. sgm_siaho_daily_talks
    unsubscribers.push(
      subscribeSgmCollection({
        collectionName: 'sgm_siaho_daily_talks',
        tracked: t.siaho_daily_talks,
        fromFirestore: hydrateSiahoDailyTalkFromDoc,
        onData: (items, meta) => {
          if (items.length === 0 && meta.isInitialSnapshot) {
            if (loadSiahoDailyTalks().length > 0) {
              scheduleSeedIfWritable('siaho_daily_talks');
            }
            return;
          }
          const sorted = [...items].sort(
            (a, b) => b.talkDateYmd.localeCompare(a.talkDateYmd) || b.createdAt.localeCompare(a.createdAt)
          );
          runWithoutCloudNotify(() => saveSiahoDailyTalks(sorted));
          emitCloudStoreUpdated(['siaho_daily_talks']);
          recordSynced(meta.lastEditorName);
        },
      })
    );

    // 9. sgm_tank_evaluations
    unsubscribers.push(
      subscribeSgmCollection({
        collectionName: 'sgm_tank_evaluations',
        tracked: t.tank_evaluations,
        fromFirestore: hydrateTankEvaluationFromDoc,
        onData: (items, meta) => {
          if (items.length === 0 && meta.isInitialSnapshot) {
            scheduleSeedIfWritable('tank_evaluations');
            return;
          }
          const nextMap = createDefaultTankEvaluationsMap();
          items.forEach((rec) => {
            nextMap[rec.tankId] = rec;
          });
          const nextFp = canonicalJson(nextMap);
          runWithoutCloudNotify(() => saveTankApi653Evaluations(nextMap));
          const bridge = bridgeRef.current;
          if (bridge && lastReactFpsRef.current.get('tank_evaluations') !== nextFp) {
            remoteHydratingKeysRef.current.add('tank_evaluations');
            lastReactFpsRef.current.set('tank_evaluations', nextFp);
            bridge.applyRemoteTankApi653Evaluations(nextMap);
          }
          emitCloudStoreUpdated(['tank_evaluations']);
          recordSynced(meta.lastEditorName);
        },
      })
    );

    // 10. sgm_qa_reports
    unsubscribers.push(
      subscribeSgmCollection({
        collectionName: 'sgm_qa_reports',
        tracked: t.qa_reports,
        fromFirestore: hydrateQaReportFromDoc,
        onData: (items, meta) => {
          const bridge = bridgeRef.current;
          if (items.length === 0 && meta.isInitialSnapshot) {
            if ((bridge?.qaReports.length ?? 0) > 0) {
              scheduleSeedIfWritable('qa_reports');
            }
            return;
          }
          const sorted = [...items].sort((a, b) => b.generatedAt.localeCompare(a.generatedAt));
          const nextFp = canonicalJson(sorted);
          runWithoutCloudNotify(() => saveQaQualityReports(sorted));
          if (bridge && lastReactFpsRef.current.get('qa_reports') !== nextFp) {
            remoteHydratingKeysRef.current.add('qa_reports');
            lastReactFpsRef.current.set('qa_reports', nextFp);
            bridge.applyRemoteQaReports(sorted);
          }
          emitCloudStoreUpdated(['qa_reports']);
          recordSynced(meta.lastEditorName);
        },
      })
    );

    // 11. sgm_operational_formats
    unsubscribers.push(
      subscribeSgmCollection({
        collectionName: 'sgm_operational_formats',
        tracked: t.operational_formats,
        fromFirestore: hydrateOperationalFormatFromDoc,
        onData: (items, meta) => {
          if (items.length === 0 && meta.isInitialSnapshot) {
            if (loadOperationalPackages().length > 0) {
              scheduleSeedIfWritable('operational_formats');
            }
            return;
          }
          const sorted = [...items].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
          runWithoutCloudNotify(() => saveOperationalPackages(sorted));
          emitCloudStoreUpdated(['operational_formats']);
          recordSynced(meta.lastEditorName);
        },
      })
    );

    // 12. sgm_scada_alarms
    unsubscribers.push(
      subscribeSgmCollection({
        collectionName: 'sgm_scada_alarms',
        tracked: t.scada_alarms,
        fromFirestore: hydrateScadaAlarmTankFromDoc,
        onData: (items, meta) => {
          if (items.length === 0 && meta.isInitialSnapshot) {
            scheduleSeedIfWritable('scada_alarms');
            return;
          }
          const nextMap: Record<TankId, ScadaAlarmHistoryRecord[]> =
            createEmptyScadaAlarmHistory();
          items.forEach(({ tankId, records }) => {
            nextMap[tankId] = records;
          });
          runWithoutCloudNotify(() => saveScadaAlarmHistory(nextMap));
          emitCloudStoreUpdated(['scada_alarms']);
          recordSynced(meta.lastEditorName);
        },
      })
    );

    // 13. sgm_consumable_logs
    unsubscribers.push(
      subscribeSgmCollection({
        collectionName: 'sgm_consumable_logs',
        tracked: t.consumable_logs,
        fromFirestore: hydrateConsumableLogFromDoc,
        onData: (items, meta) => {
          const bridge = bridgeRef.current;
          if (items.length === 0 && meta.isInitialSnapshot) {
            if ((bridge?.bitacoraLogs.length ?? loadBitacoraConsumptionLogs().length) > 0) {
              scheduleSeedIfWritable('consumable_logs');
            }
            return;
          }
          const sorted = [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          const nextFp = canonicalJson(sorted);
          runWithoutCloudNotify(() => saveBitacoraConsumptionLogs(sorted));
          if (bridge && lastReactFpsRef.current.get('consumable_logs') !== nextFp) {
            remoteHydratingKeysRef.current.add('consumable_logs');
            lastReactFpsRef.current.set('consumable_logs', nextFp);
            bridge.applyRemoteBitacoraLogs(sorted);
          }
          emitCloudStoreUpdated(['consumable_logs']);
          recordSynced(meta.lastEditorName);
        },
      })
    );

    // 14. sgm_replenishment_orders
    unsubscribers.push(
      subscribeSgmCollection({
        collectionName: 'sgm_replenishment_orders',
        tracked: t.replenishment_orders,
        isTerminalDoc: (raw) => raw.status === 'Recibida',
        fromFirestore: hydrateReplenishmentOrderFromDoc,
        onData: (items, meta) => {
          if (items.length === 0 && meta.isInitialSnapshot) {
            if (loadReplenishmentOrders().length > 0) {
              scheduleSeedIfWritable('replenishment_orders');
            }
            return;
          }
          const sorted = [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          runWithoutCloudNotify(() => saveReplenishmentOrders(sorted));
          emitCloudStoreUpdated(['replenishment_orders']);
          recordSynced(meta.lastEditorName);
        },
      })
    );

    // 15. sgm_material_receipts
    unsubscribers.push(
      subscribeSgmCollection({
        collectionName: 'sgm_material_receipts',
        tracked: t.material_receipts,
        fromFirestore: hydrateMaterialReceiptFromDoc,
        onData: (items, meta) => {
          if (items.length === 0 && meta.isInitialSnapshot) {
            if (loadMaterialReceiptLogs().length > 0) {
              scheduleSeedIfWritable('material_receipts');
            }
            return;
          }
          const sorted = [...items].sort((a, b) => b.scannedAt.localeCompare(a.scannedAt));
          runWithoutCloudNotify(() => saveMaterialReceiptLogs(sorted));
          emitCloudStoreUpdated(['material_receipts']);
          recordSynced(meta.lastEditorName);
        },
      })
    );

    // 16. sgm_normative_procurement
    unsubscribers.push(
      subscribeSgmCollection({
        collectionName: 'sgm_normative_procurement',
        tracked: t.normative_procurement,
        fromFirestore: (docId, raw) => {
          const localMap = new Map(
            loadNormativeProcurementItems().map((item) => [item.id, item])
          );
          return hydrateNormativeProcurementFromDoc(docId, raw, localMap);
        },
        onData: (items, meta) => {
          if (items.length === 0 && meta.isInitialSnapshot) {
            if (loadNormativeProcurementItems().length > 0) {
              scheduleSeedIfWritable('normative_procurement');
            }
            return;
          }
          const sorted = [...items].sort((a, b) => a.code.localeCompare(b.code));
          runWithoutCloudNotify(() => saveNormativeProcurementItems(sorted));
          emitCloudStoreUpdated(['normative_procurement']);
          recordSynced(meta.lastEditorName);
        },
      })
    );

    // 17. sgm_corrective_reports
    unsubscribers.push(
      subscribeSgmCollection({
        collectionName: 'sgm_corrective_reports',
        tracked: t.corrective_reports,
        fromFirestore: hydrateCorrectiveReportFromDoc,
        onData: (items, meta) => {
          if (items.length === 0 && meta.isInitialSnapshot) {
            if (loadCorrectiveReportsHistory().length > 0) {
              scheduleSeedIfWritable('corrective_reports');
            }
            return;
          }
          const localById = new Map(
            loadCorrectiveReportsHistory().map((r) => [r.id, r])
          );
          const remoteById = new Map(items.map((r) => [r.id, r]));
          const hasMissingOrOutdatedSeed = SEED_CORRECTIVE_REPORTS.some((seed) => {
            const remote = remoteById.get(seed.id);
            if (!remote) return true;
            return (
              seed.seedVersion !== undefined &&
              (remote.seedVersion ?? 1) < seed.seedVersion
            );
          });
          const merged = items
            .map((remote) => {
              const local = localById.get(remote.id);
              return local?.pdfDataUrl && !remote.pdfDataUrl
                ? { ...remote, pdfDataUrl: local.pdfDataUrl }
                : remote;
            })
            .sort((a, b) => b.dateYmd.localeCompare(a.dateYmd));
          runWithoutCloudNotify(() => saveCorrectiveReportsHistory(merged));
          if (hasMissingOrOutdatedSeed) {
            scheduleSeedIfWritable('corrective_reports');
          }
          emitCloudStoreUpdated(['corrective_reports']);
          recordSynced(meta.lastEditorName);
        },
      })
    );

    // 18. sgm_hydrostatic_reports
    unsubscribers.push(
      subscribeSgmCollection({
        collectionName: 'sgm_hydrostatic_reports',
        tracked: t.hydrostatic_reports,
        fromFirestore: hydrateHydrostaticReportFromDoc,
        onData: (items, meta) => {
          if (items.length === 0 && meta.isInitialSnapshot) {
            if (loadHydrostaticReports().length > 0) {
              scheduleSeedIfWritable('hydrostatic_reports');
            }
            return;
          }
          const sorted = [...items].sort((a, b) =>
            a.tankId.localeCompare(b.tankId) || b.executionDateYmd.localeCompare(a.executionDateYmd)
          );
          runWithoutCloudNotify(() => saveHydrostaticReports(sorted));
          emitCloudStoreUpdated(['hydrostatic_reports']);
          recordSynced(meta.lastEditorName);
        },
      })
    );

    // 19. sgm_tpm_audit
    unsubscribers.push(
      subscribeSgmTpmAudit({
        onData: (audit, meta) => {
          tpmAuditInCloudRef.current = meta.exists;
          if (!meta.exists || !audit) {
            scheduleSeedIfWritable('tpm_audit');
            return;
          }
          if (meta.fingerprint && tpmAuditFpRef.current === meta.fingerprint) {
            return;
          }
          tpmAuditFpRef.current = meta.fingerprint;
          runWithoutCloudNotify(() => saveTpmAuditState(audit));
          emitCloudStoreUpdated(['tpm_audit']);
          recordSynced(meta.lastEditorName);
        },
        onError: (err) => setCloudError(err instanceof Error ? err.message : 'Error TPM Audit'),
      })
    );

    // 20. sgm_archive_folders
    unsubscribers.push(
      subscribeSgmCollection({
        collectionName: 'sgm_archive_folders',
        tracked: t.archive_folders,
        fromFirestore: hydrateArchiveFolderFromDoc,
        onData: (items, meta) => {
          if (items.length === 0 && meta.isInitialSnapshot) {
            if (loadLocalArchiveFolders().length > 0) {
              scheduleSeedIfWritable('archive_folders');
            }
            return;
          }
          const sorted = [...items].sort(
            (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)
          );
          runWithoutCloudNotify(() => saveLocalArchiveFolders(sorted));
          emitCloudStoreUpdated(['archive_folders']);
          recordSynced(meta.lastEditorName);
        },
      })
    );

    // 21. sgm_archive_files
    unsubscribers.push(
      subscribeSgmCollection({
        collectionName: 'sgm_archive_files',
        tracked: t.archive_files,
        fromFirestore: hydrateArchiveFileFromDoc,
        onData: (items, meta) => {
          if (items.length === 0 && meta.isInitialSnapshot) {
            if (loadLocalArchiveFiles().length > 0) {
              scheduleSeedIfWritable('archive_files');
            }
            return;
          }
          const sorted = [...items].sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso));
          runWithoutCloudNotify(() => saveLocalArchiveFiles(sorted));
          emitCloudStoreUpdated(['archive_files']);
          recordSynced(meta.lastEditorName);
        },
      })
    );

    // 22. sgm_archive_blobs
    unsubscribers.push(
      subscribeSgmCollection({
        collectionName: 'sgm_archive_blobs',
        tracked: t.archive_blobs,
        limitCount: 250,
        fromFirestore: hydrateArchiveBlobFromDoc,
        onData: (items, meta) => {
          void (async () => {
            if (items.length === 0 && meta.isInitialSnapshot) {
              const localBlobs = await loadAllLocalArchiveBlobs();
              if (localBlobs.some((b) => b.blob.size <= 540_000)) {
                scheduleSeedIfWritable('archive_blobs');
              }
              return;
            }
            const remoteIds = new Set(items.map((x) => x.fileId));
            const localExisting = await loadAllLocalArchiveBlobs();
            const localById = new Map(localExisting.map((r) => [r.id, r.blob]));

            await runWithoutCloudNotifyAsync(async () => {
              for (const item of items) {
                if (!item.dataBase64) continue;
                const prevBlob = localById.get(item.fileId);
                if (!prevBlob) {
                  const blob = base64ToBlob(item.dataBase64, item.mimeType);
                  await saveLocalArchiveBlob(item.fileId, blob);
                }
              }
              for (const prevCloudId of previousArchiveBlobCloudIdsRef.current) {
                if (!remoteIds.has(prevCloudId) && localById.has(prevCloudId)) {
                  await deleteLocalArchiveBlob(prevCloudId);
                }
              }
            });

            previousArchiveBlobCloudIdsRef.current = remoteIds;
            emitCloudStoreUpdated(['archive_blobs']);
            recordSynced(meta.lastEditorName);
          })();
        },
      })
    );

    // 23. sgm_archive_movements
    unsubscribers.push(
      subscribeSgmCollection({
        collectionName: 'sgm_archive_movements',
        tracked: t.archive_movements,
        fromFirestore: hydrateArchiveMovementFromDoc,
        onData: (items, meta) => {
          if (items.length === 0 && meta.isInitialSnapshot) {
            if (loadArchiveMovements().length > 0) {
              scheduleSeedIfWritable('archive_movements');
            }
            return;
          }
          const sorted = [...items].sort((a, b) =>
            b.timestampIso.localeCompare(a.timestampIso)
          );
          runWithoutCloudNotify(() => saveArchiveMovements(sorted));
          emitCloudStoreUpdated(['archive_movements']);
          recordSynced(meta.lastEditorName);
        },
      })
    );

    // 24. sgm_ot_evidences
    unsubscribers.push(
      subscribeSgmCollection({
        collectionName: 'sgm_ot_evidences',
        tracked: t.ot_evidences,
        limitCount: 250,
        fromFirestore: hydrateOtEvidenceFromDoc,
        onData: (items, meta) => {
          void (async () => {
            const validRemote = items.filter(
              (x): x is NonNullable<typeof x> => Boolean(x)
            );
            if (validRemote.length === 0 && meta.isInitialSnapshot) {
              const localEvs = await listAllEvidences();
              if (localEvs.some((ev) => ev.kind === 'image')) {
                scheduleSeedIfWritable('ot_evidences');
              }
              return;
            }
            const remoteIds = new Set(validRemote.map((r) => r.id));
            const localEvs = await listAllEvidences();
            const localById = new Map(localEvs.map((r) => [r.id, r]));

            await runWithoutCloudNotifyAsync(async () => {
              for (const rec of validRemote) {
                if (!localById.has(rec.id)) {
                  await saveEvidence(rec);
                }
              }
              for (const prevCloudId of previousEvidenceCloudIdsRef.current) {
                const localMatch = localById.get(prevCloudId);
                if (!remoteIds.has(prevCloudId) && localMatch?.kind === 'image') {
                  await deleteEvidence(prevCloudId);
                }
              }
            });

            previousEvidenceCloudIdsRef.current = remoteIds;
            emitCloudStoreUpdated(['ot_evidences']);
            recordSynced(meta.lastEditorName);
          })();
        },
      })
    );

    // 25. sgm_libro_obras_pages (Libro de Obras — XVI. Control Diario de Obra)
    unsubscribers.push(
      subscribeSgmCollection({
        collectionName: 'sgm_libro_obras_pages',
        tracked: t.libro_obras_pages,
        limitCount: 500,
        fromFirestore: hydrateLibroObrasPageFromDoc,
        onData: (items, meta) => {
          const localPages = loadLibroObrasRecords();
          const remoteIds = new Set(items.map((r) => r.id));
          const { merged, hasPendingLocalPush } = mergeLibroObrasRecords(
            items,
            localPages,
            previousLibroObrasCloudIdsRef.current
          );
          previousLibroObrasCloudIdsRef.current = remoteIds;

          if (items.length === 0 && meta.isInitialSnapshot) {
            if (localPages.length > 0) {
              scheduleSeedIfWritable('libro_obras_pages');
            }
            return;
          }

          runWithoutCloudNotify(() => saveLibroObrasRecords(merged));
          emitCloudStoreUpdated(['libro_obras_pages']);
          recordSynced(meta.lastEditorName);

          if (hasPendingLocalPush) {
            scheduleSeedIfWritable('libro_obras_pages');
          }
        },
        onError: (err) => setCloudError(err instanceof Error ? err.message : 'Error Libro de Obras'),
      })
    );

    // 26. sgm_libro_obras_config (Marcas de agua predeterminadas + página correlativa)
    unsubscribers.push(
      subscribeSgmLibroObrasConfig({
        onData: (payload, meta) => {
          libroObrasConfigInCloudRef.current = meta.exists;
          if (!meta.exists || !payload) {
            // Never overwrite local watermark prefs when cloud doc does not exist yet
            const perm = loadPermanentWatermarkDefaults();
            const currentWm = loadLibroObrasWatermarksConfig();
            const anchor = loadLibroObrasFolioAnchor();
            if (perm || currentWm.civ.dataUrl || currentWm.fjja.dataUrl || anchor) {
              scheduleSeedIfWritable('libro_obras_config');
            }
            return;
          }
          if (dirtyKeysRef.current.has('libro_obras_config')) {
            return;
          }
          if (meta.fingerprint && meta.fingerprint === libroObrasConfigFpRef.current) {
            return;
          }
          libroObrasConfigFpRef.current = meta.fingerprint;
          runWithoutCloudNotify(() => {
            if (payload.hasPermanentDefaults) {
              savePermanentWatermarkDefaults(
                payload.config,
                payload.mostrarMarcasDeAgua,
                payload.opacidadMarcaAgua
              );
            } else {
              saveLibroObrasWatermarksConfig(payload.config);
            }
            if (payload.folioAnchor > 0) {
              saveLibroObrasFolioAnchor(payload.folioAnchor);
            }
          });
          emitCloudStoreUpdated(['libro_obras_config']);
          recordSynced(meta.lastEditorName);
        },
        onError: (err) => setCloudError(err instanceof Error ? err.message : 'Error configuración Libro de Obras'),
      })
    );

    // 27. sgm_t2301_valuaciones (Valuaciones Automatizadas T-23-01)
    unsubscribers.push(
      subscribeSgmT2301Valuaciones({
        onData: (store, meta) => {
          t2301ValuacionesInCloudRef.current = meta.exists;
          if (!meta.exists || !store) {
            const localStore = loadValuationStore();
            const hasLocalData =
              Object.keys(localStore.unitPrices || {}).length > 0 ||
              localStore.periods.some(
                (p) =>
                  Object.keys(p.entries || {}).length > 0 ||
                  (p.resolvedDiscrepancies?.length ?? 0) > 0 ||
                  Boolean(p.observaciones.trim())
              );
            if (hasLocalData) {
              scheduleSeedIfWritable('t2301_valuaciones');
            }
            return;
          }
          if (dirtyKeysRef.current.has('t2301_valuaciones')) {
            return;
          }
          if (meta.fingerprint && meta.fingerprint === t2301ValuacionesFpRef.current) {
            return;
          }
          t2301ValuacionesFpRef.current = meta.fingerprint;
          runWithoutCloudNotify(() => saveValuationStore(store));
          emitCloudStoreUpdated(['t2301_valuaciones']);
          recordSynced(meta.lastEditorName);
        },
        onError: (err) => setCloudError(err instanceof Error ? err.message : 'Error Valuaciones T-23-01'),
      })
    );

    return () => {
      unsubscribers.forEach((unsub) => unsub());
      if (flushTimerRef.current) {
        window.clearTimeout(flushTimerRef.current);
        flushTimerRef.current = null;
      }
      initialConnectSeededRef.current = false;
      previousLibroObrasCloudIdsRef.current = new Set();
    };
  }, [isCloudActive, queueDirtyKeys]);

  const value = useMemo<SgmGlobalCloudContextValue>(
    () => ({
      syncStatus,
      serverConnected,
      lastSyncedAtIso,
      lastRemoteEditor,
      pendingCount,
      cloudError,
      forceSyncNow,
      syncStoreKeysNow,
      registerAppBridge,
    }),
    [
      syncStatus,
      serverConnected,
      lastSyncedAtIso,
      lastRemoteEditor,
      pendingCount,
      cloudError,
      forceSyncNow,
      syncStoreKeysNow,
      registerAppBridge,
    ]
  );

  return (
    <SgmGlobalCloudContext.Provider value={value}>
      {children}
    </SgmGlobalCloudContext.Provider>
  );
}

export function useSgmGlobalCloud(): SgmGlobalCloudContextValue {
  const ctx = useContext(SgmGlobalCloudContext);
  if (!ctx) {
    throw new Error('useSgmGlobalCloud must be used inside SgmGlobalCloudSyncProvider');
  }
  return ctx;
}

export function useSgmAppCloudBridge(bridge: SgmAppCloudBridge): void {
  const { registerAppBridge } = useSgmGlobalCloud();

  useEffect(() => {
    registerAppBridge(bridge);
  }, [registerAppBridge, bridge]);

  useEffect(() => {
    return () => registerAppBridge(null);
  }, [registerAppBridge]);
}
