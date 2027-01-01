import { Suspense, lazy, useEffect, useState } from 'react';
import { FileText, Mail, X } from 'lucide-react';
import {
  CapturedEmailDocument,
  EmailOpenModalPayload,
  formatEmailFileSize,
  openEmailDocumentModal,
  subscribeGeneratedDocCaptured,
  subscribeOpenEmailModal,
} from '../utils/emailDocumentRegistry';

const LazyEmailDocumentModal = lazy(() =>
  import('./EmailDocumentModal').then((m) => ({ default: m.EmailDocumentModal }))
);

export function LazyEmailModalHost() {
  const [activated, setActivated] = useState(false);
  const [initialPayload, setInitialPayload] = useState<EmailOpenModalPayload | null>(null);

  useEffect(() => {
    if (activated) return;
    return subscribeOpenEmailModal((payload) => {
      setInitialPayload(payload);
      setActivated(true);
    });
  }, [activated]);

  if (!activated) return null;

  return (
    <Suspense fallback={null}>
      <LazyEmailDocumentModal initialPayload={initialPayload} />
    </Suspense>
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
