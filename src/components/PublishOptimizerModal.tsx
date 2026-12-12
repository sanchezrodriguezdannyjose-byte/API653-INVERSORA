import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Container,
  Eye,
  EyeOff,
  FileCode2,
  FolderMinus,
  HardDrive,
  KeyRound,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { OfficialLogo } from './OfficialLogo';

export interface PublishOptimizerFileEntry {
  relPath: string;
  name: string;
  sizeBytes: number;
  category: string;
  referenced: boolean;
  recommendedCleanup: boolean;
  modifiedAt: string;
}

export interface PublishWorkspaceInspection {
  measuredAt: string;
  sizes: {
    srcBytes: number;
    publicBytes: number;
    publicUnusedBytes: number;
    distBytes: number;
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
}

interface ApplyResultSummary {
  deletedCount: number;
  freedPublicBytes: number;
  deletedPaths: string[];
  gitignoreUpdated: boolean;
  dockerfileWritten: boolean;
  dockerignoreUpdated: boolean;
  errors: string[];
}

interface PublishOptimizerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type AuthMode = 'loading' | 'needs_claim' | 'configured_env' | 'configured_claimed' | 'offline';
type FileFilterTab = 'unused' | 'all' | 'heavy';

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(2)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export function PublishOptimizerModal({ isOpen, onClose }: PublishOptimizerModalProps) {
  const [authMode, setAuthMode] = useState<AuthMode>('loading');
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pinConfirmInput, setPinConfirmInput] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [inspection, setInspection] = useState<PublishWorkspaceInspection | null>(null);
  const [loadingInspect, setLoadingInspect] = useState(false);
  const [applying, setApplying] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [applySummary, setApplySummary] = useState<ApplyResultSummary | null>(null);

  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(() => new Set());
  const [updateGitignore, setUpdateGitignore] = useState(true);
  const [generateDockerfile, setGenerateDockerfile] = useState(true);
  const [fileFilter, setFileFilter] = useState<FileFilterTab>('unused');

  const apiBase = useMemo(() => {
    const baseUrl = (import.meta.env.BASE_URL || '/').replace(/\/$/, '');
    return `${baseUrl}/api/publish-optimizer`;
  }, []);

  const fetchAuthStatus = useCallback(async () => {
    setAuthMode('loading');
    setAuthError(null);
    try {
      const res = await fetch(`${apiBase}/auth/status`, {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (!res.ok || !ct.includes('application/json')) {
        setAuthMode('offline');
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        mode?: 'needs_claim' | 'configured_env' | 'configured_claimed';
      };
      if (data.ok && data.mode) {
        setAuthMode(data.mode);
      } else {
        setAuthMode('offline');
      }
    } catch {
      setAuthMode('offline');
    }
  }, [apiBase]);

  const fetchInspection = useCallback(
    async (token: string, preserveSelection = false) => {
      setLoadingInspect(true);
      setActionError(null);
      try {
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
          void fetchAuthStatus();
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
        }
      } catch {
        setActionError('Error de conexión al inspeccionar el proyecto.');
      } finally {
        setLoadingInspect(false);
      }
    },
    [apiBase, fetchAuthStatus]
  );

  useEffect(() => {
    if (!isOpen) return;
    if (!accessToken) {
      void fetchAuthStatus();
      return;
    }
    void fetchInspection(accessToken, false);
  }, [isOpen, accessToken, fetchAuthStatus, fetchInspection]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const handleSubmitPin = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = pinInput.trim();
    if (!trimmed) {
      setAuthError('Ingresa la clave de acceso.');
      return;
    }

    if (authMode === 'needs_claim') {
      if (trimmed.length < 4) {
        setAuthError('La clave debe tener al menos 4 caracteres.');
        return;
      }
      if (pinConfirmInput.trim() !== trimmed) {
        setAuthError('Las claves ingresadas no coinciden.');
        return;
      }
    }

    setAuthSubmitting(true);
    setAuthError(null);

    try {
      const endpoint =
        authMode === 'needs_claim' ? `${apiBase}/auth/claim` : `${apiBase}/auth/verify`;
      const res = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ passcode: trimmed }),
      });

      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (!ct.includes('application/json')) {
        setAuthMode('offline');
        setAuthError('El servidor Express no respondió. Reinicia el servidor e intenta de nuevo.');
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

      setAccessToken(data.token);
      setPinInput('');
      setPinConfirmInput('');
      setShowPin(false);
      setApplySummary(null);
    } catch {
      setAuthError('No se pudo conectar con el servidor para validar la clave.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const selectedBytes = useMemo(() => {
    if (!inspection) return 0;
    return inspection.publicFiles.reduce(
      (sum, f) => (selectedPaths.has(f.relPath) ? sum + f.sizeBytes : sum),
      0
    );
  }, [inspection, selectedPaths]);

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

  const selectAllUnused = () => {
    if (!inspection) return;
    setSelectedPaths(
      new Set(
        inspection.publicFiles.filter((f) => f.recommendedCleanup).map((f) => f.relPath)
      )
    );
  };

  const clearSelection = () => {
    setSelectedPaths(new Set());
  };

  const handleApply = async () => {
    if (!accessToken || !inspection) return;
    setApplying(true);
    setActionError(null);
    setApplySummary(null);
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
          updateGitignore,
          generateDockerfile,
        }),
      });

      if (res.status === 401) {
        setAccessToken(null);
        void fetchAuthStatus();
        return;
      }

      const data = (await res.json()) as {
        ok?: boolean;
        applied?: ApplyResultSummary;
        inspection?: PublishWorkspaceInspection;
        error?: string;
      };

      if (!res.ok || !data.ok || !data.inspection) {
        setActionError(data.error || 'No se pudo completar la limpieza y optimización.');
        return;
      }

      setInspection(data.inspection);
      setApplySummary(data.applied ?? null);
      setSelectedPaths(
        new Set(
          data.inspection.publicFiles
            .filter((f) => f.recommendedCleanup)
            .map((f) => f.relPath)
        )
      );
      setUpdateGitignore(!data.inspection.configs.gitignoreHasAistudio);
      setGenerateDockerfile(!data.inspection.configs.dockerfileOptimized);
    } catch {
      setActionError('Error de red al aplicar los cambios en el servidor.');
    } finally {
      setApplying(false);
    }
  };

  if (!isOpen) return null;

  const projectedPublicBytes = Math.max(0, (inspection?.sizes.publicBytes ?? 0) - selectedBytes);
  const projectedOptimizedBytes = Math.max(
    0,
    (inspection?.sizes.optimizedImageEstimateBytes ?? 0) - selectedBytes
  );
  const targetBytes = inspection?.sizes.targetBytes ?? 65 * 1024 * 1024;
  const limitBytes = inspection?.sizes.cloudRunLimitBytes ?? 250 * 1024 * 1024;
  const projectedPctOfLimit = Math.min(
    100,
    Math.round((projectedOptimizedBytes / limitBytes) * 100)
  );
  const isUnderTarget = projectedOptimizedBytes <= targetBytes;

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
                Optimizador de Publicación Cloud Run y Limpieza Selectiva
              </h2>
              <p className="truncate text-[11px] text-slate-300">
                Control de peso en public/, .gitignore y Dockerfile multi-etapa (meta &lt; 65 MB · límite 250 MB)
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {accessToken && (
              <button
                type="button"
                onClick={() => {
                  setAccessToken(null);
                  setInspection(null);
                  setApplySummary(null);
                }}
                className="inline-flex items-center gap-1 rounded border border-slate-500/70 bg-slate-800/70 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
              >
                <Lock className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Bloquear</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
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
                  Acceso Protegido · Limpieza y Optimización
                </h3>
                <p className="mt-1 text-xs text-slate-600">
                  Esta consola administra archivos del servidor en <code className="font-mono">public/</code>,{' '}
                  <code className="font-mono">.gitignore</code> y <code className="font-mono">Dockerfile</code>.
                </p>
              </div>

              {authMode === 'loading' ? (
                <div className="flex flex-col items-center gap-2 py-6 text-xs text-slate-600">
                  <Loader2 className="h-5 w-5 animate-spin text-sky-700" />
                  <span>Verificando estado de seguridad del servidor...</span>
                </div>
              ) : authMode === 'offline' ? (
                <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
                  <p className="font-bold">Conexión con el servidor requerida</p>
                  <p className="leading-relaxed">
                    Para inspeccionar y limpiar archivos reales del proyecto necesitas estar conectado al servidor Node/Express activo.
                  </p>
                  <button
                    type="button"
                    onClick={() => void fetchAuthStatus()}
                    className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Reintentar conexión
                  </button>
                </div>
              ) : (
                <form onSubmit={(e) => void handleSubmitPin(e)} className="space-y-4">
                  {authMode === 'needs_claim' && (
                    <div className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-[11px] leading-relaxed text-sky-950">
                      <p className="font-bold">Configuración inicial (1 sola vez)</p>
                      <p className="mt-0.5 text-sky-900">
                        Registra la clave de acceso en el servidor o configúrala en Secrets como{' '}
                        <code className="font-mono font-semibold">PUBLISH_OPTIMIZER_PASSCODE</code>.
                      </p>
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="publish-opt-pin"
                      className="mb-1.5 block text-xs font-semibold text-slate-700"
                    >
                      {authMode === 'needs_claim'
                        ? 'Registrar clave inicial del optimizador'
                        : 'Ingresa la clave de autorización'}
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

                  {authMode === 'needs_claim' && (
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
                          {authMode === 'needs_claim'
                            ? 'Registrar Clave y Abrir'
                            : 'Desbloquear Optimizador'}
                        </span>
                      </>
                    )}
                  </button>
                </form>
              )}
            </div>
          ) : loadingInspect && !inspection ? (
            <div className="flex flex-col items-center justify-center gap-2 py-16 text-xs text-slate-600">
              <Loader2 className="h-6 w-6 animate-spin text-sky-700" />
              <span>Calculando tamaños reales del proyecto y referencias en public/...</span>
            </div>
          ) : inspection ? (
            <div className="space-y-4">
              {/* Live Weight Metrics Strip */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Empaque Sin Optimizar
                  </div>
                  <div className="mt-1 font-mono text-lg font-bold text-rose-700 tabular-nums">
                    {formatBytes(inspection.sizes.unoptimizedBuildBytes)}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                    Incluye node_modules ({formatBytes(inspection.sizes.nodeModulesBytes)})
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
                    {formatBytes(projectedOptimizedBytes)}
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
                    {formatBytes(inspection.sizes.publicBytes)}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                    {selectedBytes > 0
                      ? `Tras limpiar: ${formatBytes(projectedPublicBytes)}`
                      : `Sin uso: ${formatBytes(inspection.sizes.publicUnusedBytes)}`}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    .aistudio/ + dist/
                  </div>
                  <div className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                    {formatBytes(inspection.sizes.aistudioBytes + inspection.sizes.distBytes)}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                    .aistudio {formatBytes(inspection.sizes.aistudioBytes)} · dist{' '}
                    {formatBytes(inspection.sizes.distBytes)}
                  </div>
                </div>
              </div>

              {/* Cloud Run Progress Meter */}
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
                  {selectedBytes > 0 && (
                    <span className="font-semibold text-emerald-700">
                      Ahorro seleccionado: -{formatBytes(selectedBytes)}
                    </span>
                  )}
                </div>
              </div>

              {/* Action Result Banner */}
              {applySummary && (
                <div className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-950">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                  <div className="min-w-0 space-y-1">
                    <div className="font-bold">
                      Optimización aplicada correctamente — Pesos actualizados en tiempo real
                    </div>
                    <div className="text-emerald-900 tabular-nums">
                      Archivos eliminados: <strong>{applySummary.deletedCount}</strong> (
                      {formatBytes(applySummary.freedPublicBytes)} liberados) ·{' '}
                      .gitignore:{' '}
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

              {/* Selectable Files inside public/ */}
              <div className="rounded-lg border border-slate-200 bg-white">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3.5 py-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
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
                  </div>

                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={selectAllUnused}
                      className="font-semibold text-sky-700 hover:text-sky-900"
                    >
                      Seleccionar sin uso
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
              </div>
            </div>
          ) : null}
        </div>

        {/* Footer Actions */}
        {accessToken && inspection && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-4 py-3">
            <div className="flex items-center gap-2 text-xs text-slate-600 tabular-nums">
              <FolderMinus className="h-4 w-4 text-slate-500" />
              <span>
                Seleccionados: <strong className="text-slate-900">{selectedPaths.size}</strong> (
                {formatBytes(selectedBytes)})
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
                  (selectedPaths.size === 0 && !updateGitignore && !generateDockerfile)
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
