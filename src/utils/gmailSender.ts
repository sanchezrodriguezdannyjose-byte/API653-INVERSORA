import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup } from 'firebase/auth';
import { GMAIL_SEND_SCOPES, auth } from '../firebase';
import { CapturedEmailDocument, inferMimeFromFilename, isValidEmail } from './emailDocumentRegistry';

// In-memory token cache ONLY (never stored in localStorage/sessionStorage).
let cachedGmailAccessToken: string | null = null;
let cachedGmailEmail: string | null = null;
let authListenerAttached = false;

const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach((cb) => cb());
}

function ensureAuthListener() {
  if (authListenerAttached || typeof window === 'undefined') return;
  authListenerAttached = true;
  onAuthStateChanged(auth, (user) => {
    if (!user) {
      cachedGmailAccessToken = null;
      cachedGmailEmail = null;
      notifyListeners();
    }
  });
}

export interface GmailConnectionState {
  connected: boolean;
  email: string | null;
}

export function getGmailConnectionState(): GmailConnectionState {
  ensureAuthListener();
  return {
    connected: Boolean(cachedGmailAccessToken),
    email: cachedGmailEmail,
  };
}

export function subscribeGmailConnection(cb: () => void): () => void {
  ensureAuthListener();
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export async function connectGmailAccount(): Promise<GmailConnectionState> {
  ensureAuthListener();
  const provider = new GoogleAuthProvider();
  GMAIL_SEND_SCOPES.forEach((scope) => provider.addScope(scope));
  provider.setCustomParameters({
    prompt: 'select_account',
    ...(auth.currentUser?.email ? { login_hint: auth.currentUser.email } : {}),
  });

  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('No se recibió el permiso de acceso para enviar correos con Gmail.');
  }

  cachedGmailAccessToken = credential.accessToken;
  cachedGmailEmail = result.user.email || auth.currentUser?.email || null;
  notifyListeners();

  return {
    connected: true,
    email: cachedGmailEmail,
  };
}

export function disconnectGmailAccount(): void {
  cachedGmailAccessToken = null;
  cachedGmailEmail = null;
  notifyListeners();
}

function sanitizeHeaderValue(raw: string, maxLen = 200): string {
  return raw.replace(/[\r\n\0\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim().slice(0, maxLen);
}

function sanitizeAttachmentFilename(raw: string): string {
  const cleaned = raw
    .replace(/[\r\n\0]/g, '')
    .replace(/[\\/]+/g, '_')
    .replace(/\.\.+/g, '.')
    .replace(/["'<>|:*?]/g, '_')
    .trim()
    .slice(0, 140);
  return cleaned || 'documento_sgm_api653.bin';
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function uint8ToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  return uint8ToBase64(bytes);
}

function wrapBase64Lines(b64: string): string {
  return b64.match(/.{1,76}/g)?.join('\r\n') ?? '';
}

function encodeRfc2047Utf8(text: string): string {
  const safe = sanitizeHeaderValue(text, 180);
  if (/^[\x20-\x7E]*$/.test(safe)) {
    return safe;
  }
  return `=?UTF-8?B?${utf8ToBase64(safe)}?=`;
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  return uint8ToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function blobToWrappedBase64(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  return wrapBase64Lines(uint8ToBase64(new Uint8Array(buffer)));
}

function buildHtmlEmailBody(params: {
  subject: string;
  message: string;
  moduleTitle: string;
  attachmentNames: string[];
}): string {
  const bodyHtml = escapeHtml(
    params.message || 'Adjunto se remite el documento generado desde el sistema SGM API 653.'
  ).replace(/\r?\n/g, '<br/>');
  const attachmentsBlock = params.attachmentNames.length
    ? `<div style="margin-top:16px;padding:12px 14px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;">
         <div style="font-size:12px;font-weight:700;color:#0f172a;margin-bottom:6px;">Documentos adjuntos (${params.attachmentNames.length}):</div>
         <ul style="margin:0;padding-left:18px;font-size:12px;color:#334155;">
           ${params.attachmentNames.map((n) => `<li>${escapeHtml(n)}</li>`).join('')}
         </ul>
       </div>`
    : '';
  return `<!doctype html>
<html lang="es">
  <body style="margin:0;padding:20px;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
    <div style="max-width:620px;margin:0 auto;background:#ffffff;border:1px solid #cbd5e1;border-radius:10px;overflow:hidden;">
      <div style="background:#0f172a;color:#ffffff;padding:16px 20px;border-bottom:3px solid #0284c7;">
        <div style="font-size:11px;letter-spacing:0.06em;text-transform:uppercase;color:#93c5fd;font-weight:700;">SGM API 653 · Planta Guatire</div>
        <div style="font-size:16px;font-weight:700;margin-top:4px;">${escapeHtml(params.subject)}</div>
      </div>
      <div style="padding:20px;font-size:13px;line-height:1.55;color:#1e293b;">
        <p style="margin:0 0 12px 0;font-size:12px;color:#475569;"><strong>Módulo de origen:</strong> ${escapeHtml(params.moduleTitle || 'Sistema SGM API 653')}</p>
        <div>${bodyHtml}</div>
        ${attachmentsBlock}
      </div>
      <div style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:12px 20px;font-size:11px;color:#64748b;">
        Enviado desde Inversora La Experta B.G., C.A. · Sistema de Gestión de Mantenimiento API 653.
      </div>
    </div>
  </body>
</html>`;
}

export interface GmailSendResult {
  ok: boolean;
  messageId?: string;
  recipients?: string[];
  attachmentCount?: number;
  sentAt?: string;
  needsReauth?: boolean;
  error?: string;
}

export async function sendDocumentViaGmail(params: {
  to: string[];
  subject: string;
  message: string;
  moduleTitle: string;
  documents: CapturedEmailDocument[];
}): Promise<GmailSendResult> {
  ensureAuthListener();

  if (!cachedGmailAccessToken) {
    return {
      ok: false,
      needsReauth: true,
      error: 'Conecta tu cuenta de Gmail primero para poder enviar el correo.',
    };
  }

  const recipients = Array.from(
    new Set(params.to.map((addr) => addr.trim().toLowerCase()).filter(isValidEmail))
  );
  if (recipients.length === 0) {
    return {
      ok: false,
      error: 'Ingrese al menos un correo electrónico destinatario válido.',
    };
  }

  const subject = sanitizeHeaderValue(
    params.subject || `Documento generado — ${params.moduleTitle}`,
    180
  );
  const moduleTitle = sanitizeHeaderValue(params.moduleTitle || 'Sistema SGM API 653', 120);
  const safeDocs = params.documents.slice(0, 3);
  const safeAttachmentNames = safeDocs.map((d) => sanitizeAttachmentFilename(d.filename));

  const mixedBoundary = `=_sgm_mix_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const altBoundary = `=_sgm_alt_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

  const plainText = [
    `Módulo: ${moduleTitle}`,
    '',
    params.message.trim() ||
      'Adjunto se remite el documento generado desde el sistema SGM API 653.',
    ...(safeAttachmentNames.length
      ? ['', 'Documentos adjuntos:', ...safeAttachmentNames.map((n) => `- ${n}`)]
      : []),
  ].join('\r\n');

  const htmlText = buildHtmlEmailBody({
    subject,
    message: params.message.trim(),
    moduleTitle,
    attachmentNames: safeAttachmentNames,
  });

  const mimeParts: string[] = [
    `To: ${recipients.join(', ')}`,
    `Subject: ${encodeRfc2047Utf8(subject)}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${mixedBoundary}"`,
    '',
    `--${mixedBoundary}`,
    `Content-Type: multipart/alternative; boundary="${altBoundary}"`,
    '',
    `--${altBoundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    wrapBase64Lines(utf8ToBase64(plainText)),
    '',
    `--${altBoundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    wrapBase64Lines(utf8ToBase64(htmlText)),
    '',
    `--${altBoundary}--`,
  ];

  for (let i = 0; i < safeDocs.length; i += 1) {
    const doc = safeDocs[i];
    const safeName = safeAttachmentNames[i];
    const mimeType =
      doc.mimeType && /^[a-z0-9.+\-]+\/[a-z0-9.+\-]+$/i.test(doc.mimeType)
        ? doc.mimeType
        : inferMimeFromFilename(safeName);
    const encodedHeaderName = encodeRfc2047Utf8(safeName);
    const b64Payload = await blobToWrappedBase64(doc.blob);

    mimeParts.push(
      '',
      `--${mixedBoundary}`,
      `Content-Type: ${mimeType}; name="${encodedHeaderName}"`,
      `Content-Disposition: attachment; filename="${encodedHeaderName}"`,
      'Content-Transfer-Encoding: base64',
      '',
      b64Payload
    );
  }

  mimeParts.push('', `--${mixedBoundary}--`, '');
  const rawMessage = toBase64Url(mimeParts.join('\r\n'));

  try {
    const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cachedGmailAccessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ raw: rawMessage }),
    });

    const data = (await res.json().catch(() => null)) as {
      id?: string;
      error?: { code?: number; message?: string };
    } | null;

    if (res.status === 401) {
      cachedGmailAccessToken = null;
      cachedGmailEmail = null;
      notifyListeners();
      return {
        ok: false,
        needsReauth: true,
        error: 'Tu sesión de Gmail expiró. Vuelve a conectar tu cuenta para enviar el correo.',
      };
    }

    if (res.status === 403) {
      cachedGmailAccessToken = null;
      cachedGmailEmail = null;
      notifyListeners();
      return {
        ok: false,
        needsReauth: true,
        error:
          'Falta permiso para enviar correos con Gmail. Vuelve a conectar tu cuenta y acepta el permiso de envío.',
      };
    }

    if (!res.ok) {
      return {
        ok: false,
        error:
          data?.error?.message ||
          `Gmail no pudo enviar el mensaje (error HTTP ${res.status}).`,
      };
    }

    return {
      ok: true,
      messageId: data?.id || '',
      recipients,
      attachmentCount: safeDocs.length,
      sentAt: new Date().toISOString(),
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Error de conexión al enviar el correo con Gmail.',
    };
  }
}
