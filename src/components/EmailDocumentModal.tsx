import { ChangeEvent, FormEvent, KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  LogOut,
  Mail,
  Paperclip,
  Plus,
  Send,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  CapturedEmailDocument,
  EmailOpenModalPayload,
  EmailServerStatus,
  formatEmailFileSize,
  getActiveEmailModuleTitle,
  getCapturedEmailDocuments,
  getEmailServerStatus,
  isValidEmail,
  loadRecentEmailRecipients,
  openEmailDocumentModal,
  registerGeneratedDocument,
  saveRecentEmailRecipients,
  sendDocumentByEmail,
  subscribeCapturedDocsUpdated,
  subscribeGeneratedDocCaptured,
  subscribeOpenEmailModal,
  triggerBlobDownload,
} from '../utils/emailDocumentRegistry';
import {
  GmailConnectionState,
  connectGmailAccount,
  disconnectGmailAccount,
  getGmailConnectionState,
  sendDocumentViaGmail,
  subscribeGmailConnection,
} from '../utils/gmailSender';

const MAX_ATTACHMENTS = 3;
const MAX_TOTAL_BYTES = 15 * 1024 * 1024;

function formatTimeShort(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' });
}

function GoogleLogoIcon() {
  return (
    <svg
      version="1.1"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 48 48"
      className="h-4 w-4 shrink-0"
      aria-hidden="true"
    >
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
      <path fill="none" d="M0 0h48v48H0z" />
    </svg>
  );
}

export function EmailDocumentModal() {
  const [isOpen, setIsOpen] = useState(false);
  const [moduleTitle, setModuleTitle] = useState('');
  const [recipientInput, setRecipientInput] = useState('');
  const [recipients, setRecipients] = useState<string[]>([]);
  const [recentRecipients, setRecentRecipients] = useState<string[]>([]);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');

  const [availableDocs, setAvailableDocs] = useState<CapturedEmailDocument[]>([]);
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);

  const [gmailState, setGmailState] = useState<GmailConnectionState>(() =>
    getGmailConnectionState()
  );
  const [connectingGmail, setConnectingGmail] = useState(false);

  const [serverStatus, setServerStatus] = useState<EmailServerStatus | null>(null);
  const [confirmingSend, setConfirmingSend] = useState(false);
  const [pendingRecipients, setPendingRecipients] = useState<string[]>([]);

  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successInfo, setSuccessInfo] = useState<{
    recipients: string[];
    sentAt: string;
    attachmentCount: number;
    channel: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const openWithPayload = (payload: EmailOpenModalPayload) => {
    const docs = getCapturedEmailDocuments();
    const resolvedModule = payload.moduleTitle?.trim() || getActiveEmailModuleTitle();
    const preIds = (payload.preselectedDocIds ?? []).filter((id) =>
      docs.some((d) => d.id === id)
    );
    const defaultSelected =
      preIds.length > 0
        ? preIds.slice(0, MAX_ATTACHMENTS)
        : docs.length > 0
          ? [docs[0].id]
          : [];

    const firstSelectedDoc = docs.find((d) => d.id === defaultSelected[0]);
    setAvailableDocs(docs);
    setSelectedDocIds(defaultSelected);
    setModuleTitle(resolvedModule);
    setRecentRecipients(loadRecentEmailRecipients());
    setRecipientInput('');
    setConfirmingSend(false);
    setPendingRecipients([]);
    setErrorMsg(null);
    setSuccessInfo(null);
    setGmailState(getGmailConnectionState());
    setSubject(
      payload.subject?.trim() ||
        (firstSelectedDoc
          ? `${resolvedModule} — ${firstSelectedDoc.filename}`
          : `Documento generado — ${resolvedModule}`)
    );
    setMessage(
      payload.message?.trim() ||
        `Adjunto se envía el documento generado desde el módulo "${resolvedModule}" del Sistema de Gestión de Mantenimiento API 653 (Planta Guatire).`
    );
    setIsOpen(true);
  };

  useEffect(() => {
    const unsubOpen = subscribeOpenEmailModal(openWithPayload);
    const unsubDocs = subscribeCapturedDocsUpdated(() => {
      setAvailableDocs(getCapturedEmailDocuments());
    });
    const unsubGmail = subscribeGmailConnection(() => {
      setGmailState(getGmailConnectionState());
    });
    return () => {
      unsubOpen();
      unsubDocs();
      unsubGmail();
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    void getEmailServerStatus().then((status) => {
      if (!active) return;
      setServerStatus(status);
    });
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape' && !sending) {
        if (confirmingSend) {
          setConfirmingSend(false);
        } else {
          setIsOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      active = false;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, sending, confirmingSend]);

  const selectedDocs = useMemo(
    () =>
      selectedDocIds
        .map((id) => availableDocs.find((d) => d.id === id))
        .filter((d): d is CapturedEmailDocument => Boolean(d)),
    [selectedDocIds, availableDocs]
  );

  const totalSelectedBytes = useMemo(
    () => selectedDocs.reduce((acc, doc) => acc + doc.sizeBytes, 0),
    [selectedDocs]
  );

  const activeChannel: 'gmail' | 'server' | 'none' = gmailState.connected
    ? 'gmail'
    : serverStatus?.configured
      ? 'server'
      : 'none';

  const handleConnectGmail = async () => {
    setErrorMsg(null);
    setConnectingGmail(true);
    try {
      const state = await connectGmailAccount();
      setGmailState(state);
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      if (raw.includes('popup-closed-by-user')) {
        setErrorMsg('Se cerró la ventana antes de completar la conexión con Gmail.');
      } else if (raw.includes('popup-blocked')) {
        setErrorMsg(
          'El navegador bloqueó la ventana de Google. Permite ventanas emergentes e intenta nuevamente.'
        );
      } else {
        setErrorMsg('No se pudo conectar Gmail. Intenta nuevamente y acepta el permiso de envío.');
      }
    } finally {
      setConnectingGmail(false);
    }
  };

  const handleDisconnectGmail = () => {
    disconnectGmailAccount();
    setConfirmingSend(false);
    setErrorMsg(null);
  };

  const addRecipientFromRaw = (raw: string) => {
    const tokens = raw
      .split(/[,;\s]+/)
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);
    if (tokens.length === 0) return;

    const invalid = tokens.find((t) => !isValidEmail(t));
    if (invalid) {
      setErrorMsg(`El correo "${invalid}" no tiene un formato válido.`);
      return;
    }

    setErrorMsg(null);
    setRecipients((prev) => Array.from(new Set([...prev, ...tokens])).slice(0, 10));
    setRecipientInput('');
  };

  const handleRecipientKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addRecipientFromRaw(recipientInput);
    }
  };

  const removeRecipient = (email: string) => {
    setRecipients((prev) => prev.filter((item) => item !== email));
  };

  const toggleDocSelection = (docId: string) => {
    setErrorMsg(null);
    setSelectedDocIds((prev) => {
      if (prev.includes(docId)) {
        return prev.filter((id) => id !== docId);
      }
      if (prev.length >= MAX_ATTACHMENTS) {
        setErrorMsg(`Máximo ${MAX_ATTACHMENTS} documentos adjuntos por envío.`);
        return prev;
      }
      return [...prev, docId];
    });
  };

  const handleAttachLocalFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_TOTAL_BYTES) {
      setErrorMsg('El archivo seleccionado supera el límite máximo de 15 MB.');
      return;
    }
    const registered = registerGeneratedDocument({
      filename: file.name,
      blob: file,
      mimeType: file.type || undefined,
      moduleTitle,
      emitToast: false,
    });
    if (!registered) {
      setErrorMsg('No se pudo adjuntar el archivo seleccionado.');
      return;
    }
    setAvailableDocs(getCapturedEmailDocuments());
    setSelectedDocIds((prev) => {
      if (prev.includes(registered.id)) return prev;
      return [registered.id, ...prev].slice(0, MAX_ATTACHMENTS);
    });
    setErrorMsg(null);
  };

  const handleRequestConfirmation = (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessInfo(null);

    let effectiveRecipients = [...recipients];
    if (recipientInput.trim()) {
      const pendingTokens = recipientInput
        .split(/[,;\s]+/)
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean);
      const invalid = pendingTokens.find((t) => !isValidEmail(t));
      if (invalid) {
        setErrorMsg(`El correo "${invalid}" no tiene un formato válido.`);
        return;
      }
      effectiveRecipients = Array.from(new Set([...effectiveRecipients, ...pendingTokens])).slice(
        0,
        10
      );
      setRecipients(effectiveRecipients);
      setRecipientInput('');
    }

    if (effectiveRecipients.length === 0) {
      setErrorMsg('Ingrese al menos un correo electrónico destinatario.');
      return;
    }
    if (totalSelectedBytes > MAX_TOTAL_BYTES) {
      setErrorMsg('El tamaño total de los adjuntos supera 15 MB.');
      return;
    }
    if (activeChannel === 'none') {
      setErrorMsg('Conecta tu cuenta de Gmail en la parte superior para enviar el correo directo.');
      return;
    }

    setPendingRecipients(effectiveRecipients);
    setConfirmingSend(true);
  };

  const handleConfirmedSend = async () => {
    setErrorMsg(null);
    setSuccessInfo(null);
    setSending(true);

    const targetRecipients = pendingRecipients.length > 0 ? pendingRecipients : recipients;
    const cleanSubject = subject.trim() || `Documento generado — ${moduleTitle}`;

    if (activeChannel === 'gmail') {
      const res = await sendDocumentViaGmail({
        to: targetRecipients,
        subject: cleanSubject,
        message: message.trim(),
        moduleTitle,
        documents: selectedDocs,
      });
      setSending(false);
      setConfirmingSend(false);

      if (!res.ok) {
        setErrorMsg(res.error || 'No se pudo enviar el correo con Gmail.');
        return;
      }

      saveRecentEmailRecipients(targetRecipients);
      setRecentRecipients(loadRecentEmailRecipients());
      setSuccessInfo({
        recipients: res.recipients ?? targetRecipients,
        sentAt: res.sentAt ?? new Date().toISOString(),
        attachmentCount: res.attachmentCount ?? selectedDocs.length,
        channel: 'Gmail',
      });
      return;
    }

    const result = await sendDocumentByEmail({
      to: targetRecipients,
      subject: cleanSubject,
      message: message.trim(),
      moduleTitle,
      documents: selectedDocs,
    });
    setSending(false);
    setConfirmingSend(false);

    if (!result.ok) {
      if (result.configured === false) {
        setServerStatus((prev) => ({
          ok: true,
          configured: false,
          provider: 'none',
          maxAttachmentMb: prev?.maxAttachmentMb ?? 15,
        }));
      }
      setErrorMsg(result.error || 'No se pudo completar el envío.');
      return;
    }

    setRecentRecipients(loadRecentEmailRecipients());
    setSuccessInfo({
      recipients: result.recipients ?? targetRecipients,
      sentAt: result.sentAt ?? new Date().toISOString(),
      attachmentCount: result.attachmentCount ?? selectedDocs.length,
      channel: result.provider ? result.provider.toUpperCase() : 'Servidor',
    });
  };

  const handleBuildMailtoFallback = () => {
    const targetList = [
      ...recipients,
      ...(recipientInput.trim() && isValidEmail(recipientInput.trim())
        ? [recipientInput.trim().toLowerCase()]
        : []),
    ];
    const to = Array.from(new Set(targetList)).join(',');
    const names = selectedDocs.map((d) => `- ${d.filename}`).join('\n');
    const bodyText = [
      message.trim(),
      ...(names ? ['', 'Adjuntar archivo(s) descargado(s):', names] : []),
    ].join('\n');

    selectedDocs.forEach((doc) => {
      triggerBlobDownload(doc.blob, doc.filename);
    });

    const mailtoHref = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(
      subject.trim()
    )}&body=${encodeURIComponent(bodyText)}`;
    const link = document.createElement('a');
    link.href = mailtoHref;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (!isOpen) return null;

  return (
    <div
      className="no-print fixed inset-0 z-[160] flex items-stretch justify-center bg-slate-900/75 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Enviar documento por correo electrónico"
      onClick={() => {
        if (!sending) setIsOpen(false);
      }}
    >
      <div
        className="flex h-[100dvh] w-screen max-w-2xl flex-col overflow-hidden bg-white shadow-2xl sm:h-auto sm:max-h-[92vh] sm:rounded-xl sm:border sm:border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-slate-900 px-4 py-3 text-white sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-600 text-white">
              <Mail className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-bold">Enviar Documento por Email</h2>
              <p className="truncate text-[11px] text-slate-300">
                Módulo: {moduleTitle || 'Sistema SGM API 653'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={sending}
            onClick={() => setIsOpen(false)}
            aria-label="Cerrar ventana de envío de correo"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-700 bg-slate-800 text-white hover:bg-rose-600 disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <form
          onSubmit={handleRequestConfirmation}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
            {/* Gmail Connection Panel */}
            {gmailState.connected ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-950">
                <div className="flex min-w-0 items-center gap-2">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" />
                  <div className="min-w-0">
                    <p className="font-bold">Envío directo activo con Gmail</p>
                    {gmailState.email && (
                      <p className="truncate text-[11px] text-emerald-900">
                        Cuenta conectada: {gmailState.email}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    disabled={connectingGmail || sending}
                    onClick={handleConnectGmail}
                    className="rounded border border-emerald-400 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100 disabled:opacity-50"
                  >
                    Cambiar
                  </button>
                  <button
                    type="button"
                    disabled={sending}
                    onClick={handleDisconnectGmail}
                    aria-label="Desconectar Gmail"
                    className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"
                  >
                    <LogOut className="h-3 w-3" />
                    <span>Salir</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5 rounded-lg border border-sky-200 bg-sky-50 p-3.5 text-xs text-slate-800">
                <div className="space-y-1">
                  <p className="font-bold text-slate-900">
                    Conecta Gmail para enviar correos directamente
                  </p>
                  <p className="text-[11px] leading-relaxed text-slate-600">
                    Inicia sesión con tu cuenta de Google para remitir tus PDF, Excel, Word o CSV
                    desde aquí hacia cualquier correo, con tu autorización en cada envío.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={connectingGmail}
                    onClick={handleConnectGmail}
                    className="inline-flex w-full items-center justify-center gap-2.5 rounded-md border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 shadow-sm transition-colors hover:bg-slate-50 disabled:opacity-60 sm:w-auto"
                  >
                    {connectingGmail ? (
                      <Loader2 className="h-4 w-4 animate-spin text-sky-700" />
                    ) : (
                      <GoogleLogoIcon />
                    )}
                    <span>
                      {connectingGmail ? 'Conectando...' : 'Sign in with Google'}
                    </span>
                  </button>
                  {activeChannel === 'server' && serverStatus?.provider && (
                    <span className="text-[11px] font-medium text-slate-600">
                      Alternativa de servidor activa: {serverStatus.provider.toUpperCase()}
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Inline Confirmation Step (Required before sending email) */}
            {confirmingSend && (
              <div
                role="alertdialog"
                aria-label="Confirmar envío de correo"
                className="space-y-3 rounded-lg border-2 border-sky-600 bg-sky-50 p-3.5 text-xs text-slate-900 shadow-sm"
              >
                <div className="flex items-start gap-2">
                  <Mail className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="font-bold text-sky-950">¿Confirmar envío de este correo?</p>
                    <p className="text-[11px] text-slate-700">
                      <strong>Para:</strong> {pendingRecipients.join(', ')}
                    </p>
                    {activeChannel === 'gmail' && gmailState.email && (
                      <p className="text-[11px] text-slate-700">
                        <strong>Desde Gmail:</strong> {gmailState.email}
                      </p>
                    )}
                    <p className="text-[11px] text-slate-700">
                      <strong>Asunto:</strong> {subject.trim() || `Documento generado — ${moduleTitle}`}
                    </p>
                    <p className="text-[11px] text-slate-700">
                      <strong>Adjuntos ({selectedDocs.length}):</strong>{' '}
                      {selectedDocs.length > 0
                        ? selectedDocs
                            .map((d) => `${d.filename} (${formatEmailFileSize(d.sizeBytes)})`)
                            .join(', ')
                        : 'Sin archivos adjuntos (se enviará solo el mensaje)'}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => setConfirmingSend(false)}
                    className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => void handleConfirmedSend()}
                    className="inline-flex items-center gap-1.5 rounded-md bg-sky-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-sky-800 disabled:opacity-60"
                  >
                    {sending ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Enviando...</span>
                      </>
                    ) : (
                      <>
                        <Send className="h-3.5 w-3.5" />
                        <span>Confirmar y Enviar</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            {successInfo && (
              <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-950">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                  <div className="space-y-0.5">
                    <p className="font-bold">
                      Correo enviado correctamente ({formatTimeShort(successInfo.sentAt)})
                    </p>
                    <p className="text-[11px] text-emerald-900">
                      Destinatario(s): {successInfo.recipients.join(', ')} ·{' '}
                      {successInfo.attachmentCount} adjunto(s) · Vía {successInfo.channel}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-rose-300 bg-rose-50 p-3 text-xs text-rose-900"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Recipients */}
            <div className="space-y-2">
              <label
                htmlFor="sgm-email-recipient"
                className="block text-xs font-bold text-slate-800"
              >
                Correo electrónico destinatario
              </label>
              <div className="flex gap-2">
                <input
                  id="sgm-email-recipient"
                  type="email"
                  value={recipientInput}
                  onChange={(e) => setRecipientInput(e.target.value)}
                  onKeyDown={handleRecipientKeyDown}
                  placeholder="ejemplo@empresa.com"
                  className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-700 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => addRecipientFromRaw(recipientInput)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-300 bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-200"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Agregar</span>
                </button>
              </div>

              {recipients.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {recipients.map((addr) => (
                    <span
                      key={addr}
                      className="inline-flex items-center gap-1.5 rounded border border-sky-200 bg-sky-50 px-2 py-1 text-[11px] font-semibold text-sky-900"
                    >
                      <span>{addr}</span>
                      <button
                        type="button"
                        onClick={() => removeRecipient(addr)}
                        aria-label={`Quitar ${addr}`}
                        className="text-sky-700 hover:text-rose-700"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              {recentRecipients.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    Recientes:
                  </span>
                  {recentRecipients
                    .filter((addr) => !recipients.includes(addr))
                    .slice(0, 5)
                    .map((addr) => (
                      <button
                        key={addr}
                        type="button"
                        onClick={() =>
                          setRecipients((prev) =>
                            Array.from(new Set([...prev, addr])).slice(0, 10)
                          )
                        }
                        className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-700 hover:border-sky-400 hover:bg-sky-50"
                      >
                        + {addr}
                      </button>
                    ))}
                </div>
              )}
            </div>

            {/* Subject & Message */}
            <div className="space-y-2">
              <label
                htmlFor="sgm-email-subject"
                className="block text-xs font-bold text-slate-800"
              >
                Asunto
              </label>
              <input
                id="sgm-email-subject"
                type="text"
                maxLength={180}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-700 focus:outline-none"
              />
            </div>

            <div className="space-y-2">
              <label
                htmlFor="sgm-email-message"
                className="block text-xs font-bold text-slate-800"
              >
                Mensaje
              </label>
              <textarea
                id="sgm-email-message"
                rows={3}
                maxLength={8000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full resize-y rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-700 focus:outline-none"
              />
            </div>

            {/* Attachments */}
            <div className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <Paperclip className="h-3.5 w-3.5 text-sky-700" />
                  <span>
                    Documentos adjuntos ({selectedDocs.length}/{MAX_ATTACHMENTS})
                  </span>
                  {selectedDocs.length > 0 && (
                    <span className="font-mono text-[11px] font-medium text-slate-500 tabular-nums">
                      · {formatEmailFileSize(totalSelectedBytes)} / 15 MB
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.xlsx,.xls,.docx,.doc,.csv,.txt,.json,.png,.jpg,.jpeg"
                    onChange={handleAttachLocalFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <Paperclip className="h-3 w-3" />
                    <span>Adjuntar archivo</span>
                  </button>
                </div>
              </div>

              {selectedDocs.length > 0 ? (
                <div className="space-y-1.5">
                  {selectedDocs.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between gap-2 rounded-md border border-sky-200 bg-white px-2.5 py-1.5 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <FileText className="h-4 w-4 shrink-0 text-sky-700" />
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-900">
                            {doc.filename}
                          </p>
                          <p className="truncate text-[10px] text-slate-500 tabular-nums">
                            {doc.moduleTitle} · {formatEmailFileSize(doc.sizeBytes)} ·{' '}
                            {formatTimeShort(doc.createdAtIso)}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => triggerBlobDownload(doc.blob, doc.filename)}
                          title="Descargar copia"
                          className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleDocSelection(doc.id)}
                          title="Quitar adjunto"
                          className="rounded p-1 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="rounded border border-dashed border-slate-300 bg-white px-3 py-2.5 text-[11px] text-slate-500">
                  Primero genere/descargue cualquier PDF, Excel o Word en el módulo para que
                  aparezca aquí automáticamente, o pulse <strong>Adjuntar archivo</strong> para
                  elegir uno de su dispositivo.
                </p>
              )}

              {availableDocs.length > 0 && (
                <div className="space-y-1 pt-1">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                    Documentos generados en esta sesión ({availableDocs.length})
                  </p>
                  <div className="max-h-32 space-y-1 overflow-y-auto pr-1">
                    {availableDocs.map((doc) => {
                      const isSelected = selectedDocIds.includes(doc.id);
                      return (
                        <label
                          key={doc.id}
                          className={`flex cursor-pointer items-center gap-2 rounded border px-2.5 py-1.5 text-[11px] transition-colors ${
                            isSelected
                              ? 'border-sky-400 bg-sky-50/70 text-sky-950'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleDocSelection(doc.id)}
                            className="rounded border-slate-300"
                          />
                          <span className="min-w-0 flex-1 truncate font-medium">
                            {doc.filename}
                          </span>
                          <span className="shrink-0 text-[10px] text-slate-500 tabular-nums">
                            {formatEmailFileSize(doc.sizeBytes)}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:px-5">
            <button
              type="button"
              onClick={handleBuildMailtoFallback}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Abrir en mi correo</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={sending}
                onClick={() => setIsOpen(false)}
                className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
              >
                Cerrar
              </button>
              <button
                type="submit"
                disabled={sending || confirmingSend}
                className="inline-flex items-center gap-1.5 rounded-md bg-sky-700 px-4 py-2 text-xs font-bold text-white hover:bg-sky-800 disabled:opacity-60"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Enviar Ahora</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

export function EmailCapturedToast() {
  const [recentDoc, setRecentDoc] = useState<CapturedEmailDocument | null>(null);

  useEffect(() => {
    let dismissTimer: number | null = null;
    const unsub = subscribeGeneratedDocCaptured((doc) => {
      setRecentDoc(doc);
      if (dismissTimer !== null) window.clearTimeout(dismissTimer);
      dismissTimer = window.setTimeout(() => {
        setRecentDoc((prev) => (prev && prev.id === doc.id ? null : prev));
      }, 10000);
    });
    return () => {
      unsub();
      if (dismissTimer !== null) window.clearTimeout(dismissTimer);
    };
  }, []);

  if (!recentDoc) return null;

  return (
    <div
      role="status"
      className="no-print fixed bottom-4 left-4 z-[150] flex max-w-[calc(100vw-2rem)] items-center gap-3 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-white shadow-xl"
    >
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-sky-600 text-white">
        <FileText className="h-4 w-4" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[10px] font-bold uppercase tracking-wide text-sky-300">
          Documento listo para enviar
        </p>
        <p className="truncate text-xs font-semibold text-white">{recentDoc.filename}</p>
        <p className="truncate text-[10px] text-slate-300 tabular-nums">
          {recentDoc.moduleTitle} · {formatEmailFileSize(recentDoc.sizeBytes)}
        </p>
      </div>
      <button
        type="button"
        onClick={() => {
          const doc = recentDoc;
          setRecentDoc(null);
          openEmailDocumentModal({
            moduleTitle: doc.moduleTitle,
            subject: `${doc.moduleTitle} — ${doc.filename}`,
            preselectedDocIds: [doc.id],
          });
        }}
        className="inline-flex shrink-0 items-center gap-1 rounded-md bg-sky-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-sky-500"
      >
        <Mail className="h-3.5 w-3.5" />
        <span>Email</span>
      </button>
      <button
        type="button"
        onClick={() => setRecentDoc(null)}
        aria-label="Cerrar notificación"
        className="shrink-0 rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
