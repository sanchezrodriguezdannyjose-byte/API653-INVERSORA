import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  GitBranch,
  HardDrive,
  RefreshCw,
  Server,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { forceClearPwaCacheAndReload } from '../utils/offlineCache';

export interface DeployPreflightAviso {
  id: string;
  severity: 'ok' | 'warning' | 'critical';
  title: string;
  detail: string;
}

export interface DeployPreflightResponse {
  ok: boolean;
  overallStatus: 'ok' | 'warning' | 'critical';
  limitBytes: number;
  warnBytes: number;
  sourceBundleBytes: number;
  sourceFileCount: number;
  srcBytes: number;
  publicBytes: number;
  distBytes: number;
  devDistBytes: number;
  hasDockerIgnore: boolean;
  hasGcloudIgnore: boolean;
  hasDistIndex: boolean;
  heavyAssets: Array<{ relativePath: string; sizeBytes: number }>;
  nodeVersion: string;
  nodeEnv: string;
  uptimeSec: number;
  avisos: DeployPreflightAviso[];
}

interface HealthCheckResult {
  ok: boolean;
  status: string;
  uptimeSec: number;
  memoryRssMb: number;
  latencyMs: number;
}

interface CloudRunPreflightModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenGitHubDeploy?: () => void;
}

function formatMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function CloudRunPreflightModal({
  isOpen,
  onClose,
  onOpenGitHubDeploy,
}: CloudRunPreflightModalProps) {
  const [loading, setLoading] = useState(false);
  const [staticMode, setStaticMode] = useState(false);
  const [preflight, setPreflight] = useState<DeployPreflightResponse | null>(null);
  const [health, setHealth] = useState<HealthCheckResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [clearingCache, setClearingCache] = useState(false);

  const runDiagnostics = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    setStaticMode(false);
    try {
      const t0 = performance.now();
      const [healthRes, preflightRes] = await Promise.all([
        fetch('/api/health', { cache: 'no-store' }),
        fetch('/api/deploy-preflight', { cache: 'no-store' }),
      ]);
      const latencyMs = Math.max(1, Math.round(performance.now() - t0));

      const healthType = healthRes.headers.get('content-type') || '';
      const preflightType = preflightRes.headers.get('content-type') || '';
      if (
        !healthType.includes('application/json') ||
        !preflightType.includes('application/json')
      ) {
        setStaticMode(true);
        setLoading(false);
        return;
      }

      if (healthRes.ok) {
        const hData = (await healthRes.json()) as Omit<HealthCheckResult, 'latencyMs'>;
        setHealth({ ...hData, latencyMs });
      }
      if (preflightRes.ok) {
        const pData = (await preflightRes.json()) as DeployPreflightResponse;
        setPreflight(pData);
      } else {
        setErrorMsg('El servidor no pudo generar el diagnóstico de publicación.');
      }
    } catch {
      setErrorMsg('No se pudo conectar con /api/deploy-preflight para verificar el paquete.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    void runDiagnostics();
  }, [isOpen, runDiagnostics]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const limitBytes = preflight?.limitBytes ?? 250 * 1024 * 1024;
  const sourceBytes = preflight?.sourceBundleBytes ?? 0;
  const distBytes = preflight?.distBytes ?? 0;
  const combinedSourceAndDist = sourceBytes + distBytes;
  const usagePct = Math.min(100, Math.round((sourceBytes / limitBytes) * 1000) / 10);
  const combinedPct = Math.min(
    100,
    Math.round((combinedSourceAndDist / limitBytes) * 1000) / 10
  );

  const handleClearPwaCache = async () => {
    setClearingCache(true);
    try {
      await forceClearPwaCacheAndReload();
    } finally {
      setClearingCache(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cloudrun-preflight-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-sky-700">
              <Cloud className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="cloudrun-preflight-title"
                className="truncate text-sm font-bold text-slate-900 sm:text-base"
              >
                Avisos Preventivos de Publicación · Cloud Run y AI Studio
              </h2>
              <p className="truncate text-xs text-slate-600">
                Verificación de cuota 250 MB, salud del servicio y prevención de desincronización al publicar
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar avisos de publicación"
            className="sgm-close-btn"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto bg-slate-50 p-4 sm:p-6">
          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3.5">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs tabular-nums">
              <span className="font-bold text-slate-900">
                Estado General:{' '}
                {staticMode ? (
                  <span className="text-sky-700">Sitio Estático</span>
                ) : preflight?.overallStatus === 'critical' ? (
                  <span className="text-rose-700">Riesgo Crítico (&gt;= 250 MB)</span>
                ) : preflight?.overallStatus === 'warning' ? (
                  <span className="text-amber-700">Advertencia Preventiva</span>
                ) : preflight ? (
                  <span className="text-emerald-700">Apto para Publicar</span>
                ) : (
                  <span className="text-slate-500">Verificando...</span>
                )}
              </span>
              {health && (
                <>
                  <span className="text-slate-300">·</span>
                  <span className="text-slate-600">
                    Salud /api/health: {health.latencyMs} ms · RAM {health.memoryRssMb} MB
                  </span>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void runDiagnostics()}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-sky-600 hover:text-sky-700 disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Volver a Verificar</span>
              </button>
              {onOpenGitHubDeploy && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenGitHubDeploy();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-slate-500"
                >
                  <GitBranch className="h-3.5 w-3.5 text-slate-700" />
                  <span>Respaldo GitHub Pages</span>
                </button>
              )}
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-medium text-rose-900">
              {errorMsg}
            </div>
          )}

          {staticMode ? (
            <div className="rounded-xl border border-sky-200 bg-sky-50 p-4 text-xs text-sky-950">
              <div className="font-bold">Entorno Estático Detectado</div>
              <p className="mt-1 leading-relaxed">
                Esta instancia corre como sitio estático (sin servidor Cloud Run adjunto). Las verificaciones de cuota 250 MB de Google AI Studio se ejecutan cuando abres la app dentro del entorno de desarrollo de AI Studio.
              </p>
            </div>
          ) : (
            preflight && (
              <>
                {/* Package Quota Gauge (250 MB) */}
                <section className="rounded-xl border border-slate-200 bg-white p-4 tabular-nums">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-900 sm:text-sm">
                      <HardDrive className="h-4 w-4 text-sky-700" />
                      <span>Control de Tamaño del Paquete vs. Límite 250 MB</span>
                    </div>
                    <span className="font-mono text-xs font-bold text-slate-900">
                      {formatMb(sourceBytes)} fuente · {formatMb(combinedSourceAndDist)} con dist / 250.00 MB
                    </span>
                  </div>

                  <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full transition-all ${
                        preflight.overallStatus === 'critical'
                          ? 'bg-rose-600'
                          : preflight.overallStatus === 'warning'
                            ? 'bg-amber-500'
                            : 'bg-emerald-600'
                      }`}
                      style={{ width: `${Math.max(3, combinedPct)}%` }}
                    />
                  </div>

                  <div className="mt-2.5 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                      <div className="text-[11px] text-slate-500">Código fuente (src/)</div>
                      <div className="mt-0.5 font-mono font-bold text-slate-900">
                        {formatMb(preflight.srcBytes)}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                      <div className="text-[11px] text-slate-500">Archivos PDF (public/)</div>
                      <div className="mt-0.5 font-mono font-bold text-slate-900">
                        {formatMb(preflight.publicBytes)}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                      <div className="text-[11px] text-slate-500">Compilado (dist/)</div>
                      <div className="mt-0.5 font-mono font-bold text-slate-900">
                        {formatMb(preflight.distBytes)}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                      <div className="text-[11px] text-slate-500">Uso de Cuota</div>
                      <div className="mt-0.5 font-mono font-bold text-emerald-700">
                        {usagePct}% ({preflight.sourceFileCount} arch.)
                      </div>
                    </div>
                  </div>
                </section>

                {/* Active Preventive Warnings List */}
                <section className="rounded-xl border border-slate-200 bg-white p-4">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                    Avisos Automáticos de Pre-Despliegue
                  </h3>
                  <div className="mt-2.5 space-y-2">
                    {preflight.avisos.map((aviso) => (
                      <div
                        key={aviso.id}
                        className={`flex items-start gap-2.5 rounded-lg border p-3 text-xs ${
                          aviso.severity === 'critical'
                            ? 'border-rose-200 bg-rose-50 text-rose-950'
                            : aviso.severity === 'warning'
                              ? 'border-amber-200 bg-amber-50 text-amber-950'
                              : 'border-emerald-200 bg-emerald-50 text-emerald-950'
                        }`}
                      >
                        {aviso.severity === 'critical' ? (
                          <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
                        ) : aviso.severity === 'warning' ? (
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                        ) : (
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                        )}
                        <div>
                          <div className="font-bold">{aviso.title}</div>
                          <p className="mt-0.5 leading-relaxed opacity-90">{aviso.detail}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Heaviest Files Watchlist */}
                {preflight.heavyAssets.length > 0 && (
                  <section className="rounded-xl border border-slate-200 bg-white p-4 tabular-nums">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                      Vigilancia de Archivos Mayores a 1 MB (Prevención de Cuota)
                    </h3>
                    <div className="mt-2 divide-y divide-slate-100 text-xs">
                      {preflight.heavyAssets.map((asset) => (
                        <div
                          key={asset.relativePath}
                          className="flex items-center justify-between gap-2 py-1.5"
                        >
                          <span className="truncate font-mono text-slate-700">
                            {asset.relativePath}
                          </span>
                          <span className="shrink-0 font-mono font-bold text-slate-900">
                            {formatMb(asset.sizeBytes)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </>
            )
          )}

          {/* Preventive Protocol & Applied Fixes */}
          <section className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-900 sm:text-sm">
              <ShieldCheck className="h-4 w-4 text-emerald-700" />
              <span>
                Correctivos Aplicados y Protocolo ante &quot;Failed to update Cloud Run service&quot;
              </span>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="flex items-center gap-1.5 font-bold text-slate-900">
                  <Server className="h-3.5 w-3.5 text-sky-700" />
                  <span>Correctivos Técnicos Integrados</span>
                </div>
                <ul className="mt-1.5 space-y-1 text-slate-700">
                  <li>
                    • Exclusión activa de <span className="font-mono">node_modules</span>,{' '}
                    <span className="font-mono">dev-dist</span> y archivos temporales vía{' '}
                    <span className="font-mono">.dockerignore</span> y{' '}
                    <span className="font-mono">.gcloudignore</span>.
                  </li>
                  <li>
                    • Carga perezosa de Vite solo en desarrollo para arranque rápido de{' '}
                    <span className="font-mono">server.ts</span> en producción.
                  </li>
                  <li>
                    • Cierre ordenado (<span className="font-mono">SIGTERM</span>) de HTTP y WebSockets para evitar bloqueos entre revisiones de Cloud Run.
                  </li>
                  <li>
                    • División de paquetes pesados (PDF, Excel, gráficos) en compilación Vite para menor consumo de memoria.
                  </li>
                </ul>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="flex items-center gap-1.5 font-bold text-slate-900">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-700" />
                  <span>Qué hacer si aparece &quot;Failed to publish app&quot;</span>
                </div>
                <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-slate-700">
                  <li>
                    <strong>No presionar Publish repetidamente:</strong> espere 45–60 s si acaba de editar o reiniciar el servidor para evitar conflicto de estado previo en Cloud Run.
                  </li>
                  <li>
                    <strong>Verificar cuota (&lt; 250 MB):</strong> confirme arriba que el paquete siga en verde antes de publicar nuevos PDFs o imágenes.
                  </li>
                  <li>
                    <strong>Limpiar caché si hubo desincronización:</strong> use el botón inferior para limpiar el Service Worker y recargar el estado.
                  </li>
                  <li>
                    <strong>Falla transitoria de Google Cloud:</strong> si falla dos veces seguidas, aguarde 2–3 minutos, recargue AI Studio o publique respaldo en GitHub Pages.
                  </li>
                </ol>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => void handleClearPwaCache()}
                disabled={clearingCache}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-sky-600 hover:text-sky-700 disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${clearingCache ? 'animate-spin' : ''}`} />
                <span>Limpiar Caché PWA y Recargar</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
              >
                Entendido
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
