import { FormEvent, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Cloud,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileArchive,
  FileCode2,
  FileText,
  GitBranch,
  KeyRound,
  Loader2,
  Lock,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Terminal,
  Upload,
  X,
} from 'lucide-react';
import { withBaseUrl } from '../data/activitiesData';
import { signInWithGooglePopup, subscribeFirebaseAuth } from '../firebase';
import { forceClearPwaCacheAndReload } from '../utils/offlineCache';

interface GitHubDeployAssistantModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type DeployTab = 'guia' | 'diagnostico' | 'workflow';
type ServerAuthMode = 'loading' | 'needs_claim' | 'configured_env' | 'configured_claimed' | 'static_only';

interface ExportManifestSummary {
  fileCount: number;
  totalBytes: number;
  files: { relativePath: string; sizeBytes: number }[];
}

const CHECKLIST_STORAGE_KEY = 'sgm_api653_github_deploy_checklist_v1';

const REPO_URL = 'https://github.com/sanchezrodriguezdannyjose-byte/API653-INVERSORA';
const UPLOAD_URL = 'https://github.com/sanchezrodriguezdannyjose-byte/API653-INVERSORA/upload/main';
const ACTIONS_URL = 'https://github.com/sanchezrodriguezdannyjose-byte/API653-INVERSORA/actions';
const PAGES_SETTINGS_URL =
  'https://github.com/sanchezrodriguezdannyjose-byte/API653-INVERSORA/settings/pages';
const PUBLIC_URL = 'https://sanchezrodriguezdannyjose-byte.github.io/API653-INVERSORA/';
const PUBLIC_DOMAIN = 'sanchezrodriguezdannyjose-byte.github.io';
const FIREBASE_AUTH_URL =
  'https://console.firebase.google.com/project/elated-grove-bwpgt/authentication/settings';

const MAINT_YML_CONTENT = `name: Desplegar en GitHub Pages

on:
  push:
    branches:
      - main
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: false

jobs:
  build-and-deploy:
    name: Compilar con Bun y Desplegar en GitHub Pages
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: \${{ steps.deployment.outputs.page_url }}
    steps:
      - name: Descargar código del repositorio
        uses: actions/checkout@v4

      - name: Instalar Bun
        uses: oven-sh/setup-bun@v2
        with:
          bun-version: latest

      - name: Instalar dependencias con Bun
        run: bun install

      - name: Compilar aplicación (dist)
        run: bun run build

      - name: Configurar GitHub Pages
        uses: actions/configure-pages@v5

      - name: Subir artefacto dist
        uses: actions/upload-pages-artifact@v3
        with:
          path: ./dist

      - name: Publicar en entorno github-pages
        id: deployment
        uses: actions/deploy-pages@v4
`;

const KEY_UPDATED_FILES = [
  {
    path: 'vite.config.ts',
    role: 'Base dinámica (/API653-INVERSORA/ en GitHub Actions y / en AI Studio) + PWA manifest',
  },
  {
    path: 'index.html',
    role: 'Íconos Apple Touch y PWA resueltos con %BASE_URL%',
  },
  {
    path: '.github/workflows/maint.yml',
    role: 'Flujo oficial con Bun (bun install + bun run build + deploy-pages)',
  },
  {
    path: 'public/.nojekyll',
    role: 'Evita que GitHub Pages ignore archivos o carpetas especiales de Vite',
  },
  {
    path: 'src/data/activitiesData.ts',
    role: 'Helper withBaseUrl() para rutas de PDFs oficiales sin error 404 en subcarpeta',
  },
  {
    path: 'src/utils/offlineCache.ts',
    role: 'Caché PWA compatible con subruta + recarga forzada de caché',
  },
  {
    path: 'server.ts',
    role: 'Exportador ZIP seguro del proyecto desde Google AI Studio',
  },
  {
    path: 'src/components/modules/GlobalArchiverModuleView.tsx',
    role: 'Archivador Registro API 653 con sincronización Google / Firestore en tiempo real',
  },
  {
    path: 'src/firebase.ts / firebase-applet-config.json',
    role: 'Conexión del proyecto Firebase para persistencia global multi-dispositivo',
  },
  {
    path: 'src/components/GitHubDeployAssistantModal.tsx',
    role: 'Centro operativo protegido para exportación ZIP y despliegue a GitHub Pages',
  },
];

interface DeployStep {
  id: string;
  phase: string;
  title: string;
  summary: string;
  verification: string;
  notes: string[];
}

const DEPLOY_STEPS: DeployStep[] = [
  {
    id: 'step_1_export',
    phase: 'Paso 1 · En Google AI Studio (Exportación Directa)',
    title: 'Descargar el paquete ZIP completo generado desde este proyecto',
    summary:
      'Haz clic en "Descargar ZIP del Proyecto" aquí abajo para bajar un archivo .zip limpio con todas las carpetas y archivos actualizados (sin node_modules ni secretos). Descomprímelo en tu equipo.',
    verification: 'Dispones en tu computadora o teléfono del paquete ZIP descomprimido listo para subir.',
    notes: [
      'El ZIP ya incluye automáticamente .github/workflows/maint.yml, public/.nojekyll, vite.config.ts, src/ y public/.',
      'Excluye automáticamente node_modules, dist y archivos privados de entorno.',
    ],
  },
  {
    id: 'step_2_upload',
    phase: 'Paso 2 · En GitHub (Rama main)',
    title: 'Subir carpetas y archivos a API653-INVERSORA y confirmar Commit',
    summary:
      'En la pestaña Code del repositorio, entra a Add file > Upload files, arrastra todo el contenido de la carpeta descomprimida (src, public, .github y archivos raíz) y guarda con Commit changes en main.',
    verification: 'El historial de commits en la rama main muestra el nuevo envío guardado.',
    notes: [
      'Arrastra todas las carpetas internas de la carpeta descomprimida (no la carpeta contenedora) para que vite.config.ts, package.json, src/ y .github/ queden en la raíz del repositorio.',
      'Si usas Mac o Linux, recuerda habilitar "Ver archivos ocultos" (Cmd+Shift+.) para que también se suba .github/workflows/maint.yml y public/.nojekyll.',
    ],
  },
  {
    id: 'step_3_actions',
    phase: 'Paso 3 · Pestaña Actions',
    title: 'Esperar la compilación con Bun (maint.yml) y verificar círculo verde',
    summary:
      'Abre la pestaña Actions y supervisa el flujo "Desplegar en GitHub Pages" (maint.yml). El trabajo build-and-deploy instalará dependencias con Bun, compilará dist y publicará en github-pages.',
    verification: 'La ejecución muestra círculo verde sin errores en rojo.',
    notes: [
      'Si aparece X roja en el paso de deploy-pages, entra en Settings > Pages y verifica que Source esté configurado como "GitHub Actions".',
      'Si aparece X roja en bun run build, abre el log del trabajo build-and-deploy para ver la línea exacta.',
    ],
  },
  {
    id: 'step_4_firebase_domain',
    phase: 'Paso 4 · Firebase Console (Obligatorio para Archivador)',
    title: 'Autorizar el dominio de GitHub Pages en Firebase Authentication',
    summary:
      'Para que el inicio de sesión con Google dentro del Archivador "Registro API 653" funcione desde GitHub Pages, agrega el dominio sanchezrodriguezdannyjose-byte.github.io a los dominios autorizados de Firebase.',
    verification:
      'Firebase Authentication > Settings > Authorized domains incluye sanchezrodriguezdannyjose-byte.github.io.',
    notes: [
      'Sin este paso, Google Sign-In mostrará "auth/unauthorized-domain" al abrir el enlace público.',
      'Solo se configura una vez en Firebase Console y queda activo para todos tus dispositivos.',
    ],
  },
  {
    id: 'step_5_safari',
    phase: 'Paso 5 · Safari en iPhone y Escritorio',
    title: 'Abrir el enlace público, limpiar caché vieja e instalar acceso directo',
    summary:
      'Abre https://sanchezrodriguezdannyjose-byte.github.io/API653-INVERSORA/ en Safari (o navegación privada la primera vez). Si ya la tenías instalada en iPhone, borra caché o vuelve a usar Compartir > Añadir a pantalla de inicio.',
    verification:
      'La app muestra el módulo Registro API 653 y los últimos cambios sin pantalla en blanco.',
    notes: [
      'Las PWAs en iOS Safari retienen caché del Service Worker anterior hasta que recargas o limpias caché.',
      'Usa el botón "Limpiar Caché PWA y Recargar" disponible abajo si el navegador sigue mostrando una versión vieja.',
    ],
  },
];

function loadChecklist(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(CHECKLIST_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

function formatCompactBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function GitHubDeployAssistantModal({
  isOpen,
  onClose,
}: GitHubDeployAssistantModalProps) {
  const [authMode, setAuthMode] = useState<ServerAuthMode>('loading');
  const [pinInput, setPinInput] = useState('');
  const [pinConfirmInput, setPinConfirmInput] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);

  // Kept strictly in React state memory (never localStorage/sessionStorage)
  const [deployToken, setDeployToken] = useState<string | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);

  const [activeTab, setActiveTab] = useState<DeployTab>('guia');
  const [checklist, setChecklist] = useState<Record<string, boolean>>(() => loadChecklist());
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isClearingCache, setIsClearingCache] = useState(false);
  const [showPdfPreview, setShowPdfPreview] = useState(false);

  const [manifestSummary, setManifestSummary] = useState<ExportManifestSummary | null>(null);
  const [isExportingZip, setIsExportingZip] = useState(false);
  const [exportZipMsg, setExportZipMsg] = useState<string | null>(null);

  const isUnlocked =
    authMode === 'static_only'
      ? Boolean(firebaseUser && firebaseUser.emailVerified)
      : Boolean(deployToken);

  useEffect(() => {
    const unsub = subscribeFirebaseAuth((user) => {
      setFirebaseUser(user);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!isOpen) {
      setDeployToken(null);
      setPinInput('');
      setPinConfirmInput('');
      setPinError(null);
      setShowPin(false);
      setShowPdfPreview(false);
      setManifestSummary(null);
      setExportZipMsg(null);
      return;
    }

    let cancelled = false;
    setAuthMode('loading');
    setPinError(null);

    (async () => {
      try {
        const res = await fetch('/api/deploy-auth/status', {
          method: 'GET',
          headers: { Accept: 'application/json' },
        });
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || !contentType.includes('application/json')) {
          if (!cancelled) setAuthMode('static_only');
          return;
        }
        const data = (await res.json()) as { ok?: boolean; mode?: ServerAuthMode };
        if (!cancelled && data.ok && data.mode) {
          setAuthMode(data.mode);
        } else if (!cancelled) {
          setAuthMode('static_only');
        }
      } catch {
        if (!cancelled) setAuthMode('static_only');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !deployToken) return;
    let cancelled = false;

    (async () => {
      try {
        const res = await fetch('/api/export-project-manifest', {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${deployToken}`,
          },
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          ok?: boolean;
          fileCount?: number;
          totalBytes?: number;
          files?: { relativePath: string; sizeBytes: number }[];
        };
        if (!cancelled && data.ok && typeof data.fileCount === 'number') {
          setManifestSummary({
            fileCount: data.fileCount,
            totalBytes: data.totalBytes ?? 0,
            files: data.files ?? [],
          });
        }
      } catch {
        // Ignore non-fatal manifest fetch issue
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isOpen, deployToken]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const completedStepsCount = useMemo(
    () => DEPLOY_STEPS.filter((s) => checklist[s.id]).length,
    [checklist]
  );

  const runtimeDiag = useMemo(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const href = typeof window !== 'undefined' ? window.location.href : '';
    const baseEnv =
      (typeof import.meta !== 'undefined' &&
        (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL) ||
      '/';
    const isGithubPages = origin.includes('github.io');
    const swSupported = typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
    return {
      origin,
      href,
      baseEnv,
      isGithubPages,
      swSupported,
      pdfUrl: withBaseUrl('assets/aistudio/REPOSITORIO_ea64b810.pdf'),
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = pinInput.trim();
    if (!trimmed) {
      setPinError('Ingresa la clave de acceso.');
      return;
    }

    if (authMode === 'needs_claim') {
      if (trimmed.length < 4) {
        setPinError('La clave debe tener al menos 4 caracteres.');
        return;
      }
      if (pinConfirmInput.trim() && pinConfirmInput.trim() !== trimmed) {
        setPinError('Las claves ingresadas no coinciden.');
        return;
      }
    }

    setAuthSubmitting(true);
    setPinError(null);

    try {
      const endpoint =
        authMode === 'needs_claim' ? '/api/deploy-auth/claim' : '/api/deploy-auth/verify';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: trimmed }),
      });
      const data = (await res.json()) as { ok?: boolean; token?: string; error?: string };

      if (!res.ok || !data.ok || !data.token) {
        if (res.status === 409 && authMode === 'needs_claim') {
          setAuthMode('configured_claimed');
          setPinError('La clave ya fue registrada previamente. Ingrésala para desbloquear.');
        } else {
          setPinError(data.error || 'No se pudo validar la clave.');
        }
        return;
      }

      setDeployToken(data.token);
      setPinInput('');
      setPinConfirmInput('');
      setPinError(null);
    } catch {
      setPinError('Error de conexión con el servidor local.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleStaticGoogleUnlock = async () => {
    setAuthSubmitting(true);
    setPinError(null);
    try {
      await signInWithGooglePopup();
    } catch (err) {
      setPinError(
        err instanceof Error
          ? err.message
          : 'No se pudo iniciar sesión con Google en este navegador.'
      );
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleDownloadProjectZip = async () => {
    if (!deployToken) return;
    setIsExportingZip(true);
    setExportZipMsg(null);
    try {
      const res = await fetch('/api/export-project-zip', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${deployToken}`,
        },
      });
      if (!res.ok) {
        const errData = (await res.json().catch(() => null)) as { error?: string } | null;
        setExportZipMsg(errData?.error || 'No se pudo generar el ZIP del proyecto.');
        return;
      }

      const fileCountHeader = res.headers.get('X-Export-File-Count');
      const blob = await res.blob();
      const stamp = new Date().toISOString().slice(0, 10);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `API653-INVERSORA-export-${stamp}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);

      setChecklist((prev) => {
        const next = { ...prev, step_1_export: true };
        try {
          localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Ignore storage error
        }
        return next;
      });

      setExportZipMsg(
        `ZIP generado correctamente (${fileCountHeader || manifestSummary?.fileCount || 'todos'} archivos · ${formatCompactBytes(blob.size)}).`
      );
    } catch {
      setExportZipMsg('Error descargando el paquete ZIP del proyecto.');
    } finally {
      setIsExportingZip(false);
    }
  };

  const toggleChecklistStep = (stepId: string) => {
    setChecklist((prev) => {
      const next = { ...prev, [stepId]: !prev[stepId] };
      try {
        localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
  };

  const resetChecklist = () => {
    setChecklist({});
    try {
      localStorage.removeItem(CHECKLIST_STORAGE_KEY);
    } catch {
      // Ignore storage error
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 2000);
    } catch {
      // Fallback ignored
    }
  };

  const handleDownloadMaintYml = () => {
    const blob = new Blob([MAINT_YML_CONTENT], { type: 'text/yaml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'maint.yml';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleClearCacheReload = async () => {
    setIsClearingCache(true);
    await forceClearPwaCacheAndReload();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-xs sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="github-deploy-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-700 bg-white shadow-2xl">
        {/* Top Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-800 bg-slate-900 px-4 py-3 text-white sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-sky-500/40 bg-sky-500/15 text-sky-300">
              {isUnlocked ? <GitBranch className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
            </div>
            <div className="min-w-0">
              <h2
                id="github-deploy-modal-title"
                className="truncate text-sm font-bold tracking-tight sm:text-base"
              >
                Actualización del Sistema · GitHub Pages
              </h2>
              <p className="truncate text-[11px] text-slate-300">
                Repositorio sanchezrodriguezdannyjose-byte/API653-INVERSORA · Rama main · maint.yml
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {isUnlocked && authMode !== 'static_only' && (
              <button
                type="button"
                onClick={() => {
                  setDeployToken(null);
                  setPinInput('');
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:bg-slate-700"
              >
                <Lock className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Bloquear</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar ventana"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-700 bg-slate-800 text-slate-300 transition-colors hover:bg-slate-700 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        {authMode === 'loading' ? (
          <div className="flex flex-1 items-center justify-center bg-slate-50 p-10">
            <div className="flex items-center gap-2.5 text-xs font-semibold text-slate-600">
              <Loader2 className="h-4 w-4 animate-spin text-sky-700" />
              <span>Verificando entorno de acceso...</span>
            </div>
          </div>
        ) : !isUnlocked ? (
          <div className="flex flex-1 items-center justify-center bg-slate-50 p-6 sm:p-10">
            {authMode === 'static_only' ? (
              <div className="w-full max-w-md space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-sky-300">
                    <Cloud className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      Acceso en Sitio Público (GitHub Pages)
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      Inicia sesión con tu cuenta Google autorizada para consultar la guía operativa
                      de despliegue y limpiar la caché PWA. La exportación directa del ZIP se
                      realiza desde Google AI Studio.
                    </p>
                  </div>
                </div>

                {pinError && (
                  <div
                    role="alert"
                    className="flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
                  >
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>{pinError}</span>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleStaticGoogleUnlock()}
                    disabled={authSubmitting}
                    className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
                  >
                    {authSubmitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ShieldCheck className="h-4 w-4 text-sky-300" />
                    )}
                    Verificar con Google
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={(e) => void handleAuthSubmit(e)}
                className="w-full max-w-md space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-sky-300">
                    <KeyRound className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      {authMode === 'needs_claim'
                        ? 'Activar Clave de Administración (Primer Uso)'
                        : 'Acceso Protegido de Administración'}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      {authMode === 'needs_claim'
                        ? 'Registra por primera vez tu clave de administrador en el servidor (ej. la clave asignada para el proceso) para habilitar la exportación ZIP y el centro de despliegue.'
                        : 'Ingresa la clave verificada en el servidor para habilitar la exportación ZIP del proyecto y las herramientas de actualización a GitHub Pages.'}
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="deploy-access-pin"
                      className="block text-xs font-semibold text-slate-800"
                    >
                      {authMode === 'needs_claim'
                        ? 'Nueva clave de acceso'
                        : 'Clave de acceso'}
                    </label>
                    <div className="relative">
                      <input
                        id="deploy-access-pin"
                        type={showPin ? 'text' : 'password'}
                        inputMode="numeric"
                        autoComplete="off"
                        autoFocus
                        value={pinInput}
                        onChange={(e) => {
                          setPinInput(e.target.value);
                          if (pinError) setPinError(null);
                        }}
                        placeholder="Ingresa la clave..."
                        className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 pr-10 font-mono text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPin((prev) => !prev)}
                        aria-label={showPin ? 'Ocultar clave' : 'Mostrar clave'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-500 hover:text-slate-800"
                      >
                        {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  {authMode === 'needs_claim' && (
                    <div className="space-y-1.5">
                      <label
                        htmlFor="deploy-access-pin-confirm"
                        className="block text-xs font-semibold text-slate-800"
                      >
                        Confirmar clave (opcional)
                      </label>
                      <input
                        id="deploy-access-pin-confirm"
                        type={showPin ? 'text' : 'password'}
                        inputMode="numeric"
                        autoComplete="off"
                        value={pinConfirmInput}
                        onChange={(e) => {
                          setPinConfirmInput(e.target.value);
                          if (pinError) setPinError(null);
                        }}
                        placeholder="Repite la clave si deseas confirmarla..."
                        className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 font-mono text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
                      />
                    </div>
                  )}

                  {pinError && (
                    <div
                      role="alert"
                      className="flex items-center gap-1.5 pt-1 text-xs font-medium text-red-700"
                    >
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      <span>{pinError}</span>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={authSubmitting}
                    className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
                  >
                    {authSubmitting ? (
                      <Loader2 className="h-4 w-4 animate-spin text-sky-300" />
                    ) : (
                      <ShieldCheck className="h-4 w-4 text-sky-300" />
                    )}
                    {authMode === 'needs_claim'
                      ? 'Guardar Clave y Desbloquear'
                      : 'Desbloquear Centro'}
                  </button>
                </div>
              </form>
            )}
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col bg-slate-50">
            {/* Quick Repo Bar + Direct ZIP Export */}
            <div className="border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {deployToken && (
                    <button
                      type="button"
                      onClick={() => void handleDownloadProjectZip()}
                      disabled={isExportingZip}
                      className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-emerald-800 disabled:opacity-60"
                    >
                      {isExportingZip ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <FileArchive className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {isExportingZip
                          ? 'Empaquetando ZIP...'
                          : 'Exportar ZIP del Proyecto'}
                      </span>
                    </button>
                  )}

                  <a
                    href={REPO_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-sky-600 hover:text-sky-700"
                  >
                    <GitBranch className="h-3.5 w-3.5 text-slate-600" />
                    <span>Repositorio (Code)</span>
                    <ExternalLink className="h-3 w-3 text-slate-400" />
                  </a>
                  <a
                    href={UPLOAD_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-md bg-sky-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-800"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>Subir Archivos (main)</span>
                    <ExternalLink className="h-3 w-3 text-sky-200" />
                  </a>
                  <a
                    href={ACTIONS_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-emerald-600 hover:text-emerald-700"
                  >
                    <Terminal className="h-3.5 w-3.5 text-emerald-700" />
                    <span>Pestaña Actions</span>
                    <ExternalLink className="h-3 w-3 text-slate-400" />
                  </a>
                  <a
                    href={PUBLIC_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-md border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-900 hover:bg-emerald-100"
                  >
                    <Smartphone className="h-3.5 w-3.5 text-emerald-700" />
                    <span>Enlace Público iPhone/PC</span>
                    <ExternalLink className="h-3 w-3 text-emerald-600" />
                  </a>
                </div>
              </div>

              {/* Navigation Tabs */}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex rounded-lg bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setActiveTab('guia')}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                      activeTab === 'guia'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Guía Paso a Paso ({completedStepsCount}/{DEPLOY_STEPS.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('diagnostico')}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                      activeTab === 'diagnostico'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Recomendaciones y Estado
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('workflow')}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                      activeTab === 'workflow'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Workflow maint.yml y PDF
                  </button>
                </div>

                {activeTab === 'guia' && (
                  <button
                    type="button"
                    onClick={resetChecklist}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reiniciar progreso
                  </button>
                )}
              </div>
            </div>

            {/* Scrollable Tab Content */}
            <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
              {activeTab === 'guia' && (
                <div className="space-y-4">
                  {/* Direct Google AI Studio Export Banner */}
                  {deployToken ? (
                    <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4">
                      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                        <div className="space-y-1">
                          <div className="text-xs font-bold text-emerald-950">
                            Exportador Automático del Proyecto Listo (Google AI Studio)
                          </div>
                          <p className="text-xs leading-relaxed text-emerald-900">
                            Genera un paquete <span className="font-mono font-semibold">.zip</span>{' '}
                            limpio directamente desde el código actual
                            {manifestSummary
                              ? ` (${manifestSummary.fileCount} archivos · ${formatCompactBytes(manifestSummary.totalBytes)} sin comprimir)`
                              : ''}
                            , incluyendo <span className="font-mono">.github/workflows/maint.yml</span> y{' '}
                            <span className="font-mono">public/.nojekyll</span>.
                          </p>
                          {exportZipMsg && (
                            <div className="text-xs font-semibold text-emerald-950">
                              {exportZipMsg}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDownloadProjectZip()}
                          disabled={isExportingZip}
                          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-emerald-800 disabled:opacity-60"
                        >
                          {isExportingZip ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Download className="h-4 w-4" />
                          )}
                          {isExportingZip
                            ? 'Generando ZIP...'
                            : 'Descargar ZIP Completo'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-lg border border-sky-200 bg-sky-50 p-4 text-xs text-sky-950">
                      <div className="font-bold">
                        Importante sobre el flujo Google AI Studio → GitHub Pages
                      </div>
                      <p className="mt-1 leading-relaxed text-sky-900">
                        Para descargar el paquete ZIP completo actualizado, abre la aplicación dentro
                        de Google AI Studio y entra a este módulo; desde ahí el botón{' '}
                        <span className="font-semibold">Exportar ZIP del Proyecto</span> empaquetará
                        todo el código listo para subir a <span className="font-mono">{REPO_URL}</span>.
                      </p>
                    </div>
                  )}

                  <div className="space-y-3">
                    {DEPLOY_STEPS.map((step, index) => {
                      const done = Boolean(checklist[step.id]);
                      return (
                        <div
                          key={step.id}
                          className={`rounded-xl border p-4 transition-colors ${
                            done
                              ? 'border-emerald-300 bg-emerald-50/50'
                              : 'border-slate-200 bg-white'
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <button
                              type="button"
                              onClick={() => toggleChecklistStep(step.id)}
                              aria-label={`Marcar ${step.phase} como ${done ? 'pendiente' : 'completado'}`}
                              className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border text-xs font-bold transition-colors ${
                                done
                                  ? 'border-emerald-600 bg-emerald-600 text-white'
                                  : 'border-slate-300 bg-white text-slate-600 hover:border-sky-600'
                              }`}
                            >
                              {done ? <Check className="h-4 w-4" /> : index + 1}
                            </button>

                            <div className="min-w-0 flex-1 space-y-2">
                              <div>
                                <div className="text-[11px] font-bold text-sky-800">
                                  {step.phase}
                                </div>
                                <h3 className="text-sm font-bold text-slate-900">{step.title}</h3>
                              </div>

                              <p className="text-xs leading-relaxed text-slate-700">
                                {step.summary}
                              </p>

                              <div className="text-xs text-slate-800">
                                <span className="font-semibold text-emerald-800">
                                  Verificación:{' '}
                                </span>
                                {step.verification}
                              </div>

                              <ul className="space-y-1 border-t border-slate-100 pt-2 text-[11px] text-slate-600">
                                {step.notes.map((n, i) => (
                                  <li key={i} className="leading-relaxed">
                                    • {n}
                                  </li>
                                ))}
                              </ul>

                              {step.id === 'step_1_export' && deployToken && (
                                <div className="flex flex-wrap items-center gap-2 pt-1">
                                  <button
                                    type="button"
                                    onClick={() => void handleDownloadProjectZip()}
                                    disabled={isExportingZip}
                                    className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
                                  >
                                    {isExportingZip ? (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                      <FileArchive className="h-3.5 w-3.5" />
                                    )}
                                    Descargar ZIP del Proyecto
                                  </button>
                                </div>
                              )}

                              {step.id === 'step_2_upload' && (
                                <div className="flex flex-wrap items-center gap-2 pt-1">
                                  <a
                                    href={UPLOAD_URL}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 rounded-md border border-sky-300 bg-sky-50 px-2.5 py-1.5 text-xs font-semibold text-sky-900 hover:bg-sky-100"
                                  >
                                    <Upload className="h-3.5 w-3.5" />
                                    Ir a Upload files en rama main
                                    <ExternalLink className="h-3 w-3" />
                                  </a>
                                  <button
                                    type="button"
                                    onClick={handleDownloadMaintYml}
                                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                                  >
                                    <Download className="h-3.5 w-3.5" />
                                    Descargar maint.yml
                                  </button>
                                </div>
                              )}

                              {step.id === 'step_3_actions' && (
                                <div className="flex flex-wrap items-center gap-2 pt-1">
                                  <a
                                    href={ACTIONS_URL}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:border-emerald-600"
                                  >
                                    <Terminal className="h-3.5 w-3.5 text-emerald-700" />
                                    Abrir GitHub Actions
                                    <ExternalLink className="h-3 w-3" />
                                  </a>
                                  <a
                                    href={PAGES_SETTINGS_URL}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:border-sky-600"
                                  >
                                    Configuración GitHub Pages
                                    <ExternalLink className="h-3 w-3" />
                                  </a>
                                </div>
                              )}

                              {step.id === 'step_4_firebase_domain' && (
                                <div className="flex flex-wrap items-center gap-2 pt-1">
                                  <button
                                    type="button"
                                    onClick={() => void handleCopy('domain', PUBLIC_DOMAIN)}
                                    className="inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-950 hover:bg-amber-100"
                                  >
                                    {copiedId === 'domain' ? (
                                      <Check className="h-3.5 w-3.5 text-emerald-700" />
                                    ) : (
                                      <ClipboardCopy className="h-3.5 w-3.5" />
                                    )}
                                    <span>
                                      {copiedId === 'domain'
                                        ? 'Dominio copiado'
                                        : `Copiar dominio: ${PUBLIC_DOMAIN}`}
                                    </span>
                                  </button>
                                  <a
                                    href={FIREBASE_AUTH_URL}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:border-sky-600"
                                  >
                                    Abrir Firebase Authentication
                                    <ExternalLink className="h-3 w-3" />
                                  </a>
                                </div>
                              )}

                              {step.id === 'step_5_safari' && (
                                <div className="flex flex-wrap items-center gap-2 pt-1">
                                  <button
                                    type="button"
                                    onClick={() => void handleCopy('public_url', PUBLIC_URL)}
                                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                                  >
                                    {copiedId === 'public_url' ? (
                                      <Check className="h-3.5 w-3.5 text-emerald-700" />
                                    ) : (
                                      <ClipboardCopy className="h-3.5 w-3.5" />
                                    )}
                                    {copiedId === 'public_url'
                                      ? 'Enlace copiado'
                                      : 'Copiar enlace público'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleClearCacheReload()}
                                    disabled={isClearingCache}
                                    className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60"
                                  >
                                    <RefreshCw
                                      className={`h-3.5 w-3.5 ${
                                        isClearingCache ? 'animate-spin' : ''
                                      }`}
                                    />
                                    Limpiar Caché PWA y Recargar
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeTab === 'diagnostico' && (
                <div className="space-y-5">
                  <div className="rounded-xl border border-slate-200 bg-white p-4">
                    <h3 className="text-sm font-bold text-slate-900">
                      Estado Técnico Aplicado para GitHub Pages
                    </h3>
                    <p className="mt-1 text-xs text-slate-600">
                      Verificación de parámetros críticos para evitar pantalla en blanco, errores
                      404 en subrutas o fallo de instalación en iPhone Safari.
                    </p>

                    <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 text-xs">
                        <div className="flex items-center gap-2 font-bold text-emerald-900">
                          <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                          Ruta Base Dinámica (BASE_URL)
                        </div>
                        <div className="mt-1 text-slate-700">
                          Entorno actual:{' '}
                          <span className="font-mono font-semibold text-slate-900">
                            {runtimeDiag.baseEnv}
                          </span>
                          . En GitHub Actions usa{' '}
                          <span className="font-mono font-semibold">/API653-INVERSORA/</span>{' '}
                          automáticamente.
                        </div>
                      </div>

                      <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 text-xs">
                        <div className="flex items-center gap-2 font-bold text-emerald-900">
                          <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                          PDFs, Íconos iPhone y Service Worker
                        </div>
                        <div className="mt-1 text-slate-700">
                          Todos los íconos PWA, PDFs oficiales y archivos estáticos usan{' '}
                          <span className="font-mono">withBaseUrl()</span> +{' '}
                          <span className="font-mono">public/.nojekyll</span>.
                        </div>
                      </div>

                      <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 text-xs">
                        <div className="flex items-center gap-2 font-bold text-emerald-900">
                          <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                          Workflow maint.yml con Bun
                        </div>
                        <div className="mt-1 text-slate-700">
                          Configurado con <span className="font-mono">oven-sh/setup-bun@v2</span>,{' '}
                          <span className="font-mono">bun install</span>,{' '}
                          <span className="font-mono">bun run build</span> y trabajo{' '}
                          <span className="font-mono">build-and-deploy</span>.
                        </div>
                      </div>

                      <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs">
                        <div className="flex items-center gap-2 font-bold text-amber-950">
                          <AlertTriangle className="h-4 w-4 text-amber-700" />
                          Dominio Google Auth (Firebase)
                        </div>
                        <div className="mt-1 text-amber-900">
                          Agrega <span className="font-mono font-semibold">{PUBLIC_DOMAIN}</span>{' '}
                          en Firebase Console para que el Archivador sincronice en la nube desde
                          GitHub Pages.
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-600 tabular-nums">
                      Origen en ejecución:{' '}
                      <span className="font-mono font-semibold text-slate-900">
                        {runtimeDiag.origin || 'N/D'}
                      </span>{' '}
                      · Service Worker soportado: {runtimeDiag.swSupported ? 'Sí' : 'No'} · Modo:{' '}
                      {runtimeDiag.isGithubPages ? 'GitHub Pages Público' : 'Google AI Studio / Dev'}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-4">
                    <h3 className="text-sm font-bold text-slate-900">
                      Archivos Clave Preparados para Subir a GitHub
                    </h3>
                    <div className="mt-3 divide-y divide-slate-100">
                      {KEY_UPDATED_FILES.map((item) => (
                        <div
                          key={item.path}
                          className="flex flex-col justify-between gap-1 py-2.5 text-xs sm:flex-row sm:items-center"
                        >
                          <span className="font-mono font-semibold text-sky-800">{item.path}</span>
                          <span className="text-slate-600">{item.role}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'workflow' && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-slate-200 bg-white p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                          <FileCode2 className="h-4 w-4 text-sky-700" />
                          Archivo .github/workflows/maint.yml
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-600">
                          Asegúrate de que exista exactamente en esa ruta dentro de la rama{' '}
                          <span className="font-mono font-semibold">main</span>.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleCopy('maint_yml', MAINT_YML_CONTENT)}
                          className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                        >
                          {copiedId === 'maint_yml' ? (
                            <Check className="h-3.5 w-3.5 text-emerald-700" />
                          ) : (
                            <ClipboardCopy className="h-3.5 w-3.5" />
                          )}
                          {copiedId === 'maint_yml' ? 'YAML copiado' : 'Copiar YAML'}
                        </button>
                        <button
                          type="button"
                          onClick={handleDownloadMaintYml}
                          className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Descargar maint.yml
                        </button>
                      </div>
                    </div>

                    <pre className="mt-3 max-h-72 overflow-auto rounded-lg bg-slate-950 p-3.5 font-mono text-[11px] leading-relaxed text-slate-100">
                      {MAINT_YML_CONTENT}
                    </pre>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                          <FileText className="h-4 w-4 text-sky-700" />
                          Procedimiento Operativo Adjunto (REPOSITORIO)
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-600">
                          Documento oficial de actualización Google AI Studio → GitHub Pages.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setShowPdfPreview((prev) => !prev)}
                          className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          {showPdfPreview ? 'Ocultar vista previa' : 'Ver documento aquí'}
                        </button>
                        <a
                          href={runtimeDiag.pdfUrl}
                          download="Procedimiento_Actualizacion_GitHub_Pages_SGM_API653.pdf"
                          className="inline-flex items-center gap-1.5 rounded-md bg-sky-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-800"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Descargar PDF
                        </a>
                      </div>
                    </div>

                    {showPdfPreview && (
                      <div className="mt-3 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                        <iframe
                          title="Procedimiento Operativo Actualización GitHub Pages"
                          src={runtimeDiag.pdfUrl}
                          className="h-[440px] w-full"
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
