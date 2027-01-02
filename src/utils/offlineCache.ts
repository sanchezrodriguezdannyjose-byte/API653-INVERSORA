import { registerSW } from 'virtual:pwa-register';
import { INSTITUTIONAL_META, withBaseUrl } from '../data/activitiesData';
import { OFFICIAL_CORRECTIVE_REPORT_PDF_PATH } from './correctiveReportsHistory';

export const OFFLINE_PDF_CACHE_NAME = 'sgm-pdf-docs-cache';
export const OFFLINE_ASSETS_CACHE_NAME = 'sgm-static-assets-cache-v2';
const LEGACY_ASSETS_CACHE_NAME = 'sgm-static-assets-cache';

async function purgePoisonedImageCache(): Promise<void> {
  if (typeof caches === 'undefined') return;
  try {
    await caches.delete(LEGACY_ASSETS_CACHE_NAME);
    const cache = await caches.open(OFFLINE_ASSETS_CACHE_NAME);
    const keys = await cache.keys();
    for (const req of keys) {
      if (!/\.(?:png|jpg|jpeg|gif|webp|svg)(?:[?#]|$)/i.test(req.url)) continue;
      const res = await cache.match(req);
      if (!res) continue;
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (res.status !== 200 || ct.includes('text/html') || (ct && !ct.startsWith('image/'))) {
        await cache.delete(req);
      }
    }
  } catch {
    // Ignore cache cleanup errors in restricted contexts
  }
}

export const OFFICIAL_PDF_PATHS = [
  INSTITUTIONAL_META.pdfOrdenesPath,
  INSTITUTIONAL_META.pdfEdtPath,
  INSTITUTIONAL_META.pdfManualMaestroPath,
  INSTITUTIONAL_META.pdfComputosMetricosPath,
  INSTITUTIONAL_META.pdfMedidasTanquesPath,
  INSTITUTIONAL_META.pdfPtsHidrostaticaT2307Path,
  OFFICIAL_CORRECTIVE_REPORT_PDF_PATH,
] as const;

const PRECACHE_STATIC_PATHS = [
  INSTITUTIONAL_META.officialLogoPath,
  withBaseUrl('favicon.png'),
  withBaseUrl('icon.svg'),
  withBaseUrl('apple-touch-icon.png'),
  withBaseUrl('pwa-192x192.png'),
  withBaseUrl('pwa-512x512.png'),
  withBaseUrl('pwa-maskable-512x512.png'),
];

export interface OfflineCacheStatus {
  swRegistered: boolean;
  swActive: boolean;
  offlineReady: boolean;
  cachedPdfCount: number;
  totalPdfCount: number;
  isWarming: boolean;
  lastWarmedAt: string | null;
}

let swInitialized = false;
let swOfflineReadyFlag = false;
let swRegistrationRef: ServiceWorkerRegistration | undefined;
const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // Ignore subscriber errors
    }
  });
}

export function subscribeOfflineState(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function initServiceWorker(): void {
  if (swInitialized || typeof window === 'undefined') return;
  swInitialized = true;

  void purgePoisonedImageCache();

  if (!('serviceWorker' in navigator)) {
    return;
  }

  if (import.meta.env.DEV) {
    const registerDevSw = () => {
      try {
        const swUrl = withBaseUrl('sw.js');
        const swScope = withBaseUrl('');
        navigator.serviceWorker
          .register(swUrl, { scope: swScope, updateViaCache: 'none' })
          .then((registration) => {
            swRegistrationRef = registration;
            if (registration.active || navigator.serviceWorker.controller) {
              swOfflineReadyFlag = true;
            }
            registration.addEventListener('updatefound', () => {
              const installing = registration.installing;
              if (!installing) return;
              installing.addEventListener('statechange', () => {
                if (installing.state === 'activated') {
                  swOfflineReadyFlag = true;
                  notifyListeners();
                }
              });
            });
            notifyListeners();
          })
          .catch(() => {
            notifyListeners();
          });
      } catch {
        // Graceful fallback if SW registration is unavailable in restricted contexts
      }
    };

    const scheduleDevSw = () => {
      window.setTimeout(registerDevSw, 3500);
    };

    if (document.readyState === 'complete') {
      scheduleDevSw();
    } else {
      window.addEventListener('load', scheduleDevSw, { once: true });
    }
    return;
  }

  try {
    registerSW({
      immediate: true,
      onOfflineReady() {
        swOfflineReadyFlag = true;
        notifyListeners();
      },
      onRegisteredSW(_swUrl, registration) {
        swRegistrationRef = registration;
        notifyListeners();
      },
      onRegisterError() {
        notifyListeners();
      },
    });
  } catch {
    // Graceful fallback if SW registration is unavailable in restricted contexts
  }
}

const missingPdfPaths = new Set<string>();

function isPdfBuffer(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 5) return false;
  const headerBytes = new Uint8Array(buffer.slice(0, 5));
  return String.fromCharCode(...headerBytes) === '%PDF-';
}

function isCookieCheckHtml(buffer: ArrayBuffer): boolean {
  try {
    const sample = new TextDecoder('utf-8', { fatal: false })
      .decode(buffer.slice(0, 2048))
      .toLowerCase();
    return (
      sample.includes('action required to load your app') ||
      sample.includes('blocking a required security cookie') ||
      sample.includes('<title>cookie check</title>')
    );
  } catch {
    return false;
  }
}

async function tryBuildFallbackPdfBuffer(path: string): Promise<ArrayBuffer | null> {
  if (path !== INSTITUTIONAL_META.pdfComputosMetricosPath) return null;
  try {
    const { buildComputosMetricosPdfBlob, loadComputosPricingMap } = await import(
      '../data/computosMetricosData'
    );
    const blob = buildComputosMetricosPdfBlob(loadComputosPricingMap());
    const buf = await blob.arrayBuffer();
    return isPdfBuffer(buf) ? buf : null;
  } catch {
    return null;
  }
}

async function readPdfFromAnyCache(
  path: string
): Promise<ArrayBuffer | null> {
  if (typeof caches === 'undefined') return null;
  try {
    const matched = await caches.match(path, { ignoreSearch: true });
    if (!matched) return null;
    const buffer = await matched.arrayBuffer();
    if (!isPdfBuffer(buffer)) return null;
    return buffer;
  } catch {
    return null;
  }
}

async function writePdfToCache(path: string, buffer: ArrayBuffer): Promise<void> {
  if (typeof caches === 'undefined') return;
  try {
    const cache = await caches.open(OFFLINE_PDF_CACHE_NAME);
    const response = new Response(buffer.slice(0), {
      status: 200,
      statusText: 'OK',
      headers: {
        'Content-Type': 'application/pdf',
        'Cache-Control': 'public, max-age=31536000',
      },
    });
    await cache.put(path, response);
  } catch {
    // CacheStorage quota or privacy restriction
  }
}

/**
 * Fetches an official PDF document, seamlessly falling back to Service Worker /
 * CacheStorage when offline, generating the structured GTEC-IM-ET-2023-009 PDF
 * when its static asset is absent, and writing valid PDFs to CacheStorage when online.
 */
export async function fetchPdfWithOfflineCache(path: string): Promise<{
  buffer: ArrayBuffer;
  source: 'network' | 'cache' | 'generated';
}> {
  const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;

  if (isOffline) {
    const cached = await readPdfFromAnyCache(path);
    if (cached) {
      return { buffer: cached, source: 'cache' };
    }
    const generated = await tryBuildFallbackPdfBuffer(path);
    if (generated) {
      return { buffer: generated, source: 'generated' };
    }
    throw new Error('OFFLINE_PDF_NOT_CACHED');
  }

  if (missingPdfPaths.has(path)) {
    const cached = await readPdfFromAnyCache(path);
    if (cached) {
      return { buffer: cached, source: 'cache' };
    }
    const generated = await tryBuildFallbackPdfBuffer(path);
    if (generated) {
      return { buffer: generated, source: 'generated' };
    }
    throw new Error('PDF_NOT_FOUND');
  }

  try {
    const res = await fetch(path, { credentials: 'include' });
    if (res.status === 404) {
      missingPdfPaths.add(path);
      throw new Error('PDF_NOT_FOUND');
    }
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const buffer = await res.arrayBuffer();
    if (!isPdfBuffer(buffer)) {
      if (isCookieCheckHtml(buffer)) {
        throw new Error('COOKIE_CHECK_OR_HTML');
      }
      missingPdfPaths.add(path);
      throw new Error('PDF_NOT_FOUND');
    }
    await writePdfToCache(path, buffer);
    notifyListeners();
    return { buffer, source: 'network' };
  } catch (err) {
    // Fallback to CacheStorage on transient or offline network failure
    const cached = await readPdfFromAnyCache(path);
    if (cached) {
      return { buffer: cached, source: 'cache' };
    }
    // For Cómputos Métricos, build the real official PDF locally from structured data
    const generated = await tryBuildFallbackPdfBuffer(path);
    if (generated) {
      return { buffer: generated, source: 'generated' };
    }
    throw err;
  }
}

export async function downloadPdfWithSession(
  path: string,
  filename: string
): Promise<'network' | 'cache' | 'generated'> {
  const { buffer, source } = await fetchPdfWithOfflineCache(path);
  const blob = new Blob([buffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  return source;
}

export async function openPdfWithSession(
  path: string,
  filename: string
): Promise<'network' | 'cache' | 'generated'> {
  return downloadPdfWithSession(path, filename);
}

export async function inspectOfflineCacheStatus(): Promise<
  Omit<OfflineCacheStatus, 'isWarming' | 'lastWarmedAt'>
> {
  const swSupported =
    typeof navigator !== 'undefined' && 'serviceWorker' in navigator;

  let swRegistered = Boolean(swRegistrationRef);
  let swActive =
    swSupported &&
    Boolean(
      navigator.serviceWorker.controller || swRegistrationRef?.active
    );

  if (swSupported && !swActive) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        swRegistered = true;
        swActive = Boolean(reg.active || navigator.serviceWorker.controller);
      }
    } catch {
      // Ignore
    }
  }

  let cachedPdfCount = 0;
  if (typeof caches !== 'undefined') {
    for (const pdfPath of OFFICIAL_PDF_PATHS) {
      const hit = await readPdfFromAnyCache(pdfPath);
      if (hit) cachedPdfCount += 1;
    }
  }

  return {
    swRegistered,
    swActive,
    offlineReady:
      swOfflineReadyFlag || (swActive && cachedPdfCount === OFFICIAL_PDF_PATHS.length),
    cachedPdfCount,
    totalPdfCount: OFFICIAL_PDF_PATHS.length,
  };
}

let inFlightWarmPromise: Promise<{ cachedPdfCount: number; totalPdfCount: number }> | null = null;

function delayMs(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

/**
 * Proactively downloads and stores both official normative PDFs and key static icons
 * into CacheStorage so the entire app works offline without bursting HTTP requests.
 */
export async function warmOfflineAssetsAndPdfs(
  force = false
): Promise<{ cachedPdfCount: number; totalPdfCount: number }> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const status = await inspectOfflineCacheStatus();
    return {
      cachedPdfCount: status.cachedPdfCount,
      totalPdfCount: status.totalPdfCount,
    };
  }

  if (inFlightWarmPromise) {
    return inFlightWarmPromise;
  }

  const run = async (): Promise<{ cachedPdfCount: number; totalPdfCount: number }> => {
    if (typeof caches !== 'undefined') {
      try {
        const staticCache = await caches.open(OFFLINE_ASSETS_CACHE_NAME);
        for (const assetPath of PRECACHE_STATIC_PATHS) {
          try {
            if (!force) {
              const existing = await staticCache.match(assetPath);
              if (existing) continue;
            }
            const res = await fetch(assetPath, { credentials: 'include' });
            if (res.ok) {
              await staticCache.put(assetPath, res);
            }
            await delayMs(120);
          } catch {
            // Ignore individual static icon failure
          }
        }
      } catch {
        // Ignore static pre-warm error
      }
    }

    let cachedCount = 0;
    for (const pdfPath of OFFICIAL_PDF_PATHS) {
      try {
        if (!force) {
          const existing = await readPdfFromAnyCache(pdfPath);
          if (existing) {
            cachedCount += 1;
            continue;
          }
        }
        if (missingPdfPaths.has(pdfPath)) {
          continue;
        }
        const res = await fetch(pdfPath, { credentials: 'include' });
        if (res.status === 404) {
          missingPdfPaths.add(pdfPath);
          continue;
        }
        if (res.ok) {
          const buf = await res.arrayBuffer();
          if (isPdfBuffer(buf)) {
            await writePdfToCache(pdfPath, buf);
            cachedCount += 1;
          } else if (!isCookieCheckHtml(buf)) {
            missingPdfPaths.add(pdfPath);
          }
        }
        await delayMs(180);
      } catch {
        // Keep continuing through remaining PDFs
      }
    }

    notifyListeners();
    return {
      cachedPdfCount: cachedCount,
      totalPdfCount: OFFICIAL_PDF_PATHS.length,
    };
  };

  inFlightWarmPromise = run().finally(() => {
    inFlightWarmPromise = null;
  });
  return inFlightWarmPromise;
}

export async function forceClearPwaCacheAndReload(): Promise<void> {
  try {
    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((reg) => reg.unregister()));
    }
    if (typeof caches !== 'undefined') {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
    }
  } catch {
    // Ignore restricted cache clearing errors
  }
  if (typeof window !== 'undefined') {
    const url = new URL(window.location.href);
    url.searchParams.set('v', String(Date.now()));
    window.location.replace(url.toString());
  }
}
