import { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Ban,
  Check,
  CheckCircle2,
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
  ShieldCheck,
  X,
} from 'lucide-react';
import { useProcuraCloud } from '../context/ProcuraCloudContext';
import { formatSignatureTimestamp } from '../data/cierreT2307Data';
import {
  RemoteSignatureSlotKind,
  SignatureInviteDocRecord,
  buildQrInviteShareUrl,
  buildRemoteSignLink,
  createSignatureInvite,
  isRunningOnDevPreviewHost,
  revokeSignatureInvite,
  subscribeSignatureInviteByToken,
} from '../utils/remoteSignatureSync';

export interface RemoteSignShareTarget {
  docKey: string;
  docTitle: string;
  slotKey?: string;
  slotKind?: RemoteSignatureSlotKind;
  slotLabel?: string;
  signerName?: string;
  signerRole?: string;
  signerOrg?: string;
  tank?: string;
}

interface RemoteSignShareModalProps {
  target: RemoteSignShareTarget | null;
  onClose: () => void;
}

export function RemoteSignShareModal({ target, onClose }: RemoteSignShareModalProps) {
  const { authBusy, canWriteOnline, actor, signInWithGoogle } = useProcuraCloud();
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [invite, setInvite] = useState<SignatureInviteDocRecord | null>(null);
  const [inviteLoading, setInviteLoading] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [preferPublicHost, setPreferPublicHost] = useState(true);
  const [revoking, setRevoking] = useState(false);

  const isDevHost = isRunningOnDevPreviewHost();
  const canGenerateInstantQr = canWriteOnline && Boolean(actor);

  const generateInvite = useCallback(async () => {
    if (!target || !actor || !canWriteOnline) return;
    setInviteLoading(true);
    setInviteError(null);
    setInvite(null);
    try {
      const created = await createSignatureInvite(
        {
          docKey: target.docKey,
          docTitle: target.docTitle,
          slotKey: target.slotKey || 'firma_qr',
          slotKind: target.slotKind || 'approval',
          slotLabel: target.slotLabel || 'Firma digital QR',
          signerName: target.signerName || '',
          signerRole: target.signerRole || '',
          signerOrg: target.signerOrg || '',
          ttlDays: 14,
        },
        actor
      );
      setInvite(created);
    } catch {
      setInviteError(
        'No se pudo generar el código QR instantáneo. Verifica tu conexión a internet e intenta nuevamente.'
      );
    } finally {
      setInviteLoading(false);
    }
  }, [target, actor, canWriteOnline]);

  // Reset & auto-create a single-use QR capability token whenever modal opens
  useEffect(() => {
    if (!target) {
      setInvite(null);
      setInviteError(null);
      setQrDataUrl(null);
      return;
    }
    setCopied(false);
    if (canGenerateInstantQr) {
      void generateInvite();
    } else {
      setInvite(null);
      setInviteError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    target?.docKey,
    target?.slotKey,
    target?.signerName,
    canGenerateInstantQr,
  ]);

  // Real-time listener for instant feedback the second the phone submits the signature
  useEffect(() => {
    if (!invite?.token) return;
    const unsubscribe = subscribeSignatureInviteByToken(invite.token, (updated) => {
      if (updated) {
        setInvite(updated);
      }
    });
    return () => unsubscribe();
  }, [invite?.token]);

  const shareUrl = target
    ? invite?.token
      ? buildQrInviteShareUrl(invite.token, preferPublicHost)
      : buildRemoteSignLink(target.docKey, target.slotKey, target.tank, preferPublicHost)
    : '';

  useEffect(() => {
    if (!target || !shareUrl || (canGenerateInstantQr && inviteLoading && !invite)) {
      setQrDataUrl(null);
      return;
    }
    let cancelled = false;
    setCopied(false);
    void QRCode.toDataURL(shareUrl, {
      width: 260,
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
  }, [target, shareUrl, canGenerateInstantQr, inviteLoading, invite]);

  useEffect(() => {
    if (!target) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [target, onClose]);

  if (!target) return null;

  const isSigned = invite?.status === 'signed' && Boolean(invite.dataUrl);
  const isRevoked = invite?.status === 'revoked';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2600);
    } catch {
      const input = document.getElementById('remote-sign-share-url') as HTMLInputElement | null;
      if (input) {
        input.select();
        document.execCommand('copy');
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2600);
      }
    }
  };

  const handleRevoke = async () => {
    if (!invite?.token) return;
    setRevoking(true);
    try {
      await revokeSignatureInvite(invite.token);
    } finally {
      setRevoking(false);
    }
  };

  const whatsappMessage = target.signerName
    ? `Hola ${target.signerName}, escanea o abre este enlace para firmar de inmediato (sin iniciar sesión) en "${target.docTitle}"${target.slotLabel ? ` (${target.slotLabel})` : ''}: ${shareUrl}`
    : `Enlace directo para firmar de inmediato (sin iniciar sesión) en "${target.docTitle}": ${shareUrl}`;

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(whatsappMessage)}`;

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-[2px] sm:p-5 print:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Compartir código QR de firma digital instantánea"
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
              Firma digital instantánea por QR
            </div>
            <h3 className="mt-0.5 truncate text-base font-bold">
              {target.signerName
                ? `Enviar QR a ${target.signerName}`
                : 'Compartir documento para firma QR'}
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
          {isSigned && invite ? (
            <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-center">
              <div className="flex items-center justify-center gap-2 text-emerald-800">
                <CheckCircle2 className="h-6 w-6 text-emerald-600" />
                <span className="text-sm font-bold">
                  ¡Firma recibida en tiempo real!
                </span>
              </div>
              <p className="text-xs text-emerald-900">
                <strong>{invite.signerName || target.signerName || invite.slotLabel}</strong> ya firmó desde el QR. La firma apareció al instante en el documento y quedó guardada en la nube.
              </p>
              <div className="mx-auto flex h-28 max-w-xs items-center justify-center rounded-lg border border-emerald-200 bg-white px-4 py-2">
                <img
                  src={invite.dataUrl}
                  alt={`Firma recibida de ${invite.signerName}`}
                  className="max-h-24 max-w-full object-contain mix-blend-multiply"
                />
              </div>
              <p className="text-[11px] text-emerald-700">
                Firmado el {formatSignatureTimestamp(invite.signedAtIso)}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void generateInvite()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-400 bg-white px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Generar nuevo QR
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="cursor-pointer rounded-lg bg-[#0F375F] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#0B2947]"
                >
                  Listo, ver documento
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start">
                <div className="relative flex h-40 w-40 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white p-2 shadow-inner">
                  {inviteLoading ? (
                    <div className="flex flex-col items-center gap-2 text-center text-slate-500">
                      <Loader2 className="h-7 w-7 animate-spin text-[#0F375F]" />
                      <span className="text-[10px] font-medium">Generando QR...</span>
                    </div>
                  ) : qrDataUrl && !isRevoked ? (
                    <img
                      src={qrDataUrl}
                      alt="Código QR para firma instantánea"
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <QrCode className="h-10 w-10 text-slate-300" />
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-2 text-xs text-slate-600">
                  <p className="leading-relaxed">
                    El firmante solo debe{' '}
                    <strong className="text-slate-900">escanear este código QR</strong>{' '}
                    con su cámara (o abrir el enlace). Su firma llegará{' '}
                    <strong className="text-slate-900">de inmediato</strong> al documento y quedará guardada.
                  </p>

                  {canGenerateInstantQr ? (
                    <div className="space-y-2">
                      <p className="flex items-start gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-[11px] leading-snug text-emerald-900">
                        <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        <span>
                          <strong>Sin inicio de sesión:</strong> solo con el QR puede firmar al instante. El enlace es de un solo uso y vence en 14 días.
                        </span>
                      </p>

                      {invite?.status === 'pending' && (
                        <div className="flex items-center gap-2 rounded-md border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-[11px] font-semibold text-sky-900">
                          <span className="h-2 w-2 animate-pulse rounded-full bg-sky-500" />
                          Esperando firma en vivo...
                        </div>
                      )}

                      {isRevoked && (
                        <div className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-900">
                          Este QR fue anulado. Genera uno nuevo para firmar.
                        </div>
                      )}

                      {inviteError && (
                        <div className="rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-medium text-rose-800">
                          {inviteError}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] leading-snug text-amber-900">
                      <p>
                        <strong>Conecta este equipo con Google</strong> para emitir un código QR directo (la persona que firme NO necesitará iniciar sesión).
                      </p>
                      <button
                        type="button"
                        disabled={authBusy}
                        onClick={() => void signInWithGoogle()}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[#0F375F] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#0B2947] disabled:opacity-60"
                      >
                        <LogIn className="h-3 w-3" />
                        {authBusy ? 'Conectando...' : 'Conectar con Google'}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {isDevHost && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] text-slate-600">
                  <span>Destino del enlace QR:</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setPreferPublicHost(true)}
                      className={`cursor-pointer rounded px-2 py-0.5 font-semibold ${
                        preferPublicHost
                          ? 'bg-[#0F375F] text-white'
                          : 'bg-white text-slate-600 border border-slate-300'
                      }`}
                    >
                      Público (celular)
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreferPublicHost(false)}
                      className={`cursor-pointer rounded px-2 py-0.5 font-semibold ${
                        !preferPublicHost
                          ? 'bg-[#0F375F] text-white'
                          : 'bg-white text-slate-600 border border-slate-300'
                      }`}
                    >
                      Vista previa dev
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="remote-sign-share-url"
                  className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-600"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  Enlace directo de firma QR
                </label>
                <div className="flex gap-2">
                  <input
                    id="remote-sign-share-url"
                    type="text"
                    readOnly
                    value={inviteLoading ? 'Generando enlace seguro...' : shareUrl}
                    onFocus={(e) => e.currentTarget.select()}
                    className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-[11px] text-slate-800 focus:border-[#0F375F] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={inviteLoading || isRevoked}
                    onClick={handleCopy}
                    className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors disabled:opacity-50 ${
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
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={isRevoked || inviteLoading ? undefined : whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold text-white transition-colors ${
                      isRevoked || inviteLoading
                        ? 'pointer-events-none bg-slate-300'
                        : 'bg-[#16A34A] hover:bg-[#15803D]'
                    }`}
                  >
                    <MessageCircle className="h-4 w-4" />
                    Enviar por WhatsApp
                  </a>

                  {canGenerateInstantQr && (
                    <button
                      type="button"
                      disabled={inviteLoading}
                      onClick={() => void generateInvite()}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                      title="Generar un nuevo código QR"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${inviteLoading ? 'animate-spin' : ''}`} />
                      Nuevo QR
                    </button>
                  )}

                  {invite?.status === 'pending' && (
                    <button
                      type="button"
                      disabled={revoking}
                      onClick={() => void handleRevoke()}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                      title="Anular este código QR"
                    >
                      <Ban className="h-3.5 w-3.5" />
                      Anular
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Cerrar
                </button>
              </div>
            </>
          )}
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
                  · {remoteCount} firma{remoteCount === 1 ? '' : 's'} visible{remoteCount === 1 ? '' : 's'} para todos en la app
                </span>
              )}
            </span>
          ) : (
            <span>
              <strong className="font-semibold text-slate-800">Modo local:</strong>{' '}
              conéctate con Google para generar QR instantáneos y ver firmas en tiempo real.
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
