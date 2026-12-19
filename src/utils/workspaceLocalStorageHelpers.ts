import { emitLocalStoreChanged } from './cloudSyncBus';
import { resetNormativeProcurementToZero } from './procurementNormativeEngine';

export const PROCUREMENT_STORAGE_KEY = 'sgm_api653_procurement_v1';
export const BUDGET_STORAGE_KEY = 'sgm_api653_budget_rates_v1';
export const DAILY_HH_STORAGE_KEY = 'sgm_api653_daily_hh_overrides_v1';
const COMPUTOS_PRICING_STORAGE_KEY = 'sgm_api653_computos_metricos_pricing_v1';

export interface BudgetRates {
  hhRates: Record<string, number>;
  materialesPorTanque: number;
  equiposPorTanque: number;
  ndtExternosPorTanque: number;
}

export const DEFAULT_BUDGET_RATES: BudgetRates = {
  hhRates: {},
  materialesPorTanque: 0,
  equiposPorTanque: 0,
  ndtExternosPorTanque: 0,
};

export type DailyHhOverrideMap = Record<string, number>;

export function loadProcurementState(): Record<string, boolean> {
  try {
    const raw = window.localStorage.getItem(PROCUREMENT_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

export function saveProcurementState(map: Record<string, boolean>): void {
  try {
    window.localStorage.setItem(PROCUREMENT_STORAGE_KEY, JSON.stringify(map));
    emitLocalStoreChanged('procurement_map');
  } catch {
    // Ignore storage error
  }
}

export function loadBudgetRates(): BudgetRates {
  try {
    const raw = window.localStorage.getItem(BUDGET_STORAGE_KEY);
    if (!raw) return DEFAULT_BUDGET_RATES;
    const parsed = JSON.parse(raw) as Partial<BudgetRates>;
    return {
      hhRates: parsed.hhRates ?? {},
      materialesPorTanque: Number(parsed.materialesPorTanque) || 0,
      equiposPorTanque: Number(parsed.equiposPorTanque) || 0,
      ndtExternosPorTanque: Number(parsed.ndtExternosPorTanque) || 0,
    };
  } catch {
    return DEFAULT_BUDGET_RATES;
  }
}

export function saveBudgetRates(next: BudgetRates): void {
  try {
    window.localStorage.setItem(BUDGET_STORAGE_KEY, JSON.stringify(next));
    emitLocalStoreChanged('budget_rates');
  } catch {
    // Ignore storage error
  }
}

export function resetProcurementAndBudgetStorageToZero(): void {
  try {
    window.localStorage.setItem(PROCUREMENT_STORAGE_KEY, JSON.stringify({}));
    window.localStorage.setItem(BUDGET_STORAGE_KEY, JSON.stringify(DEFAULT_BUDGET_RATES));
    resetNormativeProcurementToZero();
    window.localStorage.setItem(COMPUTOS_PRICING_STORAGE_KEY, JSON.stringify({}));
  } catch {
    // Ignore storage error
  }
}

export function loadDailyHhOverrides(): DailyHhOverrideMap {
  try {
    const raw = window.localStorage.getItem(DAILY_HH_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as DailyHhOverrideMap;
    }
    return {};
  } catch {
    return {};
  }
}

export function saveDailyHhOverrides(map: DailyHhOverrideMap): void {
  try {
    window.localStorage.setItem(DAILY_HH_STORAGE_KEY, JSON.stringify(map));
    emitLocalStoreChanged('daily_hh_overrides');
  } catch {
    // Ignore storage quota errors
  }
}

export function resetDailyHhOverridesToZero(): void {
  saveDailyHhOverrides({});
}

export function getTodayLocalYmd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
