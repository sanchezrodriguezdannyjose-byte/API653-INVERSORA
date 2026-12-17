import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  PlusSquare,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { withBaseUrl } from '../data/activitiesData';
import { resolveAppStandaloneUrl, usePWAInstall } from '../hooks/usePWAInstall';
import { DesignerCredit } from './DesignerCredit';

const IOS_SAFARI_DISMISS_STORAGE_KEY = 'sgm_api653_ios_safari_modal_dismissed_v1';

interface IosSafariInstallModalProps {
  /** Control externo opcional (por ejemplo desde el botón Instalar en iPhone) */
  isOpen?: boolean;
  onClose?: () => void;
  /** Cuando es true (por defecto), se muestra automáticamente si detecta Safari en iOS */
  autoDetect?: boolean;
}

const ANIMATION_STEPS = [
  {
    step: 1,
    badge: 'Paso 1 · Barra de Safari',
    caption: 'Pulsa el botón Compartir en la barra inferior de Safari',
  },
  {
    step: 2,
    badge: 'Paso 2 · Menú de iOS',
    caption: 'Desliza y selecciona «Añadir a pantalla de inicio»',
  },
  {
    step: 3,
    badge: 'Paso 3 · Pantalla de Inicio',
    caption: 'Pulsa «Añadir» y abre SGM API 653 como app nativa',
  },
] as const;

export function IosSafariInstallModal({
  isOpen,
  onClose,
  autoDetect = true,
}: IosSafariInstallModalProps) {
  const {
    isIOS,
    iosBrowser,
    isInstalled,
    isInIframe,
    standaloneUrl,
  } = usePWAInstall();

  const [autoOpen, setAutoOpen] = useState(false);
  const [activeStep, setActiveStep] = useState<number>(1);
  const [autoAdvancePaused, setAutoAdvancePaused] = useState(false);
  const [dontShowAgain, setDontShowAgain] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  const isControlled = typeof isOpen === 'boolean';
  const visible = isControlled ? isOpen : autoOpen;

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(media.matches);
    const onChange = (e: MediaQueryListEvent) =>
      setPrefersReducedMotion(e.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  // Automatic detection for Safari on iOS (iPhone / iPad) when not yet installed
  useEffect(() => {
    if (isControlled || !autoDetect) return;
    if (!isIOS || isInstalled || iosBrowser !== 'safari') {
      setAutoOpen(false);
      return;
    }

    try {
      const dismissed = window.localStorage.getItem(
        IOS_SAFARI_DISMISS_STORAGE_KEY
      );
      if (dismissed === '1') return;
    } catch {
      // Ignore storage access errors in private browsing
    }

    const timer = window.setTimeout(() => {
      setAutoOpen(true);
    }, 850);

    return () => window.clearTimeout(timer);
  }, [isControlled, autoDetect, isIOS, iosBrowser, isInstalled]);

  // Cycle the guided animation steps while modal is open
  useEffect(() => {
    if (!visible || autoAdvancePaused || prefersReducedMotion) return;
    const interval = window.setInterval(() => {
      setActiveStep((prev) => (prev >= 3 ? 1 : prev + 1));
    }, 2800);
    return () => window.clearInterval(interval);
  }, [visible, autoAdvancePaused, prefersReducedMotion]);

  // Reset step when opened
  useEffect(() => {
    if (visible) {
      setActiveStep(1);
      setAutoAdvancePaused(false);
    }
  }, [visible]);

  if (!visible) {
    return null;
  }

  const handleClose = (persistDismissal = dontShowAgain) => {
    if (persistDismissal) {
      try {
        window.localStorage.setItem(IOS_SAFARI_DISMISS_STORAGE_KEY, '1');
      } catch {
        // Ignore storage write errors
      }
    }
    if (isControlled) {
      onClose?.();
    } else {
      setAutoOpen(false);
    }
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

  const handleSelectStep = (step: number) => {
    setAutoAdvancePaused(true);
    setActiveStep(step);
  };

  const needsSafariSwitch =
    isInIframe ||
    iosBrowser === 'in-app' ||
    iosBrowser === 'firefox' ||
    iosBrowser === 'other';

  const currentStepMeta =
    ANIMATION_STEPS.find((s) => s.step === activeStep) ?? ANIMATION_STEPS[0];

  const modalContent = (
    <div
      className="no-print fixed inset-0 z-50 flex items-end justify-center bg-slate-950/65 p-3 sm:items-center sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Instalar SGM API 653 en iPhone con Safari"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          handleClose();
        }
      }}
    >
      <div className="animate-ios-sheet-rise flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900 px-4 py-3 text-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500/20 text-sky-300">
              <Smartphone className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold leading-tight">
                Instalar SGM API 653 en iPhone
              </h3>
              <p className="text-[11px] text-slate-300">
                {iosBrowser === 'safari'
                  ? 'Safari iOS detectado · Instalación directa sin App Store'
                  : 'Guía de instalación para iOS / iPadOS'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleClose()}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-700 text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
            aria-label="Cerrar guía de instalación en iOS"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-3.5 overflow-y-auto p-4 text-xs leading-relaxed text-slate-700">
          {/* Direct Safari Warning if opened inside an iframe or in-app browser */}
          {needsSafariSwitch && standaloneUrl && (
            <div className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-950">
              <p className="font-semibold">
                {isInIframe
                  ? 'Estás viendo una vista previa integrada. Para instalar SGM API 653 en tu iPhone, ábrela primero directo en Safari:'
                  : 'Para habilitar la instalación directa en tu iPhone, abre este enlace en Safari:'}
              </p>
              <div className="flex flex-wrap gap-2">
                <a
                  href={standaloneUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-amber-700 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-amber-800"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Abrir directo en Safari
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

          {/* Animated Visual Demonstration Stage */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-gradient-to-b from-slate-900 via-slate-900 to-slate-800 p-3 text-white">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="rounded bg-sky-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-sky-300">
                {currentStepMeta.badge}
              </span>
              <div className="flex items-center gap-1">
                {ANIMATION_STEPS.map((item) => (
                  <button
                    key={item.step}
                    type="button"
                    onClick={() => handleSelectStep(item.step)}
                    aria-label={`Ver paso ${item.step}`}
                    className={`h-5 min-w-5 rounded px-1.5 text-[10px] font-bold transition-colors ${
                      activeStep === item.step
                        ? 'bg-sky-500 text-white'
                        : 'bg-slate-700/80 text-slate-300 hover:bg-slate-600'
                    }`}
                  >
                    {item.step}
                  </button>
                ))}
              </div>
            </div>

            {/* Animated Miniature iPhone Safari Stage */}
            <div className="relative flex h-32 items-center justify-center overflow-hidden rounded-lg border border-slate-700/80 bg-slate-950/80 px-3">
              {activeStep === 1 && (
                <div className="animate-ios-sheet-rise flex w-full max-w-[260px] flex-col items-center gap-2.5">
                  <div className="w-full rounded-md border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-center font-mono text-[10px] text-slate-300">
                    sgm-api653 · Safari iOS
                  </div>
                  {/* Simulated Safari Bottom Bar */}
                  <div className="relative flex w-full items-center justify-around rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-400">
                    <span className="text-[11px] opacity-40">‹</span>
                    <span className="text-[11px] opacity-40">›</span>
                    <div className="relative flex items-center justify-center">
                      <span className="animate-ios-pulse-ring absolute inset-0 rounded-full bg-sky-400/50" />
                      <div className="animate-ios-tap relative z-10 flex items-center gap-1 rounded-md border border-sky-400 bg-sky-500/20 px-2.5 py-1 text-[11px] font-bold text-sky-300 shadow-sm">
                        <Share className="h-3.5 w-3.5" />
                        <span>Compartir</span>
                      </div>
                    </div>
                    <span className="text-[11px] opacity-40">▤</span>
                  </div>
                </div>
              )}

              {activeStep === 2 && (
                <div className="animate-ios-sheet-rise flex w-full max-w-[260px] flex-col gap-1.5 rounded-lg border border-slate-700 bg-slate-900 p-2.5 shadow-lg">
                  <div className="flex items-center justify-between px-2 py-1 text-[10px] text-slate-400">
                    <span>Copiar</span>
                    <span>Marcadores</span>
                  </div>
                  <div className="animate-ios-tap flex items-center justify-between rounded-md border border-sky-400 bg-sky-500/20 px-2.5 py-2 text-[11px] font-bold text-white">
                    <span>Añadir a pantalla de inicio</span>
                    <PlusSquare className="h-4 w-4 text-sky-300" />
                  </div>
                </div>
              )}

              {activeStep === 3 && (
                <div className="animate-ios-sheet-rise flex items-center gap-3.5">
                  <div className="relative flex flex-col items-center gap-1">
                    <div className="animate-ios-icon-float relative">
                      <img
                        src={withBaseUrl('apple-touch-icon.png')}
                        alt="Ícono SGM API 653"
                        className="h-14 w-14 rounded-2xl border border-sky-400/60 shadow-lg"
                      />
                      <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-white shadow">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      </span>
                    </div>
                    <span className="text-[10px] font-bold tracking-tight text-slate-100">
                      SGM API 653
                    </span>
                  </div>
                  <div className="max-w-[140px] space-y-1 text-left">
                    <div className="inline-block rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                      Añadir ✓
                    </div>
                    <div className="text-[11px] font-semibold text-white">
                      Lista en tu iPhone
                    </div>
                    <div className="text-[10px] text-slate-300">
                      Pantalla completa y acceso offline a PDFs y OT.
                    </div>
                  </div>
                </div>
              )}
            </div>

            <p className="mt-2 text-center text-[11px] font-medium text-sky-200">
              {currentStepMeta.caption}
            </p>
          </div>

          {/* Clear Written Steps */}
          <ol className="space-y-2">
            <li
              onClick={() => handleSelectStep(1)}
              className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 transition-colors ${
                activeStep === 1
                  ? 'border-sky-300 bg-sky-50/70'
                  : 'border-slate-200 bg-slate-50/60 hover:bg-slate-50'
              }`}
            >
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-700 text-[11px] font-bold text-white">
                1
              </span>
              <div>
                {iosBrowser === 'chrome' || iosBrowser === 'edge' ? (
                  <>
                    Toca <Share className="inline h-3.5 w-3.5 text-sky-700" />{' '}
                    <strong>Compartir</strong> en la barra superior derecha (o abre la app en <strong>Safari</strong>).
                  </>
                ) : (
                  <>
                    En <strong>Safari</strong>, toca el botón{' '}
                    <Share className="inline h-3.5 w-3.5 text-sky-700" />{' '}
                    <strong>Compartir</strong> en la barra inferior (o superior en iPad).
                  </>
                )}
              </div>
            </li>

            <li
              onClick={() => handleSelectStep(2)}
              className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 transition-colors ${
                activeStep === 2
                  ? 'border-sky-300 bg-sky-50/70'
                  : 'border-slate-200 bg-slate-50/60 hover:bg-slate-50'
              }`}
            >
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-700 text-[11px] font-bold text-white">
                2
              </span>
              <div>
                Desliza hacia abajo en el menú y pulsa{' '}
                <PlusSquare className="inline h-3.5 w-3.5 text-sky-700" />{' '}
                <strong>Añadir a pantalla de inicio</strong>{' '}
                <span className="text-slate-500">
                  (en algunas regiones figura como «Agregar a pantalla de inicio»).
                </span>
              </div>
            </li>

            <li
              onClick={() => handleSelectStep(3)}
              className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 transition-colors ${
                activeStep === 3
                  ? 'border-sky-300 bg-sky-50/70'
                  : 'border-slate-200 bg-slate-50/60 hover:bg-slate-50'
              }`}
            >
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-700 text-[11px] font-bold text-white">
                3
              </span>
              <div>
                Confirma el nombre <strong>SGM API 653</strong> y toca{' '}
                <strong>Añadir</strong> arriba a la derecha. La app aparecerá en tu iPhone lista para usar sin conexión.
              </div>
            </li>
          </ol>

          {/* Footer Controls */}
          {!isControlled && (
            <label className="flex cursor-pointer items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
              <input
                type="checkbox"
                checked={dontShowAgain}
                onChange={(e) => setDontShowAgain(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-sky-700 focus:ring-sky-600"
              />
              <span>
                No mostrar este aviso automáticamente al abrir Safari (siempre disponible en el botón superior).
              </span>
            </label>
          )}

          <button
            type="button"
            onClick={() => handleClose()}
            className="w-full rounded-lg bg-slate-900 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
          >
            Entendido
          </button>
        </div>

        <DesignerCredit />
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent;
}
