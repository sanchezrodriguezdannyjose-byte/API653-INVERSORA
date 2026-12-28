import type { SgmStoreKey } from './cloudSyncBus';
import type { LibroObrasRecord } from './libroObrasData';

const CLIENT_ID_KEY = 'sgm_shared_sync_client_id';

function getSharedSyncClientId(): string {
  if (typeof window === 'undefined') return 'server';
  try {
    let existing = window.sessionStorage.getItem(CLIENT_ID_KEY);
    if (!existing) {
      existing = `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      window.sessionStorage.setItem(CLIENT_ID_KEY, existing);
    }
    return existing;
  } catch {
    return `tab-${Date.now().toString(36)}`;
  }
}

export const SHARED_SYNC_CLIENT_ID = getSharedSyncClientId();

export const SERVER_SHARED_GENERIC_KEYS: ReadonlySet<SgmStoreKey> = new Set<SgmStoreKey>([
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
  'archive_movements',
  'libro_obras_config',
  't2301_valuaciones',
]);

export interface ServerLibroObrasResponse {
  ok: boolean;
  pages: LibroObrasRecord[];
  deletedIds: Record<string, string>;
  version: number;
  updatedAtIso: string;
}

export interface ServerSharedStoreResponse<T = unknown> {
  ok: boolean;
  storeKey: string;
  exists: boolean;
  data: T | null;
  version: number;
  updatedAtIso: string;
}

export interface ServerSyncSnapshotResponse {
  ok: boolean;
  versions: Record<string, { version: number; updatedAtIso: string }>;
}

export async function fetchServerSyncSnapshot(): Promise<ServerSyncSnapshotResponse | null> {
  try {
    const res = await fetch('/api/shared-sync/snapshot', { cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()) as ServerSyncSnapshotResponse;
  } catch {
    return null;
  }
}

export async function fetchServerLibroObrasPages(): Promise<ServerLibroObrasResponse | null> {
  try {
    const res = await fetch('/api/shared-sync/libro-obras', { cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()) as ServerLibroObrasResponse;
  } catch {
    return null;
  }
}

export async function pushServerLibroObrasPages(
  pages: LibroObrasRecord[]
): Promise<ServerLibroObrasResponse | null> {
  try {
    const res = await fetch('/api/shared-sync/libro-obras', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pages, clientId: SHARED_SYNC_CLIENT_ID }),
    });
    if (!res.ok) return null;
    return (await res.json()) as ServerLibroObrasResponse;
  } catch {
    return null;
  }
}

export async function deleteServerLibroObrasPage(pageId: string): Promise<boolean> {
  try {
    const res = await fetch(
      `/api/shared-sync/libro-obras/${encodeURIComponent(pageId)}?clientId=${encodeURIComponent(SHARED_SYNC_CLIENT_ID)}`,
      { method: 'DELETE' }
    );
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchServerSharedStore<T>(
  storeKey: SgmStoreKey
): Promise<ServerSharedStoreResponse<T> | null> {
  if (!SERVER_SHARED_GENERIC_KEYS.has(storeKey)) return null;
  try {
    const res = await fetch(`/api/shared-sync/store/${encodeURIComponent(storeKey)}`, {
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return (await res.json()) as ServerSharedStoreResponse<T>;
  } catch {
    return null;
  }
}

export async function pushServerSharedStore(
  storeKey: SgmStoreKey,
  data: unknown
): Promise<{ version: number; updatedAtIso: string } | null> {
  if (!SERVER_SHARED_GENERIC_KEYS.has(storeKey)) return null;
  try {
    const res = await fetch(`/api/shared-sync/store/${encodeURIComponent(storeKey)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data, clientId: SHARED_SYNC_CLIENT_ID }),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { version?: number; updatedAtIso?: string };
    return {
      version: typeof json.version === 'number' ? json.version : 1,
      updatedAtIso: typeof json.updatedAtIso === 'string' ? json.updatedAtIso : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function mergeServerAndLocalLibroPages(
  serverPages: LibroObrasRecord[],
  localPages: LibroObrasRecord[],
  deletedIds: Record<string, string>
): { merged: LibroObrasRecord[]; hasLocalNewer: boolean } {
  const byId = new Map<string, LibroObrasRecord>();
  for (const sp of serverPages) {
    if (sp?.id) byId.set(sp.id, sp);
  }
  let hasLocalNewer = false;
  for (const lp of localPages) {
    if (!lp?.id) continue;
    const deletedAt = deletedIds[lp.id];
    const lpTs = lp.updatedAt || '';
    if (deletedAt && lpTs <= deletedAt) {
      byId.delete(lp.id);
      continue;
    }
    const sp = byId.get(lp.id);
    if (!sp) {
      byId.set(lp.id, lp);
      hasLocalNewer = true;
      continue;
    }
    if (lpTs > (sp.updatedAt || '')) {
      byId.set(lp.id, lp);
      hasLocalNewer = true;
    }
  }
  const merged = Array.from(byId.values()).sort((a, b) =>
    (b.updatedAt || '').localeCompare(a.updatedAt || '')
  );
  return { merged, hasLocalNewer };
}

export function subscribeServerSyncEvents(params: {
  onKeysUpdated: (keys: SgmStoreKey[], versions?: Record<string, number>) => void;
  onConnectionChange?: (connected: boolean) => void;
}): () => void {
  if (typeof window === 'undefined') return () => undefined;

  let closed = false;
  let es: EventSource | null = null;
  let pollTimer: number | null = null;
  const knownVersions = new Map<string, number>();
  let baselineCaptured = false;

  const checkSnapshotDiff = async () => {
    if (closed) return;
    const snap = await fetchServerSyncSnapshot();
    if (!snap?.ok || !snap.versions) return;
    params.onConnectionChange?.(true);
    const changed: SgmStoreKey[] = [];
    const nextVersions: Record<string, number> = {};
    Object.entries(snap.versions).forEach(([key, meta]) => {
      if (!meta || typeof meta.version !== 'number') return;
      nextVersions[key] = meta.version;
      const prev = knownVersions.get(key);
      if (prev === undefined || meta.version > prev) {
        knownVersions.set(key, meta.version);
        if (meta.version > 0 && (prev !== undefined || baselineCaptured)) {
          changed.push(key as SgmStoreKey);
        }
      }
    });
    baselineCaptured = true;
    if (changed.length > 0) {
      params.onKeysUpdated(changed, nextVersions);
    }
  };

  const connect = () => {
    if (closed || typeof EventSource === 'undefined') return;
    try {
      es = new EventSource('/api/shared-sync/events');
      es.onopen = () => {
        params.onConnectionChange?.(true);
        void checkSnapshotDiff();
      };
      es.onmessage = (ev) => {
        try {
          const payload = JSON.parse(ev.data) as {
            type?: string;
            keys?: string[];
            clientId?: string;
            version?: number;
          };
          if (payload.type === 'connected') {
            params.onConnectionChange?.(true);
            return;
          }
          if (payload.type === 'store-updated' && Array.isArray(payload.keys)) {
            if (payload.clientId && payload.clientId === SHARED_SYNC_CLIENT_ID) {
              if (typeof payload.version === 'number') {
                payload.keys.forEach((k) => knownVersions.set(k, payload.version!));
              }
              return;
            }
            const keys = payload.keys.filter(Boolean) as SgmStoreKey[];
            const nextVersions: Record<string, number> = {};
            if (typeof payload.version === 'number') {
              keys.forEach((k) => {
                knownVersions.set(k, payload.version!);
                nextVersions[k] = payload.version!;
              });
            }
            if (keys.length > 0) {
              params.onKeysUpdated(keys, nextVersions);
            }
          }
        } catch {
          // Ignore malformed SSE payload
        }
      };
      es.onerror = () => {
        params.onConnectionChange?.(false);
      };
    } catch {
      params.onConnectionChange?.(false);
    }
  };

  connect();

  // Gentle fallback check for mobile networks / proxies that drop SSE
  pollTimer = window.setInterval(() => {
    void checkSnapshotDiff();
  }, 10000);

  const handleWake = () => {
    if (document.visibilityState === 'visible') {
      void checkSnapshotDiff();
    }
  };
  const handleOnline = () => {
    void checkSnapshotDiff();
  };
  window.addEventListener('focus', handleWake);
  window.addEventListener('online', handleOnline);
  document.addEventListener('visibilitychange', handleWake);

  return () => {
    closed = true;
    es?.close();
    if (pollTimer !== null) window.clearInterval(pollTimer);
    window.removeEventListener('focus', handleWake);
    window.removeEventListener('online', handleOnline);
    document.removeEventListener('visibilitychange', handleWake);
  };
}
