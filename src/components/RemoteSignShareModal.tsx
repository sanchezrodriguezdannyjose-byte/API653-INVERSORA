import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Cloud,
  CloudOff,
  Copy,
  Globe,
  Link2,
  Loader2,
  LogIn,
  MessageCircle,
  QrCode,
  RefreshCw,
  Share2,
  X,
} from 'lucide-react';
import { useProcuraCloud } from '../context/ProcuraCloudContext';
import { buildRemoteSignLink } from '../utils/remoteSignatureSync';

export interface RemoteSignShareTarget {
  docKey: string;
  docTitle: string;
  slotKey?: string;
  slotLabel?: string;
  signerName?: string;
  tank?: string;
}

interface RemoteSignShareModalProps {
  target: RemoteSignShareTarget | null;
  onClose: () => void;
}

export function RemoteSignShareModal({ target, onClose }: RemoteSignShareModalProps) {
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  const shareUrl = target
    ? buildRemoteSignLink(target.docKey, target.slotKey, target.tank)
    : '';

  useEffect(() => {
    if (!target || !shareUrl) {
      setQrDataUrl(null);
      return;
    }
    let cancelled = false;
    setCopied(false);
    void QRCode.toDataURL(shareUrl, {
      width: 240,
      margin: 1,
      color: { dark: '#0F375F', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [target, shareUrl]);

  useEffect(() => {
    if (!target) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [target, onClose]);

  if (!target) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2600);
    } catch {
      // Fallback for restricted clipboard environments
      const input = document.getElementById('remote-sign-share-url') as HTMLInputElement | null;
      if (input) {
        input.select();
        document.execCommand('copy');
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2600);
      }
    }
  };

  const whatsappMessage = target.signerName
    ? `Hola ${target.signerName}, por favor ingresa a este enlace para registrar tu firma digital en "${target.docTitle}"${target.slotLabel ? ` (${target.slotLabel})` : ''}: ${shareUrl}`
    : `Enlace de firma digital en tiempo real para "${target.docTitle}": ${shareUrl}`;

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(whatsappMessage)}`;

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-[2px] sm:p-5 print:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Compartir enlace de firma digital remota"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 bg-[#0F375F] px-5 py-3.5 text-white">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-sky-200">
              <Globe className="h-3.5 w-3.5" />
              Firma digital remota en tiempo real
            </div>
            <h3 className="mt-0.5 truncate text-base font-bold">
              {target.signerName
                ? `Enviar enlace a ${target.signerName}`
                : 'Compartir documento para firmas'}
            </h3>
            <p className="truncate text-xs text-sky-100/90">
              {target.docTitle}
              {target.slotLabel ? ` · ${target.slotLabel}` : ''}
            </p>
          </div>
          <button
            type="button"
            aria-label="Cerrar ventana"
            onClick={onClose}
            className="shrink-0 cursor-pointer rounded-lg p-1.5 text-white/90 hover:bg-white/15"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start">
            <div className="flex h-36 w-36 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white p-2 shadow-inner">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt="Código QR para firma remota"
                  className="h-full w-full object-contain"
                />
              ) : (
                <QrCode className="h-10 w-10 text-slate-300" />
              )}
            </div>
            <div className="min-w-0 flex-1 space-y-2 text-xs text-slate-600">
              <p className="leading-relaxed">
                Comparte este enlace o código QR por WhatsApp, correo o mensaje. La persona podrá abrirlo desde{' '}
                <strong className="text-slate-900">cualquier celular, tablet o PC en cualquier lugar del mundo</strong> y su firma aparecerá al instante para todos los firmantes.
              </p>
              <p className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] leading-snug text-amber-900">
                <strong>Acceso seguro:</strong> el firmante debe iniciar sesión con un correo Google autorizado por el administrador en <em>Usuarios Autorizados</em>.
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="remote-sign-share-url"
              className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-600"
            >
              <Link2 className="h-3.5 w-3.5" />
              Enlace directo de firma
            </label>
            <div className="flex gap-2">
              <input
                id="remote-sign-share-url"
                type="text"
                readOnly
                value={shareUrl}
                onFocus={(e) => e.currentTarget.select()}
                className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-[11px] text-slate-800 focus:border-[#0F375F] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleCopy}
                className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors ${
                  copied
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[#0F375F] text-white hover:bg-[#0B2947]'
                }`}
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copiado' : 'Copiar'}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A34A] px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-[#15803D]"
            >
              <MessageCircle className="h-4 w-4" />
              Enviar por WhatsApp
            </a>
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Cerrar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface RemoteSignaturesBarProps {
  cloudActive: boolean;
  canWriteCloud: boolean;
  isLoading: boolean;
  isSyncing: boolean;
  lastError: string | null;
  remoteCount: number;
  localPendingCount?: number;
  onShareDocument: () => void;
  onUploadLocalPending?: () => void;
  compact?: boolean;
}

export function RemoteSignaturesBar({
  cloudActive,
  canWriteCloud,
  isLoading,
  isSyncing,
  lastError,
  remoteCount,
  localPendingCount = 0,
  onShareDocument,
  onUploadLocalPending,
  compact = false,
}: RemoteSignaturesBarProps) {
  const { authBusy, signInWithGoogle } = useProcuraCloud();

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs print:hidden ${
        lastError
          ? 'border-amber-300 bg-amber-50 text-amber-900'
          : cloudActive
            ? 'border-emerald-200 bg-emerald-50/80 text-emerald-950'
            : 'border-slate-200 bg-slate-50 text-slate-700'
      }`}
    >
      <div className="flex min-w-0 items-center gap-2">
        {isLoading || isSyncing ? (
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#0F375F]" />
        ) : cloudActive ? (
          <Cloud className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
        ) : (
          <CloudOff className="h-3.5 w-3.5 shrink-0 text-slate-400" />
        )}
        <div className="min-w-0">
          {lastError ? (
            <span className="font-semibold">{lastError}</span>
          ) : cloudActive ? (
            <span>
              <strong className="font-bold text-emerald-800">
                Firmas sincronizadas en tiempo real
              </strong>
              {!compact && (
                <span className="ml-1.5 text-emerald-700/90">
                  · {remoteCount} firma{remoteCount === 1 ? '' : 's'} visible{remoteCount === 1 ? '' : 's'} para todos los firmantes
                </span>
              )}
            </span>
          ) : (
            <span>
              <strong className="font-semibold text-slate-800">Modo local:</strong>{' '}
              inicia sesión con Google para firmar y ver firmas desde cualquier dispositivo.
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {!cloudActive && (
          <button
            type="button"
            disabled={authBusy}
            onClick={() => void signInWithGoogle()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#0F375F] bg-white px-2.5 py-1 text-[11px] font-bold text-[#0F375F] transition-colors hover:bg-sky-50 disabled:opacity-60"
          >
            <LogIn className="h-3 w-3" />
            {authBusy ? 'Conectando...' : 'Conectar con Google'}
          </button>
        )}

        {canWriteCloud && localPendingCount > 0 && onUploadLocalPending && (
          <button
            type="button"
            disabled={isSyncing}
            onClick={onUploadLocalPending}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-emerald-400 bg-white px-2.5 py-1 text-[11px] font-bold text-emerald-800 transition-colors hover:bg-emerald-100 disabled:opacity-60"
          >
            <RefreshCw className={`h-3 w-3 ${isSyncing ? 'animate-spin' : ''}`} />
            Subir {localPendingCount} firma{localPendingCount === 1 ? '' : 's'} local{localPendingCount === 1 ? '' : 'es'}
          </button>
        )}

        <button
          type="button"
          onClick={onShareDocument}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[#0F375F] px-2.5 py-1 text-[11px] font-bold text-white transition-colors hover:bg-[#0B2947]"
        >
          <Share2 className="h-3 w-3" />
          Compartir enlace / QR
        </button>
      </div>
    </div>
  );
}
