export interface BcvRateSnapshot {
  rateVes: number;
  effectiveDateYmd: string;
  source: string;
  fetchedAtIso: string;
}

const BCV_CACHE_STORAGE_KEY = 'ile_procura_bcv_live_v1';

export function getCaracasTodayYmd(): string {
  try {
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Caracas',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const ymd = fmt.format(new Date());
    if (/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd;
  } catch {
    // Fallback below
  }
  return new Date().toISOString().slice(0, 10);
}

export function loadCachedBcvRate(): BcvRateSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(BCV_CACHE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<BcvRateSnapshot>;
    if (
      parsed &&
      typeof parsed.rateVes === 'number' &&
      Number.isFinite(parsed.rateVes) &&
      parsed.rateVes > 0
    ) {
      return {
        rateVes: parsed.rateVes,
        effectiveDateYmd:
          typeof parsed.effectiveDateYmd === 'string' && parsed.effectiveDateYmd
            ? parsed.effectiveDateYmd
            : getCaracasTodayYmd(),
        source: typeof parsed.source === 'string' ? parsed.source : 'BCV Oficial',
        fetchedAtIso:
          typeof parsed.fetchedAtIso === 'string'
            ? parsed.fetchedAtIso
            : new Date().toISOString(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveCachedBcvRate(snapshot: BcvRateSnapshot): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BCV_CACHE_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota errors
  }
}

export async function fetchLiveBcvRate(forceRefresh = false): Promise<BcvRateSnapshot | null> {
  const todayYmd = getCaracasTodayYmd();

  // 1. Try local Express backend proxy (/api/bcv-rate)
  try {
    const res = await fetch(`/api/bcv-rate${forceRefresh ? '?refresh=1' : ''}`, {
      cache: 'no-store',
    });
    if (res.ok) {
      const data = (await res.json()) as {
        ok?: boolean;
        rateVes?: number;
        effectiveDateYmd?: string;
        source?: string;
        fetchedAtIso?: string;
      };
      if (data.ok && typeof data.rateVes === 'number' && Number.isFinite(data.rateVes) && data.rateVes > 0) {
        const snapshot: BcvRateSnapshot = {
          rateVes: Math.round(data.rateVes * 10000) / 10000,
          effectiveDateYmd:
            typeof data.effectiveDateYmd === 'string' && data.effectiveDateYmd
              ? data.effectiveDateYmd
              : todayYmd,
          source: data.source || 'BCV Oficial',
          fetchedAtIso: data.fetchedAtIso || new Date().toISOString(),
        };
        saveCachedBcvRate(snapshot);
        return snapshot;
      }
    }
  } catch {
    // Fallback to direct client fetch below
  }

  // 2. Direct fallback (e.g. if served statically without Express proxy)
  try {
    const res2 = await fetch('https://ve.dolarapi.com/v1/dolares/oficial', {
      cache: 'no-store',
    });
    if (res2.ok) {
      const data2 = (await res2.json()) as {
        promedio?: number;
        venta?: number;
        fechaActualizacion?: string;
      };
      const rateVes = Number(data2.promedio || data2.venta || 0);
      if (Number.isFinite(rateVes) && rateVes > 0) {
        const snapshot: BcvRateSnapshot = {
          rateVes: Math.round(rateVes * 10000) / 10000,
          effectiveDateYmd: todayYmd,
          source: 'BCV Oficial (dolarapi)',
          fetchedAtIso: new Date().toISOString(),
        };
        saveCachedBcvRate(snapshot);
        return snapshot;
      }
    }
  } catch {
    // Fallback to last cached snapshot
  }

  return loadCachedBcvRate();
}
