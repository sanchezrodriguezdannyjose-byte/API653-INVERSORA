import { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Smartphone,
  X,
} from 'lucide-react';
import { withBaseUrl } from '../data/activitiesData';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { IosSafariInstallModal } from './IosSafariInstallModal';

export function PWAInstallButton() {
  const {
    isInstallable,
    isInstalled,
    isIOS,
    isAndroid,
    isInAppBrowser,
    isInIframe,
    standaloneUrl,
    installStatus,
    install,
    resetInstallStatus,
  } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [showAndroidGuide, setShowAndroidGuide] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const showInstallFeedbackModal =
    installStatus === 'installing' ||
    installStatus === 'installed' ||
    installStatus === 'error' ||
    showAndroidGuide;

  if (isInstalled && !showInstallFeedbackModal) {
    return null;
  }

  const handleCloseAndroidModal = () => {
    setShowAndroidGuide(false);
    resetInstallStatus();
  };

  const handleCopyUrl = async () => {
    const urlToCopy =
      standaloneUrl ||
      (typeof window !== 'undefined' ? `${window.location.origin}/` : '');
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
          <span className="hidden sm:inline">Instalar en iPhone</span>
          <span className="sm:hidden">Instalar App</span>
        </button>

        <IosSafariInstallModal
          isOpen={showIOSGuide}
          onClose={() => setShowIOSGuide(false)}
          autoDetect={false}
        />
      </>
    );
  }

  if (!isInstallable && !isAndroid && !showInstallFeedbackModal) {
    return null;
  }

  return (
    <>
      {(isInstallable || (isAndroid && !isInstalled)) && (
        <button
          type="button"
          onClick={() => {
            if (isInstallable) {
              void install();
            } else {
              setShowAndroidGuide(true);
            }
          }}
          disabled={installStatus === 'prompting'}
          title="Instalar SGM API 653 como aplicación offline en este dispositivo"
          className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60 sm:gap-1.5 sm:px-3 sm:text-xs"
        >
          {installStatus === 'prompting' || installStatus === 'installing' ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" />
          ) : (
            <Download className="h-3.5 w-3.5 text-sky-400" />
          )}
          <span>
            {installStatus === 'installing' ? 'Instalando...' : 'Instalar App'}
          </span>
        </button>
      )}

      {showInstallFeedbackModal && (
        <div
          className="no-print fixed inset-0 z-50 flex items-end justify-center bg-slate-950/65 p-3 sm:items-center sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label="Instalación de SGM API 653 en el dispositivo"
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
                  <h3 className="text-sm font-bold leading-tight">
                    {installStatus === 'installed'
                      ? 'Aplicación instalada'
                      : installStatus === 'installing'
                        ? 'Instalando SGM API 653...'
                        : 'Instalar SGM API 653 en Android'}
                  </h3>
                  <p className="text-[11px] text-slate-300">
                    {installStatus === 'installing'
                      ? 'Generando paquete de aplicación en el sistema (10–25 s)'
                      : 'Guía rápida si no ves el ícono en tu pantalla'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseAndroidModal}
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
                      Solicitud enviada a Android / Chrome.
                    </p>
                    <p className="mt-0.5 text-[11px] text-sky-900">
                      El sistema tarda entre 10 y 25 segundos en crear la app e incorporar el ícono. Si no aparece enseguida en la pantalla principal, revisa los pasos siguientes:
                    </p>
                  </div>
                </div>
              )}

              {installStatus === 'installed' && (
                <div className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-emerald-950">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                  <div>
                    <p className="font-semibold">
                      SGM API 653 quedó registrada en tu dispositivo.
                    </p>
                    <p className="mt-0.5 text-[11px] text-emerald-900">
                      Si no aparece en la pantalla principal, desliza hacia arriba para abrir el cajón de aplicaciones y búscala como «SGM API 653».
                    </p>
                  </div>
                </div>
              )}

              {(isInAppBrowser || isInIframe) && standaloneUrl && (
                <div className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-950">
                  <p className="font-semibold">
                    {isInIframe
                      ? 'Estás dentro de una vista previa integrada. Abre el enlace directo en Chrome para instalar correctamente:'
                      : 'Abriste el enlace dentro de un navegador interno (WhatsApp/Gmail/Telegram). Ábrelo primero en Google Chrome:'}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={standaloneUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-amber-700 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-amber-800"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Abrir en Chrome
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
                  Si pulsaste «Instalar» y no ves la app en tu teléfono:
                </p>
                <ol className="list-decimal space-y-1.5 pl-4 text-[11px] text-slate-700">
                  <li>
                    <strong>Revisa el cajón de aplicaciones:</strong> desliza hacia arriba desde la pantalla de inicio y busca{' '}
                    <strong>SGM API 653</strong>.
                  </li>
                  <li>
                    <strong>Desinstala versiones previas:</strong> si ya existía un ícono viejo o bloqueado en{' '}
                    <strong>Ajustes → Aplicaciones → SGM API 653</strong>, desinstálalo y vuelve a instalar desde el menú{' '}
                    <strong>⋮ → Instalar aplicación</strong> en Chrome.
                  </li>
                  <li>
                    <strong>Permiso de accesos directos (Xiaomi / Redmi / POCO / HyperOS):</strong> ve a{' '}
                    <strong>Ajustes → Aplicaciones → Chrome → Otros permisos</strong> y activa{' '}
                    <strong>Accesos directos de la pantalla de inicio → Permitir siempre</strong>.
                  </li>
                  <li>
                    <strong>No uses navegador interno:</strong> si abriste el enlace desde WhatsApp o Telegram, toca{' '}
                    <strong>⋮ → Abrir en Chrome</strong> antes de instalar.
                  </li>
                </ol>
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
                  onClick={handleCloseAndroidModal}
                  className="flex-1 rounded-lg bg-slate-900 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
                >
                  Entendido
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
