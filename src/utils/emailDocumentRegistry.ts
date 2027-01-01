export interface CapturedEmailDocument {
  id: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  blob: Blob;
  moduleTitle: string;
  createdAtIso: string;
}

export interface EmailOpenModalPayload {
  moduleTitle?: string;
  subject?: string;
  message?: string;
  preselectedDoc?: {
    filename: string;
    blob: Blob;
    mimeType?: string;
    moduleTitle?: string;
  };
  preselectedDocIds?: string[];
}

export interface EmailServerStatus {
  ok: boolean;
  configured: boolean;
  provider: 'resend' | 'smtp' | 'none';
  fromAddress?: string;
  maxAttachmentMb: number;
}

export interface EmailSendResult {
  ok: boolean;
  configured?: boolean;
  provider?: 'resend' | 'smtp';
  messageId?: string;
  recipients?: string[];
  attachmentCount?: number;
  sentAt?: string;
  code?: string;
  error?: string;
}

const RECENT_DOCS_LIMIT = 25;
const MAX_SINGLE_DOC_BYTES = 15 * 1024 * 1024;
const BLOB_MAP_LIMIT = 60;
const RECENT_RECIPIENTS_KEY = 'sgm_recent_email_recipients_v1';
const MAX_RECENT_RECIPIENTS = 8;

const EVENT_DOC_CAPTURED = 'sgm-email-doc-captured';
const EVENT_OPEN_MODAL = 'sgm-email-modal-open';
const EVENT_DOCS_UPDATED = 'sgm-email-docs-updated';

const EMAIL_RE =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

let interceptorInstalled = false;
let activeModuleTitle = 'Sistema SGM API 653';
const blobRegistry = new Map<string, Blob>();
const capturedDocs: CapturedEmailDocument[] = [];
let silentCaptureTarget: {
  filename: string;
  blob: Blob;
  mimeType: string;
} | null = null;
let isSilentCapturing = false;

export interface EmailWorkspaceContext {
  workOrders: unknown[];
  archetypes: unknown[];
  fieldStateMap: Record<string, unknown>;
  programStartDate: string;
  qaReports: unknown[];
  roster: unknown[];
  tankApi653Evaluations: Record<string, unknown>;
}

let workspaceContextProvider: (() => EmailWorkspaceContext | null) | null = null;

export function setEmailWorkspaceContextProvider(
  provider: () => EmailWorkspaceContext | null
): void {
  workspaceContextProvider = provider;
}

export function getEmailWorkspaceContext(): EmailWorkspaceContext | null {
  try {
    return workspaceContextProvider ? workspaceContextProvider() : null;
  } catch {
    return null;
  }
}

export async function captureExportBlob(
  runExport: () => void | Promise<void>
): Promise<{ filename: string; blob: Blob; mimeType: string } | null> {
  if (typeof window === 'undefined') return null;
  installGeneratedDocCapture();
  silentCaptureTarget = null;
  isSilentCapturing = true;
  try {
    await Promise.resolve(runExport());
    if (!silentCaptureTarget) {
      // Allow jsPDF FileSaver's setTimeout(..., 0) dispatchEvent to fire while silent mode is active
      await new Promise<void>((resolve) => window.setTimeout(resolve, 40));
    }
    return silentCaptureTarget;
  } finally {
    isSilentCapturing = false;
    silentCaptureTarget = null;
  }
}

function createDocId(): string {
  return `doc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function isValidEmail(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 254) return false;
  if (/[\r\n<>]/.test(trimmed)) return false;
  return EMAIL_RE.test(trimmed);
}

export function formatEmailFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function inferMimeFromFilename(filename: string, fallback = 'application/octet-stream'): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.xlsx')) {
    return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  }
  if (lower.endsWith('.xls')) return 'application/vnd.ms-excel';
  if (lower.endsWith('.docx')) {
    return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  }
  if (lower.endsWith('.doc')) return 'application/msword';
  if (lower.endsWith('.csv')) return 'text/csv';
  if (lower.endsWith('.json')) return 'application/json';
  if (lower.endsWith('.txt')) return 'text/plain';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  return fallback;
}

export function setActiveEmailModuleTitle(title: string): void {
  activeModuleTitle = title.trim() || 'Sistema SGM API 653';
}

export function getActiveEmailModuleTitle(): string {
  return activeModuleTitle;
}

export function getCapturedEmailDocuments(): CapturedEmailDocument[] {
  return [...capturedDocs];
}

export function registerGeneratedDocument(params: {
  filename: string;
  blob: Blob;
  mimeType?: string;
  moduleTitle?: string;
  emitToast?: boolean;
}): CapturedEmailDocument | null {
  const safeName = (params.filename || '').trim() || 'documento_sgm_api653.pdf';
  const blob = params.blob;
  if (!blob || blob.size === 0 || blob.size > MAX_SINGLE_DOC_BYTES) {
    return null;
  }

  const mimeType =
    params.mimeType || blob.type || inferMimeFromFilename(safeName);
  const modTitle = params.moduleTitle?.trim() || activeModuleTitle;

  // Deduplicate immediate back-to-back identical download captures (e.g., jsPDF double call)
  const newest = capturedDocs[0];
  if (
    newest &&
    newest.filename === safeName &&
    newest.sizeBytes === blob.size &&
    Date.now() - Date.parse(newest.createdAtIso) < 1200
  ) {
    return newest;
  }

  const entry: CapturedEmailDocument = {
    id: createDocId(),
    filename: safeName,
    mimeType,
    sizeBytes: blob.size,
    blob,
    moduleTitle: modTitle,
    createdAtIso: new Date().toISOString(),
  };

  capturedDocs.unshift(entry);
  if (capturedDocs.length > RECENT_DOCS_LIMIT) {
    capturedDocs.length = RECENT_DOCS_LIMIT;
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(EVENT_DOCS_UPDATED, { detail: entry }));
    if (params.emitToast !== false) {
      window.dispatchEvent(new CustomEvent(EVENT_DOC_CAPTURED, { detail: entry }));
    }
  }

  return entry;
}

export function installGeneratedDocCapture(): void {
  if (typeof window === 'undefined' || interceptorInstalled) return;
  interceptorInstalled = true;

  const origCreateObjectURL = URL.createObjectURL.bind(URL);
  const origRevokeObjectURL = URL.revokeObjectURL.bind(URL);
  const origAnchorClick = HTMLAnchorElement.prototype.click;
  const origAnchorDispatchEvent = HTMLAnchorElement.prototype.dispatchEvent;

  const handleAnchorDownloadCapture = (anchor: HTMLAnchorElement): boolean => {
    try {
      const downloadName = anchor.getAttribute('download')?.trim() || '';
      const rawHref = anchor.getAttribute('href') || anchor.href || '';
      if (downloadName && rawHref.startsWith('blob:')) {
        const blob = blobRegistry.get(rawHref);
        if (blob) {
          const mimeType = blob.type || inferMimeFromFilename(downloadName);
          if (isSilentCapturing) {
            silentCaptureTarget = { filename: downloadName, blob, mimeType };
            return true;
          }
          registerGeneratedDocument({
            filename: downloadName,
            blob,
            mimeType,
            emitToast: true,
          });
        }
      }
    } catch {
      // Never block normal downloads
    }
    return false;
  };

  URL.createObjectURL = (obj: Blob | MediaSource): string => {
    const url = origCreateObjectURL(obj);
    if (obj instanceof Blob && obj.size > 0 && obj.size <= MAX_SINGLE_DOC_BYTES) {
      blobRegistry.set(url, obj);
      if (blobRegistry.size > BLOB_MAP_LIMIT) {
        const oldestKey = blobRegistry.keys().next().value;
        if (oldestKey) blobRegistry.delete(oldestKey);
      }
    }
    return url;
  };

  URL.revokeObjectURL = (url: string): void => {
    window.setTimeout(() => {
      blobRegistry.delete(url);
    }, 3000);
    origRevokeObjectURL(url);
  };

  HTMLAnchorElement.prototype.click = function patchedAnchorClick(this: HTMLAnchorElement): void {
    const suppressed = handleAnchorDownloadCapture(this);
    if (suppressed) return;
    origAnchorClick.call(this);
  };

  HTMLAnchorElement.prototype.dispatchEvent = function patchedAnchorDispatchEvent(
    this: HTMLAnchorElement,
    event: Event
  ): boolean {
    if (event.type === 'click') {
      const suppressed = handleAnchorDownloadCapture(this);
      if (suppressed) return false;
    }
    return origAnchorDispatchEvent.call(this, event);
  };
}

export function openEmailDocumentModal(payload?: EmailOpenModalPayload): void {
  if (typeof window === 'undefined') return;
  let preselectedDocIds = payload?.preselectedDocIds ? [...payload.preselectedDocIds] : [];
  if (payload?.preselectedDoc) {
    const reg = registerGeneratedDocument({
      filename: payload.preselectedDoc.filename,
      blob: payload.preselectedDoc.blob,
      mimeType: payload.preselectedDoc.mimeType,
      moduleTitle: payload.preselectedDoc.moduleTitle || payload.moduleTitle,
      emitToast: false,
    });
    if (reg) {
      preselectedDocIds = [reg.id, ...preselectedDocIds.filter((id) => id !== reg.id)];
    }
  }
  window.dispatchEvent(
    new CustomEvent<EmailOpenModalPayload>(EVENT_OPEN_MODAL, {
      detail: {
        ...payload,
        preselectedDocIds,
      },
    })
  );
}

export function subscribeGeneratedDocCaptured(
  handler: (doc: CapturedEmailDocument) => void
): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const listener = (ev: Event) => {
    const custom = ev as CustomEvent<CapturedEmailDocument>;
    if (custom.detail) handler(custom.detail);
  };
  window.addEventListener(EVENT_DOC_CAPTURED, listener);
  return () => window.removeEventListener(EVENT_DOC_CAPTURED, listener);
}

export function subscribeCapturedDocsUpdated(handler: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  window.addEventListener(EVENT_DOCS_UPDATED, handler);
  return () => window.removeEventListener(EVENT_DOCS_UPDATED, handler);
}

export function subscribeOpenEmailModal(
  handler: (payload: EmailOpenModalPayload) => void
): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const listener = (ev: Event) => {
    const custom = ev as CustomEvent<EmailOpenModalPayload>;
    handler(custom.detail ?? {});
  };
  window.addEventListener(EVENT_OPEN_MODAL, listener);
  return () => window.removeEventListener(EVENT_OPEN_MODAL, listener);
}

export function loadRecentEmailRecipients(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_RECIPIENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((x) => String(x || '').trim().toLowerCase())
      .filter((x) => isValidEmail(x))
      .slice(0, MAX_RECENT_RECIPIENTS);
  } catch {
    return [];
  }
}

export function saveRecentEmailRecipients(emails: string[]): void {
  try {
    const current = loadRecentEmailRecipients();
    const merged = Array.from(
      new Set([
        ...emails.map((e) => e.trim().toLowerCase()).filter(isValidEmail),
        ...current,
      ])
    ).slice(0, MAX_RECENT_RECIPIENTS);
    window.localStorage.setItem(RECENT_RECIPIENTS_KEY, JSON.stringify(merged));
  } catch {
    // ignore storage quota errors
  }
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error('No se pudo leer el archivo adjunto.'));
    reader.readAsDataURL(blob);
  });
}

export async function getEmailServerStatus(): Promise<EmailServerStatus> {
  try {
    const res = await fetch('/api/email/status', { cache: 'no-store' });
    const data = (await res.json().catch(() => null)) as Partial<EmailServerStatus> | null;
    if (!res.ok || !data) {
      return { ok: false, configured: false, provider: 'none', maxAttachmentMb: 15 };
    }
    return {
      ok: Boolean(data.ok),
      configured: Boolean(data.configured),
      provider:
        data.provider === 'resend' || data.provider === 'smtp' ? data.provider : 'none',
      fromAddress: data.fromAddress,
      maxAttachmentMb: typeof data.maxAttachmentMb === 'number' ? data.maxAttachmentMb : 15,
    };
  } catch {
    return { ok: false, configured: false, provider: 'none', maxAttachmentMb: 15 };
  }
}

export async function sendDocumentByEmail(params: {
  to: string[];
  subject: string;
  message: string;
  moduleTitle: string;
  documents: CapturedEmailDocument[];
}): Promise<EmailSendResult> {
  try {
    const attachments = await Promise.all(
      params.documents.map(async (doc) => ({
        filename: doc.filename,
        mimeType: doc.mimeType || inferMimeFromFilename(doc.filename),
        contentBase64: await blobToBase64(doc.blob),
      }))
    );

    const res = await fetch('/api/email/send-document', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({
        to: params.to,
        subject: params.subject,
        message: params.message,
        moduleTitle: params.moduleTitle,
        attachments,
      }),
    });

    const data = (await res.json().catch(() => null)) as EmailSendResult | null;
    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        configured: data?.configured,
        code: data?.code || `HTTP_${res.status}`,
        error:
          data?.error ||
          `No se pudo enviar el correo (error del servidor HTTP ${res.status}).`,
      };
    }

    saveRecentEmailRecipients(params.to);
    return data;
  } catch (err) {
    return {
      ok: false,
      code: 'NETWORK_ERROR',
      error:
        err instanceof Error
          ? err.message
          : 'Error de red al conectar con el servicio de correo.',
    };
  }
}
