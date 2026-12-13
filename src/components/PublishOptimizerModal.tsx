import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Container,
  Database,
  Eye,
  EyeOff,
  FileCode2,
  FolderMinus,
  HardDrive,
  KeyRound,
  Loader2,
  Lock,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { OfficialLogo } from './OfficialLogo';
import {
  ModuleAuthMode,
  createLocalSessionToken,
  resolveModuleAuthStatus,
  saveLocalPasscodeVerifier,
  verifyLocalPasscode,
} from '../utils/moduleAccessGate';
import { warmOfflineAssetsAndPdfs } from '../utils/offlineCache';

export interface PublishOptimizerFileEntry {
  relPath: string;
  name: string;
  sizeBytes: number;
  category: string;
  referenced: boolean;
  recommendedCleanup: boolean;
  modifiedAt: string;
}

export interface ServerCacheEntry {
  id: 'vite_cache' | 'dev_dist' | 'dot_cache' | 'node_modules_cache';
  relPath: string;
  label: string;
  sizeBytes: number;
  exists: boolean;
}

export interface PublishWorkspaceInspection {
  measuredAt: string;
  sizes: {
    srcBytes: number;
    publicBytes: number;
    publicUnusedBytes: number;
    distBytes: number;
    serverCachesBytes: number;
    aistudioBytes: number;
    nodeModulesBytes: number;
    prodDepsBytes: number;
    serverFileBytes: number;
    unoptimizedBuildBytes: number;
    optimizedImageEstimateBytes: number;
    cloudRunLimitBytes: number;
    targetBytes: number;
  };
  configs: {
    gitignoreHasAistudio: boolean;
    gitignoreHasDevDist: boolean;
    dockerfileExists: boolean;
    dockerfileOptimized: boolean;
    dockerignoreHasAistudio: boolean;
    dockerignoreHasDist: boolean;
  };
  publicFiles: PublishOptimizerFileEntry[];
  serverCaches: ServerCacheEntry[];
}

interface BrowserCacheBucketInfo {
  name: string;
  entryCount: number;
  estimatedBytes: number;
}

interface BrowserStorageEstimate {
  usageBytes: number;
  quotaBytes: number;
}

interface ApplyResultSummary {
  deletedCount: number;
  freedPublicBytes: number;
  deletedPaths: string[];
  cleanedCaches: string[];
  freedServerCacheBytes: number;
  cleanedBrowserCaches: string[];
  freedBrowserCacheBytes: number;
  gitignoreUpdated: boolean;
  dockerfileWritten: boolean;
  dockerignoreUpdated: boolean;
  errors: string[];
}

interface PublishOptimizerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type FileFilterTab = 'unused' | 'cache' | 'heavy' | 'all';

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(2)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

async function inspectBrowserCachesAndStorage(): Promise<{
  buckets: BrowserCacheBucketInfo[];
  estimate: BrowserStorageEstimate;
}> {
  let estimate: BrowserStorageEstimate = { usageBytes: 0, quotaBytes: 0 };
  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      estimate = {
        usageBytes: typeof est.usage === 'number' ? est.usage : 0,
        quotaBytes: typeof est.quota === 'number' ? est.quota : 0,
      };
    } catch {
      // ignore storage estimate restrictions
    }
  }

  const buckets: BrowserCacheBucketInfo[] = [];
  if (typeof caches !== 'undefined') {
    try {
      const keys = await caches.keys();
      for (const name of keys) {
        try {
          const cache = await caches.open(name);
          const requests = await cache.keys();
          let totalBytes = 0;
          for (const req of requests.slice(0, 120)) {
            try {
              const res = await cache.match(req);
              if (!res) continue;
              const lenHdr = res.headers.get('content-length');
              if (lenHdr && Number(lenHdr) > 0) {
                totalBytes += Number(lenHdr);
              } else {
                const clone = res.clone();
                const buf = await clone.arrayBuffer();
                totalBytes += buf.byteLength;
              }
            } catch {
              // skip opaque or unreadable response
            }
          }
          buckets.push({
            name,
            entryCount: requests.length,
            estimatedBytes: totalBytes,
          });
        } catch {
          buckets.push({ name, entryCount: 0, estimatedBytes: 0 });
        }
      }
    } catch {
      // ignore CacheStorage read restrictions
    }
  }

  buckets.sort((a, b) => b.estimatedBytes - a.estimatedBytes);
  return { buckets, estimate };
}

export function PublishOptimizerModal({ isOpen, onClose }: PublishOptimizerModalProps) {
  const [authMode, setAuthMode] = useState<ModuleAuthMode>('loading');
  const [resolvedAuthBase, setResolvedAuthBase] = useState('/api/publish-optimizer/auth');
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pinConfirmInput, setPinConfirmInput] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [inspection, setInspection] = useState<PublishWorkspaceInspection | null>(null);
  const [browserCaches, setBrowserCaches] = useState<BrowserCacheBucketInfo[]>([]);
  const [browserEstimate, setBrowserEstimate] = useState<BrowserStorageEstimate>({
    usageBytes: 0,
    quotaBytes: 0,
  });
  const [loadingInspect, setLoadingInspect] = useState(false);
  const [applying, setApplying] = useState(false);
  const [warmingCache, setWarmingCache] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [applySummary, setApplySummary] = useState<ApplyResultSummary | null>(null);

  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(() => new Set());
  const [selectedServerCacheIds, setSelectedServerCacheIds] = useState<Set<string>>(
    () => new Set()
  );
  const [selectedBrowserCacheNames, setSelectedBrowserCacheNames] = useState<Set<string>>(
    () => new Set()
  );
  const [updateGitignore, setUpdateGitignore] = useState(true);
  const [generateDockerfile, setGenerateDockerfile] = useState(true);
  const [fileFilter, setFileFilter] = useState<FileFilterTab>('unused');

  const apiBase = useMemo(
    () => resolvedAuthBase.replace(/\/auth$/, ''),
    [resolvedAuthBase]
  );

  const revokeServerToken = useCallback(
    (tokenToRevoke: string | null) => {
      if (!tokenToRevoke || tokenToRevoke.startsWith('local_')) return;
      void fetch(`${apiBase}/auth/logout`, {
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${tokenToRevoke}`,
        },
      }).catch(() => {
        // Ignore network failure during logout cleanup
      });
    },
    [apiBase]
  );

  const lockSession = useCallback(() => {
    setAccessToken((prev) => {
      revokeServerToken(prev);
      return null;
    });
    setInspection(null);
    setBrowserCaches([]);
    setBrowserEstimate({ usageBytes: 0, quotaBytes: 0 });
    setApplySummary(null);
    setActionError(null);
    setPinInput('');
    setPinConfirmInput('');
    setShowPin(false);
    setAuthError(null);
  }, [revokeServerToken]);

  const handleRequestClose = useCallback(() => {
    lockSession();
    onClose();
  }, [lockSession, onClose]);

  const fetchAuthStatus = useCallback(async () => {
    setAuthMode('loading');
    setAuthError(null);
    const resolved = await resolveModuleAuthStatus('optimizer', '/api/publish-optimizer/auth');
    setResolvedAuthBase(resolved.resolvedBasePath);
    setAuthMode(resolved.mode);
  }, []);

  const refreshBrowserCacheState = useCallback(async () => {
    const { buckets, estimate } = await inspectBrowserCachesAndStorage();
    setBrowserCaches(buckets);
    setBrowserEstimate(estimate);
  }, []);

  const fetchInspection = useCallback(
    async (token: string, preserveSelection = false) => {
      setLoadingInspect(true);
      setActionError(null);
      try {
        await refreshBrowserCacheState();
        if (token.startsWith('local_')) {
          setInspection(null);
          return;
        }
        const res = await fetch(`${apiBase}/inspect`, {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store',
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
          },
        });
        if (res.status === 401) {
          setAccessToken(null);
          setInspection(null);
          void fetchAuthStatus();
          return;
        }
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (!ct.includes('application/json')) {
          setActionError(
            'El servidor Express no respondió JSON al inspeccionar el proyecto; la limpieza de caché del navegador sigue disponible.'
          );
          return;
        }
        const data = (await res.json()) as {
          ok?: boolean;
          inspection?: PublishWorkspaceInspection;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.inspection) {
          setActionError(data.error || 'No se pudo analizar el peso del proyecto.');
          return;
        }
        setInspection(data.inspection);
        setUpdateGitignore(!data.inspection.configs.gitignoreHasAistudio);
        setGenerateDockerfile(!data.inspection.configs.dockerfileOptimized);
        if (!preserveSelection) {
          setSelectedPaths(
            new Set(
              data.inspection.publicFiles
                .filter((f) => f.recommendedCleanup)
                .map((f) => f.relPath)
            )
          );
          setSelectedServerCacheIds(
            new Set(
              data.inspection.serverCaches
                .filter((c) => c.exists && c.sizeBytes > 0)
                .map((c) => c.id)
            )
          );
        }
      } catch {
        setActionError(
          'Sin conexión al servidor para analizar public/; puedes administrar la caché local del navegador.'
        );
      } finally {
        setLoadingInspect(false);
      }
    },
    [apiBase, fetchAuthStatus, refreshBrowserCacheState]
  );

  // Always lock/reset sensitive session state whenever modal closes
  useEffect(() => {
    if (!isOpen) {
      lockSession();
      return;
    }
    if (!accessToken) {
      void fetchAuthStatus();
      return;
    }
    void fetchInspection(accessToken, false);
  }, [isOpen, accessToken, fetchAuthStatus, fetchInspection, lockSession]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleRequestClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, handleRequestClose]);

  const handleSubmitPin = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = pinInput.trim();
    if (!trimmed) {
      setAuthError('Ingresa la clave de acceso.');
      return;
    }

    const isClaimMode = authMode === 'needs_claim' || authMode === 'local_needs_claim';
    if (isClaimMode) {
      if (trimmed.length < 4) {
        setAuthError('La clave debe tener al menos 4 caracteres.');
        return;
      }
      if (!pinConfirmInput.trim() || pinConfirmInput.trim() !== trimmed) {
        setAuthError('Las claves ingresadas no coinciden.');
        return;
      }
    }

    setAuthSubmitting(true);
    setAuthError(null);

    try {
      if (authMode === 'local_needs_claim') {
        await saveLocalPasscodeVerifier('optimizer', trimmed);
        setAccessToken(createLocalSessionToken('optimizer'));
        setPinInput('');
        setPinConfirmInput('');
        setShowPin(false);
        setApplySummary(null);
        setFileFilter('cache');
        return;
      }

      if (authMode === 'local_claimed') {
        const validLocal = await verifyLocalPasscode('optimizer', trimmed);
        if (!validLocal) {
          setAuthError('Clave incorrecta. Verifica e intenta nuevamente.');
          return;
        }
        setAccessToken(createLocalSessionToken('optimizer'));
        setPinInput('');
        setPinConfirmInput('');
        setShowPin(false);
        setApplySummary(null);
        setFileFilter('cache');
        return;
      }

      const endpoint =
        authMode === 'needs_claim'
          ? `${resolvedAuthBase}/claim`
          : `${resolvedAuthBase}/verify`;

      const res = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ passcode: trimmed }),
      });

      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (!ct.includes('application/json')) {
        const validLocal = await verifyLocalPasscode('optimizer', trimmed);
        if (validLocal) {
          setAccessToken(createLocalSessionToken('optimizer'));
          setPinInput('');
          setPinConfirmInput('');
          setShowPin(false);
          setApplySummary(null);
          setFileFilter('cache');
          return;
        }
        await fetchAuthStatus();
        setAuthError('Servidor sin respuesta JSON. Reintenta o valida en modo offline si ya registraste la clave.');
        return;
      }

      const data = (await res.json()) as { ok?: boolean; token?: string; error?: string };
      if (!res.ok || !data.ok || !data.token) {
        if (res.status === 409 && authMode === 'needs_claim') {
          setAuthMode('configured_claimed');
          setAuthError('La clave ya fue registrada previamente. Ingrésala para desbloquear.');
        } else {
          setAuthError(data.error || 'Clave incorrecta. Verifica e intenta nuevamente.');
        }
        return;
      }

      void saveLocalPasscodeVerifier('optimizer', trimmed);
      setAccessToken(data.token);
      setPinInput('');
      setPinConfirmInput('');
      setShowPin(false);
      setApplySummary(null);
    } catch {
      const validLocal = await verifyLocalPasscode('optimizer', trimmed);
      if (validLocal) {
        setAccessToken(createLocalSessionToken('optimizer'));
        setPinInput('');
        setPinConfirmInput('');
        setShowPin(false);
        setApplySummary(null);
        setFileFilter('cache');
        return;
      }
      await fetchAuthStatus();
      setAuthError('No se pudo conectar con el servidor para validar la clave.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const selectedPublicBytes = useMemo(() => {
    if (!inspection) return 0;
    return inspection.publicFiles.reduce(
      (sum, f) => (selectedPaths.has(f.relPath) ? sum + f.sizeBytes : sum),
      0
    );
  }, [inspection, selectedPaths]);

  const selectedServerCacheBytes = useMemo(() => {
    if (!inspection) return 0;
    return inspection.serverCaches.reduce(
      (sum, c) => (selectedServerCacheIds.has(c.id) ? sum + c.sizeBytes : sum),
      0
    );
  }, [inspection, selectedServerCacheIds]);

  const selectedBrowserCacheBytes = useMemo(() => {
    return browserCaches.reduce(
      (sum, b) => (selectedBrowserCacheNames.has(b.name) ? sum + b.estimatedBytes : sum),
      0
    );
  }, [browserCaches, selectedBrowserCacheNames]);

  const totalSelectedBytes =
    selectedPublicBytes + selectedServerCacheBytes + selectedBrowserCacheBytes;

  const totalBrowserCacheBytes = useMemo(
    () => browserCaches.reduce((sum, b) => sum + b.estimatedBytes, 0),
    [browserCaches]
  );

  const filteredFiles = useMemo(() => {
    if (!inspection) return [];
    if (fileFilter === 'unused') {
      return inspection.publicFiles.filter((f) => f.recommendedCleanup);
    }
    if (fileFilter === 'heavy') {
      return inspection.publicFiles.filter((f) => f.sizeBytes >= 250 * 1024);
    }
    return inspection.publicFiles;
  }, [inspection, fileFilter]);

  const toggleFile = (relPath: string) => {
    setSelectedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(relPath)) next.delete(relPath);
      else next.add(relPath);
      return next;
    });
  };

  const toggleServerCache = (id: string) => {
    setSelectedServerCacheIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleBrowserCache = (name: string) => {
    setSelectedBrowserCacheNames((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  const selectAllUnused = () => {
    if (fileFilter === 'cache') {
      if (inspection) {
        setSelectedServerCacheIds(
          new Set(
            inspection.serverCaches
              .filter((c) => c.exists && c.sizeBytes > 0)
              .map((c) => c.id)
          )
        );
      }
      setSelectedBrowserCacheNames(new Set(browserCaches.map((b) => b.name)));
      return;
    }
    if (!inspection) return;
    setSelectedPaths(
      new Set(
        inspection.publicFiles.filter((f) => f.recommendedCleanup).map((f) => f.relPath)
      )
    );
  };

  const clearSelection = () => {
    setSelectedPaths(new Set());
    setSelectedServerCacheIds(new Set());
    setSelectedBrowserCacheNames(new Set());
  };

  const handleRewarmOfflineCache = async () => {
    if (!accessToken) return;
    setWarmingCache(true);
    setActionError(null);
    try {
      await warmOfflineAssetsAndPdfs(true);
      await refreshBrowserCacheState();
    } catch {
      setActionError('No se pudo re-optimizar la caché offline de documentos.');
    } finally {
      setWarmingCache(false);
    }
  };

  const handleApply = async () => {
    if (!accessToken) return;
    setApplying(true);
    setActionError(null);
    setApplySummary(null);

    const cleanedBrowserCaches: string[] = [];
    let freedBrowserCacheBytes = 0;
    const localErrors: string[] = [];

    // 1. Clean selected browser CacheStorage buckets (only while session is unlocked)
    if (selectedBrowserCacheNames.size > 0 && typeof caches !== 'undefined') {
      for (const cacheName of Array.from(selectedBrowserCacheNames)) {
        const bucket = browserCaches.find((b) => b.name === cacheName);
        try {
          const deleted = await caches.delete(cacheName);
          if (deleted) {
            cleanedBrowserCaches.push(cacheName);
            freedBrowserCacheBytes += bucket?.estimatedBytes ?? 0;
          }
        } catch {
          localErrors.push(`No se pudo eliminar caché del navegador: ${cacheName}`);
        }
      }
    }

    // 2. If local-only session, finish with browser cache summary
    if (accessToken.startsWith('local_') || !inspection) {
      await refreshBrowserCacheState();
      setSelectedBrowserCacheNames(new Set());
      setApplySummary({
        deletedCount: 0,
        freedPublicBytes: 0,
        deletedPaths: [],
        cleanedCaches: [],
        freedServerCacheBytes: 0,
        cleanedBrowserCaches,
        freedBrowserCacheBytes,
        gitignoreUpdated: false,
        dockerfileWritten: false,
        dockerignoreUpdated: false,
        errors: localErrors,
      });
      setApplying(false);
      return;
    }

    // 3. Apply server cleanup & optimization behind verified bearer token
    try {
      const res = await fetch(`${apiBase}/apply`, {
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          deletePaths: Array.from(selectedPaths),
          cleanServerCacheIds: Array.from(selectedServerCacheIds),
          updateGitignore,
          generateDockerfile,
        }),
      });

      if (res.status === 401) {
        lockSession();
        void fetchAuthStatus();
        return;
      }

      const data = (await res.json()) as {
        ok?: boolean;
        applied?: Omit<ApplyResultSummary, 'cleanedBrowserCaches' | 'freedBrowserCacheBytes'>;
        inspection?: PublishWorkspaceInspection;
        error?: string;
      };

      if (!res.ok || !data.ok || !data.inspection) {
        setActionError(data.error || 'No se pudo completar la limpieza y optimización.');
        await refreshBrowserCacheState();
        return;
      }

      await refreshBrowserCacheState();
      setInspection(data.inspection);
      setApplySummary({
        deletedCount: data.applied?.deletedCount ?? 0,
        freedPublicBytes: data.applied?.freedPublicBytes ?? 0,
        deletedPaths: data.applied?.deletedPaths ?? [],
        cleanedCaches: data.applied?.cleanedCaches ?? [],
        freedServerCacheBytes: data.applied?.freedServerCacheBytes ?? 0,
        cleanedBrowserCaches,
        freedBrowserCacheBytes,
        gitignoreUpdated: data.applied?.gitignoreUpdated ?? false,
        dockerfileWritten: data.applied?.dockerfileWritten ?? false,
        dockerignoreUpdated: data.applied?.dockerignoreUpdated ?? false,
        errors: [...localErrors, ...(data.applied?.errors ?? [])],
      });
      setSelectedPaths(
        new Set(
          data.inspection.publicFiles
            .filter((f) => f.recommendedCleanup)
            .map((f) => f.relPath)
        )
      );
      setSelectedServerCacheIds(
        new Set(
          data.inspection.serverCaches
            .filter((c) => c.exists && c.sizeBytes > 0)
            .map((c) => c.id)
        )
      );
      setSelectedBrowserCacheNames(new Set());
      setUpdateGitignore(!data.inspection.configs.gitignoreHasAistudio);
      setGenerateDockerfile(!data.inspection.configs.dockerfileOptimized);
    } catch {
      setActionError('Error de red al aplicar los cambios en el servidor.');
    } finally {
      setApplying(false);
    }
  };

  if (!isOpen) return null;

  const projectedPublicBytes = Math.max(
    0,
    (inspection?.sizes.publicBytes ?? 0) - selectedPublicBytes
  );
  const projectedOptimizedBytes = Math.max(
    0,
    (inspection?.sizes.optimizedImageEstimateBytes ?? 0) - selectedPublicBytes
  );
  const targetBytes = inspection?.sizes.targetBytes ?? 65 * 1024 * 1024;
  const limitBytes = inspection?.sizes.cloudRunLimitBytes ?? 250 * 1024 * 1024;
  const projectedPctOfLimit = Math.min(
    100,
    Math.round((projectedOptimizedBytes / limitBytes) * 100)
  );
  const isUnderTarget = projectedOptimizedBytes <= targetBytes;
  const isClaimMode = authMode === 'needs_claim' || authMode === 'local_needs_claim';
  const totalCachesBytes =
    (inspection?.sizes.serverCachesBytes ?? 0) +
    Math.max(totalBrowserCacheBytes, browserEstimate.usageBytes);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-2 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="publish-optimizer-title"
    >
      <div className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-slate-50 shadow-2xl">
        {/* Top Industrial Bar */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-[#0F2942] px-4 py-3 text-white">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-500/20 text-sky-300">
              <HardDrive className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 id="publish-optimizer-title" className="truncate text-sm font-bold sm:text-base">
                Limpieza, Almacenamiento en Caché y Optimizador Cloud Run
              </h2>
              <p className="truncate text-[11px] text-slate-300">
                Control protegido de caché (.vite/, dev-dist/, CacheStorage), public/, .gitignore y Dockerfile (&lt; 65 MB)
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {accessToken && (
              <button
                type="button"
                onClick={lockSession}
                className="inline-flex items-center gap-1 rounded border border-slate-500/70 bg-slate-800/70 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
              >
                <Lock className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Bloquear</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleRequestClose}
              aria-label="Cerrar optimizador"
              className="rounded-md p-1.5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {!accessToken ? (
            <div className="mx-auto max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="mb-5 flex flex-col items-center text-center">
                <OfficialLogo className="mb-3 h-10 w-auto" heightPx={38} />
                <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-full border border-sky-200 bg-sky-50 text-[#0F2942]">
                  <Lock className="h-5 w-5" />
                </div>
                <h3 className="text-base font-bold text-slate-900">
                  Acceso Protegido · Limpieza y Caché
                </h3>
                <p className="mt-1 text-xs text-slate-600">
                  Módulo restringido para administración de caché del sistema,{' '}
                  <code className="font-mono">public/</code>, <code className="font-mono">.gitignore</code> y{' '}
                  <code className="font-mono">Dockerfile</code>.
                </p>
              </div>

              {authMode === 'loading' ? (
                <div className="flex flex-col items-center gap-2 py-6 text-xs text-slate-600">
                  <Loader2 className="h-5 w-5 animate-spin text-sky-700" />
                  <span>Verificando estado de seguridad del servidor...</span>
                </div>
              ) : (
                <form onSubmit={(e) => void handleSubmitPin(e)} className="space-y-4">
                  {authMode === 'needs_claim' && (
                    <div className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-[11px] leading-relaxed text-sky-950">
                      <p className="font-bold">Configuración inicial de clave (1 sola vez)</p>
                      <p className="mt-0.5 text-sky-900">
                        Registra tu clave de acceso en el servidor (o configúrala en Secrets como{' '}
                        <code className="font-mono font-semibold">PUBLISH_OPTIMIZER_PASSCODE</code>).
                      </p>
                    </div>
                  )}

                  {authMode === 'local_needs_claim' && (
                    <div className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-[11px] leading-relaxed text-sky-950">
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-bold">Modo autónomo / PWA (sin servidor)</p>
                        <button
                          type="button"
                          onClick={() => void fetchAuthStatus()}
                          className="inline-flex shrink-0 items-center gap-1 rounded border border-sky-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-sky-900 hover:bg-sky-100"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>Reintentar servidor</span>
                        </button>
                      </div>
                      <p className="mt-1 text-sky-900">
                        Define la clave local para administrar la caché offline del navegador en este dispositivo.
                      </p>
                    </div>
                  )}

                  {authMode === 'local_claimed' && (
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-700">
                      <span>Verificación local segura activa (modo sin conexión).</span>
                      <button
                        type="button"
                        onClick={() => void fetchAuthStatus()}
                        className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-800 hover:bg-slate-100"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Servidor</span>
                      </button>
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="publish-opt-pin"
                      className="mb-1.5 block text-xs font-semibold text-slate-700"
                    >
                      {isClaimMode
                        ? 'Registrar clave de autorización'
                        : 'Ingresa la clave de acceso'}
                    </label>
                    <div className="relative">
                      <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="publish-opt-pin"
                        type={showPin ? 'text' : 'password'}
                        inputMode="numeric"
                        autoComplete="off"
                        autoFocus
                        value={pinInput}
                        onChange={(e) => {
                          setPinInput(e.target.value);
                          if (authError) setAuthError(null);
                        }}
                        placeholder="Ingresa la clave numérica..."
                        className="w-full rounded-md border border-slate-300 bg-white py-2 pr-10 pl-9 font-mono text-sm font-semibold tracking-wider text-slate-900 focus:border-sky-700 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPin((s) => !s)}
                        aria-label={showPin ? 'Ocultar clave' : 'Mostrar clave'}
                        className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
                      >
                        {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  {isClaimMode && (
                    <div>
                      <label
                        htmlFor="publish-opt-pin-confirm"
                        className="mb-1.5 block text-xs font-semibold text-slate-700"
                      >
                        Confirmar clave
                      </label>
                      <input
                        id="publish-opt-pin-confirm"
                        type={showPin ? 'text' : 'password'}
                        inputMode="numeric"
                        autoComplete="off"
                        value={pinConfirmInput}
                        onChange={(e) => {
                          setPinConfirmInput(e.target.value);
                          if (authError) setAuthError(null);
                        }}
                        placeholder="Repite la clave..."
                        className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm font-semibold tracking-wider text-slate-900 focus:border-sky-700 focus:outline-none"
                      />
                    </div>
                  )}

                  {authError && (
                    <div
                      role="alert"
                      className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
                    >
                      {authError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={authSubmitting}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#0F2942] px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
                  >
                    {authSubmitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Validando...</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="h-4 w-4" />
                        <span>
                          {isClaimMode
                            ? 'Registrar Clave y Desbloquear'
                            : 'Desbloquear Limpieza y Caché'}
                        </span>
                      </>
                    )}
                  </button>
                </form>
              )}
            </div>
          ) : loadingInspect && !inspection && browserCaches.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-16 text-xs text-slate-600">
              <Loader2 className="h-6 w-6 animate-spin text-sky-700" />
              <span>Calculando tamaños del proyecto y almacenamiento en caché...</span>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Live Weight Metrics Strip */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Empaque Sin Optimizar
                  </div>
                  <div className="mt-1 font-mono text-lg font-bold text-rose-700 tabular-nums">
                    {inspection ? formatBytes(inspection.sizes.unoptimizedBuildBytes) : 'Modo local'}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                    {inspection
                      ? `Incluye node_modules (${formatBytes(inspection.sizes.nodeModulesBytes)})`
                      : 'Solo gestión de caché local'}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Build Prod. Estimado
                  </div>
                  <div
                    className={`mt-1 font-mono text-lg font-bold tabular-nums ${
                      isUnderTarget ? 'text-emerald-700' : 'text-sky-700'
                    }`}
                  >
                    {inspection ? formatBytes(projectedOptimizedBytes) : '—'}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                    Meta &lt; 65 MB · Límite 250 MB
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Carpeta public/
                  </div>
                  <div className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                    {inspection ? formatBytes(inspection.sizes.publicBytes) : '—'}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                    {inspection
                      ? selectedPublicBytes > 0
                        ? `Tras limpiar: ${formatBytes(projectedPublicBytes)}`
                        : `Sin uso: ${formatBytes(inspection.sizes.publicUnusedBytes)}`
                      : 'Requiere servidor activo'}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Caché Serv. + Navegador
                  </div>
                  <div className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                    {formatBytes(totalCachesBytes)}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                    Serv. {formatBytes(inspection?.sizes.serverCachesBytes ?? 0)} · Nav.{' '}
                    {formatBytes(Math.max(totalBrowserCacheBytes, browserEstimate.usageBytes))}
                  </div>
                </div>
              </div>

              {/* Cloud Run Progress Meter */}
              {inspection && (
                <div className="rounded-lg border border-slate-200 bg-white p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-800">
                      Proyección de peso de producción frente al límite de Cloud Run (250 MB)
                    </span>
                    <span className="font-mono font-bold text-slate-900 tabular-nums">
                      {formatBytes(projectedOptimizedBytes)} / 250.00 MB ({projectedPctOfLimit}%)
                    </span>
                  </div>
                  <div className="relative mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full transition-all duration-300 ${
                        isUnderTarget ? 'bg-emerald-600' : 'bg-sky-600'
                      }`}
                      style={{ width: `${Math.max(2, projectedPctOfLimit)}%` }}
                    />
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 tabular-nums">
                    <span>
                      Deps. producción reales (express + @google/genai + ws):{' '}
                      <strong className="font-mono text-slate-800">
                        {formatBytes(inspection.sizes.prodDepsBytes)}
                      </strong>
                    </span>
                    {totalSelectedBytes > 0 && (
                      <span className="font-semibold text-emerald-700">
                        Limpieza seleccionada: -{formatBytes(totalSelectedBytes)}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Action Result Banner */}
              {applySummary && (
                <div className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-950">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                  <div className="min-w-0 space-y-1">
                    <div className="font-bold">
                      Limpieza y optimización aplicadas — Pesos actualizados en tiempo real
                    </div>
                    <div className="text-emerald-900 tabular-nums">
                      Archivos eliminados: <strong>{applySummary.deletedCount}</strong> (
                      {formatBytes(applySummary.freedPublicBytes)}) · Cachés servidor:{' '}
                      <strong>{applySummary.cleanedCaches.length}</strong> (
                      {formatBytes(applySummary.freedServerCacheBytes)}) · Cachés navegador:{' '}
                      <strong>{applySummary.cleanedBrowserCaches.length}</strong> (
                      {formatBytes(applySummary.freedBrowserCacheBytes)}) · .gitignore:{' '}
                      <strong>
                        {applySummary.gitignoreUpdated ? 'Actualizado' : 'Sin cambios'}
                      </strong>{' '}
                      · Dockerfile:{' '}
                      <strong>
                        {applySummary.dockerfileWritten ? 'Generado (multi-etapa)' : 'Sin cambios'}
                      </strong>
                    </div>
                    {applySummary.errors.length > 0 && (
                      <div className="text-rose-800">{applySummary.errors.join(' · ')}</div>
                    )}
                  </div>
                </div>
              )}

              {actionError && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800"
                >
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>{actionError}</span>
                </div>
              )}

              {/* Repository & Docker Checkboxes */}
              {inspection && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 bg-white p-3 transition-colors hover:border-sky-400">
                    <input
                      type="checkbox"
                      checked={updateGitignore}
                      onChange={(e) => setUpdateGitignore(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-sky-700 focus:ring-sky-600"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
                          <FileCode2 className="h-3.5 w-3.5 text-sky-700" />
                          Añadir .aistudio/ a .gitignore
                        </span>
                        <span
                          className={`text-[11px] font-semibold ${
                            inspection.configs.gitignoreHasAistudio
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {inspection.configs.gitignoreHasAistudio ? 'Aplicado' : 'Pendiente'}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-600 tabular-nums">
                        Excluye adjuntos de sesión ({formatBytes(inspection.sizes.aistudioBytes)}) y{' '}
                        <code className="font-mono">dev-dist/</code> del repositorio Git.
                      </p>
                    </div>
                  </label>

                  <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 bg-white p-3 transition-colors hover:border-sky-400">
                    <input
                      type="checkbox"
                      checked={generateDockerfile}
                      onChange={(e) => setGenerateDockerfile(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-sky-700 focus:ring-sky-600"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
                          <Container className="h-3.5 w-3.5 text-sky-700" />
                          Dockerfile Optimizado (&lt; 65 MB)
                        </span>
                        <span
                          className={`text-[11px] font-semibold ${
                            inspection.configs.dockerfileOptimized
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {inspection.configs.dockerfileOptimized ? 'Configurado' : 'Pendiente'}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-600">
                        Build multi-etapa Node 22 con <code className="font-mono">--omit=dev</code>:
                        conserva solo <code className="font-mono">dist/</code>,{' '}
                        <code className="font-mono">server.ts</code> y runtime mínimo.
                      </p>
                    </div>
                  </label>
                </div>
              )}

              {/* Selectable Files & Caches */}
              <div className="rounded-lg border border-slate-200 bg-white">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3.5 py-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {inspection && (
                      <button
                        type="button"
                        onClick={() => setFileFilter('unused')}
                        className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                          fileFilter === 'unused'
                            ? 'bg-[#0F2942] text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        Sin uso ({inspection.publicFiles.filter((f) => f.recommendedCleanup).length})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setFileFilter('cache')}
                      className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                        fileFilter === 'cache'
                          ? 'bg-[#0F2942] text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      <Database className="h-3.5 w-3.5" />
                      <span>
                        Caché ({(inspection?.serverCaches.filter((c) => c.exists).length ?? 0) + browserCaches.length})
                      </span>
                    </button>
                    {inspection && (
                      <>
                        <button
                          type="button"
                          onClick={() => setFileFilter('heavy')}
                          className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                            fileFilter === 'heavy'
                              ? 'bg-[#0F2942] text-white'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          Pesados &gt;250 KB (
                          {inspection.publicFiles.filter((f) => f.sizeBytes >= 250 * 1024).length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setFileFilter('all')}
                          className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                            fileFilter === 'all'
                              ? 'bg-[#0F2942] text-white'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          Todos ({inspection.publicFiles.length})
                        </button>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-2 text-xs">
                    {fileFilter === 'cache' && (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleRewarmOfflineCache()}
                          disabled={warmingCache || applying}
                          className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:text-emerald-900 disabled:opacity-50"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>{warmingCache ? 'Optimizando...' : 'Re-optimizar PDFs'}</span>
                        </button>
                        <span className="text-slate-300">|</span>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={selectAllUnused}
                      className="font-semibold text-sky-700 hover:text-sky-900"
                    >
                      {fileFilter === 'cache' ? 'Seleccionar cachés' : 'Seleccionar sin uso'}
                    </button>
                    <span className="text-slate-300">|</span>
                    <button
                      type="button"
                      onClick={clearSelection}
                      className="font-semibold text-slate-600 hover:text-slate-900"
                    >
                      Ninguno
                    </button>
                  </div>
                </div>

                {fileFilter === 'cache' ? (
                  <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
                    {browserEstimate.quotaBytes > 0 && (
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-3.5 py-2 text-[11px] text-slate-600 tabular-nums">
                        <span>
                          Cuota de almacenamiento del navegador:{' '}
                          <strong className="text-slate-900">
                            {formatBytes(browserEstimate.usageBytes)}
                          </strong>{' '}
                          usados de {formatBytes(browserEstimate.quotaBytes)}
                        </span>
                        <span className="font-mono text-slate-700">
                          {browserCaches.length} depósito(s) CacheStorage
                        </span>
                      </div>
                    )}

                    {inspection?.serverCaches.map((cache) => {
                      const checked = selectedServerCacheIds.has(cache.id);
                      return (
                        <label
                          key={cache.id}
                          className={`flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-xs transition-colors hover:bg-slate-50 ${
                            checked ? 'bg-sky-50/60' : ''
                          } ${!cache.exists ? 'opacity-55' : ''}`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <input
                              type="checkbox"
                              disabled={!cache.exists}
                              checked={checked}
                              onChange={() => toggleServerCache(cache.id)}
                              className="h-4 w-4 shrink-0 rounded border-slate-300 text-sky-700 focus:ring-sky-600"
                            />
                            <div className="min-w-0">
                              <div className="truncate font-mono text-[11px] font-semibold text-slate-900">
                                {cache.relPath}/
                              </div>
                              <div className="mt-0.5 text-[11px] text-slate-600">
                                {cache.label} ·{' '}
                                <span
                                  className={
                                    cache.exists ? 'font-semibold text-amber-700' : 'text-slate-400'
                                  }
                                >
                                  {cache.exists ? 'Caché de servidor regenerable' : 'Limpia (0 B)'}
                                </span>
                              </div>
                            </div>
                          </div>
                          <div className="shrink-0 font-mono text-xs font-bold text-slate-800 tabular-nums">
                            {formatBytes(cache.sizeBytes)}
                          </div>
                        </label>
                      );
                    })}

                    {browserCaches.length === 0 ? (
                      <div className="flex flex-col items-center gap-1 px-4 py-6 text-center text-xs text-slate-500">
                        <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                        <span className="font-semibold text-slate-700">
                          CacheStorage del navegador vacío
                        </span>
                        <span>Usa «Re-optimizar PDFs» si deseas pre-cargar documentos offline.</span>
                      </div>
                    ) : (
                      browserCaches.map((bucket) => {
                        const checked = selectedBrowserCacheNames.has(bucket.name);
                        return (
                          <label
                            key={bucket.name}
                            className={`flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-xs transition-colors hover:bg-slate-50 ${
                              checked ? 'bg-sky-50/60' : ''
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleBrowserCache(bucket.name)}
                                className="h-4 w-4 shrink-0 rounded border-slate-300 text-sky-700 focus:ring-sky-600"
                              />
                              <div className="min-w-0">
                                <div className="truncate font-mono text-[11px] font-semibold text-slate-900">
                                  {bucket.name}
                                </div>
                                <div className="mt-0.5 text-[11px] text-slate-600">
                                  Caché del navegador ({bucket.entryCount} recursos almacenados)
                                </div>
                              </div>
                            </div>
                            <div className="shrink-0 font-mono text-xs font-bold text-slate-800 tabular-nums">
                              {formatBytes(bucket.estimatedBytes)}
                            </div>
                          </label>
                        );
                      })
                    )}
                  </div>
                ) : (
                  <div className="max-h-64 divide-y divide-slate-100 overflow-y-auto">
                    {filteredFiles.length === 0 ? (
                      <div className="flex flex-col items-center gap-1.5 px-4 py-8 text-center text-xs text-slate-500">
                        <CheckCircle2 className="h-6 w-6 text-emerald-600" />
                        <span className="font-semibold text-slate-700">
                          No hay archivos sin uso en esta vista
                        </span>
                        <span>La carpeta public/ está limpia respecto a capturas y residuos.</span>
                      </div>
                    ) : (
                      filteredFiles.map((file) => {
                        const checked = selectedPaths.has(file.relPath);
                        return (
                          <label
                            key={file.relPath}
                            className={`flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-xs transition-colors hover:bg-slate-50 ${
                              checked ? 'bg-sky-50/60' : ''
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleFile(file.relPath)}
                                className="h-4 w-4 shrink-0 rounded border-slate-300 text-sky-700 focus:ring-sky-600"
                              />
                              <div className="min-w-0">
                                <div className="truncate font-mono text-[11px] font-semibold text-slate-900">
                                  {file.relPath}
                                </div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px]">
                                  <span className="text-slate-500">{file.category}</span>
                                  <span
                                    className={
                                      file.referenced
                                        ? 'font-semibold text-emerald-700'
                                        : 'font-semibold text-amber-700'
                                    }
                                  >
                                    {file.referenced
                                      ? checked
                                        ? 'En uso (precaución al borrar)'
                                        : 'En uso en la app'
                                      : 'Sin referencias (seguro limpiar)'}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="shrink-0 font-mono text-xs font-bold text-slate-800 tabular-nums">
                              {formatBytes(file.sizeBytes)}
                            </div>
                          </label>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        {accessToken && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-4 py-3">
            <div className="flex items-center gap-2 text-xs text-slate-600 tabular-nums">
              <FolderMinus className="h-4 w-4 text-slate-500" />
              <span>
                Seleccionados:{' '}
                <strong className="text-slate-900">
                  {selectedPaths.size + selectedServerCacheIds.size + selectedBrowserCacheNames.size}
                </strong>{' '}
                ({formatBytes(totalSelectedBytes)})
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void fetchInspection(accessToken, true)}
                disabled={loadingInspect || applying}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingInspect ? 'animate-spin' : ''}`} />
                <span>Actualizar Pesos</span>
              </button>

              <button
                type="button"
                onClick={() => void handleApply()}
                disabled={
                  applying ||
                  (selectedPaths.size === 0 &&
                    selectedServerCacheIds.size === 0 &&
                    selectedBrowserCacheNames.size === 0 &&
                    (!inspection || (!updateGitignore && !generateDockerfile)))
                }
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-[#0F2942] px-3.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-slate-800 disabled:opacity-50"
              >
                {applying ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Optimizando...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="h-3.5 w-3.5 text-sky-300" />
                    <span>Aplicar Limpieza y Optimización</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
