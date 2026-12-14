import { TankId, WorkOrder } from '../data/activitiesData';
import { FieldStateMap, OrderFieldState, getOrderStatus } from '../types/fieldState';
import { emitLocalStoreChanged } from './cloudSyncBus';

export type ConsumableCategory = 'Electrodos' | 'Discos de Desbaste' | 'Químicos';

export interface CriticalConsumableDef {
  id: string;
  code: string;
  name: string;
  category: ConsumableCategory;
  unit: string;
  linkedOcCode: string;
  linkedOcItemId: string;
  phases: string[];
  defaultInitialStock: number;
  defaultReorderPoint: number;
  defaultMaxStock: number;
  recommendedOrderQty: number;
  dailyBurnHint: number;
  leadTimeDays: number;
  keywords: RegExp[];
}

export interface ConsumableInventoryOverride {
  initialStock: number;
  reorderPoint: number;
  maxStock?: number;
  receivedRestock: number;
  stockInitialized?: boolean;
}

export interface DailyConsumptionLogEntry {
  id: string;
  dateYmd: string;
  tank: TankId;
  otCode: string;
  consumableId: string;
  quantity: number;
  operator: string;
  note: string;
  createdAt: string;
}

export type SuggestedOrderUrgency =
  | 'Inmediato'
  | 'Próximo'
  | 'Planificado'
  | 'Sin Consumo 30d';

export interface EvaluatedConsumableStatus {
  def: CriticalConsumableDef;
  initialStock: number;
  receivedRestock: number;
  reorderPoint: number;
  maxStock: number;
  logbookConsumed: number;
  otFieldConsumed: number;
  totalConsumed: number;
  currentStock: number;
  avgDailyBurn: number;
  last30DaysConsumed: number;
  avgDailyBurn30d: number;
  todayBurn: number;
  daysOfCover: number | null;
  daysOfCover30d: number | null;
  leadTimeDays: number;
  safetyBufferDays: number;
  stockoutDateYmd: string | null;
  suggestedOrderDateYmd: string | null;
  daysUntilSuggestedOrder: number | null;
  suggestedOrderQty: number;
  suggestedOrderUrgency: SuggestedOrderUrgency;
  isBelowReorderPoint: boolean;
  isNearReorderPoint: boolean;
  isAboveMaxStock: boolean;
  stockInitialized: boolean;
  excessAboveMaxQty: number;
  deficitQty: number;
  stockPctOfInitial: number;
  lastLogDate?: string;
}

export interface ReplenishmentOrderRecord {
  id: string;
  ocCode: string;
  consumableId: string;
  consumableCode: string;
  consumableName: string;
  unit: string;
  orderedQty: number;
  avgDailyBurn30d: number;
  suggestedOrderDateYmd: string;
  stockoutDateYmd: string | null;
  status: 'Emitida' | 'Recibida';
  createdAt: string;
  receivedAt?: string;
}

export const CONSUMABLES_CONFIG_STORAGE_KEY = 'sgm_api653_consumables_cfg_v2';
export const CONSUMABLES_LOGBOOK_STORAGE_KEY = 'sgm_api653_bitacora_consumo_v1';
export const REPLENISHMENT_ORDERS_STORAGE_KEY = 'sgm_api653_replenishment_orders_v1';

export const CRITICAL_CONSUMABLES: CriticalConsumableDef[] = [
  {
    id: 'CONS-E7018',
    code: 'MAT-EL-7018',
    name: 'Electrodos AWS E7018 (3/32" y 1/8") Bajo Hidrógeno',
    category: 'Electrodos',
    unit: 'kg',
    linkedOcCode: 'OC-653-F03-M02',
    linkedOcItemId: 'OC-MAT-FASE_III-2',
    phases: ['FASE_III'],
    defaultInitialStock: 0,
    defaultReorderPoint: 120,
    defaultMaxStock: 380,
    recommendedOrderQty: 180,
    dailyBurnHint: 28,
    leadTimeDays: 7,
    keywords: [/e[\s-]?7018/i, /electrodo[s]?\s*bajo\s*hidr/i],
  },
  {
    id: 'CONS-E6010',
    code: 'MAT-EL-6010',
    name: 'Electrodos AWS E6010 (1/8") Celulósico Pase Raíz',
    category: 'Electrodos',
    unit: 'kg',
    linkedOcCode: 'OC-653-F03-M02',
    linkedOcItemId: 'OC-MAT-FASE_III-2',
    phases: ['FASE_III'],
    defaultInitialStock: 0,
    defaultReorderPoint: 75,
    defaultMaxStock: 220,
    recommendedOrderQty: 100,
    dailyBurnHint: 14,
    leadTimeDays: 7,
    keywords: [/e[\s-]?6010/i, /celul[oó]sico/i],
  },
  {
    id: 'CONS-DISCO-DESB',
    code: 'MAT-AB-D700',
    name: 'Discos de Desbaste 7" y 4½" Óxido de Aluminio',
    category: 'Discos de Desbaste',
    unit: 'unid',
    linkedOcCode: 'OC-653-F03-M03',
    linkedOcItemId: 'OC-MAT-FASE_III-3',
    phases: ['FASE_III', 'FASE_II'],
    defaultInitialStock: 0,
    defaultReorderPoint: 95,
    defaultMaxStock: 310,
    recommendedOrderQty: 150,
    dailyBurnHint: 26,
    leadTimeDays: 5,
    keywords: [/disco[s]?\s*(de\s*)?desbaste/i, /esmeril/i],
  },
  {
    id: 'CONS-DISCO-CORT',
    code: 'MAT-AB-C450',
    name: 'Discos de Corte Extrafinos 7"/4½" y Grata Circular',
    category: 'Discos de Desbaste',
    unit: 'unid',
    linkedOcCode: 'OC-653-F03-M03',
    linkedOcItemId: 'OC-MAT-FASE_III-3',
    phases: ['FASE_III', 'FASE_II'],
    defaultInitialStock: 0,
    defaultReorderPoint: 80,
    defaultMaxStock: 260,
    recommendedOrderQty: 120,
    dailyBurnHint: 18,
    leadTimeDays: 5,
    keywords: [/disco[s]?\s*(de\s*)?corte/i, /grata/i],
  },
  {
    id: 'CONS-DESENG',
    code: 'MAT-QM-DESG',
    name: 'Desengrasante Biodegradable Industrial & Solución Jabonosa',
    category: 'Químicos',
    unit: 'L',
    linkedOcCode: 'OC-653-F01-M04',
    linkedOcItemId: 'OC-MAT-FASE_I-4',
    phases: ['FASE_I', 'FASE_VI'],
    defaultInitialStock: 0,
    defaultReorderPoint: 130,
    defaultMaxStock: 420,
    recommendedOrderQty: 200,
    dailyBurnHint: 35,
    leadTimeDays: 5,
    keywords: [/desengrasante/i, /jabonosa/i],
  },
  {
    id: 'CONS-TINTES',
    code: 'MAT-QM-NDT3',
    name: 'Kit Químico Tintes Penetrantes PT & Partículas MT',
    category: 'Químicos',
    unit: 'kits',
    linkedOcCode: 'OC-653-F02-M03',
    linkedOcItemId: 'OC-MAT-FASE_II-3',
    phases: ['FASE_II'],
    defaultInitialStock: 0,
    defaultReorderPoint: 14,
    defaultMaxStock: 48,
    recommendedOrderQty: 20,
    dailyBurnHint: 3,
    leadTimeDays: 7,
    keywords: [/tinte[s]?\s*penetrante/i, /part[ií]cula[s]?\s*magn/i, /kit\s*pt/i],
  },
  {
    id: 'CONS-EPOX',
    code: 'MAT-QM-EPOX',
    name: 'Imprimante Epóxico Rico en Zinc / Fenólico (Kit A+B)',
    category: 'Químicos',
    unit: 'gal',
    linkedOcCode: 'OC-653-F05-M02',
    linkedOcItemId: 'OC-MAT-FASE_V-2',
    phases: ['FASE_V'],
    defaultInitialStock: 0,
    defaultReorderPoint: 75,
    defaultMaxStock: 240,
    recommendedOrderQty: 100,
    dailyBurnHint: 18,
    leadTimeDays: 7,
    keywords: [/ep[oó]xico/i, /imprimante/i, /poliuretano/i],
  },
  {
    id: 'CONS-THINNER',
    code: 'MAT-QM-THIN',
    name: 'Solvente Industrial (Thinner Epóxico / Poliuretano)',
    category: 'Químicos',
    unit: 'L',
    linkedOcCode: 'OC-653-F05-M04',
    linkedOcItemId: 'OC-MAT-FASE_V-4',
    phases: ['FASE_V'],
    defaultInitialStock: 0,
    defaultReorderPoint: 120,
    defaultMaxStock: 380,
    recommendedOrderQty: 160,
    dailyBurnHint: 28,
    leadTimeDays: 5,
    keywords: [/thinner/i, /solvente/i],
  },
];

function getLocalYmdWithOffset(offsetDays: number): string {
  const d = new Date(Date.now() + offsetDays * 86400000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDaysToYmdSafe(ymd: string, offsetDays: number): string {
  const parts = ymd.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return getLocalYmdWithOffset(offsetDays);
  }
  const utc = Date.UTC(parts[0], parts[1] - 1, parts[2]) + offsetDays * 86400000;
  const dt = new Date(utc);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    dt.getUTCDate()
  ).padStart(2, '0')}`;
}

function diffDaysYmdSafe(fromYmd: string, toYmd: string): number {
  const a = fromYmd.split('-').map(Number);
  const b = toYmd.split('-').map(Number);
  if (a.length !== 3 || b.length !== 3) return 0;
  const tA = Date.UTC(a[0], a[1] - 1, a[2]);
  const tB = Date.UTC(b[0], b[1] - 1, b[2]);
  return Math.round((tB - tA) / 86400000);
}

export function createDefaultConsumablesConfig(): Record<string, ConsumableInventoryOverride> {
  const cfg: Record<string, ConsumableInventoryOverride> = {};
  CRITICAL_CONSUMABLES.forEach((item) => {
    cfg[item.id] = {
      initialStock: 0,
      reorderPoint: item.defaultReorderPoint,
      maxStock: item.defaultMaxStock,
      receivedRestock: 0,
      stockInitialized: false,
    };
  });
  return cfg;
}

export function loadReplenishmentOrders(): ReplenishmentOrderRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(REPLENISHMENT_ORDERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as ReplenishmentOrderRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveReplenishmentOrders(orders: ReplenishmentOrderRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(REPLENISHMENT_ORDERS_STORAGE_KEY, JSON.stringify(orders));
    emitLocalStoreChanged('replenishment_orders');
  } catch {
    // Ignore storage errors
  }
}

export function resetReplenishmentOrdersToZero(): void {
  saveReplenishmentOrders([]);
}

export function resetConsumablesStorageToZero(): {
  config: Record<string, ConsumableInventoryOverride>;
  logs: DailyConsumptionLogEntry[];
} {
  const defaults = createDefaultConsumablesConfig();
  saveConsumablesConfig(defaults);
  saveBitacoraConsumptionLogs([]);
  resetReplenishmentOrdersToZero();
  resetMaterialReceiptLogsToZero();
  return { config: defaults, logs: [] };
}

export function loadConsumablesConfig(): Record<string, ConsumableInventoryOverride> {
  const defaults = createDefaultConsumablesConfig();
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(CONSUMABLES_CONFIG_STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(CONSUMABLES_CONFIG_STORAGE_KEY, JSON.stringify(defaults));
      return defaults;
    }
    const parsed = JSON.parse(raw) as Record<string, Partial<ConsumableInventoryOverride>>;
    const merged: Record<string, ConsumableInventoryOverride> = { ...defaults };
    for (const item of CRITICAL_CONSUMABLES) {
      const ov = parsed?.[item.id];
      if (ov) {
        const initVal = Number.isFinite(Number(ov.initialStock))
          ? Math.max(0, Number(ov.initialStock))
          : 0;
        const restockVal = Number.isFinite(Number(ov.receivedRestock))
          ? Math.max(0, Number(ov.receivedRestock))
          : 0;
        merged[item.id] = {
          initialStock: initVal,
          reorderPoint: Number.isFinite(Number(ov.reorderPoint))
            ? Math.max(0, Number(ov.reorderPoint))
            : item.defaultReorderPoint,
          maxStock: Number.isFinite(Number(ov.maxStock))
            ? Math.max(1, Number(ov.maxStock))
            : item.defaultMaxStock,
          receivedRestock: restockVal,
          stockInitialized:
            typeof ov.stockInitialized === 'boolean'
              ? ov.stockInitialized
              : initVal > 0 || restockVal > 0,
        };
      }
    }
    return merged;
  } catch {
    return defaults;
  }
}

export function saveConsumablesConfig(
  cfg: Record<string, ConsumableInventoryOverride>
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CONSUMABLES_CONFIG_STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // Ignore storage errors
  }
}

export function loadBitacoraConsumptionLogs(): DailyConsumptionLogEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CONSUMABLES_LOGBOOK_STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(CONSUMABLES_LOGBOOK_STORAGE_KEY, JSON.stringify([]));
      return [];
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const cleaned = (parsed as DailyConsumptionLogEntry[]).filter(
      (entry) => entry && typeof entry.id === 'string' && !entry.id.startsWith('log-seed-')
    );
    if (cleaned.length !== parsed.length) {
      window.localStorage.setItem(CONSUMABLES_LOGBOOK_STORAGE_KEY, JSON.stringify(cleaned));
    }
    return cleaned;
  } catch {
    return [];
  }
}

export function saveBitacoraConsumptionLogs(entries: DailyConsumptionLogEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CONSUMABLES_LOGBOOK_STORAGE_KEY, JSON.stringify(entries));
    emitLocalStoreChanged('consumable_logs');
  } catch {
    // Ignore storage errors
  }
}

/**
 * Extracts explicit consumption quantities written inside OT field bitácora notes
 * (e.g., "consumo 15 kg E7018" or "20 discos de desbaste") as well as progress-based
 * burn when an OT has checked steps or logged HH without manual bitacora entries.
 */
function parseExplicitConsumableNoteQty(notes: string, def: CriticalConsumableDef): number {
  if (!notes.trim()) return 0;
  let total = 0;
  const lines = notes.split(/\r?\n|;/);
  for (const line of lines) {
    if (!def.keywords.some((rx) => rx.test(line))) continue;
    const match = line.match(
      /(\d+(?:[.,]\d+)?)\s*(?:kg|unid(?:ades)?|pza[s]?|gal(?:ones)?|l|litros?|kits?)?/i
    );
    if (match && match[1]) {
      const val = Number(match[1].replace(',', '.'));
      if (Number.isFinite(val) && val > 0 && val < 5000) {
        total += val;
      }
    }
  }
  return total;
}

function estimateOtFieldConsumption(
  def: CriticalConsumableDef,
  workOrders: WorkOrder[],
  fieldStateMap: FieldStateMap,
  windowStartYmd?: string,
  windowEndYmd?: string
): { totalQty: number; windowDates: string[] } {
  let qty = 0;
  const windowDates: string[] = [];
  for (const wo of workOrders) {
    if (!def.phases.includes(wo.phaseId)) continue;
    const st: OrderFieldState | undefined = fieldStateMap[wo.otCode];
    if (!st) continue;

    const noteQty = parseExplicitConsumableNoteQty(st.notes ?? '', def);
    const status = getOrderStatus(st);
    let otQty = 0;
    if (noteQty > 0) {
      otQty = noteQty;
    } else if (status !== 'Programada') {
      const hhFactor =
        typeof st.executedHh === 'number' && st.executedHh > 0
          ? Math.min(1.5, st.executedHh / Math.max(1, wo.hh))
          : status === 'Completada'
            ? 0.45
            : 0.2;
      otQty = Math.round(def.dailyBurnHint * 0.35 * hhFactor * 10) / 10;
    }

    if (otQty <= 0) continue;

    const refYmd = st.updatedAt ? st.updatedAt.slice(0, 10) : wo.startDate;
    if (windowStartYmd && windowEndYmd) {
      if (refYmd >= windowStartYmd && refYmd <= windowEndYmd) {
        qty += otQty;
        windowDates.push(refYmd);
      }
    } else {
      qty += otQty;
      windowDates.push(refYmd);
    }
  }
  return { totalQty: Math.round(qty * 10) / 10, windowDates };
}

function roundOrderQuantity(rawQty: number, unit: string): number {
  if (rawQty <= 0) return 0;
  if (unit === 'kits') return Math.max(1, Math.ceil(rawQty));
  if (rawQty <= 20) return Math.ceil(rawQty);
  return Math.ceil(rawQty / 5) * 5;
}

export function evaluateConsumablesInventory(params: {
  configMap: Record<string, ConsumableInventoryOverride>;
  logEntries: DailyConsumptionLogEntry[];
  workOrders: WorkOrder[];
  fieldStateMap: FieldStateMap;
  todayYmd?: string;
}): {
  items: EvaluatedConsumableStatus[];
  belowReorderItems: EvaluatedConsumableStatus[];
  nearReorderItems: EvaluatedConsumableStatus[];
  aboveMaxItems: EvaluatedConsumableStatus[];
  uninitializedItems: EvaluatedConsumableStatus[];
  belowByOcItemId: Map<string, EvaluatedConsumableStatus[]>;
} {
  const { configMap, logEntries, workOrders, fieldStateMap, todayYmd = getLocalYmdWithOffset(0) } =
    params;

  const windowStart30d = addDaysToYmdSafe(todayYmd, -29);
  const safetyBufferDays = 3;

  const items: EvaluatedConsumableStatus[] = CRITICAL_CONSUMABLES.map((def) => {
    const cfg = configMap[def.id] ?? {
      initialStock: 0,
      reorderPoint: def.defaultReorderPoint,
      maxStock: def.defaultMaxStock,
      receivedRestock: 0,
      stockInitialized: false,
    };
    const resolvedMaxStock =
      typeof cfg.maxStock === 'number' && Number.isFinite(cfg.maxStock) && cfg.maxStock > 0
        ? cfg.maxStock
        : def.defaultMaxStock;

    const itemLogs = logEntries.filter((e) => e.consumableId === def.id);
    const logbookConsumed =
      Math.round(itemLogs.reduce((sum, e) => sum + Math.max(0, e.quantity), 0) * 10) / 10;
    const otAllEval = estimateOtFieldConsumption(def, workOrders, fieldStateMap);
    const otFieldConsumed = otAllEval.totalQty;
    const totalConsumed = Math.round((logbookConsumed + otFieldConsumed) * 10) / 10;
    const currentStock = Math.max(
      0,
      Math.round((cfg.initialStock + cfg.receivedRestock - totalConsumed) * 10) / 10
    );

    const stockInitialized =
      Boolean(cfg.stockInitialized) ||
      cfg.initialStock > 0 ||
      cfg.receivedRestock > 0 ||
      totalConsumed > 0;

    const uniqueDates = new Set(itemLogs.map((l) => l.dateYmd));
    const avgDailyBurn =
      uniqueDates.size > 0
        ? Math.round((totalConsumed / uniqueDates.size) * 10) / 10
        : otFieldConsumed > 0
          ? Math.round(otFieldConsumed * 10) / 10
          : 0;

    // 30-day rolling consumption window [todayYmd - 29d .. todayYmd]
    const logsLast30 = itemLogs.filter(
      (l) => l.dateYmd >= windowStart30d && l.dateYmd <= todayYmd
    );
    const logs30Qty = logsLast30.reduce((sum, e) => sum + Math.max(0, e.quantity), 0);
    const ot30Eval = estimateOtFieldConsumption(
      def,
      workOrders,
      fieldStateMap,
      windowStart30d,
      todayYmd
    );
    const last30DaysConsumed = Math.round((logs30Qty + ot30Eval.totalQty) * 10) / 10;

    const allWindowDates = [
      ...logsLast30.map((l) => l.dateYmd),
      ...ot30Eval.windowDates,
    ].sort();
    const earliest30dDate = allWindowDates[0];
    const observedSpanDays30d =
      earliest30dDate !== undefined
        ? Math.min(30, Math.max(1, diffDaysYmdSafe(earliest30dDate, todayYmd) + 1))
        : 0;

    const avgDailyBurn30d =
      last30DaysConsumed > 0 && observedSpanDays30d > 0
        ? Math.round((last30DaysConsumed / observedSpanDays30d) * 10) / 10
        : 0;

    const todayBurn =
      Math.round(
        itemLogs
          .filter((l) => l.dateYmd === todayYmd)
          .reduce((sum, e) => sum + Math.max(0, e.quantity), 0) * 10
      ) / 10;

    const effectiveDailyBurn = avgDailyBurn > 0 ? avgDailyBurn : def.dailyBurnHint;
    const daysOfCover =
      stockInitialized && effectiveDailyBurn > 0
        ? Math.round((currentStock / effectiveDailyBurn) * 10) / 10
        : null;

    const isBelowReorderPoint = stockInitialized && currentStock <= cfg.reorderPoint;
    const isNearReorderPoint =
      stockInitialized && !isBelowReorderPoint && currentStock <= cfg.reorderPoint * 1.25;
    const isAboveMaxStock = stockInitialized && currentStock > resolvedMaxStock;
    const excessAboveMaxQty = isAboveMaxStock
      ? Math.round((currentStock - resolvedMaxStock) * 10) / 10
      : 0;
    const deficitQty = isBelowReorderPoint
      ? Math.max(0, Math.round((cfg.reorderPoint - currentStock) * 10) / 10)
      : 0;

    // Auto-replenishment suggestion strictly driven by 30-day rolling consumption rate
    const leadTimeDays = def.leadTimeDays;
    let daysOfCover30d: number | null = null;
    let stockoutDateYmd: string | null = null;
    let suggestedOrderDateYmd: string | null = null;
    let daysUntilSuggestedOrder: number | null = null;
    let suggestedOrderQty = 0;
    let suggestedOrderUrgency: SuggestedOrderUrgency = 'Sin Consumo 30d';

    if (avgDailyBurn30d > 0) {
      daysOfCover30d = Math.round((currentStock / avgDailyBurn30d) * 10) / 10;
      const wholeDaysCover = Math.floor(daysOfCover30d);
      stockoutDateYmd = addDaysToYmdSafe(todayYmd, wholeDaysCover);
      const rawDaysUntilOrder = wholeDaysCover - leadTimeDays - safetyBufferDays;
      daysUntilSuggestedOrder = Math.max(0, rawDaysUntilOrder);
      suggestedOrderDateYmd =
        isBelowReorderPoint || rawDaysUntilOrder <= 0
          ? todayYmd
          : addDaysToYmdSafe(todayYmd, rawDaysUntilOrder);

      // Suggested qty: cover next 30 days + supplier lead time + safety buffer - currentStock
      const targetCycleStock =
        avgDailyBurn30d * (30 + leadTimeDays + safetyBufferDays);
      const netNeeded = Math.max(0, targetCycleStock - currentStock);
      const minimumRestock =
        isBelowReorderPoint || rawDaysUntilOrder <= 7
          ? Math.max(netNeeded, avgDailyBurn30d * 15, deficitQty)
          : netNeeded;
      suggestedOrderQty = roundOrderQuantity(minimumRestock, def.unit);

      if (isBelowReorderPoint || rawDaysUntilOrder <= 0) {
        suggestedOrderUrgency = 'Inmediato';
      } else if (rawDaysUntilOrder <= 7) {
        suggestedOrderUrgency = 'Próximo';
      } else {
        suggestedOrderUrgency = 'Planificado';
      }
    } else if (isBelowReorderPoint) {
      suggestedOrderDateYmd = todayYmd;
      daysUntilSuggestedOrder = 0;
      suggestedOrderQty = roundOrderQuantity(
        Math.max(deficitQty, def.recommendedOrderQty),
        def.unit
      );
      suggestedOrderUrgency = 'Inmediato';
    }

    const denominator = Math.max(1, resolvedMaxStock, cfg.initialStock + cfg.receivedRestock);
    const stockPctOfInitial = Math.min(100, Math.round((currentStock / denominator) * 100));

    const sortedDates = [...itemLogs].sort((a, b) => b.dateYmd.localeCompare(a.dateYmd));

    return {
      def,
      initialStock: cfg.initialStock,
      receivedRestock: cfg.receivedRestock,
      reorderPoint: cfg.reorderPoint,
      maxStock: resolvedMaxStock,
      logbookConsumed,
      otFieldConsumed,
      totalConsumed,
      currentStock,
      avgDailyBurn,
      last30DaysConsumed,
      avgDailyBurn30d,
      todayBurn,
      daysOfCover,
      daysOfCover30d,
      leadTimeDays,
      safetyBufferDays,
      stockoutDateYmd,
      suggestedOrderDateYmd,
      daysUntilSuggestedOrder,
      suggestedOrderQty,
      suggestedOrderUrgency,
      isBelowReorderPoint,
      isNearReorderPoint,
      isAboveMaxStock,
      stockInitialized,
      excessAboveMaxQty,
      deficitQty,
      stockPctOfInitial,
      lastLogDate: sortedDates[0]?.dateYmd,
    };
  });

  const belowReorderItems = items.filter((i) => i.isBelowReorderPoint);
  const nearReorderItems = items.filter((i) => i.isNearReorderPoint);
  const aboveMaxItems = items.filter((i) => i.isAboveMaxStock);
  const uninitializedItems = items.filter((i) => !i.stockInitialized);

  const belowByOcItemId = new Map<string, EvaluatedConsumableStatus[]>();
  belowReorderItems.forEach((entry) => {
    const arr = belowByOcItemId.get(entry.def.linkedOcItemId) ?? [];
    arr.push(entry);
    belowByOcItemId.set(entry.def.linkedOcItemId, arr);
  });

  return {
    items,
    belowReorderItems,
    nearReorderItems,
    aboveMaxItems,
    uninitializedItems,
    belowByOcItemId,
  };
}

/* ============================================================================
 * QR MATERIAL RECEIPT SCANNING & STOCK BOUNDARY VALIDATION (MAX / FALTANTE)
 * ============================================================================ */
export const MATERIAL_RECEIPT_LOGS_STORAGE_KEY = 'sgm_api653_material_receipt_qr_logs_v1';

export interface MaterialReceiptQrPayload {
  rawText: string;
  itemCode: string;
  ocCode?: string;
  receivedQty: number | null;
  expectedQty: number | null;
  lotNumber?: string;
  supplier?: string;
}

export interface MaterialReceiptAlertAssessment {
  alertLevel: 'normal' | 'sobrestock' | 'faltante' | 'mixta';
  isOverMaxStock: boolean;
  excessAboveMaxQty: number;
  hasShortage: boolean;
  shortageVsOrderedQty: number;
  shortageToReorderQty: number;
  previousStock: number;
  newStock: number;
  maxStock: number;
  reorderPoint: number;
  headline: string;
  details: string[];
}

export interface MaterialReceiptScanRecord {
  id: string;
  scannedAt: string;
  rawQrText: string;
  consumableId: string;
  consumableCode: string;
  consumableName: string;
  unit: string;
  ocCode?: string;
  lotNumber?: string;
  receivedQty: number;
  expectedQty: number | null;
  previousStock: number;
  newStock: number;
  alertLevel: MaterialReceiptAlertAssessment['alertLevel'];
  alertHeadline: string;
}

export function loadMaterialReceiptLogs(): MaterialReceiptScanRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(MATERIAL_RECEIPT_LOGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as MaterialReceiptScanRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveMaterialReceiptLogs(records: MaterialReceiptScanRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      MATERIAL_RECEIPT_LOGS_STORAGE_KEY,
      JSON.stringify(records.slice(0, 120))
    );
    emitLocalStoreChanged('material_receipts');
  } catch {
    // Ignore storage errors
  }
}

export function resetMaterialReceiptLogsToZero(): void {
  saveMaterialReceiptLogs([]);
}

function parsePositiveNum(val: unknown): number | null {
  if (val === undefined || val === null || val === '') return null;
  const n = Number(String(val).replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 10) / 10 : null;
}

export function parseMaterialReceiptQrPayload(rawText: string): MaterialReceiptQrPayload {
  const clean = rawText.trim();
  if (!clean) {
    return {
      rawText: '',
      itemCode: '',
      receivedQty: null,
      expectedQty: null,
    };
  }

  // 1. JSON format: { code / itemCode / consumableId, qty / receivedQty, orderedQty / expectedQty, ocCode, lot, supplier }
  if (clean.startsWith('{') && clean.endsWith('}')) {
    try {
      const obj = JSON.parse(clean) as Record<string, unknown>;
      const codeCandidate =
        (typeof obj.code === 'string' && obj.code) ||
        (typeof obj.itemCode === 'string' && obj.itemCode) ||
        (typeof obj.consumableId === 'string' && obj.consumableId) ||
        (typeof obj.material === 'string' && obj.material) ||
        (typeof obj.ocCode === 'string' && obj.ocCode) ||
        '';
      return {
        rawText: clean,
        itemCode: codeCandidate.trim(),
        ocCode:
          typeof obj.ocCode === 'string'
            ? obj.ocCode.trim()
            : typeof obj.oc === 'string'
              ? obj.oc.trim()
              : undefined,
        receivedQty:
          parsePositiveNum(obj.receivedQty) ??
          parsePositiveNum(obj.qty) ??
          parsePositiveNum(obj.quantity) ??
          parsePositiveNum(obj.cantidad),
        expectedQty:
          parsePositiveNum(obj.expectedQty) ??
          parsePositiveNum(obj.orderedQty) ??
          parsePositiveNum(obj.solicitada),
        lotNumber:
          typeof obj.lot === 'string'
            ? obj.lot.trim()
            : typeof obj.lotNumber === 'string'
              ? obj.lotNumber.trim()
              : typeof obj.lote === 'string'
                ? obj.lote.trim()
                : undefined,
        supplier:
          typeof obj.supplier === 'string'
            ? obj.supplier.trim()
            : typeof obj.proveedor === 'string'
              ? obj.proveedor.trim()
              : undefined,
      };
    } catch {
      // Fallback to delimited parser
    }
  }

  // 2. Key-Value pairs separated by ; | & or newlines (e.g. CODE:MAT-EL-7018;QTY:150;ORDERED:180;OC:OC-653-F03-M02)
  if (/[;|\n&]/.test(clean) && /[:=]/.test(clean)) {
    const kv: Record<string, string> = {};
    clean.split(/[;|\n&]+/).forEach((part) => {
      const idx = part.search(/[:=]/);
      if (idx > 0) {
        const k = part.slice(0, idx).trim().toUpperCase();
        const v = part.slice(idx + 1).trim();
        if (k && v) kv[k] = v;
      }
    });
    const codeCandidate =
      kv.CODE || kv.ITEM || kv.ITEMCODE || kv.MAT || kv.MATERIAL || kv.ID || kv.OC || '';
    if (codeCandidate) {
      return {
        rawText: clean,
        itemCode: codeCandidate,
        ocCode: kv.OC || kv.OCCODE || kv.PO,
        receivedQty:
          parsePositiveNum(kv.QTY ?? kv.RECEIVED ?? kv.CANT ?? kv.CANTIDAD ?? kv.RECIBIDO),
        expectedQty:
          parsePositiveNum(kv.ORDERED ?? kv.EXPECTED ?? kv.PEDIDO ?? kv.SOLICITADO),
        lotNumber: kv.LOT || kv.LOTE,
        supplier: kv.SUPPLIER || kv.PROVEEDOR,
      };
    }
  }

  // 3. Pipe/semicolon positional format: MAT-EL-7018|150|OC-653-F03-M02|180|L-2026
  if (clean.includes('|')) {
    const parts = clean.split('|').map((p) => p.trim());
    return {
      rawText: clean,
      itemCode: parts[0] ?? '',
      receivedQty: parts[1] ? parsePositiveNum(parts[1]) : null,
      ocCode: parts[2] || undefined,
      expectedQty: parts[3] ? parsePositiveNum(parts[3]) : null,
      lotNumber: parts[4] || undefined,
    };
  }

  // 4. Plain raw code string (MAT-EL-7018, CONS-E7018, OC-653-F03-M02...)
  return {
    rawText: clean,
    itemCode: clean,
    receivedQty: null,
    expectedQty: null,
  };
}

export function matchCriticalConsumableByQr(
  payload: MaterialReceiptQrPayload,
  replenishmentOrders: ReplenishmentOrderRecord[] = []
): {
  matchedConsumable: CriticalConsumableDef | null;
  matchedReplenishmentOrder: ReplenishmentOrderRecord | null;
} {
  const codeNorm = payload.itemCode.trim().toUpperCase();
  const ocNorm = (payload.ocCode ?? '').trim().toUpperCase();
  const rawUpper = payload.rawText.trim().toUpperCase();

  // Check open replenishment order by OC code first
  const matchedOrder =
    replenishmentOrders.find(
      (o) =>
        o.status === 'Emitida' &&
        ((ocNorm && o.ocCode.toUpperCase() === ocNorm) ||
          (codeNorm && o.ocCode.toUpperCase() === codeNorm))
    ) ?? null;

  if (matchedOrder) {
    const byOrder = CRITICAL_CONSUMABLES.find((c) => c.id === matchedOrder.consumableId) ?? null;
    if (byOrder) {
      return { matchedConsumable: byOrder, matchedReplenishmentOrder: matchedOrder };
    }
  }

  // Exact code or ID match
  const exactMatch =
    CRITICAL_CONSUMABLES.find(
      (c) =>
        c.code.toUpperCase() === codeNorm ||
        c.id.toUpperCase() === codeNorm ||
        c.linkedOcCode.toUpperCase() === codeNorm ||
        (ocNorm && c.linkedOcCode.toUpperCase() === ocNorm)
    ) ?? null;

  if (exactMatch) {
    const openForConsumable =
      replenishmentOrders.find(
        (o) => o.status === 'Emitida' && o.consumableId === exactMatch.id
      ) ?? null;
    return { matchedConsumable: exactMatch, matchedReplenishmentOrder: openForConsumable };
  }

  // Keyword / partial scan fallback
  const keywordMatch =
    CRITICAL_CONSUMABLES.find(
      (c) =>
        rawUpper.includes(c.code.toUpperCase()) ||
        rawUpper.includes(c.id.toUpperCase()) ||
        c.keywords.some((rx) => rx.test(payload.rawText))
    ) ?? null;

  const openForKeyword = keywordMatch
    ? replenishmentOrders.find(
        (o) => o.status === 'Emitida' && o.consumableId === keywordMatch.id
      ) ?? null
    : null;

  return {
    matchedConsumable: keywordMatch,
    matchedReplenishmentOrder: openForKeyword,
  };
}

export function evaluateMaterialReceiptScan(params: {
  currentStatus: EvaluatedConsumableStatus;
  receivedQty: number;
  expectedQty?: number | null;
}): MaterialReceiptAlertAssessment {
  const { currentStatus, receivedQty, expectedQty = null } = params;
  const safeReceived = Math.max(0, Math.round(receivedQty * 10) / 10);
  const previousStock = currentStatus.currentStock;
  const newStock = Math.round((previousStock + safeReceived) * 10) / 10;
  const maxStock = currentStatus.maxStock;
  const reorderPoint = currentStatus.reorderPoint;

  const isOverMaxStock = newStock > maxStock;
  const excessAboveMaxQty = isOverMaxStock
    ? Math.round((newStock - maxStock) * 10) / 10
    : 0;

  const shortageVsOrderedQty =
    expectedQty !== null && expectedQty > safeReceived
      ? Math.round((expectedQty - safeReceived) * 10) / 10
      : 0;
  const shortageToReorderQty =
    newStock <= reorderPoint ? Math.round((reorderPoint - newStock) * 10) / 10 : 0;
  const hasShortage = shortageVsOrderedQty > 0 || newStock <= reorderPoint;

  const alertLevel: MaterialReceiptAlertAssessment['alertLevel'] =
    isOverMaxStock && hasShortage
      ? 'mixta'
      : isOverMaxStock
        ? 'sobrestock'
        : hasShortage
          ? 'faltante'
          : 'normal';

  const details: string[] = [];
  if (isOverMaxStock) {
    details.push(
      `Sobrestock detectado: el inventario actualizado (${newStock} ${currentStatus.def.unit}) supera el stock máximo permitido (${maxStock} ${currentStatus.def.unit}) en +${excessAboveMaxQty} ${currentStatus.def.unit}.`
    );
  }
  if (shortageVsOrderedQty > 0) {
    details.push(
      `Faltante en entrega OC: se recibieron ${safeReceived} ${currentStatus.def.unit} de ${expectedQty} ${currentStatus.def.unit} solicitados (faltante de ${shortageVsOrderedQty} ${currentStatus.def.unit}).`
    );
  }
  if (newStock <= reorderPoint) {
    details.push(
      `Faltante operativo en almacén: tras la recepción (${newStock} ${currentStatus.def.unit}), el stock permanece en/bajo el punto de pedido (${reorderPoint} ${currentStatus.def.unit}).`
    );
  }
  if (details.length === 0) {
    details.push(
      `Recepción conforme dentro de parámetros: stock actualizado de ${previousStock} a ${newStock} ${currentStatus.def.unit} (Rango óptimo: >${reorderPoint} y ≤${maxStock} ${currentStatus.def.unit}).`
    );
  }

  const headline =
    alertLevel === 'mixta'
      ? 'ALERTA MIXTA: Sobrestock y Faltante Detectados'
      : alertLevel === 'sobrestock'
        ? `ALERTA SOBRESTOCK: Supera Stock Máximo (+${excessAboveMaxQty} ${currentStatus.def.unit})`
        : alertLevel === 'faltante'
          ? shortageVsOrderedQty > 0
            ? `ALERTA FALTANTE: Entrega Incompleta (-${shortageVsOrderedQty} ${currentStatus.def.unit})`
            : `ALERTA FALTANTE: Stock aún bajo Punto de Pedido (${newStock}/${reorderPoint})`
          : 'RECEPCIÓN CONFORME: Inventario Actualizado en Rango Óptimo';

  return {
    alertLevel,
    isOverMaxStock,
    excessAboveMaxQty,
    hasShortage,
    shortageVsOrderedQty,
    shortageToReorderQty,
    previousStock,
    newStock,
    maxStock,
    reorderPoint,
    headline,
    details,
  };
}
