import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  MonitorDown,
  Smartphone,
  X,
} from 'lucide-react';
import { withBaseUrl } from '../data/activitiesData';
import {
  type DesktopBrowserType,
  resolveAppStandaloneUrl,
  usePWAInstall,
} from '../hooks/usePWAInstall';
import { IosSafariInstallModal } from './IosSafariInstallModal';

function renderDesktopBrowserSteps(
  desktopBrowser: DesktopBrowserType,
  isInIframe: boolean
) {
  if (desktopBrowser === 'safari') {
    return (
      <ol className="list-decimal space-y-1.5 pl-4 text-[11px] text-slate-700">
        <li>
          En la barra superior de <strong>Safari</strong>, abre{' '}
          <strong>Archivo → Añadir al Dock…</strong> (o pulsa el botón{' '}
          <strong>Compartir</strong>).
        </li>
        <li>
          Confirma el nombre <strong>SGM API 653</strong> y haz clic en{' '}
          <strong>Añadir</strong>.
        </li>
        <li>
          Ábrela desde el <strong>Dock</strong> o <strong>Launchpad</strong> como
          una aplicación independiente.
        </li>
      </ol>
    );
  }

  if (desktopBrowser === 'firefox') {
    return (
      <ol className="list-decimal space-y-1.5 pl-4 text-[11px] text-slate-700">
        <li>
          <strong>Firefox</strong> no incluye instalación directa de aplicaciones
          web en PC.
        </li>
        <li>
          Pulsa <strong>Copiar enlace</strong> y ábrelo en{' '}
          <strong>Google Chrome</strong> o <strong>Microsoft Edge</strong>.
        </li>
        <li>
          Haz clic en <strong>Instalar App</strong> (o en el ícono de instalación
          al extremo derecho de la barra de direcciones).
        </li>
      </ol>
    );
  }

  if (desktopBrowser === 'edge') {
    return (
      <>
        <ol className="list-decimal space-y-1.5 pl-4 text-[11px] text-slate-700">
          <li>
            Haz clic en el ícono <strong>Aplicaciones disponibles</strong> al
            extremo derecho de la barra de direcciones de Microsoft Edge.
          </li>
          <li>
            Si no aparece, abre el menú <strong>⋯ → Aplicaciones → Instalar este sitio como una aplicación</strong>.
          </li>
          <li>
            Confirma <strong>Instalar</strong> para fijarla en el menú Inicio, la
            barra de tareas o el Escritorio.
          </li>
        </ol>
        {!isInIframe && (
          <p className="text-[11px] text-slate-500">
            Si ya estaba instalada anteriormente, verás la opción «Abrir en la app»
            en la barra de direcciones.
          </p>
        )}
      </>
    );
  }

  return (
    <>
      <ol className="list-decimal space-y-1.5 pl-4 text-[11px] text-slate-700">
        <li>
          Haz clic en el ícono de instalación (<strong>monitor con flecha</strong>
          ) al extremo derecho de la barra de direcciones.
        </li>
        <li>
          Si no aparece, abre el menú{' '}
          <strong>⋮ → Guardar y compartir → Instalar SGM API 653</strong> (o{' '}
          <strong>Instalar página como app</strong>).
        </li>
        <li>
          Confirma <strong>Instalar</strong>. Quedará disponible en tu Escritorio,
          menú Inicio o Aplicaciones en una ventana propia.
        </li>
      </ol>
      {!isInIframe && (
        <p className="text-[11px] text-slate-500">
          {desktopBrowser === 'other'
            ? 'Para instalación directa en PC se recomienda abrir este enlace en Google Chrome o Microsoft Edge.'
            : 'Si ya estaba instalada anteriormente, verás el ícono «Abrir en la app» en la barra de direcciones.'}
        </p>
      )}
    </>
  );
}

export function PWAInstallButton() {
  const {
    isInstallable,
    isInstalled,
    isIOS,
    isDesktop,
    isInAppBrowser,
    desktopBrowser,
    isInIframe,
    standaloneUrl,
    installStatus,
    install,
    resetInstallStatus,
  } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const showInstallFeedbackModal =
    installStatus === 'installing' ||
    installStatus === 'installed' ||
    installStatus === 'error' ||
    showInstallGuide;

  useEffect(() => {
    if (!showInstallFeedbackModal || typeof window === 'undefined') return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowInstallGuide(false);
        resetInstallStatus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showInstallFeedbackModal, resetInstallStatus]);

  if (isInstalled && !showInstallFeedbackModal) {
    return null;
  }

  const handleCloseModal = () => {
    setShowInstallGuide(false);
    resetInstallStatus();
  };

  const handleCopyUrl = async () => {
    const urlToCopy = standaloneUrl || resolveAppStandaloneUrl();
    if (!urlToCopy) return;
    try {
      await navigator.clipboard.writeText(urlToCopy);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2500);
    } catch {
      // Clipboard API unavailable
    }
  };

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          title="Instalar SGM API 653 en iPhone o iPad (iOS)"
          className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-sky-600 bg-sky-50 px-2.5 py-1.5 text-[11px] font-semibold text-sky-900 transition-colors hover:bg-sky-100 sm:gap-1.5 sm:px-3 sm:text-xs"
        >
          <Smartphone className="h-3.5 w-3.5 text-sky-700" />
          <span className="hidden sm:inline">Instalar App</span>
          <span className="sm:hidden">Instalar</span>
        </button>

        <IosSafariInstallModal
          isOpen={showIOSGuide}
          onClose={() => setShowIOSGuide(false)}
          autoDetect={false}
        />
      </>
    );
  }

  const modalTitle =
    installStatus === 'installed'
      ? 'Aplicación instalada'
      : installStatus === 'installing'
        ? 'Instalando SGM API 653...'
        : isDesktop
          ? 'Instalar SGM API 653 en PC'
          : 'Instalar SGM API 653 en Android';

  const modalSubtitle =
    installStatus === 'installing'
      ? isDesktop
        ? 'Creando acceso directo en tu equipo...'
        : 'Generando paquete de aplicación en el sistema (10–25 s)'
      : installStatus === 'installed'
        ? isDesktop
          ? 'Lista para abrir como programa independiente'
          : 'Lista para abrir desde tu pantalla de inicio'
        : isDesktop
          ? 'Windows, macOS y Linux · Sin instaladores'
          : 'Acceso directo en pantalla y uso sin conexión';

  const modalNode = showInstallFeedbackModal ? (
    <div
      className="no-print fixed inset-0 z-50 flex items-end justify-center bg-slate-950/65 p-3 sm:items-center sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={modalTitle}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          handleCloseModal();
        }
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900 px-4 py-3 text-white">
          <div className="flex items-center gap-2.5">
            <img
              src={withBaseUrl('pwa-192x192.png?v=2')}
              alt="Ícono SGM API 653"
              className="h-8 w-8 rounded-lg border border-slate-700 object-cover"
            />
            <div>
              <h3 className="text-sm font-bold leading-tight">{modalTitle}</h3>
              <p className="text-[11px] text-slate-300">{modalSubtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCloseModal}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-700 text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
            aria-label="Cerrar ventana de instalación"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4 text-xs leading-relaxed text-slate-700">
          {installStatus === 'installing' && (
            <div className="flex items-start gap-2.5 rounded-lg border border-sky-200 bg-sky-50 p-3 text-sky-950">
              <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-sky-700" />
              <div>
                <p className="font-semibold">
                  {isDesktop
                    ? 'Solicitud enviada al navegador.'
                    : 'Solicitud enviada a Android / Chrome.'}
                </p>
                <p className="mt-0.5 text-[11px] text-sky-900">
                  {isDesktop
                    ? 'En unos segundos la aplicación se abrirá en su propia ventana y quedará disponible en tu computadora.'
                    : 'El sistema tarda entre 10 y 25 segundos en crear la app e incorporar el ícono. Si no aparece enseguida, revisa los pasos siguientes.'}
                </p>
              </div>
            </div>
          )}

          {installStatus === 'installed' && (
            <div className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-emerald-950">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
              <div>
                <p className="font-semibold">
                  {isDesktop
                    ? 'SGM API 653 quedó instalada en tu equipo.'
                    : 'SGM API 653 quedó registrada en tu dispositivo.'}
                </p>
                <p className="mt-0.5 text-[11px] text-emerald-900">
                  {isDesktop
                    ? 'Puedes abrirla en cualquier momento desde el Escritorio, el menú Inicio o la carpeta de Aplicaciones.'
                    : 'Si no aparece en la pantalla principal, desliza hacia arriba para abrir el cajón de aplicaciones y búscala como «SGM API 653».'}
                </p>
              </div>
            </div>
          )}

          {installStatus === 'error' && (
            <div className="rounded-lg border border-slate-300 bg-slate-100 p-3 text-[11px] text-slate-800">
              No se pudo abrir el aviso automático del navegador. Sigue estos
              pasos rápidos para completar la instalación.
            </div>
          )}

          {isInstallable &&
            installStatus !== 'installing' &&
            installStatus !== 'installed' && (
              <button
                type="button"
                onClick={() => void install()}
                disabled={installStatus === 'prompting'}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-sky-700 px-3 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-sky-800 disabled:opacity-60"
              >
                {installStatus === 'prompting' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : isDesktop ? (
                  <MonitorDown className="h-4 w-4" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                <span>Instalar ahora con un clic</span>
              </button>
            )}

          {(isInAppBrowser || isInIframe) && standaloneUrl && (
            <div className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-950">
              <p className="font-semibold">
                {isInIframe
                  ? isDesktop
                    ? 'Estás viendo el sistema dentro de una vista previa integrada. Ábrelo en una pestaña nueva para instalarlo con un clic:'
                    : 'Estás dentro de una vista previa integrada. Abre el enlace directo en Chrome para instalar correctamente:'
                  : 'Abriste el enlace dentro de un navegador interno (WhatsApp/Gmail/Telegram). Ábrelo primero en el navegador principal:'}
              </p>
              <div className="flex flex-wrap gap-2">
                <a
                  href={standaloneUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-amber-700 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-amber-800"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  {isDesktop ? 'Abrir en pestaña nueva' : 'Abrir en Chrome'}
                </a>
                <button
                  type="button"
                  onClick={() => void handleCopyUrl()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-md border border-amber-400 bg-white px-3 py-1.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
                >
                  {copiedUrl ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-700" />
                      ¡Copiado!
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copiar enlace
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="font-bold text-slate-900">
              {isDesktop
                ? 'Cómo instalar en tu computadora:'
                : 'Cómo instalar o ubicar la app en tu teléfono:'}
            </p>
            {isDesktop ? (
              renderDesktopBrowserSteps(desktopBrowser, isInIframe)
            ) : (
              <ol className="list-decimal space-y-1.5 pl-4 text-[11px] text-slate-700">
                <li>
                  <strong>Desde el menú de Chrome:</strong> toca{' '}
                  <strong>⋮ → Instalar aplicación</strong> (o{' '}
                  <strong>Agregar a la pantalla principal</strong>) y confirma.
                </li>
                <li>
                  <strong>Revisa el cajón de aplicaciones:</strong> si ya pulsaste
                  instalar, desliza hacia arriba desde el inicio y busca{' '}
                  <strong>SGM API 653</strong>.
                </li>
                <li>
                  <strong>Si había una versión previa:</strong> desinstálala en{' '}
                  <strong>Ajustes → Aplicaciones → SGM API 653</strong> y vuelve
                  a instalarla desde Chrome.
                </li>
                <li>
                  <strong>Xiaomi / Redmi / POCO (HyperOS):</strong> activa{' '}
                  <strong>
                    Ajustes → Aplicaciones → Chrome → Otros permisos → Accesos
                    directos de la pantalla de inicio → Permitir siempre
                  </strong>
                  .
                </li>
              </ol>
            )}
          </div>

          <div className="flex gap-2">
            {!isInAppBrowser && !isInIframe && standaloneUrl && (
              <button
                type="button"
                onClick={() => void handleCopyUrl()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
              >
                {copiedUrl ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-700" />
                    Copiado
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copiar enlace
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={handleCloseModal}
              className="flex-1 rounded-lg bg-slate-900 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
            >
              Entendido
            </button>
          </div>
        </div>
      </div>
    </div>
  ) : null;

  return (
    <>
      {!isInstalled && (
        <button
          type="button"
          onClick={() => {
            if (isInstallable) {
              void install();
            } else {
              setShowInstallGuide(true);
            }
          }}
          disabled={installStatus === 'prompting'}
          title={
            isDesktop
              ? 'Instalar SGM API 653 como aplicación en tu PC'
              : 'Instalar SGM API 653 como aplicación offline en este dispositivo'
          }
          className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60 sm:gap-1.5 sm:px-3 sm:text-xs"
        >
          {installStatus === 'prompting' || installStatus === 'installing' ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" />
          ) : isDesktop ? (
            <MonitorDown className="h-3.5 w-3.5 text-sky-400" />
          ) : (
            <Download className="h-3.5 w-3.5 text-sky-400" />
          )}
          <span>
            {installStatus === 'installing' ? 'Instalando...' : 'Instalar App'}
          </span>
        </button>
      )}

      {modalNode &&
        (typeof document !== 'undefined'
          ? createPortal(modalNode, document.body)
          : modalNode)}
    </>
  );
}
