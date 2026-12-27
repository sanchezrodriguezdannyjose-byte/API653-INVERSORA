export type SgmStoreKey =
  | 'workspace_config'
  | 'work_orders'
  | 'custom_activities'
  | 'personnel'
  | 'attendance'
  | 'siaho_incidents'
  | 'siaho_unsafe_acts'
  | 'siaho_epp'
  | 'siaho_daily_talks'
  | 'tank_evaluations'
  | 'qa_reports'
  | 'operational_formats'
  | 'scada_alarms'
  | 'consumable_logs'
  | 'replenishment_orders'
  | 'material_receipts'
  | 'normative_procurement'
  | 'corrective_reports'
  | 'hydrostatic_reports'
  | 'tpm_audit'
  | 'archive_folders'
  | 'archive_files'
  | 'archive_blobs'
  | 'archive_movements'
  | 'ot_evidences'
  | 'procurement_map'
  | 'budget_rates'
  | 'real_hh_overrides'
  | 'daily_hh_overrides'
  | 'brochure_config'
  | 'libro_obras_pages'
  | 'libro_obras_config'
  | 't2301_valuaciones';

const LOCAL_CHANGED_EVENT = 'sgm:local-store-changed';
const CLOUD_UPDATED_EVENT = 'sgm:cloud-store-updated';

let suppressNotifyDepth = 0;

export function isCloudNotifySuppressed(): boolean {
  return suppressNotifyDepth > 0;
}

export function runWithoutCloudNotify<T>(fn: () => T): T {
  suppressNotifyDepth += 1;
  try {
    return fn();
  } finally {
    suppressNotifyDepth = Math.max(0, suppressNotifyDepth - 1);
  }
}

export async function runWithoutCloudNotifyAsync<T>(fn: () => Promise<T>): Promise<T> {
  suppressNotifyDepth += 1;
  try {
    return await fn();
  } finally {
    suppressNotifyDepth = Math.max(0, suppressNotifyDepth - 1);
  }
}

export function emitLocalStoreChanged(storeKey: SgmStoreKey): void {
  if (suppressNotifyDepth > 0 || typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<{ storeKey: SgmStoreKey }>(LOCAL_CHANGED_EVENT, {
      detail: { storeKey },
    })
  );
}

export function subscribeLocalStoreChanged(
  callback: (storeKey: SgmStoreKey) => void
): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const handler = (event: Event) => {
    const custom = event as CustomEvent<{ storeKey?: SgmStoreKey }>;
    if (custom.detail?.storeKey) {
      callback(custom.detail.storeKey);
    }
  };
  window.addEventListener(LOCAL_CHANGED_EVENT, handler);
  return () => window.removeEventListener(LOCAL_CHANGED_EVENT, handler);
}

export function emitCloudStoreUpdated(storeKeys: SgmStoreKey[]): void {
  if (typeof window === 'undefined' || storeKeys.length === 0) return;
  window.dispatchEvent(
    new CustomEvent<{ storeKeys: SgmStoreKey[] }>(CLOUD_UPDATED_EVENT, {
      detail: { storeKeys },
    })
  );
}

export function subscribeCloudStoreUpdated(
  callback: (storeKeys: SgmStoreKey[]) => void
): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const handler = (event: Event) => {
    const custom = event as CustomEvent<{ storeKeys?: SgmStoreKey[] }>;
    if (Array.isArray(custom.detail?.storeKeys) && custom.detail.storeKeys.length > 0) {
      callback(custom.detail.storeKeys);
    }
  };
  window.addEventListener(CLOUD_UPDATED_EVENT, handler);
  return () => window.removeEventListener(CLOUD_UPDATED_EVENT, handler);
}
