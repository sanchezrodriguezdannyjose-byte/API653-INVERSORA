import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Award,
  BarChart2,
  BarChart3,
  Bell,
  BellRing,
  BookOpen,
  BookOpenCheck,
  Box,
  Calculator,
  CalendarCheck2,
  CalendarRange,
  Camera,
  CheckCircle2,
  Clapperboard,
  Cloud,
  Cpu,
  Database,
  FileText,
  FolderOpen,
  Gauge,
  GitCompare,
  HardDriveDownload,
  HelpCircle,
  History,
  Kanban,
  KeyRound,
  Layers,
  ListChecks,
  Lock,
  MessageSquare,
  PackageCheck,
  Play,
  Presentation,
  Printer,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  TrendingUp,
  UserCheck,
  Users,
  WifiOff,
} from 'lucide-react';
import {
  ACTIVITY_ARCHETYPES,
  ActivityArchetype,
  INSTITUTIONAL_META,
  Modality,
  TankId,
  WorkOrder,
  addDaysToYmd,
  buildCampaignWorkOrders,
  diffDaysYmd,
  getCampaignEndDate,
} from './data/activitiesData';
import {
  Api653ClosureOverride,
  CustomActivityRecord,
  EMPTY_ORDER_STATE,
  OrderExpiryAlert,
  OrderFieldState,
  SignatureRole,
  buildCustomWorkOrders,
  doesOrderBelongToModuleScope,
  evaluateOrderExpiry48h,
  getOrderStatus,
  getUserAssignedOrderUpdates,
  isOrderRecentOrNeedsReview,
  resolveOrderAssignee,
} from './types/fieldState';
import {
  PersonnelMember,
  loadPersonnelRoster,
  loadRealHhOverrides,
  savePersonnelRoster,
  saveRealHhOverrides,
} from './types/personnel';
import { OrderDetailModal } from './components/OrderDetailModal';
import { ScheduleView } from './components/ScheduleView';
import { PdfDocTab, PdfDocsModal } from './components/PdfDocsModal';
import {
  ExportReportContent,
  PrintableStatusReportModal,
} from './components/PrintableStatusReport';
import { TankCircularProgress } from './components/TankCircularProgress';
import { ModuleWindow } from './components/ModuleWindow';
import { AddActivityModal } from './components/AddActivityModal';
import { GuidedActivityRunnerModal } from './components/GuidedActivityRunnerModal';
import { HorizonProgressTelemetryPanel } from './components/HorizonProgressTelemetryPanel';
import { ExpiringOrdersAlertsPanel } from './components/ExpiringOrdersAlertsPanel';
import { OfficialLogo } from './components/OfficialLogo';
import {
  ExecutiveSystemHealthDashboard,
  QuickNavModuleItem,
} from './components/ExecutiveSystemHealthDashboard';
import { QrSystemSyncModal } from './components/QrSystemSyncModal';
import { Api653CalculatorModal } from './components/Api653CalculatorModal';
import { TankDimensionsStudioModal } from './components/TankDimensionsStudioModal';
import {
  BudgetModuleView,
  MaintenanceProgramModuleView,
  ProcurementModuleView,
  TanksModuleView,
  loadBudgetRates,
  loadProcurementState,
  resetProcurementAndBudgetStorageToZero,
  saveBudgetRates,
  saveProcurementState,
} from './components/modules/ProcurementBudgetPersonalViews';
import {
  FormatsNormsModuleView,
  KpiModuleView,
  PlanningModuleView,
  ProgressTrackingModuleView,
  loadDailyHhOverrides,
  resetDailyHhOverridesToZero,
  saveDailyHhOverrides,
} from './components/modules/KpiTrackingFormatsViews';
import { PersonnelHubModuleView } from './components/modules/FullPersonnelModuleView';
import { MediaGalleryModuleView } from './components/modules/MediaGalleryModuleView';
import { DigitalTechnicalManualView } from './components/modules/DigitalTechnicalManualView';
import { ScadaAutomationModuleView } from './components/modules/ScadaAutomationModuleView';
import { HighPriorityKanbanBoard } from './components/modules/HighPriorityKanbanBoard';
import { MenuSettingsModal } from './components/MenuSettingsModal';
import { GlobalOrderSearchBar } from './components/GlobalOrderSearchBar';
import { DevicePrintModal } from './components/DevicePrintModal';
import { DesignerCredit } from './components/DesignerCredit';
import { ModuleDynamicStatusBar, PushToastStack } from './components/PushNotificationOverlay';
import {
  ProgramStartModal,
  ProgramStartState,
  getTodayLocalYmd,
} from './components/ProgramStartModal';
import { ParetoAnalysisContent } from './components/ParetoAnalysisModal';
import {
  generateIso9001MasterPdfBlob,
  generateIso9001MasterPrintHtml,
} from './utils/iso9001PdfExport';
import { PWAInstallButton } from './components/PWAInstallButton';
import { IosSafariInstallModal } from './components/IosSafariInstallModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import {
  COMPLEMENTARY_MAINTENANCE_TASKS,
  SYSTEM_COMPONENTS,
} from './data/iso9001MaintenanceData';
import {
  OFFICIAL_PDF_PATHS,
  OfflineCacheStatus,
  inspectOfflineCacheStatus,
  subscribeOfflineState,
  warmOfflineAssetsAndPdfs,
} from './utils/offlineCache';
import {
  buildWeeklyReportSummary,
  formatMonthKeyLabel,
  generateConsolidatedHistoryCsv,
  generateConsolidatedHistoryPdfBlob,
  generateConsolidatedHistoryPrintHtml,
  generateMonthlyKpiCsv,
  generateMonthlyKpiPdfBlob,
  generateMonthlyKpiPrintHtml,
  generateReviewDailyClosePdfBlob,
  generateReviewDailyClosePrintHtml,
  generateTrackingAuditCsv,
  generateTrackingAuditPdfBlob,
  generateTrackingAuditPrintHtml,
  generateWeeklyReportPdfBlob,
  generateWeeklyReportPrintHtml,
} from './utils/mobilePrint';
import { formatSyncTimestampLabel } from './utils/fieldStateStorage';

import {
  InAppPushNotification,
  UserModuleSeenMap,
  buildUserDirectory,
  dispatchSystemPushNotification,
  getBrowserPushPermission,
  loadActiveUserId,
  loadUserModuleSeenMap,
  requestBrowserPushPermission,
  saveActiveUserId,
  saveUserModuleSeenMap,
} from './utils/userNotifications';
import {
  AttendanceScanMethod,
  PersonnelAttendanceRecord,
  closeAttendanceRecordManually,
  loadAttendanceRecords,
  registerMemberQrAttendance,
  resetAttendanceStorageToZero,
  saveAttendanceRecords,
} from './utils/qrAttendance';
import {
  ConsumableInventoryOverride,
  DailyConsumptionLogEntry,
  evaluateConsumablesInventory,
  loadBitacoraConsumptionLogs,
  loadConsumablesConfig,
  loadReplenishmentOrders,
  resetConsumablesStorageToZero,
  saveBitacoraConsumptionLogs,
  saveConsumablesConfig,
  saveReplenishmentOrders,
} from './utils/consumablesInventory';
import {
  GeneralInventoryItem,
  loadGeneralInventory,
  resetGeneralInventoryToZero,
  saveGeneralInventory,
} from './utils/generalInventoryStorage';
import { ModuleTile3D } from './components/ModuleTile3D';
import { InteractiveTutorialModal } from './components/InteractiveTutorialModal';
import { SiahoSafetyModuleView } from './components/modules/SiahoSafetyModuleView';
import { GlobalArchiverModuleView } from './components/modules/GlobalArchiverModuleView';
import { ProcurementManagementModuleView } from './components/modules/ProcurementManagementModuleView';
import { ProcuraAccessGate } from './components/modules/ProcuraAccessGate';
import { ProcuraCloudProvider, useProcuraCloud } from './context/ProcuraCloudContext';
import {
  TrackedCollectionState,
  createEmptyTrackedState,
  subscribeWorkspaceCollection,
  syncConsumablesMapToFirestore,
  syncGeneralInventoryToFirestore,
} from './utils/firebaseProcuraSync';
import { CommunicationsCenterModuleView } from './components/modules/CommunicationsCenterModuleView';
import { CorrectiveReportsHistoryView } from './components/modules/CorrectiveReportsHistoryView';
import { TestigosValuacionModuleView } from './components/modules/TestigosValuacionModuleView';
import { TpmAuditModuleView } from './components/modules/TpmAuditModuleView';
import { ProcessVideoToOrderPayload } from './components/modules/TpmVideoWorkflowRecorder';
import { AreaPortalModuleView } from './components/modules/AreaPortalModuleView';
import { CompanyBrochureModuleView } from './components/modules/CompanyBrochureModuleView';
import { GitHubDeployAssistantModal } from './components/GitHubDeployAssistantModal';
import {
  CloudRunPreflightModal,
  DeployPreflightResponse,
} from './components/CloudRunPreflightModal';
import {
  EppInspectionRecord,
  SiahoIncidentRecord,
  UnsafeActRecord,
  loadEppInspections,
  loadSiahoIncidents,
  loadUnsafeActs,
  resetSiahoStorageToZero,
  saveEppInspections,
  saveSiahoIncidents,
  saveUnsafeActs,
} from './types/siaho';
import {
  loadScadaAlarmHistory,
  resetScadaAlarmHistoryToZero,
  saveScadaAlarmHistory,
} from './utils/scadaAlarmHeatmap';
import {
  clearAllEvidences,
  listOtPhotoWitnessCounts,
  loadOtPhotoEvidencesForPdf,
} from './utils/evidenceStorage';
import {
  QaQualityReportRecord,
  buildQaQualityReportRecord,
  createSignatureStampMetadata,
  generateQaQualityReportPdfBlob,
  generateQaQualityReportPrintHtml,
  loadQaQualityReports,
  resetQaQualityReportsToZero,
  saveQaQualityReports,
  upsertQaQualityReport,
} from './utils/qaReportPdf';
import {
  ModuleId,
  SgmWorkspaceProvider,
  VALID_MODULE_IDS,
  useSgmWorkspace,
} from './context/SgmWorkspaceContext';
import {
  SystemSyncSnapshot,
  importEvidencesWithoutDuplicates,
  mergeByIdNewest,
  mergeCustomActivitiesByCode,
} from './utils/qrSystemSync';
import {
  TankApi653EvaluationRecord,
  TankApi653EvaluationsMap,
  evaluateApi653OtClosureGate,
  loadTankApi653Evaluations,
  normalizeLoadedTankApi653Map,
  resetTankApi653EvaluationsToZero,
  saveTankApi653Evaluations,
} from './utils/api653SystemIntegration';
import {
  evaluateSystemProcurementNeeds,
  loadNormativeProcurementItems,
  resetNormativeProcurementToZero,
} from './utils/procurementNormativeEngine';
import { loadCorrectiveReportsHistory } from './utils/correctiveReportsHistory';
import { AreaAuthSession } from './utils/areaWorkspaceClient';
import { AREA_BY_ID, AreaModuleLinkId } from './utils/areaWorkspaceTypes';

const CUSTOM_ACTIVITIES_STORAGE_KEY = 'sgm_api653_custom_activities_v1';
const HIDDEN_MODULES_STORAGE_KEY = 'sgm_api653_hidden_modules_v1';
const HIDDEN_EXTRA_TILES_STORAGE_KEY = 'sgm_api653_hidden_extra_tiles_v1';
const PROGRAM_START_STORAGE_KEY = 'sgm_api653_program_start_v1';

type ExtraActionTileId =
  | 'iniciar_programa'
  | 'ejecucion_guiada'
  | 'qr_equipo_ot'
  | 'escanear_qr'
  | 'ayuda_tutorial'
  | 'calculadora_api653'
  | 'visor_3d_2d'
  | 'pdf_semanal'
  | 'exportar_imprimir'
  | 'documentos_pdf';

type LaunchTileId = ModuleId | ExtraActionTileId;

const VALID_EXTRA_ACTION_TILE_IDS = new Set<ExtraActionTileId>([
  'iniciar_programa',
  'ejecucion_guiada',
  'qr_equipo_ot',
  'escanear_qr',
  'ayuda_tutorial',
  'calculadora_api653',
  'visor_3d_2d',
  'pdf_semanal',
  'exportar_imprimir',
  'documentos_pdf',
]);

const CORE_EXECUTIVE_MODULE_IDS = new Set<string>([
  'tanques',
  'programa',
  'planificacion',
  'ordenes_trabajo',
  'ordenes_compra',
  'presupuesto',
  'personal',
  'indicadores',
  'seguimiento',
  'formatos',
  'galeria_multimedia',
  'manual_integral',
  'pareto_analisis',
  'automatizacion_scada',
  'siaho',
  'kanban_critico',
  'archivador_registro',
  'gestion_procura',
  'centro_comunicaciones',
  'historial_correctivo',
  'testigos_valuacion',
  'auditoria_tpm',
  'area_portal',
  'brochure_corporativo',
]);

function loadCustomActivities(): CustomActivityRecord[] {
  try {
    const raw = window.localStorage.getItem(CUSTOM_ACTIVITIES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      return parsed as CustomActivityRecord[];
    }
    return [];
  } catch {
    return [];
  }
}

function loadHiddenModules(): ModuleId[] {
  try {
    const raw = window.localStorage.getItem(HIDDEN_MODULES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (id): id is ModuleId => typeof id === 'string' && VALID_MODULE_IDS.has(id as ModuleId)
    );
  } catch {
    return [];
  }
}

function loadHiddenExtraTiles(): ExtraActionTileId[] {
  try {
    const raw = window.localStorage.getItem(HIDDEN_EXTRA_TILES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (id): id is ExtraActionTileId =>
        typeof id === 'string' && VALID_EXTRA_ACTION_TILE_IDS.has(id as ExtraActionTileId)
    );
  } catch {
    return [];
  }
}

function loadProgramStartState(): ProgramStartState {
  try {
    const raw = window.localStorage.getItem(PROGRAM_START_STORAGE_KEY);
    if (!raw) {
      return {
        isStarted: false,
        startDate: INSTITUTIONAL_META.inicioCampana,
        startedAt: null,
      };
    }
    const parsed = JSON.parse(raw) as Partial<ProgramStartState>;
    const validDate =
      typeof parsed.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.startDate)
        ? parsed.startDate
        : INSTITUTIONAL_META.inicioCampana;
    return {
      isStarted: parsed.isStarted === true,
      startDate: validDate,
      startedAt: typeof parsed.startedAt === 'string' ? parsed.startedAt : null,
    };
  } catch {
    return {
      isStarted: false,
      startDate: INSTITUTIONAL_META.inicioCampana,
      startedAt: null,
    };
  }
}

type ModuleLaunchGroup = 'mando' | 'operativo' | 'control' | 'ingenieria';

interface MenuTileConfig {
  id: ModuleId;
  group: ModuleLaunchGroup;
  title: string;
  subtitle: string;
  meta: string;
  badgeCount?: number;
  badgeLabel?: string;
  tourId?: string;
  icon: ReactNode;
  windowIcon: ReactNode;
  windowSubtitle: string;
}

export default function App() {
  return (
    <ProcuraCloudProvider>
      <SgmWorkspaceProvider>
        <AppWorkspace />
      </SgmWorkspaceProvider>
    </ProcuraCloudProvider>
  );
}

function AppWorkspace() {
  const {
    authReady: procuraCloudAuthReady,
    isAuthorizedOnline: isProcuraOnline,
    canWriteOnline: canWriteProcuraOnline,
    actor: procuraCloudActor,
    member: procuraCloudMember,
  } = useProcuraCloud();
  const {
    fieldStateMap,
    syncMeta,
    syncClockNow,
    getLatestOrderState,
    patchOrderState,
    assignToDailyPlan,
    removeFromDailyPlan,
    reorderDailyPlan,
    autoPopulateDailyPlan,
    clearDailyPlanForDate,
    applyOptimizedDailyRoute,
    mergeFieldStateMap,
    replaceFieldStateMap,
    resetFieldStateToZero,
    manualSyncVerify,
    modal,
    isAnyModalOpen,
    innerPopupOpen,
    activeModule,
    planningInitialTab,
    procurementInitialTab,
    showAllExpiring48h,
    pendingQrSyncSnapshot,
    pendingQrImportError,
    setInnerPopupOpen,
    setActiveModule,
    toggleShowAllExpiring48h,
    clearPendingQrImport,
    openOrderDetail,
    setOrderDetailTank,
    openAddActivity,
    openGuidedExecution,
    openQrSync,
    openApi653Calculator,
    openTankDimensionsStudio,
    openSimpleModal,
    openDevicePrint,
    closeModal,
  } = useSgmWorkspace();

  const [customActivities, setCustomActivities] =
    useState<CustomActivityRecord[]>(loadCustomActivities);
  const [personnelRoster, setPersonnelRoster] =
    useState<PersonnelMember[]>(loadPersonnelRoster);
  const [hiddenModules, setHiddenModules] = useState<ModuleId[]>(loadHiddenModules);
  const [hiddenExtraTiles, setHiddenExtraTiles] =
    useState<ExtraActionTileId[]>(loadHiddenExtraTiles);
  const [programStartState, setProgramStartState] =
    useState<ProgramStartState>(loadProgramStartState);
  const [programEpoch, setProgramEpoch] = useState<number>(0);

  const [activeUserId, setActiveUserId] = useState<string>(loadActiveUserId);
  const [userModuleSeenMap, setUserModuleSeenMap] =
    useState<UserModuleSeenMap>(loadUserModuleSeenMap);
  const [pushPermission, setPushPermission] = useState<NotificationPermission | 'unsupported'>(
    getBrowserPushPermission
  );
  const [pushToasts, setPushToasts] = useState<InAppPushNotification[]>([]);
  const [consumablesConfig, setConsumablesConfig] = useState<
    Record<string, ConsumableInventoryOverride>
  >(loadConsumablesConfig);
  const [generalInventory, setGeneralInventory] = useState<GeneralInventoryItem[]>(
    loadGeneralInventory
  );
  const [bitacoraLogs, setBitacoraLogs] = useState<DailyConsumptionLogEntry[]>(
    loadBitacoraConsumptionLogs
  );
  const [siahoIncidents, setSiahoIncidents] =
    useState<SiahoIncidentRecord[]>(loadSiahoIncidents);
  const [siahoUnsafeActs, setSiahoUnsafeActs] =
    useState<UnsafeActRecord[]>(loadUnsafeActs);
  const [siahoEppInspections, setSiahoEppInspections] =
    useState<EppInspectionRecord[]>(loadEppInspections);
  const [attendanceRecords, setAttendanceRecords] =
    useState<PersonnelAttendanceRecord[]>(loadAttendanceRecords);
  const attendanceRecordsRef = useRef<PersonnelAttendanceRecord[]>(attendanceRecords);
  const [qaReports, setQaReports] = useState<QaQualityReportRecord[]>(loadQaQualityReports);
  const [photoWitnessCountByOt, setPhotoWitnessCountByOt] = useState<Record<string, number>>({});
  const photoWitnessCountByOtRef = useRef<Record<string, number>>({});
  const [tankApi653Evaluations, setTankApi653Evaluations] = useState<TankApi653EvaluationsMap>(
    loadTankApi653Evaluations
  );
  const [correctiveReportsCount, setCorrectiveReportsCount] = useState<number>(
    () => loadCorrectiveReportsHistory().length
  );
  const [correctiveReportsInitialTab, setCorrectiveReportsInitialTab] = useState<
    'correctivo' | 'hidrostatica'
  >('correctivo');
  const [areaAuthSession, setAreaAuthSession] = useState<AreaAuthSession | null>(null);
  const [procuraAccessToken, setProcuraAccessToken] = useState<string | null>(null);
  const trackedGenInvRef = useRef<TrackedCollectionState>(createEmptyTrackedState());
  const trackedConsumablesRef = useRef<TrackedCollectionState>(createEmptyTrackedState());
  const procuraGenInvTimerRef = useRef<number | null>(null);
  const procuraConsTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!procuraCloudAuthReady || !isProcuraOnline || !procuraCloudMember?.uid) {
      return;
    }

    let hadRemoteGenInv = false;
    const unsubGenInv = subscribeWorkspaceCollection<GeneralInventoryItem>({
      collectionName: 'procura_general_inventory',
      tracked: trackedGenInvRef.current,
      onData: (remoteItems) => {
        if (remoteItems.length > 0 || hadRemoteGenInv) {
          if (remoteItems.length > 0) hadRemoteGenInv = true;
          const sorted = [...remoteItems].sort((a, b) => a.code.localeCompare(b.code));
          setGeneralInventory(sorted);
          saveGeneralInventory(sorted);
        }
      },
    });

    const unsubCons = subscribeWorkspaceCollection<
      ConsumableInventoryOverride & { id: string }
    >({
      collectionName: 'procura_consumables',
      tracked: trackedConsumablesRef.current,
      onData: (remoteEntries) => {
        if (remoteEntries.length === 0) return;
        setConsumablesConfig((prev) => {
          const next = { ...prev };
          remoteEntries.forEach((entry) => {
            if (!entry.id) return;
            next[entry.id] = {
              initialStock: Number(entry.initialStock) || 0,
              reorderPoint: Number(entry.reorderPoint) || 0,
              maxStock: Number(entry.maxStock) || undefined,
              receivedRestock: Number(entry.receivedRestock) || 0,
              stockInitialized: Boolean(entry.stockInitialized),
            };
          });
          saveConsumablesConfig(next);
          return next;
        });
      },
    });

    return () => {
      unsubGenInv();
      unsubCons();
      if (procuraGenInvTimerRef.current) {
        window.clearTimeout(procuraGenInvTimerRef.current);
        procuraGenInvTimerRef.current = null;
      }
      if (procuraConsTimerRef.current) {
        window.clearTimeout(procuraConsTimerRef.current);
        procuraConsTimerRef.current = null;
      }
    };
  }, [procuraCloudAuthReady, isProcuraOnline, procuraCloudMember?.uid]);

  const [deployPreflightMeta, setDeployPreflightMeta] =
    useState<DeployPreflightResponse | null>(null);
  const [pdfDocsInitialTab, setPdfDocsInitialTab] = useState<PdfDocTab>('ordenes');

  useEffect(() => {
    let mounted = true;
    fetch('/api/deploy-preflight', { cache: 'no-store' })
      .then(async (res) => {
        const ct = res.headers.get('content-type') || '';
        if (!res.ok || !ct.includes('application/json')) return null;
        return (await res.json()) as DeployPreflightResponse;
      })
      .then((data) => {
        if (mounted && data?.ok) {
          setDeployPreflightMeta(data);
        }
      })
      .catch(() => {
        // Non-fatal on static deployments
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    void listOtPhotoWitnessCounts().then((counts) => {
      if (!active) return;
      photoWitnessCountByOtRef.current = counts;
      setPhotoWitnessCountByOt(counts);
    });
    return () => {
      active = false;
    };
  }, [programEpoch]);

  const handlePhotoWitnessChanged = useCallback((otCode: string, photoCount: number) => {
    photoWitnessCountByOtRef.current = {
      ...photoWitnessCountByOtRef.current,
      [otCode]: photoCount,
    };
    setPhotoWitnessCountByOt((prev) => ({
      ...prev,
      [otCode]: photoCount,
    }));
  }, []);
  const isOnline = useOnlineStatus();
  const [offlineStatus, setOfflineStatus] = useState<OfflineCacheStatus>({
    swRegistered: false,
    swActive: false,
    offlineReady: false,
    cachedPdfCount: 0,
    totalPdfCount: OFFICIAL_PDF_PATHS.length,
    isWarming: false,
    lastWarmedAt: null,
  });

  const refreshOfflineStatus = useCallback(async () => {
    const inspected = await inspectOfflineCacheStatus();
    setOfflineStatus((prev) => ({
      ...prev,
      ...inspected,
    }));
  }, []);

  const handlePrepareOfflineCache = useCallback(async (force = false) => {
    setOfflineStatus((prev) => ({ ...prev, isWarming: true }));
    try {
      await warmOfflineAssetsAndPdfs(force);
      const inspected = await inspectOfflineCacheStatus();
      setOfflineStatus((prev) => ({
        ...prev,
        ...inspected,
        isWarming: false,
        lastWarmedAt: new Date().toISOString(),
      }));
    } catch {
      setOfflineStatus((prev) => ({ ...prev, isWarming: false }));
    }
  }, []);

  useEffect(() => {
    let active = true;
    void refreshOfflineStatus();
    const unsubscribe = subscribeOfflineState(() => {
      if (active) void refreshOfflineStatus();
    });

    const warmTimer = window.setTimeout(() => {
      if (active && navigator.onLine) {
        void handlePrepareOfflineCache(false);
      }
    }, 800);

    return () => {
      active = false;
      unsubscribe();
      window.clearTimeout(warmTimer);
    };
  }, [refreshOfflineStatus, handlePrepareOfflineCache]);

  const handleManualSyncVerify = manualSyncVerify;

  useEffect(() => {
    try {
      window.localStorage.setItem(
        CUSTOM_ACTIVITIES_STORAGE_KEY,
        JSON.stringify(customActivities)
      );
    } catch {
      // Ignore storage quota errors cleanly
    }
  }, [customActivities]);

  useEffect(() => {
    savePersonnelRoster(personnelRoster);
  }, [personnelRoster]);

  useEffect(() => {
    attendanceRecordsRef.current = attendanceRecords;
  }, [attendanceRecords]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        HIDDEN_MODULES_STORAGE_KEY,
        JSON.stringify(hiddenModules)
      );
    } catch {
      // Ignore storage quota errors cleanly
    }
  }, [hiddenModules]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        HIDDEN_EXTRA_TILES_STORAGE_KEY,
        JSON.stringify(hiddenExtraTiles)
      );
    } catch {
      // Ignore storage quota errors cleanly
    }
  }, [hiddenExtraTiles]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        PROGRAM_START_STORAGE_KEY,
        JSON.stringify(programStartState)
      );
    } catch {
      // Ignore storage quota errors cleanly
    }
  }, [programStartState]);

  const allArchetypes = useMemo<ActivityArchetype[]>(
    () => [...ACTIVITY_ARCHETYPES, ...customActivities],
    [customActivities]
  );

  const campaignBaseWorkOrders = useMemo<WorkOrder[]>(
    () => buildCampaignWorkOrders(programStartState.startDate),
    [programStartState.startDate]
  );

  const allWorkOrders = useMemo<WorkOrder[]>(() => {
    const customOrders = buildCustomWorkOrders(
      customActivities,
      programStartState.startDate
    );
    return [...campaignBaseWorkOrders, ...customOrders].sort(
      (a, b) =>
        a.startDay - b.startDay ||
        a.tank.localeCompare(b.tank) ||
        a.otCode.localeCompare(b.otCode)
    );
  }, [campaignBaseWorkOrders, customActivities, programStartState.startDate]);

  const archetypeByCode = useMemo(() => {
    const map = new Map<string, ActivityArchetype>();
    allArchetypes.forEach((a) => map.set(a.code, a));
    return map;
  }, [allArchetypes]);

  const campaignProgress = useMemo(() => {
    let completed = 0;
    let inProgress = 0;
    let recentOrReview = 0;
    let totalHh = 0;
    let prevOt = 0;
    let predOt = 0;
    let corrOt = 0;

    allWorkOrders.forEach((wo) => {
      totalHh += wo.hh;
      if (wo.modality === 'Preventivo') prevOt += 1;
      else if (wo.modality === 'Predictivo') predOt += 1;
      else if (wo.modality === 'Correctivo') corrOt += 1;

      const state = fieldStateMap[wo.otCode];
      const status = getOrderStatus(state);
      if (status === 'Completada') completed += 1;
      else if (status === 'En Ejecución') inProgress += 1;

      if (isOrderRecentOrNeedsReview(state)) {
        recentOrReview += 1;
      }
    });

    return {
      completed,
      inProgress,
      recentOrReview,
      totalHh,
      prevOt,
      predOt,
      corrOt,
    };
  }, [allWorkOrders, fieldStateMap]);

  const weeklySummary = useMemo(
    () =>
      buildWeeklyReportSummary({
        workOrders: allWorkOrders,
        fieldStateMap,
        programStartDate: programStartState.startDate,
      }),
    [allWorkOrders, fieldStateMap, programStartState.startDate]
  );

  const expiring48hAlerts = useMemo(() => {
    if (!programStartState.isStarted) return [];
    const refNow = new Date(syncClockNow);
    const list: { wo: WorkOrder; alert: OrderExpiryAlert; status: string }[] = [];
    allWorkOrders.forEach((wo) => {
      const st = fieldStateMap[wo.otCode];
      const alert = evaluateOrderExpiry48h(wo, st, refNow, true);
      if (alert.isExpiringUnder48h) {
        list.push({ wo, alert, status: getOrderStatus(st) });
      }
    });
    return list.sort((a, b) => a.alert.hoursRemaining - b.alert.hoursRemaining);
  }, [allWorkOrders, fieldStateMap, syncClockNow, programStartState.isStarted]);

  const userDirectory = useMemo(
    () => buildUserDirectory(personnelRoster),
    [personnelRoster]
  );

  const activeUserProfile = useMemo(() => {
    if (areaAuthSession) {
      return {
        id: areaAuthSession.user.id,
        name: areaAuthSession.user.fullName,
        roleLabel: `${AREA_BY_ID[areaAuthSession.user.primaryArea]?.shortLabel ?? areaAuthSession.user.primaryArea} · ${areaAuthSession.user.roleTitle}`,
        specialtyNote: areaAuthSession.user.allowedAreas
          .map((a) => AREA_BY_ID[a]?.shortLabel ?? a)
          .join(', '),
      };
    }
    return userDirectory.find((u) => u.id === activeUserId) ?? userDirectory[0];
  }, [areaAuthSession, userDirectory, activeUserId]);

  const emitPushIfAssignedStatusChanged = useCallback(
    (otCode: string, prevState: OrderFieldState | undefined, nextState: OrderFieldState) => {
      const wo = allWorkOrders.find((w) => w.otCode === otCode);
      if (!wo) return;
      const prevStatus = getOrderStatus(prevState);
      const nextStatus = getOrderStatus(nextState);
      if (prevStatus === nextStatus) return;

      const assignee = resolveOrderAssignee(wo, nextState);
      if (assignee.userId !== activeUserId) return;

      const notification: InAppPushNotification = {
        id: `push-${otCode}-${Date.now()}`,
        otCode,
        tank: wo.tank,
        title: wo.name,
        previousStatus: prevStatus,
        newStatus: nextStatus,
        assigneeId: assignee.userId,
        assigneeName: assignee.userName,
        updatedAt: nextState.updatedAt ?? new Date().toISOString(),
      };
      setPushToasts((prev) => [notification, ...prev].slice(0, 6));
      void dispatchSystemPushNotification(notification);
    },
    [allWorkOrders, activeUserId]
  );

  const handleSelectActiveUser = (nextId: string) => {
    setActiveUserId(nextId);
    saveActiveUserId(nextId);
  };

  const handleAreaSessionChange = useCallback(
    (nextSession: AreaAuthSession | null) => {
      setAreaAuthSession(nextSession);
      if (nextSession?.user.linkedProfileId) {
        const matched = userDirectory.find(
          (u) => u.id === nextSession.user.linkedProfileId
        );
        if (matched) {
          setActiveUserId(matched.id);
          saveActiveUserId(matched.id);
        }
      }
    },
    [userDirectory]
  );

  const handleMarkModuleSeen = useCallback(
    (moduleId: ModuleId) => {
      const key = `${activeUserId}::${moduleId}`;
      const nowIso = new Date().toISOString();
      setUserModuleSeenMap((prev) => {
        const next = { ...prev, [key]: nowIso };
        saveUserModuleSeenMap(next);
        return next;
      });
    },
    [activeUserId]
  );

  const handleRequestPushNotifications = async () => {
    const res = await requestBrowserPushPermission();
    setPushPermission(res);
  };

  const userModuleUpdatesMap = useMemo(() => {
    const result = {} as Record<
      ModuleId,
      {
        allItems: ReturnType<typeof getUserAssignedOrderUpdates>;
        unseenCount: number;
      }
    >;

    VALID_MODULE_IDS.forEach((modId) => {
      const seenKey = `${activeUserId}::${modId}`;
      const lastSeenAtIso = userModuleSeenMap[seenKey] ?? null;
      const allForUser = getUserAssignedOrderUpdates({
        workOrders: allWorkOrders,
        fieldStateMap,
        activeUserId,
        lastSeenAtIso,
      }).filter((item) => doesOrderBelongToModuleScope(item.wo, modId));

      const unseenCount = allForUser.filter((i) => i.isUnseen).length;
      result[modId] = { allItems: allForUser, unseenCount };
    });

    return result;
  }, [allWorkOrders, fieldStateMap, activeUserId, userModuleSeenMap]);

  const totalUserUnseenOrders = useMemo(() => {
    const unseenOtCodes = new Set<string>();
    Object.values(userModuleUpdatesMap).forEach((entry) => {
      entry.allItems.forEach((item) => {
        if (item.isUnseen) unseenOtCodes.add(item.wo.otCode);
      });
    });
    return unseenOtCodes.size;
  }, [userModuleUpdatesMap]);

  const handleMarkAllModulesSeen = useCallback(() => {
    const nowIso = new Date().toISOString();
    setUserModuleSeenMap((prev) => {
      const next = { ...prev };
      VALID_MODULE_IDS.forEach((modId) => {
        next[`${activeUserId}::${modId}`] = nowIso;
      });
      saveUserModuleSeenMap(next);
      return next;
    });
  }, [activeUserId]);

  const updateOrderFieldStateWithStatusWatch = useCallback(
    (otCode: string, mutate: (curr: OrderFieldState) => OrderFieldState) => {
      const { prevEntry, nextOrderState } = patchOrderState(otCode, mutate);
      emitPushIfAssignedStatusChanged(otCode, prevEntry, nextOrderState);
      return { prevEntry, nextOrderState };
    },
    [patchOrderState, emitPushIfAssignedStatusChanged]
  );

  const handleToggleStep = (otCode: string, stepKey: string) => {
    updateOrderFieldStateWithStatusWatch(otCode, (curr) => ({
      ...curr,
      checkedSteps: {
        ...curr.checkedSteps,
        [stepKey]: !curr.checkedSteps[stepKey],
      },
    }));
  };

  const handleCheckAllSteps = (otCode: string, keys: string[], checked: boolean) => {
    updateOrderFieldStateWithStatusWatch(otCode, (curr) => {
      const nextSteps: Record<string, boolean> = { ...curr.checkedSteps };
      keys.forEach((k) => {
        nextSteps[k] = checked;
      });
      return {
        ...curr,
        checkedSteps: nextSteps,
      };
    });
  };

  const handleToggleSignature = (otCode: string, role: SignatureRole) => {
    const prevEntry = getLatestOrderState(otCode);
    const curr = prevEntry ?? {
      ...EMPTY_ORDER_STATE,
      checkedSteps: {},
      signatures: { ...EMPTY_ORDER_STATE.signatures },
    };
    const nextSigned = !curr.signatures[role];
    const nextSignatures = {
      ...curr.signatures,
      [role]: nextSigned,
    };

    const wasComplete =
      curr.signatures.residente &&
      curr.signatures.siaho &&
      curr.signatures.qaqc &&
      curr.signatures.frente;
    const isNowComplete =
      nextSignatures.residente &&
      nextSignatures.siaho &&
      nextSignatures.qaqc &&
      nextSignatures.frente;

    const photoCountForOt = photoWitnessCountByOtRef.current[otCode] ?? 0;
    if (nextSigned && (role === 'frente' || (!wasComplete && isNowComplete)) && photoCountForOt === 0) {
      const targetWo = allWorkOrders.find((w) => w.otCode === otCode);
      if (targetWo) {
        const photoBlockedToast: InAppPushNotification = {
          id: `photo-lvl4-block-${otCode}-${Date.now()}`,
          otCode,
          tank: targetWo.tank,
          title: `Evidencia fotográfica obligatoria Nivel IV · Capture 1 foto antes de firmar ${otCode}`,
          previousStatus: getOrderStatus(prevEntry),
          newStatus: getOrderStatus(prevEntry),
          assigneeId: activeUserId,
          assigneeName: activeUserProfile?.name ?? INSTITUTIONAL_META.residente,
          updatedAt: new Date().toISOString(),
        };
        setPushToasts((prev) => [photoBlockedToast, ...prev].slice(0, 6));
      }
      return;
    }

    if (!wasComplete && isNowComplete) {
      const targetWo = allWorkOrders.find((w) => w.otCode === otCode);
      const targetArch = targetWo
        ? archetypeByCode.get(targetWo.archetypeCode)
        : undefined;
      if (targetWo && targetArch) {
        const gate = evaluateApi653OtClosureGate({
          workOrder: targetWo,
          archetype: targetArch,
          tankRecord: tankApi653Evaluations[targetWo.tank],
          orderState: curr,
          allWorkOrders,
          fieldStateMap,
        });
        if (gate.isBlocked) {
          const blockedToast: InAppPushNotification = {
            id: `api653-block-${otCode}-${Date.now()}`,
            otCode,
            tank: targetWo.tank,
            title: `Cierre bloqueado por API 653 (t_min) · ${gate.violations.length} hallazgo(s)`,
            previousStatus: getOrderStatus(prevEntry),
            newStatus: getOrderStatus(prevEntry),
            assigneeId: activeUserId,
            assigneeName: activeUserProfile?.name ?? INSTITUTIONAL_META.residente,
            updatedAt: new Date().toISOString(),
          };
          setPushToasts((prev) => [blockedToast, ...prev].slice(0, 6));
          return;
        }
      }
    }

    const nextDetails = { ...(curr.signatureDetails ?? {}) };
    if (nextSigned) {
      const customSigner =
        role === 'residente' ? activeUserProfile?.name : undefined;
      nextDetails[role] = createSignatureStampMetadata(otCode, role, customSigner);
    } else {
      delete nextDetails[role];
    }

    const { nextOrderState } = updateOrderFieldStateWithStatusWatch(otCode, (latest) => ({
      ...latest,
      signatures: nextSignatures,
      signatureDetails: nextDetails,
    }));

    if (!wasComplete && isNowComplete) {
      const wo = allWorkOrders.find((w) => w.otCode === otCode);
      const arch = wo ? archetypeByCode.get(wo.archetypeCode) : undefined;
      if (wo && arch) {
        setQaReports((prevReports) => {
          const nextRecord = buildQaQualityReportRecord({
            workOrder: wo,
            archetype: arch,
            orderState: nextOrderState,
            triggerType: 'auto_completion',
            existingSequence: prevReports.length + 1,
            witnessCount: photoCountForOt,
          });
          const nextReports = upsertQaQualityReport(prevReports, nextRecord);
          saveQaQualityReports(nextReports);
          return nextReports;
        });

        const qaToast: InAppPushNotification = {
          id: `qa-auto-${otCode}-${Date.now()}`,
          otCode,
          tank: wo.tank,
          title: `Reporte QA/QC Niveles I–IV generado · ${wo.name}`,
          previousStatus: getOrderStatus(prevEntry),
          newStatus: 'Completada',
          assigneeId: activeUserId,
          assigneeName: activeUserProfile?.name ?? INSTITUTIONAL_META.residente,
          updatedAt: new Date().toISOString(),
        };
        setPushToasts((prev) => [qaToast, ...prev].slice(0, 6));

        setSiahoEppInspections((prevEpp) => {
          if (prevEpp.some((e) => e.observations.includes(wo.otCode))) return prevEpp;
          const created: EppInspectionRecord = {
            id: `epp-auto-${wo.otCode}-${Date.now()}`,
            dateYmd: getTodayLocalYmd(),
            tank: wo.tank,
            shift: 'Diurno (07:00-15:00)',
            eppCategory: 'EPP Básico (Casco, FRC, Lentes, Botas)',
            workersInspected: Math.max(1, wo.headcount),
            workersCompliant: Math.max(1, wo.headcount),
            inspector: 'Supervisor SIAHO · Cierre I–IV',
            observations: `Verificación automática Nivel II al cierre de ${wo.otCode}`,
            createdAt: new Date().toISOString(),
          };
          const nextEpp = [created, ...prevEpp];
          saveEppInspections(nextEpp);
          return nextEpp;
        });
      }
    }
  };

  const handleToggleNeedsReview = (otCode: string) => {
    updateOrderFieldStateWithStatusWatch(otCode, (curr) => ({
      ...curr,
      needsReview: !curr.needsReview,
    }));
  };

  const handleUpdateNotes = (otCode: string, notes: string) => {
    updateOrderFieldStateWithStatusWatch(otCode, (curr) => ({
      ...curr,
      notes,
    }));
  };

  const handleUpdateExecutedHh = (otCode: string, executedHh?: number) => {
    updateOrderFieldStateWithStatusWatch(otCode, (curr) => ({
      ...curr,
      executedHh,
    }));
  };

  const handleAssignUserToOrder = (otCode: string, userId: string, userName: string) => {
    updateOrderFieldStateWithStatusWatch(otCode, (curr) => ({
      ...curr,
      assignedToId: userId,
      assignedToName: userName,
      statusChangedAt: new Date().toISOString(),
    }));
  };

  const handleAppendStepNote = (otCode: string, noteLine: string) => {
    const clean = noteLine.trim();
    if (!clean) return;
    updateOrderFieldStateWithStatusWatch(otCode, (curr) => ({
      ...curr,
      notes: curr.notes.trim() ? `${curr.notes.trim()}\n${clean}` : clean,
    }));
  };

  const handleVideoArchivedFromTpm = (otCode: string, addedImageCount: number) => {
    if (addedImageCount <= 0) return;
    const prevCount = photoWitnessCountByOtRef.current[otCode] ?? 0;
    handlePhotoWitnessChanged(otCode, prevCount + addedImageCount);
  };

  const handleProcessVideoToOrder = (payload: ProcessVideoToOrderPayload) => {
    const { otCode, checkedStepKeys, noteAppend, signRole } = payload;
    const prevEntry = getLatestOrderState(otCode);
    const curr = prevEntry ?? {
      ...EMPTY_ORDER_STATE,
      checkedSteps: {},
      signatures: { ...EMPTY_ORDER_STATE.signatures },
    };
    const mergedChecked = { ...(curr.checkedSteps ?? {}) };
    checkedStepKeys.forEach((k) => {
      mergedChecked[k] = true;
    });
    const cleanNote = noteAppend.trim();
    const mergedNotes = cleanNote
      ? curr.notes.trim()
        ? `${curr.notes.trim()}\n${cleanNote}`
        : cleanNote
      : curr.notes;

    let nextSignatures = { ...curr.signatures };
    let nextDetails = { ...(curr.signatureDetails ?? {}) };
    let blockedNotice: string | null = null;
    let closedByVideo = false;

    if (signRole) {
      const candidateSignatures = { ...curr.signatures, [signRole]: true };
      const wasComplete =
        curr.signatures.residente &&
        curr.signatures.siaho &&
        curr.signatures.qaqc &&
        curr.signatures.frente;
      const isNowComplete =
        candidateSignatures.residente &&
        candidateSignatures.siaho &&
        candidateSignatures.qaqc &&
        candidateSignatures.frente;
      const photoCountForOt = photoWitnessCountByOtRef.current[otCode] ?? 0;

      if ((signRole === 'frente' || (!wasComplete && isNowComplete)) && photoCountForOt === 0) {
        blockedNotice = `Pasos archivados en ${otCode}; firma ${signRole.toUpperCase()} pendiente por evidencia fotográfica Nivel IV.`;
      } else if (!wasComplete && isNowComplete) {
        const targetWo = allWorkOrders.find((w) => w.otCode === otCode);
        const targetArch = targetWo ? archetypeByCode.get(targetWo.archetypeCode) : undefined;
        if (targetWo && targetArch) {
          const gate = evaluateApi653OtClosureGate({
            workOrder: targetWo,
            archetype: targetArch,
            tankRecord: tankApi653Evaluations[targetWo.tank],
            orderState: { ...curr, checkedSteps: mergedChecked, notes: mergedNotes },
            allWorkOrders,
            fieldStateMap,
          });
          if (gate.isBlocked) {
            blockedNotice = `Pasos archivados en ${otCode}; cierre bloqueado por API 653 (${gate.violations.length} hallazgo(s)).`;
          } else {
            closedByVideo = true;
          }
        }
      }

      if (!blockedNotice) {
        nextSignatures = candidateSignatures;
        const customSigner = signRole === 'residente' ? activeUserProfile?.name : undefined;
        nextDetails[signRole] = createSignatureStampMetadata(otCode, signRole, customSigner);
      }
    }

    const { nextOrderState } = updateOrderFieldStateWithStatusWatch(otCode, (latest) => ({
      ...latest,
      checkedSteps: { ...(latest.checkedSteps ?? {}), ...mergedChecked },
      notes: cleanNote
        ? latest.notes.trim()
          ? `${latest.notes.trim()}\n${cleanNote}`
          : cleanNote
        : latest.notes,
      signatures: nextSignatures,
      signatureDetails: nextDetails,
    }));

    const wo = allWorkOrders.find((w) => w.otCode === otCode);
    const arch = wo ? archetypeByCode.get(wo.archetypeCode) : undefined;
    if (wo) {
      const flowToast: InAppPushNotification = {
        id: `video-flow-${otCode}-${Date.now()}`,
        otCode,
        tank: wo.tank,
        title:
          blockedNotice ??
          `Flujo Video → OT procesado · ${checkedStepKeys.length} paso(s) actualizados en ${otCode}`,
        previousStatus: getOrderStatus(prevEntry),
        newStatus: getOrderStatus(nextOrderState),
        assigneeId: activeUserId,
        assigneeName: activeUserProfile?.name ?? INSTITUTIONAL_META.residente,
        updatedAt: new Date().toISOString(),
      };
      setPushToasts((prev) => [flowToast, ...prev].slice(0, 6));

      if (closedByVideo && arch) {
        const photoCountForOt = photoWitnessCountByOtRef.current[otCode] ?? 0;
        setQaReports((prevReports) => {
          const nextRecord = buildQaQualityReportRecord({
            workOrder: wo,
            archetype: arch,
            orderState: nextOrderState,
            triggerType: 'auto_completion',
            existingSequence: prevReports.length + 1,
            witnessCount: photoCountForOt,
          });
          const nextReports = upsertQaQualityReport(prevReports, nextRecord);
          saveQaQualityReports(nextReports);
          return nextReports;
        });
      }
    }
  };

  const handleUpdateTankApi653Evaluation = useCallback(
    (tankId: TankId, nextRecord: TankApi653EvaluationRecord) => {
      setTankApi653Evaluations((prev) => {
        const nextMap: TankApi653EvaluationsMap = {
          ...prev,
          [tankId]: nextRecord,
        };
        saveTankApi653Evaluations(nextMap);
        return nextMap;
      });
    },
    []
  );

  const handleSyncApi653ToOrderNotes = useCallback(
    (otCode: string, summaryText: string) => {
      const clean = summaryText.trim();
      if (!otCode || !clean) return;
      updateOrderFieldStateWithStatusWatch(otCode, (curr) => {
        const prevNotes = curr.notes.trim();
        if (prevNotes.includes(clean)) return curr;
        return {
          ...curr,
          notes: prevNotes ? `${prevNotes}\n\n${clean}` : clean,
        };
      });
    },
    [updateOrderFieldStateWithStatusWatch]
  );

  const handleSaveApi653ClosureOverride = useCallback(
    (otCode: string, override: Api653ClosureOverride) => {
      const modeLabel =
        override.mode === 'reparacion_previa'
          ? `Reparación Previa (${override.repairRefOtOrCert ?? 'Ref.'})`
          : 'Justificación Técnica FFS/API 653';
      const auditLine = `[API 653 Cierre · ${modeLabel}] ${override.justification} — Aprobado por: ${override.approvedBy}`;
      updateOrderFieldStateWithStatusWatch(otCode, (curr) => {
        const prevNotes = curr.notes.trim();
        return {
          ...curr,
          api653ClosureOverride: override,
          notes: prevNotes ? `${prevNotes}\n${auditLine}` : auditLine,
          updatedAt: override.recordedAt,
        };
      });
    },
    [updateOrderFieldStateWithStatusWatch]
  );

  const handleCompleteActivityAutomatically = (
    otCode: string,
    payload: {
      allStepKeys: string[];
      executedHh?: number;
      finalNote?: string;
      consumableLog?: { consumableId: string; quantity: number };
    }
  ) => {
    const prevEntry = getLatestOrderState(otCode);
    const curr = prevEntry ?? {
      ...EMPTY_ORDER_STATE,
      checkedSteps: {},
      signatures: { ...EMPTY_ORDER_STATE.signatures },
    };

    const photoCountForOt = photoWitnessCountByOtRef.current[otCode] ?? 0;
    const woCheck = allWorkOrders.find((w) => w.otCode === otCode);
    if (woCheck && photoCountForOt === 0) {
      const photoBlockedToast: InAppPushNotification = {
        id: `photo-lvl4-auto-block-${otCode}-${Date.now()}`,
        otCode,
        tank: woCheck.tank,
        title: `Evidencia fotográfica obligatoria Nivel IV · Capture 1 foto antes de completar ${otCode}`,
        previousStatus: getOrderStatus(prevEntry),
        newStatus: getOrderStatus(prevEntry),
        assigneeId: activeUserId,
        assigneeName: activeUserProfile?.name ?? INSTITUTIONAL_META.residente,
        updatedAt: new Date().toISOString(),
      };
      setPushToasts((prev) => [photoBlockedToast, ...prev].slice(0, 6));
      return;
    }

    const archCheck = woCheck
      ? archetypeByCode.get(woCheck.archetypeCode)
      : undefined;
    if (woCheck && archCheck) {
      const gate = evaluateApi653OtClosureGate({
        workOrder: woCheck,
        archetype: archCheck,
        tankRecord: tankApi653Evaluations[woCheck.tank],
        orderState: curr,
        allWorkOrders,
        fieldStateMap,
      });
      if (gate.isBlocked) {
        const blockedToast: InAppPushNotification = {
          id: `api653-auto-block-${otCode}-${Date.now()}`,
          otCode,
          tank: woCheck.tank,
          title: `Cierre automático bloqueado por API 653 (t_min) · ${gate.violations.length} hallazgo(s)`,
          previousStatus: getOrderStatus(prevEntry),
          newStatus: getOrderStatus(prevEntry),
          assigneeId: activeUserId,
          assigneeName: activeUserProfile?.name ?? INSTITUTIONAL_META.residente,
          updatedAt: new Date().toISOString(),
        };
        setPushToasts((prev) => [blockedToast, ...prev].slice(0, 6));
        return;
      }
    }

    const nextSteps: Record<string, boolean> = { ...curr.checkedSteps };
    payload.allStepKeys.forEach((k) => {
      nextSteps[k] = true;
    });

    const nextSignatures = {
      residente: true,
      siaho: true,
      qaqc: true,
      frente: true,
    };

    const nextDetails = { ...(curr.signatureDetails ?? {}) };
    (['residente', 'siaho', 'qaqc', 'frente'] as SignatureRole[]).forEach((role) => {
      if (!nextDetails[role]) {
        const customSigner =
          role === 'residente' ? activeUserProfile?.name : undefined;
        nextDetails[role] = createSignatureStampMetadata(otCode, role, customSigner);
      }
    });

    const stamp = new Date().toLocaleTimeString('es-VE', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const autoNoteLine = payload.finalNote
      ? `[${stamp} · Cierre Guiado I–IV] ${payload.finalNote}`
      : `[${stamp} · Cierre Guiado] Actividad completada y registrada automáticamente con firmas Niveles I–IV.`;
    const nextNotes = curr.notes.trim()
      ? `${curr.notes.trim()}\n${autoNoteLine}`
      : autoNoteLine;

    const wo = allWorkOrders.find((w) => w.otCode === otCode);
    const resolvedHh =
      typeof payload.executedHh === 'number' && Number.isFinite(payload.executedHh)
        ? payload.executedHh
        : curr.executedHh ?? wo?.hh;

    const completedState: OrderFieldState = {
      ...curr,
      checkedSteps: nextSteps,
      signatures: nextSignatures,
      signatureDetails: nextDetails,
      executedHh: resolvedHh,
      notes: nextNotes,
      needsReview: false,
      updatedAt: new Date().toISOString(),
    };

    updateOrderFieldStateWithStatusWatch(otCode, () => completedState);

    const arch = wo ? archetypeByCode.get(wo.archetypeCode) : undefined;
    if (wo && arch) {
      setQaReports((prevReports) => {
        const nextRecord = buildQaQualityReportRecord({
          workOrder: wo,
          archetype: arch,
          orderState: completedState,
          triggerType: 'auto_completion',
          existingSequence: prevReports.length + 1,
          witnessCount: photoCountForOt,
        });
        const nextReports = upsertQaQualityReport(prevReports, nextRecord);
        saveQaQualityReports(nextReports);
        return nextReports;
      });

      setSiahoEppInspections((prevEpp) => {
        if (prevEpp.some((e) => e.observations.includes(wo.otCode))) return prevEpp;
        const created: EppInspectionRecord = {
          id: `epp-guided-${wo.otCode}-${Date.now()}`,
          dateYmd: getTodayLocalYmd(),
          tank: wo.tank,
          shift: 'Diurno (07:00-15:00)',
          eppCategory: 'EPP Básico (Casco, FRC, Lentes, Botas)',
          workersInspected: Math.max(1, wo.headcount),
          workersCompliant: Math.max(1, wo.headcount),
          inspector: 'Supervisor SIAHO · Modo Guiado',
          observations: `Verificación automática Nivel II al cierre guiado de ${wo.otCode}`,
          createdAt: new Date().toISOString(),
        };
        const nextEpp = [created, ...prevEpp];
        saveEppInspections(nextEpp);
        return nextEpp;
      });

      if (payload.consumableLog && payload.consumableLog.quantity > 0) {
        handleLogConsumableConsumption({
          dateYmd: getTodayLocalYmd(),
          tank: wo.tank,
          otCode: wo.otCode,
          consumableId: payload.consumableLog.consumableId,
          quantity: payload.consumableLog.quantity,
          operator: activeUserProfile?.name ?? INSTITUTIONAL_META.residente,
          note: `Consumo registrado en cierre guiado ${wo.otCode}`,
        });
      }

      const qaToast: InAppPushNotification = {
        id: `qa-guided-${otCode}-${Date.now()}`,
        otCode,
        tank: wo.tank,
        title: `Registro automático completo (Todo el Sistema + PDF QA/QC) · ${wo.name}`,
        previousStatus: getOrderStatus(prevEntry),
        newStatus: 'Completada',
        assigneeId: activeUserId,
        assigneeName: activeUserProfile?.name ?? INSTITUTIONAL_META.residente,
        updatedAt: new Date().toISOString(),
      };
      setPushToasts((prev) => [qaToast, ...prev].slice(0, 6));
    }
  };

  const todayYmd = getTodayLocalYmd();

  const consumablesEval = useMemo(
    () =>
      evaluateConsumablesInventory({
        configMap: consumablesConfig,
        logEntries: bitacoraLogs,
        workOrders: allWorkOrders,
        fieldStateMap,
        todayYmd,
      }),
    [consumablesConfig, bitacoraLogs, allWorkOrders, fieldStateMap, todayYmd]
  );

  const normativeProcurementAudit = useMemo(
    () =>
      evaluateSystemProcurementNeeds({
        items: loadNormativeProcurementItems(),
        workOrders: allWorkOrders,
        fieldStateMap,
        consumablesEval,
        tankApi653Evaluations,
      }),
    // Re-read localStorage normative procurement state when module changes or epoch bumps
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allWorkOrders, fieldStateMap, consumablesEval, tankApi653Evaluations, activeModule, programEpoch]
  );

  const handleLogConsumableConsumption = useCallback(
    (entry: Omit<DailyConsumptionLogEntry, 'id' | 'createdAt'>) => {
      const created: DailyConsumptionLogEntry = {
        ...entry,
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: new Date().toISOString(),
      };
      setBitacoraLogs((prev) => {
        const next = [created, ...prev].slice(0, 300);
        saveBitacoraConsumptionLogs(next);
        return next;
      });
    },
    []
  );

  const handleDeleteConsumptionLog = useCallback((id: string) => {
    setBitacoraLogs((prev) => {
      const next = prev.filter((item) => item.id !== id);
      saveBitacoraConsumptionLogs(next);
      return next;
    });
  }, []);

  const scheduleCloudConsumablesSync = useCallback(
    (nextConfig: Record<string, ConsumableInventoryOverride>) => {
      if (!isProcuraOnline || !canWriteProcuraOnline || !procuraCloudActor) return;
      const actor = procuraCloudActor;
      if (procuraConsTimerRef.current) {
        window.clearTimeout(procuraConsTimerRef.current);
      }
      procuraConsTimerRef.current = window.setTimeout(() => {
        procuraConsTimerRef.current = null;
        void syncConsumablesMapToFirestore(
          nextConfig,
          trackedConsumablesRef.current,
          actor
        ).catch((err) => console.error('Cloud consumables sync error:', err));
      }, 1000);
    },
    [isProcuraOnline, canWriteProcuraOnline, procuraCloudActor]
  );

  const handleUpdateReorderPoint = useCallback(
    (consumableId: string, nextReorderPoint: number) => {
      if (isProcuraOnline && !canWriteProcuraOnline) return;
      setConsumablesConfig((prev) => {
        const existing = prev[consumableId] ?? {
          initialStock: 0,
          reorderPoint: nextReorderPoint,
          receivedRestock: 0,
          stockInitialized: false,
        };
        const next = {
          ...prev,
          [consumableId]: {
            ...existing,
            reorderPoint: Math.max(0, nextReorderPoint),
          },
        };
        saveConsumablesConfig(next);
        scheduleCloudConsumablesSync(next);
        return next;
      });
    },
    [isProcuraOnline, canWriteProcuraOnline, scheduleCloudConsumablesSync]
  );

  const handleUpdateConsumableInitialStock = useCallback(
    (consumableId: string, nextInitialStock: number, markInitialized = true) => {
      if (isProcuraOnline && !canWriteProcuraOnline) return;
      setConsumablesConfig((prev) => {
        const existing = prev[consumableId] ?? {
          initialStock: 0,
          reorderPoint: 50,
          receivedRestock: 0,
          stockInitialized: false,
        };
        const sanitized = Math.max(0, Math.round(nextInitialStock * 10) / 10);
        const next = {
          ...prev,
          [consumableId]: {
            ...existing,
            initialStock: sanitized,
            stockInitialized: markInitialized || sanitized > 0 || existing.receivedRestock > 0,
          },
        };
        saveConsumablesConfig(next);
        scheduleCloudConsumablesSync(next);
        return next;
      });
    },
    [isProcuraOnline, canWriteProcuraOnline, scheduleCloudConsumablesSync]
  );

  const handleResetConsumablesToZero = useCallback(() => {
    if (isProcuraOnline && !canWriteProcuraOnline) return;
    const zeroConsumables = resetConsumablesStorageToZero();
    setConsumablesConfig(zeroConsumables.config);
    setBitacoraLogs(zeroConsumables.logs);
    scheduleCloudConsumablesSync(zeroConsumables.config);
  }, [isProcuraOnline, canWriteProcuraOnline, scheduleCloudConsumablesSync]);

  const handleChangeGeneralInventory = useCallback(
    (next: GeneralInventoryItem[]) => {
      if (isProcuraOnline && !canWriteProcuraOnline) return;
      setGeneralInventory(next);
      saveGeneralInventory(next);
      if (isProcuraOnline && canWriteProcuraOnline && procuraCloudActor) {
        const actor = procuraCloudActor;
        if (procuraGenInvTimerRef.current) {
          window.clearTimeout(procuraGenInvTimerRef.current);
        }
        procuraGenInvTimerRef.current = window.setTimeout(() => {
          procuraGenInvTimerRef.current = null;
          void syncGeneralInventoryToFirestore(
            next,
            trackedGenInvRef.current,
            actor
          ).catch((err) => console.error('Cloud general inventory sync error:', err));
        }, 1000);
      }
    },
    [isProcuraOnline, canWriteProcuraOnline, procuraCloudActor]
  );

  const handleReceiveConsumableRestock = useCallback(
    (consumableId: string, addedQty: number) => {
      if (addedQty <= 0) return;
      if (isProcuraOnline && !canWriteProcuraOnline) return;
      setConsumablesConfig((prev) => {
        const existing = prev[consumableId] ?? {
          initialStock: 0,
          reorderPoint: 50,
          receivedRestock: 0,
          stockInitialized: false,
        };
        const next = {
          ...prev,
          [consumableId]: {
            ...existing,
            receivedRestock: Math.round((existing.receivedRestock + addedQty) * 10) / 10,
            stockInitialized: true,
          },
        };
        saveConsumablesConfig(next);
        scheduleCloudConsumablesSync(next);
        return next;
      });
    },
    [isProcuraOnline, canWriteProcuraOnline, scheduleCloudConsumablesSync]
  );

  const handleRegisterQrAttendance = useCallback(
    (
      member: PersonnelMember,
      options: { tank: TankId; otCode?: string; method: AttendanceScanMethod }
    ) => {
      const result = registerMemberQrAttendance({
        records: attendanceRecordsRef.current,
        member,
        tankOverride: options.tank,
        otCode: options.otCode,
        method: options.method,
      });
      attendanceRecordsRef.current = result.nextRecords;
      setAttendanceRecords(result.nextRecords);
      saveAttendanceRecords(result.nextRecords);
      return { action: result.action, record: result.record };
    },
    []
  );

  const handleManualCheckoutAttendance = useCallback((recordId: string) => {
    const res = closeAttendanceRecordManually(attendanceRecordsRef.current, recordId);
    if (!res.closedRecord) return;
    attendanceRecordsRef.current = res.nextRecords;
    setAttendanceRecords(res.nextRecords);
    saveAttendanceRecords(res.nextRecords);
  }, []);

  const handleDeleteAttendanceRecord = useCallback((recordId: string) => {
    const next = attendanceRecordsRef.current.filter((r) => r.id !== recordId);
    attendanceRecordsRef.current = next;
    setAttendanceRecords(next);
    saveAttendanceRecords(next);
  }, []);

  const handleAddSiahoIncident = useCallback(
    (rec: Omit<SiahoIncidentRecord, 'id' | 'code' | 'createdAt'>) => {
      const tankNum = rec.tank.replace('T-', '');
      setSiahoIncidents((prev) => {
        const seq = String(prev.length + 1).padStart(2, '0');
        const created: SiahoIncidentRecord = {
          ...rec,
          id: `inc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          code: `INC-${tankNum}-${seq}`,
          createdAt: new Date().toISOString(),
        };
        const next = [created, ...prev];
        saveSiahoIncidents(next);
        return next;
      });
    },
    []
  );

  const handleToggleSiahoIncidentStatus = useCallback((id: string) => {
    setSiahoIncidents((prev) => {
      const next = prev.map((item) =>
        item.id === id
          ? {
              ...item,
              status: item.status === 'Cerrado' ? ('Abierto' as const) : ('Cerrado' as const),
            }
          : item
      );
      saveSiahoIncidents(next);
      return next;
    });
  }, []);

  const handleDeleteSiahoIncident = useCallback((id: string) => {
    setSiahoIncidents((prev) => {
      const next = prev.filter((item) => item.id !== id);
      saveSiahoIncidents(next);
      return next;
    });
  }, []);

  const handleAddUnsafeAct = useCallback(
    (rec: Omit<UnsafeActRecord, 'id' | 'code' | 'createdAt'>) => {
      const tankNum = rec.tank.replace('T-', '');
      setSiahoUnsafeActs((prev) => {
        const seq = String(prev.length + 1).padStart(2, '0');
        const created: UnsafeActRecord = {
          ...rec,
          id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          code: `ACT-${tankNum}-${seq}`,
          createdAt: new Date().toISOString(),
        };
        const next = [created, ...prev];
        saveUnsafeActs(next);
        return next;
      });
    },
    []
  );

  const handleToggleUnsafeActStatus = useCallback((id: string) => {
    setSiahoUnsafeActs((prev) => {
      const next = prev.map((item) =>
        item.id === id
          ? {
              ...item,
              status: item.status === 'Corregido' ? ('Pendiente' as const) : ('Corregido' as const),
            }
          : item
      );
      saveUnsafeActs(next);
      return next;
    });
  }, []);

  const handleDeleteUnsafeAct = useCallback((id: string) => {
    setSiahoUnsafeActs((prev) => {
      const next = prev.filter((item) => item.id !== id);
      saveUnsafeActs(next);
      return next;
    });
  }, []);

  const handleAddEppInspection = useCallback(
    (rec: Omit<EppInspectionRecord, 'id' | 'createdAt'>) => {
      setSiahoEppInspections((prev) => {
        const created: EppInspectionRecord = {
          ...rec,
          id: `epp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          createdAt: new Date().toISOString(),
        };
        const next = [created, ...prev];
        saveEppInspections(next);
        return next;
      });
    },
    []
  );

  const siahoOpenAlertCount = useMemo(
    () =>
      siahoIncidents.filter((i) => i.status !== 'Cerrado').length +
      siahoUnsafeActs.filter((a) => a.status === 'Pendiente').length,
    [siahoIncidents, siahoUnsafeActs]
  );

  const globalEppCompliancePct = useMemo(() => {
    const total = siahoEppInspections.reduce((s, e) => s + Math.max(0, e.workersInspected), 0);
    const ok = siahoEppInspections.reduce(
      (s, e) => s + Math.min(Math.max(0, e.workersInspected), Math.max(0, e.workersCompliant)),
      0
    );
    return total > 0 ? Math.round((ok / total) * 100) : 0;
  }, [siahoEppInspections]);

  const handleAssignToDailyPlan = (
    otCode: string,
    dateYmd: string,
    targetIndex?: number
  ) => {
    assignToDailyPlan(allWorkOrders, otCode, dateYmd, targetIndex);
  };

  const handleRemoveFromDailyPlan = (otCode: string) => {
    removeFromDailyPlan(allWorkOrders, otCode);
  };

  const handleReorderDailyPlan = (dateYmd: string, orderedOtCodes: string[]) => {
    reorderDailyPlan(dateYmd, orderedOtCodes);
  };

  const handleAutoPopulateDailyPlan = (dateYmd: string) => {
    autoPopulateDailyPlan(allWorkOrders, dateYmd, programStartState.isStarted);
  };

  const handleClearDailyPlanForDate = (dateYmd: string) => {
    clearDailyPlanForDate(dateYmd);
  };

  const handleApplyOptimizedDailyRoute = (
    dateYmd: string,
    orderedPendingOtCodes: string[]
  ) => {
    applyOptimizedDailyRoute(allWorkOrders, dateYmd, orderedPendingOtCodes);
  };

  const handleOpenArchetype = (arch: ActivityArchetype, preferredTank?: TankId) => {
    const firstAssignedOrder = allWorkOrders.find((w) => w.archetypeCode === arch.code);
    openOrderDetail(
      arch,
      preferredTank ?? firstAssignedOrder?.tank ?? INSTITUTIONAL_META.tanques[0]
    );
  };

  const handleOpenWorkOrder = (wo: WorkOrder) => {
    const arch = archetypeByCode.get(wo.archetypeCode);
    if (!arch) return;
    openOrderDetail(arch, wo.tank);
  };

  const handleOpenAddActivity = (defaultModality: Modality = 'Preventivo') => {
    openAddActivity(defaultModality);
  };

  const handleAddCustomActivity = (record: CustomActivityRecord) => {
    setCustomActivities((prev) => [...prev, record]);
    closeModal();
  };

  const handleDeleteCustomActivity = (code: string) => {
    setCustomActivities((prev) => prev.filter((a) => a.code !== code));
    if (modal.kind === 'order_detail' && modal.archetype.code === code) {
      closeModal();
    }
  };

  const handleAddPersonnel = (member: PersonnelMember) => {
    setPersonnelRoster((prev) => [...prev, member]);
  };

  const handleUpdatePersonnel = (member: PersonnelMember) => {
    setPersonnelRoster((prev) => prev.map((m) => (m.id === member.id ? member : m)));
  };

  const handleDeletePersonnel = (id: string) => {
    setPersonnelRoster((prev) => prev.filter((m) => m.id !== id));
  };

  const handleToggleLaunchTileVisibility = (id: LaunchTileId) => {
    if (VALID_EXTRA_ACTION_TILE_IDS.has(id as ExtraActionTileId)) {
      const extraId = id as ExtraActionTileId;
      setHiddenExtraTiles((prev) =>
        prev.includes(extraId)
          ? prev.filter((item) => item !== extraId)
          : [...prev, extraId]
      );
      return;
    }
    const modId = id as ModuleId;
    setHiddenModules((prev) => {
      const next = prev.includes(modId)
        ? prev.filter((item) => item !== modId)
        : [...prev, modId];
      if (activeModule === modId && next.includes(modId)) {
        setActiveModule(null);
      }
      return next;
    });
  };

  const handleShowAllLaunchTiles = () => {
    setHiddenModules([]);
    setHiddenExtraTiles([]);
  };

  const resetAllSystemRecordsToZero = useCallback(() => {
    // 1. OT field state (pasos, firmas I-IV, HH ejecutadas, bitácoras, plan diario, revisión)
    resetFieldStateToZero();

    // 2. Consumables, bitácora consumption logs & general warehouse inventory
    const zeroConsumables = resetConsumablesStorageToZero();
    setConsumablesConfig(zeroConsumables.config);
    setBitacoraLogs(zeroConsumables.logs);
    setGeneralInventory(resetGeneralInventoryToZero());

    // 3. SIAHO (incidentes, actos inseguros, inspecciones EPP)
    resetSiahoStorageToZero();
    setSiahoIncidents([]);
    setSiahoUnsafeActs([]);
    setSiahoEppInspections([]);

    // 4. SCADA alarm heatmap history
    resetScadaAlarmHistoryToZero();

    // 5. Procurement OCs, Procura Normativa & Budget rates
    resetProcurementAndBudgetStorageToZero();
    resetNormativeProcurementToZero();

    // 6. KPI HH real, daily overrides & QR attendance HH records
    saveRealHhOverrides({});
    resetDailyHhOverridesToZero();
    const zeroAttendance = resetAttendanceStorageToZero();
    attendanceRecordsRef.current = zeroAttendance;
    setAttendanceRecords(zeroAttendance);

    // 7. User notification seen map & active push toasts
    setUserModuleSeenMap({});
    saveUserModuleSeenMap({});
    setPushToasts([]);

    // 8. IndexedDB photo/video witnesses per OT & Auto QA/QC PDF reports & Evaluaciones API 653
    void clearAllEvidences();
    setQaReports(resetQaQualityReportsToZero());
    setTankApi653Evaluations(resetTankApi653EvaluationsToZero());

    // 9. Broadcast epoch bump to child modules with internal local state
    setProgramEpoch((prev) => prev + 1);
  }, [resetFieldStateToZero]);

  const handleConfirmProgramStart = (newStartDate: string, resetAllToZero: boolean) => {
    const deltaDays = diffDaysYmd(programStartState.startDate, newStartDate);
    if (deltaDays !== 0) {
      setCustomActivities((prev) =>
        prev.map((act) => ({
          ...act,
          startDateBase: addDaysToYmd(act.startDateBase, deltaDays),
        }))
      );
    }
    if (!programStartState.isStarted || resetAllToZero) {
      resetAllSystemRecordsToZero();
    } else if (deltaDays !== 0) {
      setProgramEpoch((prev) => prev + 1);
    }
    setProgramStartState({
      isStarted: true,
      startDate: newStartDate,
      startedAt: new Date().toISOString(),
    });
  };

  const handleResetProgramStart = () => {
    const deltaDays = diffDaysYmd(
      programStartState.startDate,
      INSTITUTIONAL_META.inicioCampana
    );
    if (deltaDays !== 0) {
      setCustomActivities((prev) =>
        prev.map((act) => ({
          ...act,
          startDateBase: addDaysToYmd(act.startDateBase, deltaDays),
        }))
      );
    }
    resetAllSystemRecordsToZero();
    setProgramStartState({
      isStarted: false,
      startDate: INSTITUTIONAL_META.inicioCampana,
      startedAt: null,
    });
  };

  const currentSystemSyncSnapshot = useMemo<SystemSyncSnapshot>(
    () => ({
      v: 1,
      generatedAt: new Date(syncClockNow).toISOString(),
      senderName: activeUserProfile?.name ?? INSTITUTIONAL_META.residente,
      programStartState,
      fieldStateMap,
      customActivities,
      consumablesConfig,
      bitacoraLogs,
      siahoIncidents,
      siahoUnsafeActs,
      siahoEppInspections,
      attendanceRecords,
      qaReports,
      personnelRoster,
      hiddenModules,
      procurementMap: loadProcurementState(),
      replenishmentOrders: loadReplenishmentOrders(),
      budgetRates: loadBudgetRates(),
      realHhOverrides: loadRealHhOverrides(),
      dailyHhOverrides: loadDailyHhOverrides(),
      scadaAlarmHistory: loadScadaAlarmHistory(),
      tankApi653Evaluations,
    }),
    // Re-read localStorage-backed modules whenever modal.kind opens QR sync
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      modal.kind,
      syncClockNow,
      activeUserProfile?.name,
      programStartState,
      fieldStateMap,
      customActivities,
      consumablesConfig,
      bitacoraLogs,
      siahoIncidents,
      siahoUnsafeActs,
      siahoEppInspections,
      attendanceRecords,
      qaReports,
      personnelRoster,
      hiddenModules,
      tankApi653Evaluations,
    ]
  );

  const handleApplyQrSystemSnapshot = useCallback(
    async (incoming: SystemSyncSnapshot, mode: 'merge' | 'replace') => {
      let updatedOrdersCount = 0;

      if (mode === 'replace') {
        setProgramStartState(incoming.programStartState);
        replaceFieldStateMap(incoming.fieldStateMap);
        updatedOrdersCount = Object.keys(incoming.fieldStateMap).length;

        setCustomActivities(incoming.customActivities);
        setConsumablesConfig(incoming.consumablesConfig);
        saveConsumablesConfig(incoming.consumablesConfig);
        setBitacoraLogs(incoming.bitacoraLogs);
        saveBitacoraConsumptionLogs(incoming.bitacoraLogs);

        setSiahoIncidents(incoming.siahoIncidents);
        saveSiahoIncidents(incoming.siahoIncidents);
        setSiahoUnsafeActs(incoming.siahoUnsafeActs);
        saveUnsafeActs(incoming.siahoUnsafeActs);
        setSiahoEppInspections(incoming.siahoEppInspections);
        saveEppInspections(incoming.siahoEppInspections);

        attendanceRecordsRef.current = incoming.attendanceRecords;
        setAttendanceRecords(incoming.attendanceRecords);
        saveAttendanceRecords(incoming.attendanceRecords);

        setQaReports(incoming.qaReports);
        saveQaQualityReports(incoming.qaReports);

        if (incoming.personnelRoster.length > 0) {
          setPersonnelRoster(incoming.personnelRoster);
          savePersonnelRoster(incoming.personnelRoster);
        }

        const validHidden = (incoming.hiddenModules ?? []).filter((id): id is ModuleId =>
          VALID_MODULE_IDS.has(id as ModuleId)
        );
        setHiddenModules(validHidden);

        saveProcurementState(incoming.procurementMap ?? {});
        saveReplenishmentOrders(incoming.replenishmentOrders ?? []);
        saveBudgetRates(
          incoming.budgetRates ?? {
            hhRates: {},
            materialesPorTanque: 0,
            equiposPorTanque: 0,
            ndtExternosPorTanque: 0,
          }
        );
        saveRealHhOverrides(incoming.realHhOverrides ?? {});
        saveDailyHhOverrides(incoming.dailyHhOverrides ?? {});
        if (incoming.scadaAlarmHistory) {
          saveScadaAlarmHistory(incoming.scadaAlarmHistory);
        } else {
          resetScadaAlarmHistoryToZero();
        }
        const normalizedApi653 = normalizeLoadedTankApi653Map(incoming.tankApi653Evaluations);
        setTankApi653Evaluations(normalizedApi653);
        saveTankApi653Evaluations(normalizedApi653);
      } else {
        if (incoming.programStartState.isStarted && !programStartState.isStarted) {
          setProgramStartState(incoming.programStartState);
        } else if (
          incoming.programStartState.startedAt &&
          (!programStartState.startedAt ||
            incoming.programStartState.startedAt > programStartState.startedAt)
        ) {
          setProgramStartState(incoming.programStartState);
        }

        mergeFieldStateMap(incoming.fieldStateMap, incoming.generatedAt);
        updatedOrdersCount = Object.keys(incoming.fieldStateMap).length;

        setCustomActivities((prev) =>
          mergeCustomActivitiesByCode(prev, incoming.customActivities)
        );

        setConsumablesConfig((prev) => {
          const next = { ...prev, ...incoming.consumablesConfig };
          saveConsumablesConfig(next);
          return next;
        });

        setBitacoraLogs((prev) => {
          const next = mergeByIdNewest(prev, incoming.bitacoraLogs).slice(0, 300);
          saveBitacoraConsumptionLogs(next);
          return next;
        });

        setSiahoIncidents((prev) => {
          const next = mergeByIdNewest(prev, incoming.siahoIncidents);
          saveSiahoIncidents(next);
          return next;
        });

        setSiahoUnsafeActs((prev) => {
          const next = mergeByIdNewest(prev, incoming.siahoUnsafeActs);
          saveUnsafeActs(next);
          return next;
        });

        setSiahoEppInspections((prev) => {
          const next = mergeByIdNewest(prev, incoming.siahoEppInspections);
          saveEppInspections(next);
          return next;
        });

        setAttendanceRecords((prev) => {
          const next = mergeByIdNewest(prev, incoming.attendanceRecords);
          attendanceRecordsRef.current = next;
          saveAttendanceRecords(next);
          return next;
        });

        setQaReports((prev) => {
          const next = mergeByIdNewest(prev, incoming.qaReports);
          saveQaQualityReports(next);
          return next;
        });

        if (incoming.personnelRoster.length > 0) {
          setPersonnelRoster((prev) => {
            const next = mergeByIdNewest(prev, incoming.personnelRoster);
            savePersonnelRoster(next);
            return next;
          });
        }

        if (incoming.procurementMap && Object.keys(incoming.procurementMap).length > 0) {
          saveProcurementState({
            ...loadProcurementState(),
            ...incoming.procurementMap,
          });
        }

        if (incoming.replenishmentOrders && incoming.replenishmentOrders.length > 0) {
          saveReplenishmentOrders(
            mergeByIdNewest(loadReplenishmentOrders(), incoming.replenishmentOrders)
          );
        }

        if (incoming.budgetRates) {
          const currBr = loadBudgetRates();
          saveBudgetRates({
            hhRates: { ...currBr.hhRates, ...incoming.budgetRates.hhRates },
            materialesPorTanque:
              incoming.budgetRates.materialesPorTanque || currBr.materialesPorTanque,
            equiposPorTanque:
              incoming.budgetRates.equiposPorTanque || currBr.equiposPorTanque,
            ndtExternosPorTanque:
              incoming.budgetRates.ndtExternosPorTanque || currBr.ndtExternosPorTanque,
          });
        }

        if (incoming.realHhOverrides && Object.keys(incoming.realHhOverrides).length > 0) {
          saveRealHhOverrides({
            ...loadRealHhOverrides(),
            ...incoming.realHhOverrides,
          });
        }

        if (incoming.dailyHhOverrides && Object.keys(incoming.dailyHhOverrides).length > 0) {
          saveDailyHhOverrides({
            ...loadDailyHhOverrides(),
            ...incoming.dailyHhOverrides,
          });
        }

        if (incoming.scadaAlarmHistory) {
          const currScada = loadScadaAlarmHistory();
          const mergedScada = { ...currScada };
          INSTITUTIONAL_META.tanques.forEach((tankId) => {
            mergedScada[tankId] = mergeByIdNewest(
              currScada[tankId] ?? [],
              incoming.scadaAlarmHistory?.[tankId] ?? []
            );
          });
          saveScadaAlarmHistory(mergedScada);
        }

        if (incoming.tankApi653Evaluations) {
          const incomingNormalized = normalizeLoadedTankApi653Map(incoming.tankApi653Evaluations);
          setTankApi653Evaluations((prev) => {
            const next = { ...prev };
            INSTITUTIONAL_META.tanques.forEach((tankId) => {
              const currRec = prev[tankId];
              const incRec = incomingNormalized[tankId];
              if (!incRec) return;
              const incHasData = Object.values(incRec.evaluatedSteps).some(Boolean);
              const currHasData = currRec ? Object.values(currRec.evaluatedSteps).some(Boolean) : false;
              const incNewer =
                incHasData &&
                (!currHasData ||
                  !currRec?.updatedAt ||
                  (incRec.updatedAt ?? '') >= currRec.updatedAt);
              const mergedOtCodes = Array.from(
                new Set([...(currRec?.syncedOtCodes ?? []), ...(incRec.syncedOtCodes ?? [])])
              );
              if (incNewer) {
                next[tankId] = {
                  ...incRec,
                  syncedOtCodes: mergedOtCodes,
                };
              } else if (currRec) {
                next[tankId] = {
                  ...currRec,
                  syncedOtCodes: mergedOtCodes,
                };
              }
            });
            saveTankApi653Evaluations(next);
            return next;
          });
        }
      }

      const mediaRes = await importEvidencesWithoutDuplicates(incoming.evidences ?? [], mode);

      setProgramEpoch((prev) => prev + 1);
      return {
        updatedOrdersCount,
        evidencesAdded: mediaRes.added,
        evidencesSkipped: mediaRes.skippedDuplicates,
      };
    },
    [mergeFieldStateMap, replaceFieldStateMap, programStartState]
  );

  const campaignEndDate = getCampaignEndDate(programStartState.startDate);
  const totalCampaignDays = INSTITUTIONAL_META.totalCampanaDias;
  const currentCampaignDay = diffDaysYmd(programStartState.startDate, todayYmd) + 1;
  const campaignDayStatusLabel = !programStartState.isStarted
    ? `Sin iniciar (Día 0/${totalCampaignDays})`
    : currentCampaignDay < 1
      ? `Inicia en ${1 - currentCampaignDay} d · ${programStartState.startDate}`
      : currentCampaignDay <= totalCampaignDays
        ? `Día ${currentCampaignDay}/${totalCampaignDays} · Activo`
        : `Ciclo ${totalCampaignDays}d completado`;

  const preflightWarningCount =
    deployPreflightMeta && deployPreflightMeta.overallStatus !== 'ok'
      ? deployPreflightMeta.avisos.filter((a) => a.severity !== 'ok').length || 1
      : 0;

  const menuTiles: MenuTileConfig[] = [
    {
      id: 'tablero_ejecutivo',
      group: 'mando',
      title: 'Tablero Ejecutivo SGM',
      subtitle: 'Salud Planta Guatire · 8 Tanques',
      meta: `${campaignProgress.completed}/${allWorkOrders.length} OT · ${campaignProgress.totalHh.toLocaleString('es-VE')} HH`,
      icon: <Activity className="h-7 w-7" />,
      windowIcon: <Activity className="h-5 w-5" />,
      windowSubtitle:
        'Panel de Gestión Mayor — Planta Guatire (T-23-01 a T-23-08): KPIs en vivo, estado API 653, ritmo de ejecución y navegación rápida',
    },
    {
      id: 'buscador_global',
      group: 'mando',
      title: 'Buscador Global OT',
      subtitle: 'Código, Tanque, Fase o Estatus',
      meta: `${allWorkOrders.length} OT Indexadas · Ctrl+K`,
      tourId: 'tour-global-search',
      icon: <Search className="h-7 w-7" />,
      windowIcon: <Search className="h-5 w-5" />,
      windowSubtitle:
        'Búsqueda instantánea transversal por código OT, tanque (T-23-01 a T-23-08), código MM-001, fase EDT o normativa',
    },
    {
      id: 'usuario_notificaciones',
      group: 'mando',
      title: 'Usuario Activo y Alertas',
      subtitle: activeUserProfile?.name ?? INSTITUTIONAL_META.residente,
      meta:
        totalUserUnseenOrders > 0
          ? `${totalUserUnseenOrders} OT nuevas sin ver`
          : 'Sin notificaciones pendientes',
      badgeCount: totalUserUnseenOrders,
      badgeLabel: `${totalUserUnseenOrders} OT asignadas a ${activeUserProfile?.name ?? 'usuario'} cambiaron de estatus`,
      icon: <UserCheck className="h-7 w-7" />,
      windowIcon: <UserCheck className="h-5 w-5" />,
      windowSubtitle:
        'Selección de usuario activo en campo y bandeja de notificaciones de órdenes de trabajo actualizadas',
    },
    {
      id: 'respaldo_sistema',
      group: 'mando',
      title: 'Respaldo, Push y Nube',
      subtitle: !isOnline ? 'Modo Offline · Caché PDF' : 'Sync Local · Push · Cloud/GitHub',
      meta: !isOnline
        ? `Offline · ${offlineStatus.cachedPdfCount}/${offlineStatus.totalPdfCount} PDFs`
        : `${syncMeta.persistedOrders} OT · ${offlineStatus.cachedPdfCount}/${offlineStatus.totalPdfCount} PDFs`,
      badgeCount: preflightWarningCount,
      badgeLabel:
        preflightWarningCount > 0
          ? `${preflightWarningCount} aviso(s) preventivo(s) de publicación Cloud Run`
          : undefined,
      icon: !isOnline ? <WifiOff className="h-7 w-7" /> : <Cloud className="h-7 w-7" />,
      windowIcon: !isOnline ? <WifiOff className="h-5 w-5" /> : <Cloud className="h-5 w-5" />,
      windowSubtitle:
        'Respaldo atómico local, caché offline de PDFs, notificaciones Push del navegador, preflight Cloud Run y despliegue GitHub Pages',
    },
    {
      id: 'tanques',
      group: 'operativo',
      title: 'Tanques',
      subtitle: 'T-23-01 a T-23-08 · Guatire',
      meta: `${INSTITUTIONAL_META.tanques.length} Activos · ${allWorkOrders.length} OT`,
      icon: <Database className="h-7 w-7" />,
      windowIcon: <Database className="h-5 w-5" />,
      windowSubtitle:
        'Estado individual, capacidades volumétricas, ventanas Fast-Tracking y órdenes asignadas a T-23-01 a T-23-08 (Planta Guatire)',
    },
    {
      id: 'programa',
      group: 'operativo',
      title: 'Programa de Mantenimiento',
      subtitle: 'Preventivo · Predictivo · Correctivo',
      meta: `${campaignProgress.prevOt} / ${campaignProgress.predOt} / ${campaignProgress.corrOt} OT`,
      icon: <CalendarCheck2 className="h-7 w-7" />,
      windowIcon: <CalendarCheck2 className="h-5 w-5" />,
      windowSubtitle: `Clasificación normativa y actividades complementarias: Preventivo (${campaignProgress.prevOt} OT), Predictivo (${campaignProgress.predOt} OT) y Correctivo (${campaignProgress.corrOt} OT)`,
    },
    {
      id: 'planificacion',
      group: 'operativo',
      title: 'Planificación',
      subtitle: `EDT · Diario · ${INSTITUTIONAL_META.planificador}`,
      meta: `${allArchetypes.length} Act. · 55d Base`,
      icon: <Layers className="h-7 w-7" />,
      windowIcon: <Layers className="h-5 w-5" />,
      windowSubtitle:
        `Planificador: ${INSTITUTIONAL_META.planificador} · Tabla Maestro EDT (1.1–6.3), Planificador Diario, Mapa de Calor de Cuellos de Botella y adición de actividades`,
    },
    {
      id: 'ordenes_trabajo',
      group: 'operativo',
      title: 'Órdenes de Trabajo',
      subtitle: `Cronograma Gantt · ${allWorkOrders.length} OT`,
      meta: `${allArchetypes.length} Maestras · ${campaignProgress.totalHh.toLocaleString('es-VE')} HH`,
      icon: (
        <span className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-1 py-0.5 shadow-sm">
          <OfficialLogo framed={false} className="h-7 w-auto" heightPx={26} />
        </span>
      ),
      windowIcon: (
        <span className="inline-flex items-center justify-center rounded border border-slate-200 bg-white px-0.5 py-0.5">
          <OfficialLogo framed={false} className="h-5 w-auto" heightPx={20} />
        </span>
      ),
      windowSubtitle: `Cronograma Gantt y listado completo de ${allWorkOrders.length} Órdenes de Trabajo con fichas Niveles I–V`,
    },
    {
      id: 'ordenes_compra',
      group: 'operativo',
      title: 'Órdenes de Compra',
      subtitle: 'Procura Normativa y Consumibles',
      meta:
        consumablesEval.belowReorderItems.length > 0
          ? `${consumablesEval.belowReorderItems.length} Bajo Punto Pedido`
          : `QA ${normativeProcurementAudit.compliancePct}% · Fases I–VI`,
      badgeCount: consumablesEval.belowReorderItems.length,
      badgeLabel: `${consumablesEval.belowReorderItems.length} consumibles críticos por debajo del punto de pedido según bitácora`,
      icon: <PackageCheck className="h-7 w-7" />,
      windowIcon: <PackageCheck className="h-5 w-5" />,
      windowSubtitle:
        'Procura Normativa Integral (ISO 9001 Cl. 8.4 / API 653 / MTR 3.1 / Calibración), consumibles críticos y recepción QR',
    },
    {
      id: 'gestion_procura',
      group: 'operativo',
      title: 'Procura y Logística',
      subtitle: 'Control KPIs · COT · OC Exp · Prov.',
      meta: `134 Ítems · 24 Req. · OC Exp`,
      badgeCount: normativeProcurementAudit.detectedAlerts.length,
      badgeLabel: `${normativeProcurementAudit.detectedAlerts.length} brechas o requerimientos de procura detectados frente al inventario y API 653`,
      icon: <GitCompare className="h-7 w-7" />,
      windowIcon: <GitCompare className="h-5 w-5" />,
      windowSubtitle:
        'Control Maestro KPIs (2026), Solicitud de Requerimientos COT, Órdenes de Compra Exp y Directorio de Proveedores',
    },
    {
      id: 'presupuesto',
      group: 'operativo',
      title: 'Presupuesto y Cómputos',
      subtitle: 'Cómputos Métricos · Tarifas HH',
      meta: '109 Partidas · 3,536 HH',
      icon: <Calculator className="h-7 w-7" />,
      windowIcon: <Calculator className="h-5 w-5" />,
      windowSubtitle:
        'Cómputos Métricos oficiales GTEC-IM-ET-2023-009 (20 capítulos, 109 partidas) y tarifas HH del EDT',
    },
    {
      id: 'personal',
      group: 'operativo',
      title: 'Personal y Cuadrillas',
      subtitle: 'Organigrama · Nómina · Datos Personales',
      meta: `${personnelRoster.length} Reg. · 12 Cargos Org.`,
      icon: <Users className="h-7 w-7" />,
      windowIcon: <Users className="h-5 w-5" />,
      windowSubtitle:
        'Organigrama Oficial Mantenimiento Tanque, ficha de datos personales por integrante, nómina QR y consolidado de Horas-Hombre',
    },
    {
      id: 'historial_correctivo',
      group: 'operativo',
      title: 'Reportes e Historial',
      subtitle: 'Correctivo · Prueba Hidrostática PTS',
      meta: `${correctiveReportsCount} Diarios · 5 PTS PDF/Word`,
      badgeCount: correctiveReportsCount,
      badgeLabel: `${correctiveReportsCount} reporte(s) diarios de mantenimiento correctivo y reportes PTS de Prueba Hidrostática (PDF/Word)`,
      icon: <History className="h-7 w-7" />,
      windowIcon: <History className="h-5 w-5" />,
      windowSubtitle:
        'Reportes diarios de mantenimiento correctivo (Lodos / SIHO-A) y Reportes PTS de Prueba Hidrostática en PDF y Word con Testigos Fotográficos',
    },
    {
      id: 'seguimiento',
      group: 'control',
      title: 'Seguimiento y Progreso',
      subtitle: 'Bitácora, Pasos y Firmas',
      meta: `${campaignProgress.completed} / ${allWorkOrders.length} OT Completadas`,
      badgeCount: campaignProgress.recentOrReview,
      badgeLabel: `${campaignProgress.recentOrReview} órdenes actualizadas en las últimas 24 horas o que requieren revisión`,
      icon: <TrendingUp className="h-7 w-7" />,
      windowIcon: <TrendingUp className="h-5 w-5" />,
      windowSubtitle:
        'Control en campo paso a paso (Niveles I–V), alertas 24h/revisión, firmas I–IV y bitácora',
    },
    {
      id: 'progreso_tanques',
      group: 'control',
      title: 'Avance Circular Tanques',
      subtitle: 'Anillos T-23-01 a T-23-08',
      meta: `${campaignProgress.completed} Completadas · ${campaignProgress.inProgress} En Curso`,
      tourId: 'tour-tank-progress',
      icon: <Gauge className="h-7 w-7" />,
      windowIcon: <Gauge className="h-5 w-5" />,
      windowSubtitle:
        'Anillos de progreso circular y ventanas individuales de cumplimiento por tanque (T-23-01 a T-23-08)',
    },
    {
      id: 'telemetria_horizontes',
      group: 'control',
      title: 'Telemetría por Horizontes',
      subtitle: 'Diario · Semanal · Mensual · Anual',
      meta: `${allWorkOrders.length} OT · 5 Horizontes`,
      icon: <TrendingUp className="h-7 w-7" />,
      windowIcon: <TrendingUp className="h-5 w-5" />,
      windowSubtitle:
        'Telemetría multi-horizonte de ejecución (Diario, Semanal, Mensual, Trimestral y Anual) con acceso a órdenes activas',
    },
    {
      id: 'alertas_48h',
      group: 'control',
      title: 'Alertas Vencimiento <48h',
      subtitle: 'Órdenes Críticas y Tendencia',
      meta: `${expiring48hAlerts.length} Urgencias <48h`,
      badgeCount: expiring48hAlerts.length,
      badgeLabel: `${expiring48hAlerts.length} órdenes vencidas o próximas a vencer en menos de 48 horas`,
      icon: <BellRing className="h-7 w-7" />,
      windowIcon: <BellRing className="h-5 w-5" />,
      windowSubtitle:
        'Sistema visual de alertas de vencimiento (<48h) con tendencia de carga operativa en vivo y acceso directo a OT',
    },
    {
      id: 'kanban_critico',
      group: 'control',
      title: 'Kanban Alta Prioridad',
      subtitle: 'Críticas · Tiempo Restante',
      meta: `${expiring48hAlerts.length} Urg. <48h · ${qaReports.length} PDF QA`,
      badgeCount: expiring48hAlerts.length,
      badgeLabel: `${expiring48hAlerts.length} órdenes críticas o próximas a vencer en < 48 horas`,
      icon: <Kanban className="h-7 w-7" />,
      windowIcon: <Kanban className="h-5 w-5" />,
      windowSubtitle:
        'Tablero visual Kanban de alta prioridad: agrupación transversal de OT críticas de T-23-01 a T-23-08 según estatus y tiempo restante',
    },
    {
      id: 'indicadores',
      group: 'control',
      title: 'Indicadores de Gestión',
      subtitle: 'Tablero KPIs y Reporte Mensual',
      meta: 'EV · Cumplimiento · PDF',
      icon: <BarChart3 className="h-7 w-7" />,
      windowIcon: <BarChart3 className="h-5 w-5" />,
      windowSubtitle:
        'KPIs ejecutivos por tanque, modalidad, fase EDT, HH ganadas y reporte mensual consolidado en PDF',
    },
    {
      id: 'formatos',
      group: 'ingenieria',
      title: 'Norma API 653 y Formatos',
      subtitle: 'API 653 · FMT-SGM · SIAHO',
      meta: '13 Secc. · 14 Formatos',
      icon: <BookOpenCheck className="h-7 w-7" />,
      windowIcon: <BookOpenCheck className="h-5 w-5" />,
      windowSubtitle:
        'Estándar API 653 (Secciones 1–13 y Anexos), formatos normativos FMT-SGM, protocolos SIAHO/EPP y PDFs oficiales',
    },
    {
      id: 'galeria_multimedia',
      group: 'ingenieria',
      title: 'Galería Multimedia',
      subtitle: 'Cámara, Fotos y Vídeos · OT',
      meta: '12 Ref. · Testigos por OT',
      icon: <Clapperboard className="h-7 w-7" />,
      windowIcon: <Clapperboard className="h-5 w-5" />,
      windowSubtitle:
        'Captura de fotos/vídeos con cámara móvil para anexar testigos por OT y guía visual de fases',
    },
    {
      id: 'testigos_valuacion',
      group: 'ingenieria',
      title: 'Testigos Fotográficos',
      subtitle: 'Word (.docx) · Valuación PDVSA',
      meta: '49 Partidas · Hoja 6.2.4',
      icon: <Camera className="h-7 w-7" />,
      windowIcon: <Camera className="h-5 w-5" />,
      windowSubtitle:
        'Generador automático de Testigos Fotográficos en formato Microsoft Word (.docx) — Normativa PDVSA / ISO 9001:2015',
    },
    {
      id: 'auditoria_tpm',
      group: 'ingenieria',
      title: 'Auditoría TPM · 7 Pruebas',
      subtitle: 'IATF 16949 · ISO 9001 · Dossier',
      meta: '7 Carpetas · 5 Reglas de Oro',
      icon: <Award className="h-7 w-7" />,
      windowIcon: <Award className="h-5 w-5" />,
      windowSubtitle:
        'Centro automatizado de las 7 Pruebas de Auditoría TPM (IATF 16949 / ISO 9001:2015), Pre-Auditoría interna y Dossier PDF/Word sin hojas sueltas',
    },
    {
      id: 'manual_integral',
      group: 'ingenieria',
      title: 'Manual Técnico Digital',
      subtitle: 'ISO 9001:2026 · MM-MANT-API-001',
      meta: `${allArchetypes.length} Act. · ${SYSTEM_COMPONENTS.length} Subsist.`,
      icon: <BookOpen className="h-7 w-7" />,
      windowIcon: <BookOpen className="h-5 w-5" />,
      windowSubtitle:
        'Manual técnico digital interactivo (ISO 9001:2026 + MM-MANT-API-001): Matriz Anual M1–M12, SOPs 3.1–3.6, Taxonomía y exportación maestra',
    },
    {
      id: 'pareto_analisis',
      group: 'ingenieria',
      title: 'Diagrama de Pareto',
      subtitle: 'Análisis 80/20 · Soluciones ABC',
      meta: '3 Lentes · Vitales Zona A',
      icon: <BarChart2 className="h-7 w-7" />,
      windowIcon: <BarChart2 className="h-5 w-5" />,
      windowSubtitle:
        'Diagrama de Pareto (80/20), interpretación técnica desarrollada y soluciones de mejora',
    },
    {
      id: 'automatizacion_scada',
      group: 'ingenieria',
      title: 'Automatización y Control',
      subtitle: 'SCADA · PLC Ladder · Tanques',
      meta: '6 Fases · I/O Tiempo Real',
      icon: <Cpu className="h-7 w-7" />,
      windowIcon: <Cpu className="h-5 w-5" />,
      windowSubtitle:
        'Simulador SCADA animado en tiempo real (ON/OFF, mapa de calor de alarmas, auto-ciclo) y Diagramas Ladder PLC por fase',
    },
    {
      id: 'siaho',
      group: 'ingenieria',
      title: 'Seguridad y Salud (SIAHO)',
      subtitle: 'Incidentes · Actos · EPP',
      meta: `EPP ${globalEppCompliancePct}% · ${siahoOpenAlertCount} Activos`,
      badgeCount: siahoOpenAlertCount,
      badgeLabel: `${siahoOpenAlertCount} eventos SIAHO abiertos (incidentes o actos inseguros pendientes)`,
      icon: <ShieldCheck className="h-7 w-7" />,
      windowIcon: <ShieldCheck className="h-5 w-5" />,
      windowSubtitle:
        'Consolidado de Seguridad y Salud (SIAHO): estadísticas de incidentes, reporte de actos inseguros y gráficos de pastel de cumplimiento EPP por tanque',
    },
    {
      id: 'archivador_registro',
      group: 'ingenieria',
      title: 'Registro API 653',
      subtitle: 'Archivador Global · Nube',
      meta: 'Carpetas · Docs · Media',
      icon: <FolderOpen className="h-7 w-7" />,
      windowIcon: <FolderOpen className="h-5 w-5" />,
      windowSubtitle:
        'Archivador global API 653 y del sistema SGM: carpetas personalizables, planos, fotos, videos y sincronización en tiempo real en la nube',
    },
    {
      id: 'centro_comunicaciones',
      group: 'ingenieria',
      title: 'Centro de Comunicaciones',
      subtitle: 'Chat Grupal · Videollamada WebRTC',
      meta: 'En Línea · Jitsi + P2P + QR',
      icon: <MessageSquare className="h-7 w-7" />,
      windowIcon: <MessageSquare className="h-5 w-5" />,
      windowSubtitle:
        'Chat escrito multi-dispositivo en tiempo real, enlace QR móvil y videollamadas gratuitas (Jitsi Meet + WebRTC P2P) para cuadrillas de mantenimiento',
    },
    {
      id: 'area_portal',
      group: 'operativo',
      title: 'Usuarios y Mi Área',
      subtitle: 'Planif. · Procura · SIAHO · Reportes',
      meta: areaAuthSession
        ? `${AREA_BY_ID[areaAuthSession.user.primaryArea]?.shortLabel ?? areaAuthSession.user.primaryArea} · Activo`
        : 'En Línea · Acceso Personal',
      icon: <KeyRound className="h-7 w-7" />,
      windowIcon: <KeyRound className="h-5 w-5" />,
      windowSubtitle:
        'Cuentas personales por área (Planificación, Procura, SIAHO, Reportes, Campo) con edición de partes en tiempo real y emisión de reportes desde cualquier lugar',
    },
    {
      id: 'brochure_corporativo',
      group: 'ingenieria',
      title: 'Brochure Corporativo',
      subtitle: 'Servicios · Telemetría · Word/PDF',
      meta: 'Logo · Fotos · Presentación',
      icon: <Presentation className="h-7 w-7" />,
      windowIcon: <Presentation className="h-5 w-5" />,
      windowSubtitle:
        'Brochure empresarial y presentación ejecutiva con logo oficial, servicios ambientales/industriales, telemetría aliada, fotos editables y descarga Word/PDF',
    },
  ];

  const menuTilesWithDynamicBadges = useMemo(() => {
    return menuTiles.map((tile) => {
      const userUnseen = userModuleUpdatesMap[tile.id]?.unseenCount ?? 0;
      const baseBadge = tile.badgeCount ?? 0;
      const isProcurementStockAlert = tile.id === 'ordenes_compra' && baseBadge > 0;
      const isSiahoAlert = tile.id === 'siaho' && baseBadge > 0;
      const isCommandCustomBadge =
        tile.id === 'usuario_notificaciones' ||
        tile.id === 'respaldo_sistema' ||
        tile.id === 'alertas_48h';
      const combinedCount = isCommandCustomBadge
        ? baseBadge
        : isProcurementStockAlert || isSiahoAlert
          ? baseBadge + userUnseen
          : userUnseen > 0
            ? userUnseen
            : baseBadge;
      const badgeLabel = isCommandCustomBadge
        ? tile.badgeLabel
        : isProcurementStockAlert || isSiahoAlert
          ? tile.badgeLabel
          : userUnseen > 0
            ? `${userUnseen} OT asignadas a ${activeUserProfile?.name ?? 'usuario'} cambiaron de estatus`
            : tile.badgeLabel;
      return {
        ...tile,
        badgeCount: combinedCount,
        badgeLabel,
        isUserPushBadge:
          userUnseen > 0 ||
          isProcurementStockAlert ||
          isSiahoAlert ||
          (isCommandCustomBadge && baseBadge > 0),
      };
    });
  }, [menuTiles, userModuleUpdatesMap, activeUserProfile]);

  const activeMenuConfig =
    menuTilesWithDynamicBadges.find((m) => m.id === activeModule) ?? null;

  interface LaunchTileItem {
    id: LaunchTileId;
    group: ModuleLaunchGroup;
    title: string;
    subtitle: string;
    meta: string;
    badgeCount?: number;
    badgeLabel?: string;
    isUserPushBadge?: boolean;
    tourId?: string;
    icon: ReactNode;
    windowIcon: ReactNode;
    onActivate: () => void;
  }

  const launchTiles: LaunchTileItem[] = [
    ...menuTilesWithDynamicBadges
      .filter((t) => t.id !== 'centro_comunicaciones' && t.id !== 'area_portal')
      .map((tile) => ({
        id: tile.id as LaunchTileId,
        group: tile.group,
        title: tile.title,
        subtitle: tile.subtitle,
        meta: tile.meta,
        badgeCount: tile.badgeCount,
        badgeLabel: tile.badgeLabel,
        isUserPushBadge: tile.isUserPushBadge,
        tourId: tile.tourId,
        icon: tile.icon,
        windowIcon: tile.windowIcon,
        onActivate: () => {
          setActiveModule(
            tile.id,
            tile.id === 'planificacion' ? 'edt' : undefined
          );
        },
      })),
    {
      id: 'iniciar_programa',
      group: 'mando',
      title: programStartState.isStarted ? 'Cambiar Inicio' : 'Iniciar Programa',
      subtitle: `${programStartState.startDate} → ${campaignEndDate}`,
      meta: campaignDayStatusLabel,
      icon: <Play className="h-7 w-7" />,
      windowIcon: <Play className="h-5 w-5" />,
      onActivate: () => openSimpleModal('program_start'),
    },
    {
      id: 'ejecucion_guiada',
      group: 'mando',
      title:
        campaignProgress.completed > 0 || campaignProgress.inProgress > 0
          ? 'Continuar Actividades'
          : 'Empezar Actividades',
      subtitle: 'Ejecución Guiada Paso a Paso',
      meta: `${campaignProgress.completed} / ${allWorkOrders.length} OT`,
      icon: <ListChecks className="h-7 w-7" />,
      windowIcon: <ListChecks className="h-5 w-5" />,
      onActivate: () => openGuidedExecution(),
    },
    {
      id: 'qr_equipo_ot',
      group: 'mando',
      title: 'QR Equipo / OT',
      subtitle: 'Generar Etiqueta y Paquete QR',
      meta: 'Lector Externo SGM',
      icon: <QrCode className="h-7 w-7" />,
      windowIcon: <QrCode className="h-5 w-5" />,
      onActivate: () => openQrSync('generar'),
    },
    {
      id: 'escanear_qr',
      group: 'mando',
      title: 'Escanear Código QR',
      subtitle: 'Cámara · Recepción en Campo',
      meta: 'Sincronización Directa',
      icon: <Camera className="h-7 w-7" />,
      windowIcon: <Camera className="h-5 w-5" />,
      onActivate: () => openQrSync('escanear'),
    },
    {
      id: 'pdf_semanal',
      group: 'operativo',
      title: 'PDF Semanal',
      subtitle: 'Informe Semanal en Curso',
      meta: weeklySummary.week.label,
      icon: <CalendarRange className="h-7 w-7" />,
      windowIcon: <CalendarRange className="h-5 w-5" />,
      onActivate: () => openDevicePrint('weekly'),
    },
    {
      id: 'exportar_imprimir',
      group: 'operativo',
      title: 'Exportar / Imprimir',
      subtitle: 'Reporte General de Estado OT',
      meta: 'PDF e Impresión Directa',
      icon: <Printer className="h-7 w-7" />,
      windowIcon: <Printer className="h-5 w-5" />,
      onActivate: () => openSimpleModal('printable_status'),
    },
    {
      id: 'calculadora_api653',
      group: 'ingenieria',
      title: 'Calculadora API 653',
      subtitle: 'Integridad de Tanques Atmosféricos',
      meta: 'Cálculo Técnico API 653',
      icon: <Calculator className="h-7 w-7" />,
      windowIcon: <Calculator className="h-5 w-5" />,
      onActivate: () =>
        openApi653Calculator({
          tankId: INSTITUTIONAL_META.tanques[0],
          initialStep: 1,
          sourceLabel: 'Panel de Módulos SGM',
        }),
    },
    {
      id: 'visor_3d_2d',
      group: 'ingenieria',
      title: 'Planos 3D / 2D Tanques',
      subtitle: 'Dimensiones y Modelos Técnicos',
      meta: `${INSTITUTIONAL_META.tanques.length} Tanques · Guatire`,
      icon: <Box className="h-7 w-7" />,
      windowIcon: <Box className="h-5 w-5" />,
      onActivate: () => openTankDimensionsStudio(INSTITUTIONAL_META.tanques[0]),
    },
    {
      id: 'documentos_pdf',
      group: 'ingenieria',
      title: 'Documentos PDF',
      subtitle: 'Fuentes Oficiales, EDT y Planos',
      meta: 'Biblioteca PDF SGM',
      icon: <FileText className="h-7 w-7" />,
      windowIcon: <FileText className="h-5 w-5" />,
      onActivate: () => openSimpleModal('pdf_docs'),
    },
    {
      id: 'ayuda_tutorial',
      group: 'ingenieria',
      title: 'Ayuda / Tutorial',
      subtitle: 'Guía Interactiva del Sistema',
      meta: 'Flujo Operativo SGM',
      icon: <HelpCircle className="h-7 w-7" />,
      windowIcon: <HelpCircle className="h-5 w-5" />,
      onActivate: () => openSimpleModal('tutorial'),
    },
  ];

  const hiddenLaunchTiles: LaunchTileId[] = [
    ...hiddenModules.filter((id) => id !== 'centro_comunicaciones' && id !== 'area_portal'),
    ...hiddenExtraTiles,
  ];

  const hiddenLaunchTileSet = new Set<LaunchTileId>(hiddenLaunchTiles);

  const visibleLaunchTiles = launchTiles.filter(
    (tile) => !hiddenLaunchTileSet.has(tile.id)
  );

  const visibleCommandTiles = visibleLaunchTiles.filter(
    (t) => t.group === 'mando'
  );

  const visibleOperationalTiles = visibleLaunchTiles.filter(
    (t) => t.group === 'operativo'
  );

  const visibleControlTiles = visibleLaunchTiles.filter(
    (t) => t.group === 'control'
  );

  const visibleEngineeringTiles = visibleLaunchTiles.filter(
    (t) => t.group === 'ingenieria'
  );

  const devicePrintConfig = useMemo(() => {
    if (modal.kind !== 'device_print') return null;
    switch (modal.reportType) {
      case 'weekly':
        return {
          title: `Informe Semanal (${weeklySummary.week.label}) — ${weeklySummary.weeklyOrders.length} OT · ${weeklySummary.weeklyHhTotal.toLocaleString('es-VE')} HH`,
          subtitle: `Cumplimiento: ${weeklySummary.perTank
            .map(
              (t) =>
                `${t.tank} ${t.weeklyOtCount > 0 ? `${t.weeklyCompliancePct}% sem.` : `${t.overallCompliancePct}% glob.`}`
            )
            .join(' · ')}`,
          documentName: `SGM-API653-Informe-Semanal-${weeklySummary.week.startDate}`,
          buildPdfBlob: () =>
            generateWeeklyReportPdfBlob({
              workOrders: allWorkOrders,
              archetypes: allArchetypes,
              fieldStateMap,
              programStartDate: programStartState.startDate,
            }),
          buildPrintHtml: () =>
            generateWeeklyReportPrintHtml({
              workOrders: allWorkOrders,
              archetypes: allArchetypes,
              fieldStateMap,
              programStartDate: programStartState.startDate,
            }),
          buildCsv: undefined,
        };
      case 'consolidated_history':
        return {
          title: `Informe Consolidado Histórico de Órdenes de Trabajo (${allWorkOrders.length} OT)`,
          subtitle:
            'Historial completo, HH plan/ganadas/reales, firmas I–IV y bitácoras (T-23-01 a T-23-08)',
          documentName: `SGM-API653-Consolidado-Historico-OT-${getTodayLocalYmd()}`,
          buildPdfBlob: () =>
            generateConsolidatedHistoryPdfBlob({
              workOrders: allWorkOrders,
              archetypes: allArchetypes,
              fieldStateMap,
              programStartDate: programStartState.startDate,
            }),
          buildPrintHtml: () =>
            generateConsolidatedHistoryPrintHtml({
              workOrders: allWorkOrders,
              archetypes: allArchetypes,
              fieldStateMap,
              programStartDate: programStartState.startDate,
            }),
          buildCsv: () =>
            generateConsolidatedHistoryCsv({
              workOrders: allWorkOrders,
              archetypes: allArchetypes,
              fieldStateMap,
              programStartDate: programStartState.startDate,
            }),
        };
      case 'tracking_audit':
        return {
          title: `Auditoría Consolidada de Comentarios, Notas y Firmas (${allWorkOrders.length} OT)`,
          subtitle:
            'Desglose completo de firmas I–IV (Residente, SIAHO, QA/QC, Frente) y bitácora de campo de todas las OT con descarga Excel',
          documentName: `SGM-API653-Auditoria-Notas-Firmas-${getTodayLocalYmd()}`,
          buildPdfBlob: () =>
            generateTrackingAuditPdfBlob({
              workOrders: allWorkOrders,
              archetypes: allArchetypes,
              fieldStateMap,
              programStartDate: programStartState.startDate,
            }),
          buildPrintHtml: () =>
            generateTrackingAuditPrintHtml({
              workOrders: allWorkOrders,
              archetypes: allArchetypes,
              fieldStateMap,
              programStartDate: programStartState.startDate,
            }),
          buildCsv: () =>
            generateTrackingAuditCsv({
              workOrders: allWorkOrders,
              archetypes: allArchetypes,
              fieldStateMap,
              programStartDate: programStartState.startDate,
            }),
        };
      case 'review_daily_close':
        return {
          title: "Reporte de Cierre Diario — Observaciones y Notas de OT 'En Revisión'",
          subtitle:
            "Incluye exclusivamente órdenes marcadas 'En Revisión' con sus observaciones de campo destacadas y firmas pendientes",
          documentName: `SGM-API653-Cierre-Diario-En-Revision-${getTodayLocalYmd()}`,
          buildPdfBlob: () =>
            generateReviewDailyClosePdfBlob({
              workOrders: allWorkOrders,
              archetypes: allArchetypes,
              fieldStateMap,
              programStartDate: programStartState.startDate,
            }),
          buildPrintHtml: () =>
            generateReviewDailyClosePrintHtml({
              workOrders: allWorkOrders,
              archetypes: allArchetypes,
              fieldStateMap,
              programStartDate: programStartState.startDate,
            }),
          buildCsv: undefined,
        };
      case 'monthly_kpi': {
        const monthKey = modal.monthKey ?? getTodayLocalYmd().slice(0, 7);
        const realHhOverrides = modal.realHhOverrides ?? {};
        return {
          title: `Informe Mensual Consolidado de Indicadores (${formatMonthKeyLabel(monthKey)})`,
          subtitle:
            'Estadísticas comparativas (Preventivo · Predictivo · Correctivo), desglose HH por tanque (T-23-01 a T-23-08) y cumplimiento de objetivos de mantenimiento',
          documentName: `SGM-API653-Reporte-Mensual-KPIs-${monthKey}`,
          buildPdfBlob: () =>
            generateMonthlyKpiPdfBlob({
              workOrders: allWorkOrders,
              archetypes: allArchetypes,
              fieldStateMap,
              programStartDate: programStartState.startDate,
              monthKey,
              realHhOverrides,
              isProgramStarted: programStartState.isStarted,
            }),
          buildPrintHtml: () =>
            generateMonthlyKpiPrintHtml({
              workOrders: allWorkOrders,
              archetypes: allArchetypes,
              fieldStateMap,
              programStartDate: programStartState.startDate,
              monthKey,
              realHhOverrides,
              isProgramStarted: programStartState.isStarted,
            }),
          buildCsv: () =>
            generateMonthlyKpiCsv({
              workOrders: allWorkOrders,
              archetypes: allArchetypes,
              fieldStateMap,
              programStartDate: programStartState.startDate,
              monthKey,
              realHhOverrides,
              isProgramStarted: programStartState.isStarted,
            }),
        };
      }
      case 'iso9001_master':
        return {
          title: 'Documento Maestro de Mantenimiento Integral — ISO 9001:2026 + MM-MANT-API-001',
          subtitle: `Capítulos 4–10, ${SYSTEM_COMPONENTS.length} Subsistemas, ${allArchetypes.length} Programados + ${COMPLEMENTARY_MAINTENANCE_TASKS.length} Complementarios, Matriz M1–M12 y Metrología 7.1.5`,
          documentName: `SGM-API653-Manual-ISO9001-2026-${getTodayLocalYmd()}`,
          buildPdfBlob: () =>
            generateIso9001MasterPdfBlob({
              archetypes: allArchetypes,
              workOrders: allWorkOrders,
              fieldStateMap,
              programStartDate: programStartState.startDate,
            }),
          buildPrintHtml: () =>
            generateIso9001MasterPrintHtml({
              archetypes: allArchetypes,
              workOrders: allWorkOrders,
              fieldStateMap,
              programStartDate: programStartState.startDate,
            }),
          buildCsv: undefined,
        };
      case 'qa_completion': {
        const targetWo =
          allWorkOrders.find((w) => w.otCode === modal.otCode) ??
          allWorkOrders.find((w) => getOrderStatus(fieldStateMap[w.otCode]) === 'Completada') ??
          allWorkOrders[0];
        const targetArch = targetWo
          ? archetypeByCode.get(targetWo.archetypeCode)
          : undefined;
        if (!targetWo || !targetArch) return null;
        const orderState = fieldStateMap[targetWo.otCode] ?? EMPTY_ORDER_STATE;
        const reportRecord =
          qaReports.find((r) => r.otCode === targetWo.otCode) ?? null;
        const witnessCountForOt = photoWitnessCountByOt[targetWo.otCode] ?? 0;
        return {
          title: `Reporte Control de Calidad QA/QC (Niveles I–IV) — ${targetWo.otCode}`,
          subtitle: `${targetWo.tank} · ${targetWo.name} · Firmas I–IV integradas (${targetArch.formatoNormativo})`,
          documentName: `SGM-API653-QA-QC-${targetWo.otCode}-${getTodayLocalYmd()}`,
          buildPdfBlob: async () => {
            const photoEvidences = await loadOtPhotoEvidencesForPdf(targetWo.otCode);
            return generateQaQualityReportPdfBlob({
              workOrder: targetWo,
              archetype: targetArch,
              orderState,
              reportRecord,
              witnessCount: Math.max(witnessCountForOt, photoEvidences.length),
              photoEvidences,
              tankApi653Record: tankApi653Evaluations[targetWo.tank],
            });
          },
          buildPrintHtml: async () => {
            const photoEvidences = await loadOtPhotoEvidencesForPdf(targetWo.otCode);
            return generateQaQualityReportPrintHtml({
              workOrder: targetWo,
              archetype: targetArch,
              orderState,
              reportRecord,
              witnessCount: Math.max(witnessCountForOt, photoEvidences.length),
              photoEvidences,
              tankApi653Record: tankApi653Evaluations[targetWo.tank],
            });
          },
          buildCsv: undefined,
        };
      }
    }
  }, [
    modal,
    weeklySummary,
    allWorkOrders,
    allArchetypes,
    archetypeByCode,
    fieldStateMap,
    qaReports,
    photoWitnessCountByOt,
    tankApi653Evaluations,
    programStartState.startDate,
    programStartState.isStarted,
  ]);

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-slate-50 text-slate-900 print:overflow-visible">
      {/* Clean Single Top Navigation Header (No repetitive Row 2 buttons) */}
      <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-3 py-2.5 sm:gap-4 sm:px-6">
          <button
            type="button"
            onClick={() => setActiveModule(null)}
            className="flex min-w-0 items-center gap-2.5 text-left sm:gap-3"
          >
            <OfficialLogo className="h-9 w-auto shrink-0 sm:h-10" frameClassName="px-1.5 py-0.5" />
            <div className="min-w-0">
              <div className="truncate text-xs font-bold leading-tight tracking-tight text-slate-900 sm:text-sm">
                INVERSORA LA EXPERTA B.G., C.A.
                <span className="ml-1.5 hidden font-mono text-[11px] font-medium text-slate-500 sm:inline">
                  · {INSTITUTIONAL_META.rif}
                </span>
              </div>
              <div className="truncate text-[11px] font-medium text-slate-600">
                SGM API 653 · Panel Macro de Actividades
              </div>
            </div>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <PWAInstallButton />

            <span className="hidden whitespace-nowrap font-mono text-[11px] font-semibold text-slate-500 tabular-nums md:inline">
              {visibleLaunchTiles.length} / {launchTiles.length} Visibles
            </span>

            <button
              type="button"
              onClick={() => openSimpleModal('menu_settings')}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-sky-600 hover:text-sky-700"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-sky-700" />
              <span className="hidden sm:inline">Configurar Menú</span>
              <span className="sm:hidden">Menú</span>
              {hiddenLaunchTiles.length > 0 && (
                <span className="font-mono text-[10px] font-bold text-slate-600 tabular-nums">
                  (-{hiddenLaunchTiles.length})
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveModule('centro_comunicaciones')}
              title="Abrir Centro de Comunicaciones (Chat grupal y Videollamada en línea)"
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-indigo-300 bg-indigo-50 px-2.5 py-1.5 text-xs font-bold text-indigo-900 transition-colors hover:bg-indigo-100"
            >
              <MessageSquare className="h-3.5 w-3.5 text-indigo-700" />
              <span>Chat</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveModule('area_portal')}
              title="Acceso personal por área (Planificación, Procura, SIAHO, Reportes, Campo)"
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-slate-800"
            >
              <KeyRound className="h-3.5 w-3.5 text-sky-300" />
              <span>
                {areaAuthSession
                  ? `Mi Área: ${AREA_BY_ID[areaAuthSession.user.primaryArea]?.shortLabel ?? areaAuthSession.user.primaryArea}`
                  : 'Mi Área'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Home Screen — Complete Executive Workspace + All 3D Module Buttons */}
      <main
        className={`mx-auto w-full max-w-[1440px] px-3 py-5 sm:px-6 sm:py-6 print:max-w-none print:p-0 ${
          activeModule !== null || isAnyModalOpen || innerPopupOpen ? 'no-print' : ''
        }`}
      >
        <div className="no-print min-w-0 space-y-6">
          {/* Unified Categorized 3D Module Launchpad */}
          <section aria-label="Módulos del sistema" className="min-w-0 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div className="min-w-0">
                <h1 className="text-sm font-bold tracking-tight text-slate-900 sm:text-base">
                  Panel Macro SGM API 653 — Planta Guatire ({INSTITUTIONAL_META.tanques[0]} a{' '}
                  {INSTITUTIONAL_META.tanques[INSTITUTIONAL_META.tanques.length - 1]})
                </h1>
                <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
                  {INSTITUTIONAL_META.residente} · {allWorkOrders.length} OT ·{' '}
                  {campaignProgress.totalHh.toLocaleString('es-VE')} HH · {campaignDayStatusLabel}
                </p>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2.5">
                <span className="font-mono text-[11px] font-semibold text-slate-500 tabular-nums">
                  {visibleLaunchTiles.length} / {launchTiles.length} Visibles
                </span>

                <button
                  type="button"
                  onClick={() => openSimpleModal('menu_settings')}
                  className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-sky-600 hover:text-sky-700"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-sky-700" />
                  <span>Configurar Menú</span>
                  {hiddenLaunchTiles.length > 0 && (
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-700 tabular-nums">
                      -{hiddenLaunchTiles.length}
                    </span>
                  )}
                </button>
              </div>
            </div>

            {visibleLaunchTiles.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
                <SlidersHorizontal className="h-7 w-7 text-slate-400" />
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Todos los módulos están ocultos actualmente
                  </h2>
                  <p className="mt-1 text-xs text-slate-600">
                    Utilice la configuración de menú para volver a mostrar los iconos que necesite.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={handleShowAllLaunchTiles}
                    className="inline-flex items-center gap-1.5 rounded-md bg-sky-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-800"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Mostrar Todos los Módulos
                  </button>
                  <button
                    type="button"
                    onClick={() => openSimpleModal('menu_settings')}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-800 hover:border-sky-600 hover:text-sky-700"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5 text-sky-700" />
                    Abrir Configuración
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-7">
                {visibleCommandTiles.length > 0 && (
                  <div data-tour-id="tour-command-bar" className="space-y-3">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                      Centro de Mando, Programa y Búsqueda
                    </h2>
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 sm:gap-5">
                      {visibleCommandTiles.map((tile) =>
                        tile.tourId ? (
                          <div key={tile.id} data-tour-id={tile.tourId} className="h-full min-w-0 [&>div]:h-full">
                            <ModuleTile3D
                              id={tile.id}
                              title={tile.title}
                              subtitle={tile.subtitle}
                              meta={tile.meta}
                              icon={tile.icon}
                              badgeCount={tile.badgeCount}
                              badgeLabel={tile.badgeLabel}
                              isRedBadge={tile.isUserPushBadge}
                              onActivate={tile.onActivate}
                            />
                          </div>
                        ) : (
                          <ModuleTile3D
                            key={tile.id}
                            id={tile.id}
                            title={tile.title}
                            subtitle={tile.subtitle}
                            meta={tile.meta}
                            icon={tile.icon}
                            badgeCount={tile.badgeCount}
                            badgeLabel={tile.badgeLabel}
                            isRedBadge={tile.isUserPushBadge}
                            onActivate={tile.onActivate}
                          />
                        )
                      )}
                    </div>
                  </div>
                )}

                {visibleOperationalTiles.length > 0 && (
                  <div data-tour-id="tour-operativos" className="space-y-3">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                      Módulos Operativos y Recursos
                    </h2>
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 sm:gap-5">
                      {visibleOperationalTiles.map((tile) => (
                        <ModuleTile3D
                          key={tile.id}
                          id={tile.id}
                          title={tile.title}
                          subtitle={tile.subtitle}
                          meta={tile.meta}
                          icon={tile.icon}
                          badgeCount={tile.badgeCount}
                          badgeLabel={tile.badgeLabel}
                          isRedBadge={tile.isUserPushBadge}
                          onActivate={tile.onActivate}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {visibleControlTiles.length > 0 && (
                  <div className="space-y-3">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                      Supervisión, Telemetría y Control de Avance
                    </h2>
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 sm:gap-5">
                      {visibleControlTiles.map((tile) =>
                        tile.tourId ? (
                          <div key={tile.id} data-tour-id={tile.tourId} className="h-full min-w-0 [&>div]:h-full">
                            <ModuleTile3D
                              id={tile.id}
                              title={tile.title}
                              subtitle={tile.subtitle}
                              meta={tile.meta}
                              icon={tile.icon}
                              badgeCount={tile.badgeCount}
                              badgeLabel={tile.badgeLabel}
                              isRedBadge={tile.isUserPushBadge}
                              onActivate={tile.onActivate}
                            />
                          </div>
                        ) : (
                          <ModuleTile3D
                            key={tile.id}
                            id={tile.id}
                            title={tile.title}
                            subtitle={tile.subtitle}
                            meta={tile.meta}
                            icon={tile.icon}
                            badgeCount={tile.badgeCount}
                            badgeLabel={tile.badgeLabel}
                            isRedBadge={tile.isUserPushBadge}
                            onActivate={tile.onActivate}
                          />
                        )
                      )}
                    </div>
                  </div>
                )}

                {visibleEngineeringTiles.length > 0 && (
                  <div data-tour-id="tour-ingenieria" className="space-y-3">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                      Seguridad SIAHO, Ingeniería, Documentación y Control SCADA
                    </h2>
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 sm:gap-5">
                      {visibleEngineeringTiles.map((tile) => (
                        <ModuleTile3D
                          key={tile.id}
                          id={tile.id}
                          title={tile.title}
                          subtitle={tile.subtitle}
                          meta={tile.meta}
                          icon={tile.icon}
                          badgeCount={tile.badgeCount}
                          badgeLabel={tile.badgeLabel}
                          isRedBadge={tile.isUserPushBadge}
                          onActivate={tile.onActivate}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>

          <DesignerCredit className="rounded-lg border border-slate-200" />
        </div>

        {/* Direct Ctrl+P simplified print view when on Home Screen */}
        <div className="print-only">
          <ExportReportContent
            filters={{
              granularity: '28',
              tankFilter: 'Todos',
              phaseFilter: 'Todas',
              modalityFilter: 'Todas',
              searchQuery: '',
            }}
            fieldStateMap={fieldStateMap}
            includeNotes={true}
            archetypes={allArchetypes}
            workOrders={allWorkOrders}
          />
        </div>
      </main>

      {/* External Module Window Overlay with Back to Main Menu & Close */}
      <ModuleWindow
        isOpen={activeModule !== null}
        isChildModalOpen={isAnyModalOpen || innerPopupOpen}
        title={activeMenuConfig?.title ?? ''}
        subtitle={activeMenuConfig?.windowSubtitle ?? ''}
        icon={activeMenuConfig?.windowIcon ?? <Layers className="h-5 w-5" />}
        onClose={() => setActiveModule(null)}
      >
        {activeModule && (
          <ModuleDynamicStatusBar
            moduleTitle={activeMenuConfig?.title ?? activeModule}
            activeUserName={activeUserProfile?.name ?? 'Usuario Activo'}
            items={userModuleUpdatesMap[activeModule]?.allItems ?? []}
            onSelectWorkOrder={handleOpenWorkOrder}
            onMarkModuleSeen={() => handleMarkModuleSeen(activeModule)}
          />
        )}

        {activeModule === 'tablero_ejecutivo' && (
          <ExecutiveSystemHealthDashboard
            workOrders={allWorkOrders}
            archetypes={allArchetypes}
            fieldStateMap={fieldStateMap}
            programStartDate={programStartState.startDate}
            isProgramStarted={programStartState.isStarted}
            todayYmd={todayYmd}
            expiring48hCount={expiring48hAlerts.length}
            belowReorderCount={consumablesEval.belowReorderItems.length}
            siahoOpenAlertCount={siahoOpenAlertCount}
            globalEppCompliancePct={globalEppCompliancePct}
            qaReportsCount={qaReports.length}
            personnelCount={personnelRoster.length}
            activeQrShiftsCount={attendanceRecords.filter((r) => !r.checkOutTime).length}
            quickNavModules={menuTilesWithDynamicBadges
              .filter((t) => CORE_EXECUTIVE_MODULE_IDS.has(t.id))
              .map(
                (t): QuickNavModuleItem => ({
                  id: t.id as QuickNavModuleItem['id'],
                  title: t.title,
                  metric: t.meta,
                  alertCount: t.badgeCount,
                })
              )}
            onOpenModule={(modId) => {
              setActiveModule(modId, modId === 'planificacion' ? 'edt' : undefined);
            }}
            onOpenProgramStart={() => openSimpleModal('program_start')}
          />
        )}

        {activeModule === 'buscador_global' && (
          <div className="min-h-[420px] space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Búsqueda Global de Órdenes de Trabajo ({allWorkOrders.length} OT)
                </h2>
                <p className="text-xs text-slate-600">
                  Filtre por código OT, tanque (T-23-01 a T-23-08), código MM-001, norma o descripción.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveModule('ordenes_trabajo')}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-sky-600 hover:text-sky-700"
              >
                <span>Ver Cronograma Completo</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <GlobalOrderSearchBar
              workOrders={allWorkOrders}
              archetypes={allArchetypes}
              fieldStateMap={fieldStateMap}
              isProgramStarted={programStartState.isStarted}
              onSelectWorkOrder={handleOpenWorkOrder}
              onOpenScheduleWithFilter={() => setActiveModule('ordenes_trabajo')}
            />
          </div>
        )}

        {activeModule === 'usuario_notificaciones' && (
          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
            <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900 sm:text-base">
                  Usuario Activo y Centro de Notificaciones OT
                </h2>
                <p className="text-xs text-slate-600">
                  Cambie el perfil activo para seguimiento en campo y revise las órdenes con cambios recientes.
                </p>
              </div>
              {totalUserUnseenOrders > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllModulesSeen}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-950 hover:bg-amber-100 tabular-nums"
                >
                  <BellRing className="h-3.5 w-3.5 text-amber-700" />
                  <span>Marcar {totalUserUnseenOrders} OT como vistas</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700">
                  Perfil Activo del Sistema
                </label>
                <select
                  aria-label="Seleccionar usuario activo para seguimiento y badges"
                  value={activeUserId}
                  onChange={(e) => handleSelectActiveUser(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-900 focus:border-sky-600 focus:bg-white focus:outline-none"
                >
                  {userDirectory.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} — {u.roleLabel}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500">
                  Usuario seleccionado: <strong className="text-slate-800">{activeUserProfile?.name}</strong> ({activeUserProfile?.roleLabel})
                </p>
              </div>

              <div className="lg:col-span-2">
                <div className="mb-2 text-xs font-bold text-slate-700">
                  Órdenes Asignadas con Actualizaciones ({userModuleUpdatesMap.ordenes_trabajo?.allItems.length ?? 0})
                </div>
                {(userModuleUpdatesMap.ordenes_trabajo?.allItems.length ?? 0) === 0 ? (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500">
                    No hay cambios recientes en las órdenes asignadas a {activeUserProfile?.name}.
                  </div>
                ) : (
                  <div className="max-h-72 divide-y divide-slate-200 overflow-y-auto rounded-lg border border-slate-200">
                    {userModuleUpdatesMap.ordenes_trabajo.allItems.map((item) => (
                      <button
                        key={item.wo.otCode}
                        type="button"
                        onClick={() => handleOpenWorkOrder(item.wo)}
                        className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-xs transition-colors hover:bg-sky-50"
                      >
                        <div className="min-w-0">
                          <div className="font-mono font-bold text-sky-800">
                            {item.wo.otCode} · {item.wo.tank}
                          </div>
                          <div className="truncate text-slate-700">{item.wo.name}</div>
                        </div>
                        <span
                          className={`shrink-0 font-mono text-[11px] font-bold ${
                            item.isUnseen ? 'text-amber-700' : 'text-slate-500'
                          }`}
                        >
                          {item.isUnseen ? 'Nueva' : 'Vista'}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeModule === 'respaldo_sistema' && (
          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
            {deployPreflightMeta && deployPreflightMeta.overallStatus !== 'ok' && (
              <div
                role="alert"
                className="flex flex-col justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950 sm:flex-row sm:items-center"
              >
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                  <div>
                    <span className="font-bold">Aviso Preventivo de Publicación Cloud Run: </span>
                    <span>
                      {deployPreflightMeta.avisos.find((a) => a.severity !== 'ok')?.title ??
                        'Revise el tamaño del paquete y estado antes de publicar.'}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => openSimpleModal('cloudrun_preflight')}
                  className="shrink-0 rounded-md bg-amber-900 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-amber-800"
                >
                  Ver Avisos Cloud Run
                </button>
              </div>
            )}

            {(() => {
              const syncLabel = formatSyncTimestampLabel(syncMeta.lastSyncedAt, syncClockNow);
              return (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900 sm:text-base">
                        Respaldo Local, Caché Offline, Notificaciones Push y Nube
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
                        {syncMeta.status === 'error'
                          ? syncMeta.errorMessage ?? 'Error de almacenamiento local'
                          : `Última copia: ${syncLabel.shortTime}${
                              syncLabel.relative ? ` (${syncLabel.relative})` : ''
                            } · ${syncMeta.persistedOrders} OT respaldadas`}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-slate-700">
                      {!isOnline ? (
                        <WifiOff className="h-4 w-4 text-amber-600" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      )}
                      {!isOnline ? 'Modo Offline Activo' : 'En Línea'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <button
                      type="button"
                      onClick={handleManualSyncVerify}
                      className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-800 hover:border-sky-600 hover:bg-sky-50"
                    >
                      <span>Sincronizar respaldo ahora</span>
                      <RefreshCw
                        className={`h-4 w-4 text-sky-700 ${
                          syncMeta.status === 'syncing' ? 'animate-spin' : ''
                        }`}
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => void handlePrepareOfflineCache(true)}
                      disabled={offlineStatus.isWarming || !isOnline}
                      className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-800 hover:border-sky-600 hover:bg-sky-50 disabled:opacity-60"
                    >
                      <span>
                        {offlineStatus.isWarming
                          ? 'Descargando PDFs...'
                          : `Caché Offline (${offlineStatus.cachedPdfCount}/${offlineStatus.totalPdfCount} PDFs)`}
                      </span>
                      <HardDriveDownload className="h-4 w-4 text-emerald-700" />
                    </button>

                    {pushPermission !== 'unsupported' && (
                      <button
                        type="button"
                        onClick={() => void handleRequestPushNotifications()}
                        disabled={pushPermission === 'granted'}
                        className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-800 hover:border-sky-600 hover:bg-sky-50 disabled:opacity-75"
                      >
                        <span>
                          {pushPermission === 'granted'
                            ? 'Push del Navegador Activo'
                            : pushPermission === 'denied'
                              ? 'Push Bloqueado en Navegador'
                              : 'Activar Notificaciones Push'}
                        </span>
                        {pushPermission === 'granted' ? (
                          <BellRing className="h-4 w-4 text-emerald-700" />
                        ) : (
                          <Bell className="h-4 w-4 text-sky-700" />
                        )}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => openSimpleModal('cloudrun_preflight')}
                      className={`flex items-center justify-between rounded-lg border px-4 py-3 text-xs font-semibold ${
                        deployPreflightMeta && deployPreflightMeta.overallStatus !== 'ok'
                          ? 'border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100'
                          : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-sky-600 hover:bg-sky-50'
                      }`}
                    >
                      <span>
                        Avisos Cloud Run (
                        {deployPreflightMeta
                          ? `${(deployPreflightMeta.sourceBundleBytes / (1024 * 1024)).toFixed(1)} / 250 MB`
                          : 'Preflight'}
                        )
                      </span>
                      <Cloud
                        className={`h-4 w-4 ${
                          deployPreflightMeta && deployPreflightMeta.overallStatus !== 'ok'
                            ? 'text-amber-700'
                            : 'text-sky-700'
                        }`}
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => openSimpleModal('github_deploy')}
                      className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-800 hover:border-slate-500 hover:bg-slate-100"
                    >
                      <span>Actualizar Sistema en GitHub Pages</span>
                      <Lock className="h-4 w-4 text-slate-600" />
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {activeModule === 'alertas_48h' && (
          <ExpiringOrdersAlertsPanel
            expiring48hAlerts={expiring48hAlerts}
            allWorkOrders={allWorkOrders}
            archetypeByCode={archetypeByCode}
            fieldStateMap={fieldStateMap}
            refNowMs={syncClockNow}
            isProgramStarted={programStartState.isStarted}
            showAllExpiring48h={showAllExpiring48h}
            onToggleShowAll={toggleShowAllExpiring48h}
            onSelectWorkOrder={handleOpenWorkOrder}
          />
        )}

        {activeModule === 'progreso_tanques' && (
          <TankCircularProgress
            fieldStateMap={fieldStateMap}
            selectedTank="Todos"
            workOrders={allWorkOrders}
            programStartDate={programStartState.startDate}
            onSelectTank={() => setActiveModule('tanques')}
          />
        )}

        {activeModule === 'telemetria_horizontes' && (
          <HorizonProgressTelemetryPanel
            workOrders={allWorkOrders}
            archetypes={allArchetypes}
            fieldStateMap={fieldStateMap}
            todayYmd={todayYmd}
            isProgramStarted={programStartState.isStarted}
            onSelectWorkOrder={(wo) => handleOpenWorkOrder(wo)}
            onOpenGuidedForOrder={(otCode) => openGuidedExecution(otCode)}
          />
        )}

        {activeModule === 'tanques' && (
          <TanksModuleView
            fieldStateMap={fieldStateMap}
            workOrders={allWorkOrders}
            programStartDate={programStartState.startDate}
            tankApi653Evaluations={tankApi653Evaluations}
            onOpenApi653Calculator={openApi653Calculator}
            onOpenTankDimensionsStudio={(tankId) => openTankDimensionsStudio(tankId)}
            onSelectWorkOrder={handleOpenWorkOrder}
          />
        )}

        {activeModule === 'programa' && (
          <MaintenanceProgramModuleView
            archetypes={allArchetypes}
            workOrders={allWorkOrders}
            fieldStateMap={fieldStateMap}
            tankApi653Evaluations={tankApi653Evaluations}
            onOpenApi653Calculator={openApi653Calculator}
            onSelectArchetype={handleOpenArchetype}
            onOpenAddActivity={handleOpenAddActivity}
            onDeleteCustomActivity={handleDeleteCustomActivity}
            onOpenCorrectiveHistory={() => setActiveModule('historial_correctivo')}
          />
        )}

        {activeModule === 'historial_correctivo' && (
          <CorrectiveReportsHistoryView
            activeUserName={activeUserProfile?.name ?? INSTITUTIONAL_META.residente}
            initialSection={correctiveReportsInitialTab}
            workOrders={allWorkOrders}
            archetypes={allArchetypes}
            fieldStateMap={fieldStateMap}
            onReportsCountChange={setCorrectiveReportsCount}
            onPopupOpenChange={setInnerPopupOpen}
          />
        )}

        {activeModule === 'planificacion' && (
          <PlanningModuleView
            key={`planning-${planningInitialTab}`}
            archetypes={allArchetypes}
            workOrders={allWorkOrders}
            fieldStateMap={fieldStateMap}
            programStartDate={programStartState.startDate}
            todayYmd={todayYmd}
            initialSubTab={planningInitialTab}
            isProgramStarted={programStartState.isStarted}
            tankApi653Evaluations={tankApi653Evaluations}
            onOpenApi653Calculator={openApi653Calculator}
            onOpenProgramStart={() => openSimpleModal('program_start')}
            onSelectArchetype={handleOpenArchetype}
            onSelectWorkOrder={handleOpenWorkOrder}
            onOpenAddActivity={() => handleOpenAddActivity('Preventivo')}
            onOpenWorkOrders={() => setActiveModule('ordenes_trabajo')}
            onOpenWeeklyReport={() => openDevicePrint('weekly')}
            onOpenStatusReport={() => openSimpleModal('printable_status')}
            onOpenConsolidatedHistoryReport={() => openDevicePrint('consolidated_history')}
            onAssignToDailyPlan={handleAssignToDailyPlan}
            onRemoveFromDailyPlan={handleRemoveFromDailyPlan}
            onReorderDailyPlan={handleReorderDailyPlan}
            onAutoPopulateDailyPlan={handleAutoPopulateDailyPlan}
            onClearDailyPlanForDate={handleClearDailyPlanForDate}
            onApplyOptimizedDailyRoute={handleApplyOptimizedDailyRoute}
            onPopupOpenChange={setInnerPopupOpen}
            suppressPopupEscape={isAnyModalOpen}
          />
        )}

        {activeModule === 'ordenes_trabajo' && (
          <ScheduleView
            archetypes={allArchetypes}
            workOrders={allWorkOrders}
            fieldStateMap={fieldStateMap}
            programStartDate={programStartState.startDate}
            isProgramStarted={programStartState.isStarted}
            tankApi653Evaluations={tankApi653Evaluations}
            onOpenApi653Calculator={openApi653Calculator}
            onSelectWorkOrder={handleOpenWorkOrder}
          />
        )}

        {activeModule === 'ordenes_compra' && (
          <ProcuraAccessGate
            accessToken={procuraAccessToken}
            onAccessTokenChange={setProcuraAccessToken}
            subtitle="Órdenes de Compra (OC), Procura Normativa, Consumibles Críticos y Recepción QR"
          >
            <ProcurementModuleView
              workOrders={allWorkOrders}
              fieldStateMap={fieldStateMap}
              inventoryEval={consumablesEval}
              logEntries={bitacoraLogs}
              generalInventory={generalInventory}
              programEpoch={programEpoch}
              initialSubView={procurementInitialTab}
              tankApi653Evaluations={tankApi653Evaluations}
              onLogConsumption={handleLogConsumableConsumption}
              onDeleteConsumptionLog={handleDeleteConsumptionLog}
              onUpdateReorderPoint={handleUpdateReorderPoint}
              onUpdateInitialStock={handleUpdateConsumableInitialStock}
              onResetConsumablesToZero={handleResetConsumablesToZero}
              onChangeGeneralInventory={handleChangeGeneralInventory}
              onReceiveRestock={handleReceiveConsumableRestock}
              onLockModule={() => setProcuraAccessToken(null)}
            />
          </ProcuraAccessGate>
        )}

        {activeModule === 'gestion_procura' && (
          <ProcuraAccessGate
            accessToken={procuraAccessToken}
            onAccessTokenChange={setProcuraAccessToken}
          >
            <ProcurementManagementModuleView
              workOrders={allWorkOrders}
              fieldStateMap={fieldStateMap}
              inventoryEval={consumablesEval}
              generalInventory={generalInventory}
              onChangeGeneralInventory={handleChangeGeneralInventory}
              tankApi653Evaluations={tankApi653Evaluations}
              programEpoch={programEpoch}
              onReceiveRestock={handleReceiveConsumableRestock}
              onUpdateReorderPoint={handleUpdateReorderPoint}
              onOpenPurchaseOrders={() => setActiveModule('ordenes_compra', undefined, 'inventario')}
              onLockModule={() => setProcuraAccessToken(null)}
            />
          </ProcuraAccessGate>
        )}

        {activeModule === 'presupuesto' && (
          <BudgetModuleView
            programEpoch={programEpoch}
            workOrders={allWorkOrders}
            fieldStateMap={fieldStateMap}
            onOpenComputosPdf={() => {
              setPdfDocsInitialTab('computos_metricos');
              openSimpleModal('pdf_docs');
            }}
          />
        )}

        {activeModule === 'personal' && (
          <PersonnelHubModuleView
            roster={personnelRoster}
            workOrders={allWorkOrders}
            attendanceRecords={attendanceRecords}
            todayYmd={todayYmd}
            isAdmin={
              areaAuthSession
                ? areaAuthSession.user.isAdmin
                : activeUserId === 'PER-001' || activeUserId === 'USR-ADMIN'
            }
            activeOperatorName={activeUserProfile?.name ?? INSTITUTIONAL_META.residente}
            activeOperatorRole={activeUserProfile?.roleLabel ?? 'Administrador del Sistema'}
            onAddMember={handleAddPersonnel}
            onUpdateMember={handleUpdatePersonnel}
            onDeleteMember={handleDeletePersonnel}
            onRegisterQrAttendance={handleRegisterQrAttendance}
            onManualCheckoutAttendance={handleManualCheckoutAttendance}
            onDeleteAttendanceRecord={handleDeleteAttendanceRecord}
          />
        )}

        {activeModule === 'indicadores' && (
          <KpiModuleView
            archetypes={allArchetypes}
            workOrders={allWorkOrders}
            fieldStateMap={fieldStateMap}
            programStartDate={programStartState.startDate}
            todayYmd={todayYmd}
            programEpoch={programEpoch}
            isProgramStarted={programStartState.isStarted}
            personnelRoster={personnelRoster}
            attendanceRecords={attendanceRecords}
            consumablesEvalItems={consumablesEval.items}
            bitacoraLogs={bitacoraLogs}
            onOpenPareto={() => setActiveModule('pareto_analisis')}
            onOpenProcurement={() => setActiveModule('ordenes_compra')}
            onOpenPersonnel={() => setActiveModule('personal')}
            onOpenMonthlyPdfExport={(monthKey, realHhOverrides) =>
              openDevicePrint('monthly_kpi', { monthKey, realHhOverrides })
            }
            onSelectWorkOrder={handleOpenWorkOrder}
            onOpenGuidedForOrder={(otCode) => openGuidedExecution(otCode)}
          />
        )}

        {activeModule === 'seguimiento' && (
          <ProgressTrackingModuleView
            archetypes={allArchetypes}
            workOrders={allWorkOrders}
            fieldStateMap={fieldStateMap}
            todayYmd={todayYmd}
            isProgramStarted={programStartState.isStarted}
            onSelectWorkOrder={handleOpenWorkOrder}
            onToggleNeedsReview={handleToggleNeedsReview}
            onUpdateExecutedHh={handleUpdateExecutedHh}
            onRemoveFromDailyPlan={handleRemoveFromDailyPlan}
            onOpenDailyPlanner={() => setActiveModule('planificacion', 'diario')}
            onOpenExportModal={() => openSimpleModal('printable_status')}
            onOpenConsolidatedPdfExport={() => openDevicePrint('consolidated_history')}
            onOpenAuditPdfExport={() => openDevicePrint('tracking_audit')}
            onOpenReviewDailyClosePdfExport={() => openDevicePrint('review_daily_close')}
            qaReports={qaReports}
            onOpenQaReportPdf={(otCode) => openDevicePrint('qa_completion', { otCode })}
            onOpenHydrostaticReports={() => {
              setCorrectiveReportsInitialTab('hidrostatica');
              setActiveModule('historial_correctivo');
            }}
          />
        )}

        {activeModule === 'formatos' && (
          <FormatsNormsModuleView
            archetypes={allArchetypes}
            workOrders={allWorkOrders}
            fieldStateMap={fieldStateMap}
            tankApi653Evaluations={tankApi653Evaluations}
            activeUserName={activeUserProfile?.name}
            onPhotoWitnessChanged={handlePhotoWitnessChanged}
            onOpenApi653Calculator={openApi653Calculator}
            onSelectArchetype={handleOpenArchetype}
            onOpenPdfModal={() => openSimpleModal('pdf_docs')}
          />
        )}

        {activeModule === 'galeria_multimedia' && (
          <MediaGalleryModuleView
            workOrders={allWorkOrders}
            archetypes={allArchetypes}
            programEpoch={programEpoch}
            onSelectWorkOrder={handleOpenWorkOrder}
            onPhotoWitnessChanged={handlePhotoWitnessChanged}
          />
        )}

        {activeModule === 'testigos_valuacion' && (
          <TestigosValuacionModuleView />
        )}

        {activeModule === 'brochure_corporativo' && (
          <CompanyBrochureModuleView />
        )}

        {activeModule === 'auditoria_tpm' && (
          <TpmAuditModuleView
            workOrders={allWorkOrders}
            archetypes={allArchetypes}
            fieldStateMap={fieldStateMap}
            personnelRoster={personnelRoster}
            consumablesItems={consumablesEval.items}
            correctiveReports={loadCorrectiveReportsHistory()}
            activeUserName={activeUserProfile?.name ?? INSTITUTIONAL_META.residente}
            onSelectWorkOrder={(wo) => handleOpenWorkOrder(wo)}
            onOpenProcurement={() => setActiveModule('gestion_procura', undefined, 'inventario')}
            onProcessVideoToOrder={handleProcessVideoToOrder}
            onVideoArchived={handleVideoArchivedFromTpm}
          />
        )}

        {activeModule === 'manual_integral' && (
          <DigitalTechnicalManualView
            archetypes={allArchetypes}
            workOrders={allWorkOrders}
            fieldStateMap={fieldStateMap}
            programStartDate={programStartState.startDate}
            onSelectArchetype={(arch, tank) => handleOpenArchetype(arch, tank)}
            onOpenAddActivity={(mod) => handleOpenAddActivity(mod ?? 'Preventivo')}
            onDeleteCustomActivity={handleDeleteCustomActivity}
            onOpenExport={() => openDevicePrint('iso9001_master')}
            onOpenPdfModal={() => openSimpleModal('pdf_docs')}
            onPopupOpenChange={setInnerPopupOpen}
            suppressPopupEscape={isAnyModalOpen}
          />
        )}

        {activeModule === 'pareto_analisis' && (
          <ParetoAnalysisContent
            workOrders={allWorkOrders}
            archetypes={allArchetypes}
            fieldStateMap={fieldStateMap}
            programStartDate={programStartState.startDate}
            isProgramStarted={programStartState.isStarted}
            onPopupOpenChange={setInnerPopupOpen}
            suppressPopupEscape={isAnyModalOpen}
          />
        )}

        {activeModule === 'automatizacion_scada' && (
          <ScadaAutomationModuleView programEpoch={programEpoch} />
        )}

        {activeModule === 'siaho' && (
          <SiahoSafetyModuleView
            workOrders={allWorkOrders}
            fieldStateMap={fieldStateMap}
            todayYmd={todayYmd}
            incidents={siahoIncidents}
            unsafeActs={siahoUnsafeActs}
            eppInspections={siahoEppInspections}
            onAddIncident={handleAddSiahoIncident}
            onToggleIncidentStatus={handleToggleSiahoIncidentStatus}
            onDeleteIncident={handleDeleteSiahoIncident}
            onAddUnsafeAct={handleAddUnsafeAct}
            onToggleUnsafeActStatus={handleToggleUnsafeActStatus}
            onDeleteUnsafeAct={handleDeleteUnsafeAct}
            onAddEppInspection={handleAddEppInspection}
            onSelectArchetype={handleOpenArchetype}
          />
        )}

        {activeModule === 'kanban_critico' && (
          <HighPriorityKanbanBoard
            workOrders={allWorkOrders}
            archetypes={allArchetypes}
            fieldStateMap={fieldStateMap}
            todayYmd={todayYmd}
            isProgramStarted={programStartState.isStarted}
            compact={false}
            onSelectWorkOrder={(wo) => handleOpenWorkOrder(wo)}
            onToggleNeedsReview={handleToggleNeedsReview}
            onOpenQaReportPdf={(otCode) => openDevicePrint('qa_completion', { otCode })}
          />
        )}

        {activeModule === 'archivador_registro' && (
          <GlobalArchiverModuleView
            workOrders={allWorkOrders}
            archetypes={allArchetypes}
            fieldStateMap={fieldStateMap}
            programStartDate={programStartState.startDate}
            programEpoch={programEpoch}
            qaReports={qaReports}
            tankApi653Evaluations={tankApi653Evaluations}
            siahoIncidents={siahoIncidents}
            siahoUnsafeActs={siahoUnsafeActs}
            siahoEppInspections={siahoEppInspections}
            onPopupOpenChange={setInnerPopupOpen}
          />
        )}

        {activeModule === 'centro_comunicaciones' && (
          <CommunicationsCenterModuleView
            activeUserName={activeUserProfile?.name ?? INSTITUTIONAL_META.residente}
            activeUserRole={activeUserProfile?.roleLabel ?? 'Equipo de Mantenimiento API 653'}
            personnelDirectory={personnelRoster.map((p) => ({
              id: p.id,
              name: p.fullName,
              role: p.cargoEspecifico || p.especialidad,
            }))}
            workOrders={allWorkOrders}
            onSelectWorkOrder={handleOpenWorkOrder}
          />
        )}

        {activeModule === 'area_portal' && (
          <AreaPortalModuleView
            session={areaAuthSession}
            onSessionChange={handleAreaSessionChange}
            onOpenModule={(modId: AreaModuleLinkId) => setActiveModule(modId)}
            workOrders={allWorkOrders}
            onPopupOpenChange={setInnerPopupOpen}
          />
        )}
      </ModuleWindow>

      {/* Work Order Technical Detail Modal (layered above ModuleWindow) */}
      <OrderDetailModal
        archetype={modal.kind === 'order_detail' ? modal.archetype : null}
        activeTank={modal.kind === 'order_detail' ? modal.tank : INSTITUTIONAL_META.tanques[0]}
        workOrders={allWorkOrders}
        onChangeTank={setOrderDetailTank}
        fieldStateMap={fieldStateMap}
        onToggleStep={handleToggleStep}
        onCheckAllSteps={handleCheckAllSteps}
        onToggleSignature={handleToggleSignature}
        onToggleNeedsReview={handleToggleNeedsReview}
        onUpdateNotes={handleUpdateNotes}
        onUpdateExecutedHh={handleUpdateExecutedHh}
        userProfiles={userDirectory}
        onAssignUser={handleAssignUserToOrder}
        onLogConsumable={handleLogConsumableConsumption}
        isProgramStarted={programStartState.isStarted}
        qaReports={qaReports}
        tankApi653Evaluations={tankApi653Evaluations}
        onOpenApi653Calculator={openApi653Calculator}
        onSaveApi653ClosureOverride={handleSaveApi653ClosureOverride}
        onScheduleRepairOrder={handleAssignToDailyPlan}
        onOpenGuidedRunner={(otCode) => openGuidedExecution(otCode)}
        onPhotoWitnessChanged={handlePhotoWitnessChanged}
        onClose={closeModal}
      />

      {/* Interactive Hierarchical Activity Execution Runner (Paso a Paso + Registro Automático) */}
      <GuidedActivityRunnerModal
        key={`guided-${programEpoch}-${programStartState.startDate}`}
        isOpen={modal.kind === 'guided_execution'}
        initialOtCode={modal.kind === 'guided_execution' ? modal.initialOtCode : undefined}
        workOrders={allWorkOrders}
        archetypes={allArchetypes}
        fieldStateMap={fieldStateMap}
        qaReports={qaReports}
        activeUserName={activeUserProfile?.name ?? INSTITUTIONAL_META.residente}
        isProgramStarted={programStartState.isStarted}
        tankApi653Evaluations={tankApi653Evaluations}
        onOpenApi653Calculator={openApi653Calculator}
        onSaveApi653ClosureOverride={handleSaveApi653ClosureOverride}
        onScheduleRepairOrder={handleAssignToDailyPlan}
        onToggleStep={handleToggleStep}
        onToggleSignature={handleToggleSignature}
        onCompleteActivityAutomatically={handleCompleteActivityAutomatically}
        onAppendStepNote={handleAppendStepNote}
        onOpenFullOrderDetail={(wo) => handleOpenWorkOrder(wo)}
        onOpenQaReportPdf={(otCode) => openDevicePrint('qa_completion', { otCode })}
        onPhotoWitnessChanged={handlePhotoWitnessChanged}
        onClose={closeModal}
      />

      {/* Add Complementary Maintenance Activity Modal (layered above ModuleWindow) */}
      <AddActivityModal
        key={
          modal.kind === 'add_activity'
            ? `add-${modal.defaultModality}-${programStartState.startDate}`
            : 'add-closed'
        }
        isOpen={modal.kind === 'add_activity'}
        defaultModality={modal.kind === 'add_activity' ? modal.defaultModality : 'Preventivo'}
        defaultStartDate={programStartState.startDate}
        existingCodes={allArchetypes.map((a) => a.code)}
        onSave={handleAddCustomActivity}
        onClose={closeModal}
      />

      {/* Program Start & System-Wide Planning Launcher Modal */}
      <ProgramStartModal
        isOpen={modal.kind === 'program_start'}
        programState={programStartState}
        totalOrdersCount={allWorkOrders.length}
        totalHhCount={campaignProgress.totalHh}
        onConfirmStart={handleConfirmProgramStart}
        onResetToBaseline={handleResetProgramStart}
        onClose={closeModal}
      />

      {/* Source PDFs Viewer Modal */}
      <PdfDocsModal
        isOpen={modal.kind === 'pdf_docs'}
        initialDoc={pdfDocsInitialTab}
        onClose={() => {
          setPdfDocsInitialTab('ordenes');
          closeModal();
        }}
      />

      {/* Simplified Print / PDF Export Modal */}
      <PrintableStatusReportModal
        key={modal.kind === 'printable_status' ? 'export-open' : 'export-closed'}
        isOpen={modal.kind === 'printable_status'}
        initialFilters={{
          granularity: '28',
          tankFilter: 'Todos',
          phaseFilter: 'Todas',
          modalityFilter: 'Todas',
          searchQuery: '',
        }}
        fieldStateMap={fieldStateMap}
        archetypes={allArchetypes}
        workOrders={allWorkOrders}
        onClose={closeModal}
      />

      {/* Unified Parameterized PDF / Print / Excel Exporter Modal */}
      <DevicePrintModal
        isOpen={devicePrintConfig !== null}
        title={devicePrintConfig?.title ?? ''}
        subtitle={devicePrintConfig?.subtitle ?? ''}
        documentName={devicePrintConfig?.documentName ?? `SGM-API653-${getTodayLocalYmd()}`}
        buildPdfBlob={devicePrintConfig?.buildPdfBlob ?? (() => new Blob())}
        buildPrintHtml={devicePrintConfig?.buildPrintHtml ?? (() => '')}
        buildCsv={devicePrintConfig?.buildCsv}
        onClose={closeModal}
      />

      {/* Main Menu Module Visibility Configuration Panel */}
      <MenuSettingsModal<LaunchTileId>
        isOpen={modal.kind === 'menu_settings'}
        modules={launchTiles.map((t) => ({
          id: t.id,
          title: t.title,
          subtitle: t.subtitle,
          meta: t.meta,
          icon: t.windowIcon,
        }))}
        hiddenModules={hiddenLaunchTiles}
        onToggleModule={handleToggleLaunchTileVisibility}
        onShowAll={handleShowAllLaunchTiles}
        onClose={closeModal}
      />

      {/* Interactive Staff Tutorial & Workflow Walkthrough Modal */}
      <InteractiveTutorialModal
        isOpen={modal.kind === 'tutorial'}
        onClose={closeModal}
        onOpenModule={(modId) => setActiveModule(modId)}
      />

      {/* Interactive External-Reader OT/Docs QR Dispatch & System Sync Modal */}
      <QrSystemSyncModal
        isOpen={modal.kind === 'qr_sync'}
        initialTab={
          modal.kind === 'qr_sync'
            ? (modal.initialTab ??
              (pendingQrSyncSnapshot || pendingQrImportError ? 'escanear' : 'generar'))
            : 'generar'
        }
        snapshot={currentSystemSyncSnapshot}
        workOrders={allWorkOrders}
        archetypes={allArchetypes}
        fieldStateMap={fieldStateMap}
        programStartState={programStartState}
        tankApi653Evaluations={tankApi653Evaluations}
        activeUserName={activeUserProfile?.name ?? INSTITUTIONAL_META.residente}
        pendingIncomingSnapshot={pendingQrSyncSnapshot}
        pendingIncomingError={pendingQrImportError}
        onApplySnapshot={handleApplyQrSystemSnapshot}
        onClearPendingIncoming={clearPendingQrImport}
        onClose={closeModal}
      />

      {/* Calculadora Integral API 653 - Evaluacion de Integridad de Tanques Atmosfericos */}
      <Api653CalculatorModal
        isOpen={modal.kind === 'api653_calculator'}
        initialTarget={modal.kind === 'api653_calculator' ? modal.target : undefined}
        evaluationsMap={tankApi653Evaluations}
        activeUserName={activeUserProfile?.name ?? INSTITUTIONAL_META.residente}
        workOrders={allWorkOrders}
        onUpdateTankEvaluation={handleUpdateTankApi653Evaluation}
        onSyncToWorkOrderNotes={handleSyncApi653ToOrderNotes}
        onOpenWorkOrderByCode={(otCode) => {
          const found = allWorkOrders.find((w) => w.otCode === otCode);
          if (found) handleOpenWorkOrder(found);
        }}
        onClose={closeModal}
      />

      {/* Visor Interactivo de Dimensiones, Capacidades y Planos 3D / 2D de Tanques (Guatire) */}
      <TankDimensionsStudioModal
        isOpen={modal.kind === 'tank_dimensions_studio'}
        initialTank={modal.kind === 'tank_dimensions_studio' ? modal.initialTank : undefined}
        onOpenPdfDoc={() => {
          setPdfDocsInitialTab('medidas_tanques');
          openSimpleModal('pdf_docs');
        }}
        onClose={closeModal}
      />

      {/* Push Toast Stack for Assigned User OT Status Changes */}
      <PushToastStack
        toasts={pushToasts}
        onOpenWorkOrderByCode={(code) => {
          const found = allWorkOrders.find((w) => w.otCode === code);
          if (found) handleOpenWorkOrder(found);
        }}
        onDismissToast={(id) =>
          setPushToasts((prev) => prev.filter((item) => item.id !== id))
        }
      />

      {/* Protected GitHub Pages Deployment & Update Assistant Modal (Key: 11488417) */}
      <GitHubDeployAssistantModal
        isOpen={modal.kind === 'github_deploy'}
        onClose={closeModal}
      />

      {/* Cloud Run / AI Studio Publish Preflight & Preventive Warnings Modal */}
      <CloudRunPreflightModal
        isOpen={modal.kind === 'cloudrun_preflight'}
        onClose={closeModal}
        onOpenGitHubDeploy={() => openSimpleModal('github_deploy')}
      />

      {/* Auto-Detected iOS Safari Install Guide Modal */}
      <IosSafariInstallModal autoDetect />

      {/* Offline Connectivity Banner */}
      <OfflineIndicator />
    </div>
  );
}
