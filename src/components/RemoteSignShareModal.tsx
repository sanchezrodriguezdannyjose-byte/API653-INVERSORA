import { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Ban,
  CheckCircle2,
  Cloud,
  CloudOff,
  Download,
  Loader2,
  LogIn,
  MessageCircle,
  QrCode,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useProcuraCloud } from '../context/ProcuraCloudContext';
import { formatSignatureTimestamp } from '../data/cierreT2307Data';
import {
  RemoteSignatureSlotKind,
  SignatureInviteDocRecord,
  buildQrInviteShareUrl,
  createServerSignatureInvite,
  createSignatureInvite,
  dispatchServerSignatureSigned,
  revokeServerSignatureInvite,
  revokeSignatureInvite,
  subscribeServerSignatureInviteByToken,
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

function sanitizeFileName(value: string): string {
  return (
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase()
      .slice(0, 40) || 'documento'
  );
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) break;
    }
  }
  lines.push(current);

  if (lines.length === maxLines) {
    const consumedWords = lines.join(' ').split(/\s+/).length;
    if (consumedWords < words.length) {
      let last = lines[maxLines - 1];
      while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) {
        last = last.slice(0, -1);
      }
      lines[maxLines - 1] = `${last.trimEnd()}…`;
    }
  }
  return lines;
}

async function buildQrShareCardBlob(
  qrPayloadUrl: string,
  target: RemoteSignShareTarget
): Promise<Blob> {
  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, qrPayloadUrl, {
    width: 520,
    margin: 2,
    color: { dark: '#0F375F', light: '#FFFFFF' },
  });

  const width = 760;
  const height = 980;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas no disponible');

  // Background
  ctx.fillStyle = '#F1F5F9';
  ctx.fillRect(0, 0, width, height);

  // Card
  const pad = 40;
  const cardW = width - pad * 2;
  const cardH = height - pad * 2;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(pad, pad, cardW, cardH, 28);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(pad, pad, cardW, cardH, 28);
  ctx.clip();

  // Header band
  ctx.fillStyle = '#0F375F';
  ctx.fillRect(pad, pad, cardW, 186);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#BAE6FD';
  ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
  ctx.fillText('FIRMA DIGITAL VÍA QR', width / 2, pad + 52);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
  const heading = target.signerName
    ? `Para: ${target.signerName}`
    : 'Firmar documento';
  const headingLines = wrapCanvasText(ctx, heading, cardW - 72, 1);
  ctx.fillText(headingLines[0] || 'Firmar documento', width / 2, pad + 104);

  ctx.fillStyle = '#E0F2FE';
  ctx.font = '22px system-ui, -apple-system, sans-serif';
  const subtitle = target.slotLabel
    ? `${target.docTitle} · ${target.slotLabel}`
    : target.docTitle;
  const subtitleLines = wrapCanvasText(ctx, subtitle, cardW - 72, 1);
  ctx.fillText(subtitleLines[0] || '', width / 2, pad + 148);

  // QR Frame
  const qrBoxSize = 540;
  const qrBoxX = (width - qrBoxSize) / 2;
  const qrBoxY = pad + 224;
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 24);
  ctx.fill();
  ctx.stroke();

  ctx.drawImage(qrCanvas, qrBoxX + 10, qrBoxY + 10, qrBoxSize - 20, qrBoxSize - 20);

  // Footer instructions (no URL anywhere)
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    'Escanea este código QR para firmar al instante',
    width / 2,
    qrBoxY + qrBoxSize + 54
  );

  ctx.fillStyle = '#475569';
  ctx.font = '20px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    'No requiere iniciar sesión · Uso único (14 días)',
    width / 2,
    qrBoxY + qrBoxSize + 92
  );

  ctx.restore();

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('No se pudo generar la imagen QR'));
      },
      'image/png'
    );
  });
}

function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function RemoteSignShareModal({ target, onClose }: RemoteSignShareModalProps) {
  const { authBusy, authError, canWriteOnline, actor, signInWithGoogle } = useProcuraCloud();
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [inviteSource, setInviteSource] = useState<'cloud' | 'server' | null>(null);
  const [invite, setInvite] = useState<SignatureInviteDocRecord | null>(null);
  const [inviteLoading, setInviteLoading] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [revoking, setRevoking] = useState(false);
  const [sharingQr, setSharingQr] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  const canUseCloudInvite = canWriteOnline && Boolean(actor);
  // Instant QR is ALWAYS active: uses Firestore when signed into Google, otherwise falls back to Express server invites!
  const canGenerateInstantQr = true;

  const generateInvite = useCallback(async () => {
    if (!target) return;
    setInviteLoading(true);
    setInviteError(null);
    setInvite(null);
    setInviteSource(null);
    setShareFeedback(null);

    const payload = {
      docKey: target.docKey,
      docTitle: target.docTitle,
      slotKey: target.slotKey || 'firma_qr',
      slotKind: target.slotKind || 'approval',
      slotLabel: target.slotLabel || 'Firma digital QR',
      signerName: target.signerName || '',
      signerRole: target.signerRole || '',
      signerOrg: target.signerOrg || '',
      ttlDays: 14,
    };

    try {
      if (canUseCloudInvite && actor) {
        const created = await createSignatureInvite(payload, actor);
        setInvite(created);
        setInviteSource('cloud');
        return;
      }
      const created = await createServerSignatureInvite(payload, actor);
      setInvite(created);
      setInviteSource('server');
    } catch {
      // Fallback transparently to server-backed QR if Firestore call fails
      try {
        const created = await createServerSignatureInvite(payload, actor);
        setInvite(created);
        setInviteSource('server');
      } catch {
        setInviteError(
          'No se pudo generar el código QR. Verifica tu conexión e intenta nuevamente.'
        );
      }
    } finally {
      setInviteLoading(false);
    }
  }, [target, actor, canUseCloudInvite]);

  // Reset & auto-create a single-use QR capability token whenever modal opens
  useEffect(() => {
    if (!target) {
      setInvite(null);
      setInviteSource(null);
      setInviteError(null);
      setQrDataUrl(null);
      setShareFeedback(null);
      return;
    }
    void generateInvite();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    target?.docKey,
    target?.slotKey,
    target?.signerName,
    canUseCloudInvite,
  ]);

  // Real-time listener (Firestore or 2s server polling) for instant feedback when the phone submits the signature
  useEffect(() => {
    if (!invite?.token || !inviteSource) return;
    if (inviteSource === 'server') {
      return subscribeServerSignatureInviteByToken(invite.token, (updated) => {
        if (!updated) return;
        setInvite(updated);
        if (updated.status === 'signed' && updated.dataUrl) {
          dispatchServerSignatureSigned(updated);
        }
      });
    }
    return subscribeSignatureInviteByToken(invite.token, (updated) => {
      if (updated) {
        setInvite(updated);
      }
    });
  }, [invite?.token, inviteSource]);

  // For cloud invites prefer ais-pre shared host; for server invites encode current server origin
  const qrPayloadUrl = invite?.token
    ? buildQrInviteShareUrl(invite.token, inviteSource !== 'server')
    : '';

  useEffect(() => {
    if (!target || !qrPayloadUrl || inviteLoading) {
      setQrDataUrl(null);
      return;
    }
    let cancelled = false;
    void QRCode.toDataURL(qrPayloadUrl, {
      width: 300,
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
  }, [target, qrPayloadUrl, inviteLoading]);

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

  const handleRevoke = async () => {
    if (!invite?.token) return;
    setRevoking(true);
    setShareFeedback(null);
    try {
      if (inviteSource === 'server') {
        await revokeServerSignatureInvite(invite.token);
        setInvite((prev) => (prev ? { ...prev, status: 'revoked', dataUrl: '' } : prev));
      } else {
        await revokeSignatureInvite(invite.token);
      }
    } finally {
      setRevoking(false);
    }
  };

  const qrFileName = `qr-firma-${sanitizeFileName(target.signerName || target.slotLabel || target.docTitle)}.png`;

  const handleDownloadQrImage = async () => {
    if (!qrPayloadUrl || isRevoked) return;
    setSharingQr(true);
    setShareFeedback(null);
    try {
      const blob = await buildQrShareCardBlob(qrPayloadUrl, target);
      triggerBlobDownload(blob, qrFileName);
      setShareFeedback('Imagen QR descargada. Ya puedes enviarla por WhatsApp.');
    } catch {
      setShareFeedback('No se pudo preparar la imagen QR. Intenta nuevamente.');
    } finally {
      setSharingQr(false);
    }
  };

  const handleShareQrWhatsApp = async () => {
    if (!qrPayloadUrl || isRevoked) return;
    setSharingQr(true);
    setShareFeedback(null);
    try {
      const blob = await buildQrShareCardBlob(qrPayloadUrl, target);
      const file = new File([blob], qrFileName, { type: 'image/png' });
      const caption = target.signerName
        ? `Escanea este código QR para firmar ${target.docTitle} (${target.signerName}).`
        : `Escanea este código QR para firmar ${target.docTitle}.`;

      const nav = navigator as Navigator & {
        canShare?: (data?: ShareData) => boolean;
      };

      if (
        typeof nav.share === 'function' &&
        (typeof nav.canShare !== 'function' || nav.canShare({ files: [file] }))
      ) {
        try {
          await nav.share({
            files: [file],
            title: 'Código QR para firma digital',
            text: caption,
          });
          setShareFeedback('Imagen QR lista para enviar por WhatsApp.');
          return;
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') {
            return;
          }
          // Fall through to clipboard + download if share sheet is blocked (e.g. desktop / iframe)
        }
      }

      let copiedToClipboard = false;
      if (
        typeof navigator.clipboard?.write === 'function' &&
        typeof ClipboardItem !== 'undefined'
      ) {
        try {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
          copiedToClipboard = true;
        } catch {
          copiedToClipboard = false;
        }
      }

      triggerBlobDownload(blob, qrFileName);
      setShareFeedback(
        copiedToClipboard
          ? 'Imagen QR copiada y descargada. Pégala (Ctrl+V) o adjúntala en WhatsApp.'
          : 'Imagen QR descargada. Adjúntala directamente en WhatsApp para que puedan escanearla.'
      );
    } catch {
      setShareFeedback('No se pudo generar la imagen QR. Intenta nuevamente.');
    } finally {
      setSharingQr(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-[2px] sm:p-5 print:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Código QR de firma digital"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 bg-[#0F375F] px-5 py-3.5 text-white">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-sky-200">
              <QrCode className="h-3.5 w-3.5" />
              Firma digital vía QR
            </div>
            <h3 className="mt-0.5 truncate text-base font-bold">
              {target.signerName ? `QR para ${target.signerName}` : 'Firmar documento vía QR'}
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
                  Nuevo QR
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="cursor-pointer rounded-lg bg-[#0F375F] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#0B2947]"
                >
                  Listo
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center space-y-3 text-center">
              <div className="relative flex h-56 w-56 items-center justify-center rounded-xl border-2 border-slate-200 bg-white p-3 shadow-inner">
                {inviteLoading ? (
                  <div className="flex flex-col items-center gap-2 text-slate-500">
                    <Loader2 className="h-8 w-8 animate-spin text-[#0F375F]" />
                    <span className="text-xs font-medium">Generando QR...</span>
                  </div>
                ) : qrDataUrl && !isRevoked ? (
                  <img
                    src={qrDataUrl}
                    alt="Código QR para firma digital"
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-2 px-4 text-slate-400">
                    <QrCode className="h-12 w-12" />
                    <span className="text-[11px] font-medium">
                      {isRevoked
                        ? 'QR anulado'
                        : canGenerateInstantQr
                          ? 'QR no disponible'
                          : 'Conecta Google para generar el QR'}
                    </span>
                  </div>
                )}
              </div>

              <p className="text-xs leading-relaxed text-slate-600">
                Escanea este código QR con la cámara del celular para firmar al instante. La firma llegará{' '}
                <strong className="text-slate-900">de inmediato</strong> al documento.
              </p>

              {canGenerateInstantQr && qrDataUrl && !isRevoked && !inviteLoading && (
                <div className="w-full space-y-2">
                  <div className="flex w-full items-center gap-2">
                    <button
                      type="button"
                      disabled={sharingQr}
                      onClick={() => void handleShareQrWhatsApp()}
                      className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#25D366] px-3 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#1FB859] disabled:opacity-60"
                    >
                      {sharingQr ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <MessageCircle className="h-4 w-4" />
                      )}
                      Enviar QR por WhatsApp
                    </button>
                    <button
                      type="button"
                      disabled={sharingQr}
                      onClick={() => void handleDownloadQrImage()}
                      title="Descargar imagen QR"
                      aria-label="Descargar imagen QR"
                      className="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-60"
                    >
                      <Download className="h-4 w-4" />
                    </button>
                  </div>

                  {shareFeedback && (
                    <p className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-medium text-emerald-900">
                      {shareFeedback}
                    </p>
                  )}
                </div>
              )}

              {canGenerateInstantQr ? (
                <div className="w-full space-y-2">
                  <p className="flex items-start justify-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-left text-[11px] leading-snug text-emerald-900">
                    <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <span>
                      <strong>Solo vía QR:</strong> el firmante no necesita iniciar sesión. Un solo uso, vigencia de 14 días.
                    </span>
                  </p>

                  {invite?.status === 'pending' && (
                    <div className="flex items-center justify-center gap-2 rounded-md border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-[11px] font-semibold text-sky-900">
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
                <div className="w-full space-y-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2.5 text-[11px] leading-snug text-amber-900">
                  <p>
                    <strong>Conecta este equipo con Google</strong> para generar el código QR (quien firme NO necesitará iniciar sesión).
                  </p>
                  {authError && (
                    <div className="rounded border border-rose-200 bg-rose-50 px-2 py-1.5 text-[11px] font-medium text-rose-800">
                      {authError}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={() => void signInWithGoogle()}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[#0F375F] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#0B2947] disabled:opacity-60"
                    >
                      <LogIn className="h-3 w-3" />
                      {authBusy ? 'Conectando...' : 'Conectar con Google'}
                    </button>
                    {authError?.includes('no está autorizado en Firebase') && (
                      <a
                        href="https://console.firebase.google.com/project/elated-grove-bwpgt/authentication/settings"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center rounded-md border border-amber-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-amber-900 hover:bg-amber-100"
                      >
                        Autorizar dominio
                      </a>
                    )}
                  </div>
                </div>
              )}

              <div className="flex w-full flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-2">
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
            </div>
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
          <QrCode className="h-3 w-3" />
          Firmar vía QR
        </button>
      </div>
    </div>
  );
}
