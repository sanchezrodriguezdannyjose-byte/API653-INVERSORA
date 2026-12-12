import {
  ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
} from 'react';
import { ActivityArchetype, Modality, TankId, WorkOrder } from '../data/activitiesData';
import { StudioAssetId } from '../data/fracTankData';
import {
  EMPTY_ORDER_STATE,
  FieldStateMap,
  OrderFieldState,
  evaluateOrderExpiry48h,
  getDailyPlannedOrders,
  getOrderStatus,
} from '../types/fieldState';
import { RealHhOverrideMap } from '../types/personnel';
import { Api653CalculatorContextTarget } from '../utils/api653SystemIntegration';
import {
  FieldSyncMeta,
  loadFieldStateWithRecovery,
  mergeFieldStateMaps,
  persistFieldStateAtomically,
  resetFieldStateStorageToZero,
  sanitizeFieldStateMap,
  subscribeCrossTabFieldSync,
} from '../utils/fieldStateStorage';
import {
  SystemSyncSnapshot,
  decodeTagAndData,
  fetchTransferPackageFromSession,
} from '../utils/qrSystemSync';

export type ModuleId =
  | 'tablero_ejecutivo'
  | 'buscador_global'
  | 'usuario_notificaciones'
  | 'alertas_48h'
  | 'progreso_tanques'
  | 'telemetria_horizontes'
  | 'tanques'
  | 'programa'
  | 'planificacion'
  | 'ordenes_trabajo'
  | 'presupuesto'
  | 'personal'
  | 'indicadores'
  | 'seguimiento'
  | 'formatos'
  | 'galeria_multimedia'
  | 'manual_integral'
  | 'pareto_analisis'
  | 'automatizacion_scada'
  | 'siaho'
  | 'kanban_critico'
  | 'archivador_registro'
  | 'gestion_procura'
  | 'centro_comunicaciones'
  | 'historial_correctivo'
  | 'mantenimiento_correctivo_pdf'
  | 'testigos_valuacion'
  | 'auditoria_tpm'
  | 'area_portal'
  | 'brochure_corporativo';

export const VALID_MODULE_IDS = new Set<ModuleId>([
  'tablero_ejecutivo',
  'buscador_global',
  'usuario_notificaciones',
  'alertas_48h',
  'progreso_tanques',
  'telemetria_horizontes',
  'tanques',
  'programa',
  'planificacion',
  'ordenes_trabajo',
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
  'mantenimiento_correctivo_pdf',
  'testigos_valuacion',
  'auditoria_tpm',
  'area_portal',
  'brochure_corporativo',
]);

export type PlanningSubTab = 'edt' | 'diario' | 'heatmap';
export type ProcurementSubTab =
  | 'procura_normativa'
  | 'inventario'
  | 'qr_recepcion'
  | 'sugerencias'
  | 'ordenes';

export type DevicePrintReportType =
  | 'weekly'
  | 'consolidated_history'
  | 'tracking_audit'
  | 'review_daily_close'
  | 'monthly_kpi'
  | 'iso9001_master'
  | 'qa_completion';

export type SimpleSecondaryModalKind =
  | 'program_start'
  | 'menu_settings'
  | 'pdf_docs'
  | 'printable_status'
  | 'tutorial'
  | 'api653_calculator'
  | 'publish_optimizer';

export type SecondaryModalState =
  | { kind: 'none' }
  | { kind: 'order_detail'; archetype: ActivityArchetype; tank: TankId }
  | { kind: 'add_activity'; defaultModality: Modality }
  | { kind: 'guided_execution'; initialOtCode?: string }
  | { kind: 'qr_sync'; initialTab?: 'generar' | 'escanear' }
  | { kind: 'api653_calculator'; target?: Api653CalculatorContextTarget }
  | { kind: 'tank_dimensions_studio'; initialTank?: StudioAssetId }
  | { kind: Exclude<SimpleSecondaryModalKind, 'api653_calculator'> }
  | {
      kind: 'device_print';
      reportType: DevicePrintReportType;
      monthKey?: string;
      realHhOverrides?: RealHhOverrideMap;
      otCode?: string;
    };

export interface GtecFormatLaunchTarget {
  tank?: TankId;
  chapterCode?: string;
  partidaCode?: string;
  otCode?: string;
  autoApplyKey: number;
}

export interface GtecTestigoLaunchTarget {
  chapterCode?: string;
  partidaCode?: string;
  tankLabel?: string;
  launchKey: number;
}

export interface SgmWorkspaceState {
  fieldStateMap: FieldStateMap;
  syncMeta: FieldSyncMeta;
  syncClockNow: number;
  needsPersist: boolean;
  pendingDiskFlush: boolean;
  modal: SecondaryModalState;
  innerPopupOpen: boolean;
  activeModule: ModuleId | null;
  planningInitialTab: PlanningSubTab;
  procurementInitialTab: ProcurementSubTab;
  commRoomId: string;
  isSystemPanelOpen: boolean;
  showAllExpiring48h: boolean;
  pendingQrSyncSnapshot: SystemSyncSnapshot | null;
  pendingQrImportError: string | null;
  gtecFormatLaunch: GtecFormatLaunchTarget | null;
  gtecTestigoLaunch: GtecTestigoLaunchTarget | null;
}

export type OrderStatePatchFn = (curr: OrderFieldState) => OrderFieldState;

export type SgmWorkspaceAction =
  | {
      type: 'PATCH_ORDER';
      otCode: string;
      patch: OrderStatePatchFn;
      nowIso: string;
    }
  | {
      type: 'DAILY_PLAN_ASSIGN';
      workOrders: WorkOrder[];
      otCode: string;
      dateYmd: string;
      targetIndex?: number;
      nowIso: string;
    }
  | {
      type: 'DAILY_PLAN_REMOVE';
      workOrders: WorkOrder[];
      otCode: string;
      nowIso: string;
    }
  | {
      type: 'DAILY_PLAN_REORDER';
      dateYmd: string;
      orderedOtCodes: string[];
      nowIso: string;
    }
  | {
      type: 'DAILY_PLAN_AUTO_POPULATE';
      workOrders: WorkOrder[];
      dateYmd: string;
      isProgramStarted: boolean;
      nowIso: string;
      nowDate: Date;
    }
  | {
      type: 'DAILY_PLAN_CLEAR_DATE';
      dateYmd: string;
      nowIso: string;
    }
  | {
      type: 'DAILY_PLAN_APPLY_OPTIMIZED';
      workOrders: WorkOrder[];
      dateYmd: string;
      orderedPendingOtCodes: string[];
      nowIso: string;
    }
  | {
      type: 'MERGE_FIELD_STATE_MAP';
      incomingMap: FieldStateMap;
      incomingUpdatedAt?: string | null;
      nowMs: number;
    }
  | {
      type: 'REPLACE_FIELD_STATE_MAP';
      fieldStateMap: FieldStateMap;
      nowMs: number;
    }
  | {
      type: 'CROSS_TAB_MERGE_FIELD_STATE';
      incomingMap: FieldStateMap;
      incomingUpdatedAt: string | null;
      incomingRevision: number;
      nowMs: number;
    }
  | {
      type: 'RESET_FIELD_STATE_TO_ZERO';
      meta: FieldSyncMeta;
      nowMs: number;
    }
  | { type: 'PERSISTENCE_STARTED' }
  | {
      type: 'PERSISTENCE_COMMITTED';
      meta: FieldSyncMeta;
      nowMs: number;
    }
  | {
      type: 'TICK_SYNC_CLOCK';
      nowMs: number;
    }
  | {
      type: 'OPEN_ORDER_DETAIL';
      archetype: ActivityArchetype;
      tank: TankId;
    }
  | {
      type: 'SET_ORDER_DETAIL_TANK';
      tank: TankId;
    }
  | {
      type: 'OPEN_ADD_ACTIVITY';
      defaultModality: Modality;
    }
  | {
      type: 'OPEN_GUIDED_EXECUTION';
      initialOtCode?: string;
    }
  | {
      type: 'OPEN_QR_SYNC';
      initialTab?: 'generar' | 'escanear';
    }
  | {
      type: 'OPEN_API653_CALCULATOR';
      target?: Api653CalculatorContextTarget;
    }
  | {
      type: 'OPEN_TANK_DIMENSIONS_STUDIO';
      initialTank?: StudioAssetId;
    }
  | {
      type: 'OPEN_SIMPLE_MODAL';
      kind: SimpleSecondaryModalKind;
    }
  | {
      type: 'OPEN_DEVICE_PRINT';
      reportType: DevicePrintReportType;
      monthKey?: string;
      realHhOverrides?: RealHhOverrideMap;
      otCode?: string;
    }
  | { type: 'CLOSE_MODAL' }
  | { type: 'SET_INNER_POPUP_OPEN'; isOpen: boolean }
  | {
      type: 'SET_ACTIVE_MODULE';
      moduleId: ModuleId | null;
      planningTab?: PlanningSubTab;
      procurementTab?: ProcurementSubTab;
    }
  | { type: 'SET_PLANNING_INITIAL_TAB'; tab: PlanningSubTab }
  | { type: 'SET_PROCUREMENT_INITIAL_TAB'; tab: ProcurementSubTab }
  | { type: 'SET_COMM_ROOM_ID'; roomId: string }
  | { type: 'SET_SYSTEM_PANEL_OPEN'; isOpen: boolean }
  | { type: 'TOGGLE_SYSTEM_PANEL' }
  | { type: 'TOGGLE_SHOW_ALL_EXPIRING_48H' }
  | {
      type: 'SET_PENDING_QR_IMPORT';
      snapshot: SystemSyncSnapshot | null;
      error: string | null;
    }
  | { type: 'CLEAR_PENDING_QR_IMPORT' }
  | {
      type: 'RESOLVE_URL_QR_IMPORT';
      snapshot: SystemSyncSnapshot | null;
      error: string | null;
    }
  | {
      type: 'LAUNCH_GTEC_FORMATS';
      target: GtecFormatLaunchTarget;
    }
  | { type: 'CLEAR_GTEC_FORMATS' }
  | {
      type: 'LAUNCH_GTEC_TESTIGOS';
      target: GtecTestigoLaunchTarget;
    }
  | { type: 'CLEAR_GTEC_TESTIGOS' };

function createEmptyOrderStateClone(): OrderFieldState {
  return {
    ...EMPTY_ORDER_STATE,
    checkedSteps: {},
    signatures: { ...EMPTY_ORDER_STATE.signatures },
  };
}

export function computeEnrichedOrderState(
  prevEntry: OrderFieldState | undefined,
  patch: OrderStatePatchFn,
  nowIso: string
): OrderFieldState {
  const curr = prevEntry ?? createEmptyOrderStateClone();
  const prevStatus = getOrderStatus(prevEntry);
  const draftNext = patch(curr);
  const nextStatus = getOrderStatus(draftNext);

  return {
    ...draftNext,
    lastKnownStatus: prevStatus !== nextStatus ? prevStatus : curr.lastKnownStatus,
    statusChangedAt: prevStatus !== nextStatus ? nowIso : curr.statusChangedAt,
    updatedAt: nowIso,
  };
}

export function createInitialSgmWorkspaceState(
  initialPersistence?: { map: FieldStateMap; meta: FieldSyncMeta },
  nowMs: number = Date.now()
): SgmWorkspaceState {
  const loaded = initialPersistence ?? loadFieldStateWithRecovery();
  return {
    fieldStateMap: loaded.map,
    syncMeta: loaded.meta,
    syncClockNow: nowMs,
    needsPersist: false,
    pendingDiskFlush: false,
    modal: { kind: 'none' },
    innerPopupOpen: false,
    activeModule: null,
    planningInitialTab: 'edt',
    procurementInitialTab: 'inventario',
    commRoomId: 'general-campana',
    isSystemPanelOpen: false,
    showAllExpiring48h: false,
    pendingQrSyncSnapshot: null,
    pendingQrImportError: null,
    gtecFormatLaunch: null,
    gtecTestigoLaunch: null,
  };
}

export function sgmWorkspaceReducer(
  state: SgmWorkspaceState,
  action: SgmWorkspaceAction
): SgmWorkspaceState {
  switch (action.type) {
    case 'PATCH_ORDER': {
      const prevEntry = state.fieldStateMap[action.otCode];
      const nextEntry = computeEnrichedOrderState(prevEntry, action.patch, action.nowIso);
      return {
        ...state,
        fieldStateMap: {
          ...state.fieldStateMap,
          [action.otCode]: nextEntry,
        },
        needsPersist: true,
        pendingDiskFlush: true,
      };
    }

    case 'DAILY_PLAN_ASSIGN': {
      const currentOrdered = getDailyPlannedOrders(
        action.workOrders,
        state.fieldStateMap,
        action.dateYmd
      )
        .map((e) => e.wo.otCode)
        .filter((c) => c !== action.otCode);

      const insertIdx =
        typeof action.targetIndex === 'number'
          ? Math.max(0, Math.min(currentOrdered.length, action.targetIndex))
          : currentOrdered.length;
      currentOrdered.splice(insertIdx, 0, action.otCode);

      const next: FieldStateMap = { ...state.fieldStateMap };
      currentOrdered.forEach((code, idx) => {
        const curr = next[code] ?? createEmptyOrderStateClone();
        next[code] = {
          ...curr,
          dailyPlanDate: action.dateYmd,
          dailyPriorityOrder: idx + 1,
          updatedAt: code === action.otCode ? action.nowIso : curr.updatedAt ?? action.nowIso,
        };
      });

      return {
        ...state,
        fieldStateMap: next,
        needsPersist: true,
        pendingDiskFlush: true,
      };
    }

    case 'DAILY_PLAN_REMOVE': {
      const existing = state.fieldStateMap[action.otCode];
      if (!existing?.dailyPlanDate) return state;
      const targetDate = existing.dailyPlanDate;

      const next: FieldStateMap = {
        ...state.fieldStateMap,
        [action.otCode]: {
          ...existing,
          dailyPlanDate: undefined,
          dailyPriorityOrder: undefined,
          updatedAt: action.nowIso,
        },
      };

      const remaining = getDailyPlannedOrders(action.workOrders, next, targetDate);
      remaining.forEach((entry, idx) => {
        const curr = next[entry.wo.otCode];
        if (curr) {
          next[entry.wo.otCode] = {
            ...curr,
            dailyPriorityOrder: idx + 1,
          };
        }
      });

      return {
        ...state,
        fieldStateMap: next,
        needsPersist: true,
        pendingDiskFlush: true,
      };
    }

    case 'DAILY_PLAN_REORDER': {
      const next: FieldStateMap = { ...state.fieldStateMap };
      action.orderedOtCodes.forEach((code, idx) => {
        const curr = next[code] ?? createEmptyOrderStateClone();
        next[code] = {
          ...curr,
          dailyPlanDate: action.dateYmd,
          dailyPriorityOrder: idx + 1,
          updatedAt: action.nowIso,
        };
      });
      return {
        ...state,
        fieldStateMap: next,
        needsPersist: true,
        pendingDiskFlush: true,
      };
    }

    case 'DAILY_PLAN_AUTO_POPULATE': {
      const existingCodes = getDailyPlannedOrders(
        action.workOrders,
        state.fieldStateMap,
        action.dateYmd
      ).map((e) => e.wo.otCode);
      const existingSet = new Set(existingCodes);

      const candidates = action.workOrders
        .filter((wo) => {
          if (existingSet.has(wo.otCode)) return false;
          const st = state.fieldStateMap[wo.otCode];
          if (getOrderStatus(st) === 'Completada') return false;
          const inWindow = wo.startDate <= action.dateYmd && action.dateYmd <= wo.endDate;
          const exp = evaluateOrderExpiry48h(
            wo,
            st,
            action.nowDate,
            action.isProgramStarted
          );
          return (
            inWindow ||
            exp.isExpiringUnder48h ||
            exp.isOverdue ||
            Boolean(st?.needsReview)
          );
        })
        .slice(0, 12)
        .map((wo) => wo.otCode);

      if (candidates.length === 0) return state;

      const combined = [...existingCodes, ...candidates];
      const next: FieldStateMap = { ...state.fieldStateMap };
      combined.forEach((code, idx) => {
        const curr = next[code] ?? createEmptyOrderStateClone();
        next[code] = {
          ...curr,
          dailyPlanDate: action.dateYmd,
          dailyPriorityOrder: idx + 1,
          updatedAt: action.nowIso,
        };
      });

      return {
        ...state,
        fieldStateMap: next,
        needsPersist: true,
        pendingDiskFlush: true,
      };
    }

    case 'DAILY_PLAN_CLEAR_DATE': {
      const next: FieldStateMap = { ...state.fieldStateMap };
      let changed = false;
      Object.entries(state.fieldStateMap).forEach(([code, st]) => {
        if (st.dailyPlanDate === action.dateYmd) {
          changed = true;
          next[code] = {
            ...st,
            dailyPlanDate: undefined,
            dailyPriorityOrder: undefined,
            updatedAt: action.nowIso,
          };
        }
      });
      if (!changed) return state;
      return {
        ...state,
        fieldStateMap: next,
        needsPersist: true,
        pendingDiskFlush: true,
      };
    }

    case 'DAILY_PLAN_APPLY_OPTIMIZED': {
      const optimizedSet = new Set(action.orderedPendingOtCodes);
      const existingCompletedOnDate = getDailyPlannedOrders(
        action.workOrders,
        state.fieldStateMap,
        action.dateYmd
      )
        .map((entry) => entry.wo.otCode)
        .filter(
          (code) =>
            !optimizedSet.has(code) &&
            getOrderStatus(state.fieldStateMap[code]) === 'Completada'
        );

      const finalOrder = [...action.orderedPendingOtCodes, ...existingCompletedOnDate];
      const next: FieldStateMap = { ...state.fieldStateMap };

      finalOrder.forEach((code, idx) => {
        const curr = next[code] ?? createEmptyOrderStateClone();
        next[code] = {
          ...curr,
          dailyPlanDate: action.dateYmd,
          dailyPriorityOrder: idx + 1,
          updatedAt: action.nowIso,
        };
      });

      return {
        ...state,
        fieldStateMap: next,
        needsPersist: true,
        pendingDiskFlush: true,
      };
    }

    case 'MERGE_FIELD_STATE_MAP': {
      const { merged, changed } = mergeFieldStateMaps(
        state.fieldStateMap,
        action.incomingMap,
        action.incomingUpdatedAt
      );
      if (!changed) {
        return {
          ...state,
          syncClockNow: action.nowMs,
        };
      }
      return {
        ...state,
        fieldStateMap: merged,
        syncClockNow: action.nowMs,
        needsPersist: true,
        pendingDiskFlush: true,
      };
    }

    case 'REPLACE_FIELD_STATE_MAP': {
      const sanitized = sanitizeFieldStateMap(action.fieldStateMap);
      return {
        ...state,
        fieldStateMap: sanitized,
        syncClockNow: action.nowMs,
        needsPersist: true,
        pendingDiskFlush: true,
      };
    }

    case 'CROSS_TAB_MERGE_FIELD_STATE': {
      const { merged, changed } = mergeFieldStateMaps(
        state.fieldStateMap,
        action.incomingMap,
        action.incomingUpdatedAt
      );
      if (!changed) return state;

      const nextRevision = Math.max(state.syncMeta.revision, action.incomingRevision);
      return {
        ...state,
        fieldStateMap: merged,
        syncMeta: {
          lastSyncedAt:
            action.incomingUpdatedAt ?? new Date(action.nowMs).toISOString(),
          revision: nextRevision,
          status: 'synced',
          persistedOrders: Object.keys(merged).length,
        },
        syncClockNow: action.nowMs,
        needsPersist: false,
        pendingDiskFlush: false,
      };
    }

    case 'RESET_FIELD_STATE_TO_ZERO': {
      return {
        ...state,
        fieldStateMap: {},
        syncMeta: action.meta,
        syncClockNow: action.nowMs,
        needsPersist: false,
        pendingDiskFlush: false,
      };
    }

    case 'PERSISTENCE_STARTED': {
      return {
        ...state,
        syncMeta: {
          ...state.syncMeta,
          status: 'syncing',
          errorMessage: undefined,
        },
      };
    }

    case 'PERSISTENCE_COMMITTED': {
      return {
        ...state,
        syncMeta: {
          ...action.meta,
          lastSyncedAt: action.meta.lastSyncedAt ?? state.syncMeta.lastSyncedAt,
        },
        syncClockNow: action.nowMs,
        needsPersist: false,
        pendingDiskFlush: action.meta.status === 'error',
      };
    }

    case 'TICK_SYNC_CLOCK': {
      return {
        ...state,
        syncClockNow: action.nowMs,
      };
    }

    case 'OPEN_ORDER_DETAIL': {
      return {
        ...state,
        modal: {
          kind: 'order_detail',
          archetype: action.archetype,
          tank: action.tank,
        },
      };
    }

    case 'SET_ORDER_DETAIL_TANK': {
      if (state.modal.kind !== 'order_detail') return state;
      return {
        ...state,
        modal: {
          ...state.modal,
          tank: action.tank,
        },
      };
    }

    case 'OPEN_ADD_ACTIVITY': {
      return {
        ...state,
        modal: {
          kind: 'add_activity',
          defaultModality: action.defaultModality,
        },
      };
    }

    case 'OPEN_GUIDED_EXECUTION': {
      return {
        ...state,
        modal: {
          kind: 'guided_execution',
          initialOtCode: action.initialOtCode,
        },
      };
    }

    case 'OPEN_QR_SYNC': {
      return {
        ...state,
        modal: {
          kind: 'qr_sync',
          initialTab: action.initialTab,
        },
      };
    }

    case 'OPEN_API653_CALCULATOR': {
      return {
        ...state,
        modal: {
          kind: 'api653_calculator',
          target: action.target,
        },
      };
    }

    case 'OPEN_TANK_DIMENSIONS_STUDIO': {
      return {
        ...state,
        modal: {
          kind: 'tank_dimensions_studio',
          initialTank: action.initialTank,
        },
      };
    }

    case 'OPEN_SIMPLE_MODAL': {
      return {
        ...state,
        modal:
          action.kind === 'api653_calculator'
            ? { kind: 'api653_calculator' }
            : { kind: action.kind },
      };
    }

    case 'OPEN_DEVICE_PRINT': {
      return {
        ...state,
        modal: {
          kind: 'device_print',
          reportType: action.reportType,
          monthKey: action.monthKey,
          realHhOverrides: action.realHhOverrides,
          otCode: action.otCode,
        },
      };
    }

    case 'CLOSE_MODAL': {
      const wasQrSync = state.modal.kind === 'qr_sync';
      return {
        ...state,
        modal: { kind: 'none' },
        ...(wasQrSync
          ? {
              pendingQrSyncSnapshot: null,
              pendingQrImportError: null,
            }
          : {}),
      };
    }

    case 'SET_INNER_POPUP_OPEN': {
      if (state.innerPopupOpen === action.isOpen) return state;
      return {
        ...state,
        innerPopupOpen: action.isOpen,
      };
    }

    case 'SET_ACTIVE_MODULE': {
      return {
        ...state,
        activeModule: action.moduleId,
        planningInitialTab: action.planningTab ?? state.planningInitialTab,
        procurementInitialTab: action.procurementTab ?? state.procurementInitialTab,
        isSystemPanelOpen: false,
        innerPopupOpen: action.moduleId === null ? false : state.innerPopupOpen,
      };
    }

    case 'SET_PLANNING_INITIAL_TAB': {
      return {
        ...state,
        planningInitialTab: action.tab,
      };
    }

    case 'SET_PROCUREMENT_INITIAL_TAB': {
      return {
        ...state,
        procurementInitialTab: action.tab,
      };
    }

    case 'SET_COMM_ROOM_ID': {
      return {
        ...state,
        commRoomId: action.roomId || 'general-campana',
      };
    }

    case 'SET_SYSTEM_PANEL_OPEN': {
      if (state.isSystemPanelOpen === action.isOpen) return state;
      return {
        ...state,
        isSystemPanelOpen: action.isOpen,
      };
    }

    case 'TOGGLE_SYSTEM_PANEL': {
      return {
        ...state,
        isSystemPanelOpen: !state.isSystemPanelOpen,
      };
    }

    case 'TOGGLE_SHOW_ALL_EXPIRING_48H': {
      return {
        ...state,
        showAllExpiring48h: !state.showAllExpiring48h,
      };
    }

    case 'SET_PENDING_QR_IMPORT': {
      return {
        ...state,
        pendingQrSyncSnapshot: action.snapshot,
        pendingQrImportError: action.error,
      };
    }

    case 'CLEAR_PENDING_QR_IMPORT': {
      return {
        ...state,
        pendingQrSyncSnapshot: null,
        pendingQrImportError: null,
      };
    }

    case 'RESOLVE_URL_QR_IMPORT': {
      return {
        ...state,
        pendingQrSyncSnapshot: action.snapshot,
        pendingQrImportError: action.error,
        modal: { kind: 'qr_sync', initialTab: 'escanear' },
      };
    }

    case 'LAUNCH_GTEC_FORMATS': {
      return {
        ...state,
        activeModule: 'formatos',
        isSystemPanelOpen: false,
        modal: { kind: 'none' },
        gtecFormatLaunch: action.target,
      };
    }

    case 'CLEAR_GTEC_FORMATS': {
      return {
        ...state,
        gtecFormatLaunch: null,
      };
    }

    case 'LAUNCH_GTEC_TESTIGOS': {
      return {
        ...state,
        activeModule: 'testigos_valuacion',
        isSystemPanelOpen: false,
        modal: { kind: 'none' },
        gtecTestigoLaunch: action.target,
      };
    }

    case 'CLEAR_GTEC_TESTIGOS': {
      return {
        ...state,
        gtecTestigoLaunch: null,
      };
    }

    default:
      return state;
  }
}

export interface SgmWorkspaceContextValue {
  // Field state & persistence
  fieldStateMap: FieldStateMap;
  syncMeta: FieldSyncMeta;
  syncClockNow: number;
  getLatestOrderState: (otCode: string) => OrderFieldState | undefined;
  patchOrderState: (
    otCode: string,
    patch: OrderStatePatchFn
  ) => { prevEntry: OrderFieldState | undefined; nextOrderState: OrderFieldState };
  assignToDailyPlan: (
    workOrders: WorkOrder[],
    otCode: string,
    dateYmd: string,
    targetIndex?: number
  ) => void;
  removeFromDailyPlan: (workOrders: WorkOrder[], otCode: string) => void;
  reorderDailyPlan: (dateYmd: string, orderedOtCodes: string[]) => void;
  autoPopulateDailyPlan: (
    workOrders: WorkOrder[],
    dateYmd: string,
    isProgramStarted: boolean
  ) => void;
  clearDailyPlanForDate: (dateYmd: string) => void;
  applyOptimizedDailyRoute: (
    workOrders: WorkOrder[],
    dateYmd: string,
    orderedPendingOtCodes: string[]
  ) => void;
  mergeFieldStateMap: (
    incomingMap: FieldStateMap,
    incomingUpdatedAt?: string | null
  ) => void;
  replaceFieldStateMap: (nextMap: FieldStateMap) => void;
  resetFieldStateToZero: () => void;
  manualSyncVerify: () => void;

  // Modals & secondary workspace UI states
  modal: SecondaryModalState;
  isAnyModalOpen: boolean;
  innerPopupOpen: boolean;
  activeModule: ModuleId | null;
  planningInitialTab: PlanningSubTab;
  procurementInitialTab: ProcurementSubTab;
  commRoomId: string;
  isSystemPanelOpen: boolean;
  showAllExpiring48h: boolean;
  pendingQrSyncSnapshot: SystemSyncSnapshot | null;
  pendingQrImportError: string | null;

  setInnerPopupOpen: (isOpen: boolean) => void;
  setActiveModule: (
    moduleId: ModuleId | null,
    planningTab?: PlanningSubTab,
    procurementTab?: ProcurementSubTab
  ) => void;
  setPlanningInitialTab: (tab: PlanningSubTab) => void;
  setProcurementInitialTab: (tab: ProcurementSubTab) => void;
  setCommRoomId: (roomId: string) => void;
  setSystemPanelOpen: (isOpen: boolean) => void;
  toggleSystemPanel: () => void;
  toggleShowAllExpiring48h: () => void;
  clearPendingQrImport: () => void;
  openOrderDetail: (archetype: ActivityArchetype, tank: TankId) => void;
  setOrderDetailTank: (tank: TankId) => void;
  openAddActivity: (defaultModality?: Modality) => void;
  openGuidedExecution: (initialOtCode?: string) => void;
  openQrSync: (initialTab?: 'generar' | 'escanear') => void;
  openApi653Calculator: (target?: Api653CalculatorContextTarget) => void;
  openTankDimensionsStudio: (initialTank?: StudioAssetId) => void;
  openSimpleModal: (kind: SimpleSecondaryModalKind) => void;
  openDevicePrint: (
    reportType: DevicePrintReportType,
    options?: {
      monthKey?: string;
      realHhOverrides?: RealHhOverrideMap;
      otCode?: string;
    }
  ) => void;
  closeModal: () => void;
  gtecFormatLaunch: GtecFormatLaunchTarget | null;
  gtecTestigoLaunch: GtecTestigoLaunchTarget | null;
  launchGtecToFormats: (target: Omit<GtecFormatLaunchTarget, 'autoApplyKey'>) => void;
  clearGtecFormatLaunch: () => void;
  launchGtecToTestigos: (target: Omit<GtecTestigoLaunchTarget, 'launchKey'>) => void;
  clearGtecTestigoLaunch: () => void;
}

const SgmWorkspaceContext = createContext<SgmWorkspaceContextValue | null>(null);

export function SgmWorkspaceProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(
    sgmWorkspaceReducer,
    undefined,
    () => createInitialSgmWorkspaceState()
  );

  // Mirrors the latest committed + queued same-tick state for deterministic status-watch transitions and pagehide flushes
  const latestStateRef = useRef<SgmWorkspaceState>(state);
  const latestFieldMapRef = useRef<FieldStateMap>(state.fieldStateMap);

  useEffect(() => {
    latestStateRef.current = state;
    latestFieldMapRef.current = state.fieldStateMap;
  }, [state]);

  // Unified persistence effect (replaces multiple mount/skip/flush refs and duplicate manual writes)
  useEffect(() => {
    if (!state.needsPersist) return;
    const nextMeta = persistFieldStateAtomically(
      state.fieldStateMap,
      state.syncMeta.revision
    );
    dispatch({
      type: 'PERSISTENCE_COMMITTED',
      meta: nextMeta,
      nowMs: Date.now(),
    });
  }, [state.needsPersist, state.fieldStateMap, state.syncMeta.revision]);

  // Flush unsaved field-state updates before tab/app backgrounding or unload
  useEffect(() => {
    const flushIfPending = () => {
      const latest = latestStateRef.current;
      if (latest.needsPersist || latest.pendingDiskFlush) {
        const nextMeta = persistFieldStateAtomically(
          latest.fieldStateMap,
          latest.syncMeta.revision
        );
        dispatch({
          type: 'PERSISTENCE_COMMITTED',
          meta: nextMeta,
          nowMs: Date.now(),
        });
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushIfPending();
      }
    };

    window.addEventListener('pagehide', flushIfPending);
    window.addEventListener('beforeunload', flushIfPending);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', flushIfPending);
      window.removeEventListener('beforeunload', flushIfPending);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  // Cross-tab synchronization listener
  useEffect(() => {
    return subscribeCrossTabFieldSync((incoming) => {
      dispatch({
        type: 'CROSS_TAB_MERGE_FIELD_STATE',
        incomingMap: incoming.map,
        incomingUpdatedAt: incoming.updatedAt,
        incomingRevision: incoming.revision,
        nowMs: Date.now(),
      });
    });
  }, []);

  // Periodic clock tick for relative sync labels & 48h expiry badges
  useEffect(() => {
    const timer = window.setInterval(() => {
      dispatch({ type: 'TICK_SYNC_CLOCK', nowMs: Date.now() });
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  // Auto-detect incoming QR sync payload OR deep-linked module/chat room from URL parameters
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const modParam = params.get('module');
    const roomParam = params.get('room') || params.get('commRoom');
    const areaUserParam = params.get('user') || params.get('area');
    if (modParam && VALID_MODULE_IDS.has(modParam as ModuleId)) {
      dispatch({ type: 'SET_ACTIVE_MODULE', moduleId: modParam as ModuleId });
    } else if (areaUserParam && areaUserParam.trim() && !roomParam) {
      dispatch({ type: 'SET_ACTIVE_MODULE', moduleId: 'area_portal' });
    }
    if (roomParam && roomParam.trim()) {
      dispatch({ type: 'SET_COMM_ROOM_ID', roomId: roomParam.trim() });
      if (!modParam) {
        dispatch({ type: 'SET_ACTIVE_MODULE', moduleId: 'centro_comunicaciones' });
      }
    }

    const sessionParam = params.get('sgm_session');
    const syncParam = params.get('sgm_sync');
    if (!sessionParam && !syncParam) return;

    params.delete('sgm_session');
    params.delete('sgm_sync');
    const cleanQuery = params.toString();
    const cleanUrl = `${window.location.pathname}${cleanQuery ? `?${cleanQuery}` : ''}${window.location.hash}`;
    window.history.replaceState({}, '', cleanUrl);

    if (sessionParam) {
      const [sessionId, accessToken] = sessionParam.split('.');
      if (!sessionId || !accessToken) {
        dispatch({
          type: 'RESOLVE_URL_QR_IMPORT',
          snapshot: null,
          error: 'El enlace de sesión QR es inválido o está incompleto.',
        });
        return;
      }
      void fetchTransferPackageFromSession(sessionId, accessToken).then((res) => {
        if (res.ok) {
          dispatch({
            type: 'RESOLVE_URL_QR_IMPORT',
            snapshot: res.snapshot,
            error: null,
          });
        } else {
          dispatch({
            type: 'RESOLVE_URL_QR_IMPORT',
            snapshot: null,
            error: res.error,
          });
        }
      });
      return;
    }

    if (syncParam) {
      void decodeTagAndData(syncParam).then((decoded) => {
        if (decoded.kind === 'complete') {
          dispatch({
            type: 'RESOLVE_URL_QR_IMPORT',
            snapshot: decoded.snapshot,
            error: null,
          });
        } else {
          dispatch({
            type: 'RESOLVE_URL_QR_IMPORT',
            snapshot: null,
            error:
              decoded.kind === 'invalid'
                ? decoded.error
                : 'El enlace de sincronización QR está incompleto.',
          });
        }
      });
    }
  }, []);

  const getLatestOrderState = useCallback((otCode: string) => {
    return latestFieldMapRef.current[otCode];
  }, []);

  const patchOrderState = useCallback(
    (otCode: string, patch: OrderStatePatchFn) => {
      const nowIso = new Date().toISOString();
      const prevEntry = latestFieldMapRef.current[otCode];
      const nextOrderState = computeEnrichedOrderState(prevEntry, patch, nowIso);
      latestFieldMapRef.current = {
        ...latestFieldMapRef.current,
        [otCode]: nextOrderState,
      };
      dispatch({ type: 'PATCH_ORDER', otCode, patch, nowIso });
      return { prevEntry, nextOrderState };
    },
    []
  );

  const assignToDailyPlan = useCallback(
    (
      workOrders: WorkOrder[],
      otCode: string,
      dateYmd: string,
      targetIndex?: number
    ) => {
      dispatch({
        type: 'DAILY_PLAN_ASSIGN',
        workOrders,
        otCode,
        dateYmd,
        targetIndex,
        nowIso: new Date().toISOString(),
      });
    },
    []
  );

  const removeFromDailyPlan = useCallback(
    (workOrders: WorkOrder[], otCode: string) => {
      dispatch({
        type: 'DAILY_PLAN_REMOVE',
        workOrders,
        otCode,
        nowIso: new Date().toISOString(),
      });
    },
    []
  );

  const reorderDailyPlan = useCallback(
    (dateYmd: string, orderedOtCodes: string[]) => {
      dispatch({
        type: 'DAILY_PLAN_REORDER',
        dateYmd,
        orderedOtCodes,
        nowIso: new Date().toISOString(),
      });
    },
    []
  );

  const autoPopulateDailyPlan = useCallback(
    (workOrders: WorkOrder[], dateYmd: string, isProgramStarted: boolean) => {
      const nowDate = new Date();
      dispatch({
        type: 'DAILY_PLAN_AUTO_POPULATE',
        workOrders,
        dateYmd,
        isProgramStarted,
        nowIso: nowDate.toISOString(),
        nowDate,
      });
    },
    []
  );

  const clearDailyPlanForDate = useCallback((dateYmd: string) => {
    dispatch({
      type: 'DAILY_PLAN_CLEAR_DATE',
      dateYmd,
      nowIso: new Date().toISOString(),
    });
  }, []);

  const applyOptimizedDailyRoute = useCallback(
    (
      workOrders: WorkOrder[],
      dateYmd: string,
      orderedPendingOtCodes: string[]
    ) => {
      dispatch({
        type: 'DAILY_PLAN_APPLY_OPTIMIZED',
        workOrders,
        dateYmd,
        orderedPendingOtCodes,
        nowIso: new Date().toISOString(),
      });
    },
    []
  );

  const mergeFieldStateMap = useCallback(
    (incomingMap: FieldStateMap, incomingUpdatedAt?: string | null) => {
      dispatch({
        type: 'MERGE_FIELD_STATE_MAP',
        incomingMap,
        incomingUpdatedAt,
        nowMs: Date.now(),
      });
    },
    []
  );

  const replaceFieldStateMap = useCallback((nextMap: FieldStateMap) => {
    dispatch({
      type: 'REPLACE_FIELD_STATE_MAP',
      fieldStateMap: nextMap,
      nowMs: Date.now(),
    });
  }, []);

  const resetFieldStateToZero = useCallback(() => {
    const zeroMeta = resetFieldStateStorageToZero();
    latestFieldMapRef.current = {};
    dispatch({
      type: 'RESET_FIELD_STATE_TO_ZERO',
      meta: zeroMeta,
      nowMs: Date.now(),
    });
  }, []);

  const manualSyncVerify = useCallback(() => {
    dispatch({ type: 'PERSISTENCE_STARTED' });
    const latest = latestStateRef.current;
    const nextMeta = persistFieldStateAtomically(
      latest.fieldStateMap,
      latest.syncMeta.revision
    );
    dispatch({
      type: 'PERSISTENCE_COMMITTED',
      meta: nextMeta,
      nowMs: Date.now(),
    });
  }, []);

  const setInnerPopupOpen = useCallback((isOpen: boolean) => {
    dispatch({ type: 'SET_INNER_POPUP_OPEN', isOpen });
  }, []);

  const setActiveModule = useCallback(
    (
      moduleId: ModuleId | null,
      planningTab?: PlanningSubTab,
      procurementTab?: ProcurementSubTab
    ) => {
      dispatch({ type: 'SET_ACTIVE_MODULE', moduleId, planningTab, procurementTab });
    },
    []
  );

  const setPlanningInitialTab = useCallback((tab: PlanningSubTab) => {
    dispatch({ type: 'SET_PLANNING_INITIAL_TAB', tab });
  }, []);

  const setProcurementInitialTab = useCallback((tab: ProcurementSubTab) => {
    dispatch({ type: 'SET_PROCUREMENT_INITIAL_TAB', tab });
  }, []);

  const setCommRoomId = useCallback((roomId: string) => {
    dispatch({ type: 'SET_COMM_ROOM_ID', roomId });
  }, []);

  const setSystemPanelOpen = useCallback((isOpen: boolean) => {
    dispatch({ type: 'SET_SYSTEM_PANEL_OPEN', isOpen });
  }, []);

  const toggleSystemPanel = useCallback(() => {
    dispatch({ type: 'TOGGLE_SYSTEM_PANEL' });
  }, []);

  const toggleShowAllExpiring48h = useCallback(() => {
    dispatch({ type: 'TOGGLE_SHOW_ALL_EXPIRING_48H' });
  }, []);

  const clearPendingQrImport = useCallback(() => {
    dispatch({ type: 'CLEAR_PENDING_QR_IMPORT' });
  }, []);

  const openOrderDetail = useCallback(
    (archetype: ActivityArchetype, tank: TankId) => {
      dispatch({ type: 'OPEN_ORDER_DETAIL', archetype, tank });
    },
    []
  );

  const setOrderDetailTank = useCallback((tank: TankId) => {
    dispatch({ type: 'SET_ORDER_DETAIL_TANK', tank });
  }, []);

  const openAddActivity = useCallback(
    (defaultModality: Modality = 'Preventivo') => {
      dispatch({ type: 'OPEN_ADD_ACTIVITY', defaultModality });
    },
    []
  );

  const openGuidedExecution = useCallback((initialOtCode?: string) => {
    dispatch({ type: 'OPEN_GUIDED_EXECUTION', initialOtCode });
  }, []);

  const openQrSync = useCallback(
    (initialTab: 'generar' | 'escanear' = 'generar') => {
      dispatch({ type: 'OPEN_QR_SYNC', initialTab });
    },
    []
  );

  const openApi653Calculator = useCallback(
    (target?: Api653CalculatorContextTarget) => {
      dispatch({ type: 'OPEN_API653_CALCULATOR', target });
    },
    []
  );

  const openTankDimensionsStudio = useCallback((initialTank?: StudioAssetId) => {
    dispatch({ type: 'OPEN_TANK_DIMENSIONS_STUDIO', initialTank });
  }, []);

  const openSimpleModal = useCallback((kind: SimpleSecondaryModalKind) => {
    dispatch({ type: 'OPEN_SIMPLE_MODAL', kind });
  }, []);

  const openDevicePrint = useCallback(
    (
      reportType: DevicePrintReportType,
      options?: {
        monthKey?: string;
        realHhOverrides?: RealHhOverrideMap;
        otCode?: string;
      }
    ) => {
      dispatch({
        type: 'OPEN_DEVICE_PRINT',
        reportType,
        monthKey: options?.monthKey,
        realHhOverrides: options?.realHhOverrides,
        otCode: options?.otCode,
      });
    },
    []
  );

  const closeModal = useCallback(() => {
    dispatch({ type: 'CLOSE_MODAL' });
  }, []);

  const launchGtecToFormats = useCallback(
    (target: Omit<GtecFormatLaunchTarget, 'autoApplyKey'>) => {
      dispatch({
        type: 'LAUNCH_GTEC_FORMATS',
        target: { ...target, autoApplyKey: Date.now() },
      });
    },
    []
  );

  const clearGtecFormatLaunch = useCallback(() => {
    dispatch({ type: 'CLEAR_GTEC_FORMATS' });
  }, []);

  const launchGtecToTestigos = useCallback(
    (target: Omit<GtecTestigoLaunchTarget, 'launchKey'>) => {
      dispatch({
        type: 'LAUNCH_GTEC_TESTIGOS',
        target: { ...target, launchKey: Date.now() },
      });
    },
    []
  );

  const clearGtecTestigoLaunch = useCallback(() => {
    dispatch({ type: 'CLEAR_GTEC_TESTIGOS' });
  }, []);

  const value = useMemo<SgmWorkspaceContextValue>(
    () => ({
      fieldStateMap: state.fieldStateMap,
      syncMeta: state.syncMeta,
      syncClockNow: state.syncClockNow,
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
      modal: state.modal,
      isAnyModalOpen: state.modal.kind !== 'none',
      innerPopupOpen: state.innerPopupOpen,
      activeModule: state.activeModule,
      planningInitialTab: state.planningInitialTab,
      procurementInitialTab: state.procurementInitialTab,
      commRoomId: state.commRoomId,
      isSystemPanelOpen: state.isSystemPanelOpen,
      showAllExpiring48h: state.showAllExpiring48h,
      pendingQrSyncSnapshot: state.pendingQrSyncSnapshot,
      pendingQrImportError: state.pendingQrImportError,
      setInnerPopupOpen,
      setActiveModule,
      setPlanningInitialTab,
      setProcurementInitialTab,
      setCommRoomId,
      setSystemPanelOpen,
      toggleSystemPanel,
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
      gtecFormatLaunch: state.gtecFormatLaunch,
      gtecTestigoLaunch: state.gtecTestigoLaunch,
      launchGtecToFormats,
      clearGtecFormatLaunch,
      launchGtecToTestigos,
      clearGtecTestigoLaunch,
    }),
    [
      state.fieldStateMap,
      state.syncMeta,
      state.syncClockNow,
      state.modal,
      state.innerPopupOpen,
      state.activeModule,
      state.planningInitialTab,
      state.procurementInitialTab,
      state.commRoomId,
      state.isSystemPanelOpen,
      state.showAllExpiring48h,
      state.pendingQrSyncSnapshot,
      state.pendingQrImportError,
      state.gtecFormatLaunch,
      state.gtecTestigoLaunch,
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
      setInnerPopupOpen,
      setActiveModule,
      setPlanningInitialTab,
      setProcurementInitialTab,
      setCommRoomId,
      setSystemPanelOpen,
      toggleSystemPanel,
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
      launchGtecToFormats,
      clearGtecFormatLaunch,
      launchGtecToTestigos,
      clearGtecTestigoLaunch,
    ]
  );

  return (
    <SgmWorkspaceContext.Provider value={value}>
      {children}
    </SgmWorkspaceContext.Provider>
  );
}

export function useSgmWorkspace(): SgmWorkspaceContextValue {
  const ctx = useContext(SgmWorkspaceContext);
  if (!ctx) {
    throw new Error('useSgmWorkspace debe utilizarse dentro de SgmWorkspaceProvider');
  }
  return ctx;
}
