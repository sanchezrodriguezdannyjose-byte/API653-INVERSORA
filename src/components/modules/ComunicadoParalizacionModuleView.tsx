import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Check,
  Edit3,
  Eye,
  FileDown,
  FileText,
  Maximize2,
  Minimize2,
  Plus,
  Printer,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { INSTITUTIONAL_META } from '../../data/activitiesData';
import { DigitalSignatureRecord } from '../../data/cierreT2307Data';
import {
  COMUNICADO_PARALIZACION_DOC_KEY,
  ComunicadoParalizacionState,
  createInitialComunicadoParalizacionState,
  loadComunicadoParalizacionState,
  saveComunicadoParalizacionState,
} from '../../data/comunicadoParalizacionData';
import {
  ArchiveFileRecord,
  generateUniqueArchiveId,
  loadLocalArchiveFiles,
  recordArchiveMovement,
  saveLocalArchiveBlob,
  saveLocalArchiveFiles,
} from '../../utils/archiveStorage';
import {
  formatControlledDateLongEs,
  formatControlledDateSlash,
} from '../../utils/controlledDocPdfHeader';
import {
  buildComunicadoParalizacionDocxBlob,
  buildComunicadoParalizacionPdfBlob,
  exportComunicadoParalizacionDocx,
  exportComunicadoParalizacionPdf,
} from '../../utils/comunicadoParalizacionExports';
import {
  ControlledDocHeader,
  ControlledSignatureItem,
  ControlledSignatureStrip,
} from '../ControlledDocHeader';
import { SignatureModalTarget, SignaturePadModal } from '../SignaturePadModal';
import {
  RemoteSignShareModal,
  RemoteSignShareTarget,
  RemoteSignaturesBar,
} from '../RemoteSignShareModal';
import {
  RemoteSignatureDocRecord,
  remoteDocToDigitalSignature,
  useRemoteDocumentSignatures,
} from '../../utils/remoteSignatureSync';

type SigSlotKey = 'elaborado' | 'recibido' | 'conocimiento';

interface ComunicadoParalizacionModuleViewProps {
  activeUserName?: string;
  onPopupOpenChange?: (isOpen: boolean) => void;
}

function buildEndDateYmd(startYmd: string, days: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(startYmd.trim());
  if (!m) return '';
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  dt.setUTCDate(dt.getUTCDate() + Math.max(0, days - 1));
  const y = dt.getUTCFullYear();
  const mo = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${mo}-${d}`;
}

export function ComunicadoParalizacionModuleView({
  activeUserName,
  onPopupOpenChange,
}: ComunicadoParalizacionModuleViewProps) {
  const [state, setState] = useState<ComunicadoParalizacionState>(() =>
    loadComunicadoParalizacionState()
  );
  const [editMode, setEditMode] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [busyAction, setBusyAction] = useState<'pdf' | 'docx' | 'archive' | null>(null);
  const [toast, setToast] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [sigTarget, setSigTarget] = useState<SignatureModalTarget | null>(null);
  const [shareTarget, setShareTarget] = useState<RemoteSignShareTarget | null>(null);

  const DOC_TITLE = `Comunicado Paralización Provisional ${state.tankCode} — ${state.recipientName}`;

  const notify = useCallback((tone: 'ok' | 'err', text: string) => {
    setToast({ tone, text });
    window.setTimeout(() => {
      setToast((prev) => (prev && prev.text === text ? null : prev));
    }, 4200);
  }, []);

  useEffect(() => {
    saveComunicadoParalizacionState(state);
  }, [state]);

  useEffect(() => {
    onPopupOpenChange?.(Boolean(sigTarget || shareTarget || fullscreen));
  }, [sigTarget, shareTarget, fullscreen, onPopupOpenChange]);

  const applyIncomingRemoteSigs = useCallback(
    (bySlot: Record<string, RemoteSignatureDocRecord>) => {
      if (Object.keys(bySlot).length === 0) return;
      setState((prev) => {
        let changed = false;
        const nextSigs = { ...prev.signatures };
        (['elaborado', 'recibido', 'conocimiento'] as const).forEach((key) => {
          const remote = bySlot[key];
          if (!remote) return;
          const localTime = nextSigs[key]?.signedAt
            ? Date.parse(nextSigs[key]!.signedAt)
            : 0;
          const remoteTime = Date.parse(remote.signedAtIso || '') || 0;
          if (!nextSigs[key] || remoteTime >= localTime) {
            if (
              nextSigs[key]?.dataUrl !== remote.dataUrl ||
              nextSigs[key]?.signedAt !== remote.signedAtIso
            ) {
              changed = true;
              nextSigs[key] = remoteDocToDigitalSignature(remote);
            }
          }
        });
        if (!changed) return prev;
        return {
          ...prev,
          signatures: nextSigs,
          updatedAtIso: new Date().toISOString(),
        };
      });
    },
    []
  );

  const remoteSigs = useRemoteDocumentSignatures(
    COMUNICADO_PARALIZACION_DOC_KEY,
    applyIncomingRemoteSigs
  );

  const remoteSyncedIds = useMemo<Record<string, boolean>>(() => {
    const map: Record<string, boolean> = {};
    Object.keys(remoteSigs.remoteBySlot).forEach((k) => {
      map[k] = true;
    });
    return map;
  }, [remoteSigs.remoteBySlot]);

  const remoteCount = Object.keys(remoteSigs.remoteBySlot).length;
  const {
    cloudActive,
    canWriteCloud,
    isLoading: remoteLoading,
    isSyncing: remoteSyncing,
    lastError: remoteError,
    saveSignatureToCloud,
    removeSignatureFromCloud,
    syncBatchToCloud,
  } = remoteSigs;

  const signatureItems: ControlledSignatureItem[] = useMemo(
    () => [
      {
        id: 'elaborado',
        label: 'Elaborado / Remitente',
        name: state.senderName,
        role: state.senderRole,
        organization: INSTITUTIONAL_META.empresa,
        signature: state.signatures.elaborado,
      },
      {
        id: 'recibido',
        label: 'Recibido por (PDVSA)',
        name: state.recipientName,
        role: state.recipientRole,
        organization: state.recipientOrg,
        signature: state.signatures.recibido,
      },
      {
        id: 'conocimiento',
        label: 'Conocimiento (PDVSA)',
        name: state.pdvsaCcName,
        role: state.pdvsaCcRole,
        organization: state.recipientOrg,
        signature: state.signatures.conocimiento,
      },
    ],
    [state]
  );

  const localPendingCount = useMemo(() => {
    return signatureItems.filter(
      (item) => item.id && item.signature?.dataUrl && !remoteSyncedIds[item.id]
    ).length;
  }, [signatureItems, remoteSyncedIds]);

  const handleUploadLocalPending = useCallback(async () => {
    const items = signatureItems
      .filter((it) => it.id && it.signature?.dataUrl && !remoteSyncedIds[it.id])
      .map((it) => ({
        docTitle: DOC_TITLE,
        slotKey: it.id!,
        slotKind: 'approval' as const,
        slotLabel: it.label,
        signerName: it.name,
        signerRole: it.role,
        signerOrg: it.organization,
        record: it.signature as DigitalSignatureRecord,
      }));
    if (items.length === 0) return;
    const uploaded = await syncBatchToCloud(items);
    notify(
      uploaded > 0 ? 'ok' : 'err',
      uploaded > 0
        ? `${uploaded} firma(s) subida(s) a la nube.`
        : 'No se pudieron sincronizar las firmas locales.'
    );
  }, [signatureItems, remoteSyncedIds, syncBatchToCloud, DOC_TITLE, notify]);

  const openSignModal = useCallback(
    (slot: ControlledSignatureItem) => {
      if (!slot.id) return;
      const key = slot.id as SigSlotKey;
      setSigTarget({
        kind: 'approval',
        id: slot.id,
        label: slot.label,
        name: slot.name,
        role: slot.role,
        organization: slot.organization,
        contextTitle: `Comunicado Paralización Provisional · ${slot.label}`,
        existing: state.signatures[key],
        matchingCount: 0,
      });
    },
    [state.signatures]
  );

  const openShareModal = useCallback(
    (slot?: ControlledSignatureItem) => {
      setShareTarget({
        docKey: COMUNICADO_PARALIZACION_DOC_KEY,
        docTitle: DOC_TITLE,
        slotKey: slot?.id || 'recibido',
        slotKind: 'approval',
        slotLabel: slot?.label || 'Recibido por (PDVSA)',
        signerName: slot?.name || state.recipientName,
        signerRole: slot?.role || state.recipientRole,
        signerOrg: slot?.organization || state.recipientOrg,
        tank: state.tankCode,
      });
    },
    [DOC_TITLE, state.recipientName, state.recipientRole, state.recipientOrg, state.tankCode]
  );

  const handleSaveSignature = useCallback(
    (record: DigitalSignatureRecord) => {
      if (!sigTarget) return;
      const key = sigTarget.id as SigSlotKey;
      setState((prev) => ({
        ...prev,
        signatures: {
          ...prev.signatures,
          [key]: record,
        },
        updatedAtIso: new Date().toISOString(),
      }));
      void saveSignatureToCloud({
        docTitle: DOC_TITLE,
        slotKey: key,
        slotKind: 'approval',
        slotLabel: sigTarget.label,
        signerName: sigTarget.name,
        signerRole: sigTarget.role,
        signerOrg: sigTarget.organization,
        record,
      });
      setSigTarget(null);
      notify('ok', `Firma registrada en «${sigTarget.label}».`);
    },
    [sigTarget, saveSignatureToCloud, DOC_TITLE, notify]
  );

  const handleClearSignature = useCallback(
    (slot: ControlledSignatureItem) => {
      if (!slot.id) return;
      const key = slot.id as SigSlotKey;
      setState((prev) => {
        const nextSigs = { ...prev.signatures };
        delete nextSigs[key];
        return {
          ...prev,
          signatures: nextSigs,
          updatedAtIso: new Date().toISOString(),
        };
      });
      void removeSignatureFromCloud(key);
      if (sigTarget?.id === key) setSigTarget(null);
      notify('ok', `Firma eliminada de «${slot.label}».`);
    },
    [removeSignatureFromCloud, sigTarget, notify]
  );

  const handleExportPdf = () => {
    setBusyAction('pdf');
    try {
      const fileName = exportComunicadoParalizacionPdf(state);
      notify('ok', `PDF generado: ${fileName}`);
    } catch {
      notify('err', 'No se pudo generar el PDF del comunicado.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportDocx = async () => {
    setBusyAction('docx');
    try {
      const fileName = await exportComunicadoParalizacionDocx(state);
      notify('ok', `Word generado: ${fileName}`);
    } catch {
      notify('err', 'No se pudo generar el documento Word (.docx).');
    } finally {
      setBusyAction(null);
    }
  };

  const handleArchiveBoth = async () => {
    setBusyAction('archive');
    try {
      const pdf = buildComunicadoParalizacionPdfBlob(state);
      const docx = await buildComunicadoParalizacionDocxBlob(state);
      const nowIso = new Date().toISOString();
      const actorLabel = activeUserName || state.senderName || INSTITUTIONAL_META.residente;
      const existing = loadLocalArchiveFiles();

      const folderId = '10_reportes_qa_qc';
      const pdfId = generateUniqueArchiveId('com_par_pdf');
      const docxId = generateUniqueArchiveId('com_par_docx');
      await Promise.all([
        saveLocalArchiveBlob(pdfId, pdf.blob),
        saveLocalArchiveBlob(docxId, docx.blob),
      ]);

      const newRecords: ArchiveFileRecord[] = [
        {
          id: pdfId,
          ownerId: actorLabel,
          folderId,
          name: pdf.fileName,
          extension: 'PDF',
          mimeType: 'application/pdf',
          fileCategory: 'document',
          sizeBytes: pdf.blob.size,
          chunkCount: 1,
          tankTag: state.tankCode,
          otCode: state.documentCode,
          notes: `Dirigido a ${state.recipientName}. Contrato ${state.contractNumber}. Lapso: ${state.durationDays} días.`,
          sourceType: 'system_sync',
          uploadedByEmail: actorLabel,
          createdAtIso: nowIso,
          updatedAtIso: nowIso,
          syncedToCloud: false,
        },
        {
          id: docxId,
          ownerId: actorLabel,
          folderId,
          name: docx.fileName,
          extension: 'DOCX',
          mimeType:
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          fileCategory: 'word',
          sizeBytes: docx.blob.size,
          chunkCount: 1,
          tankTag: state.tankCode,
          otCode: state.documentCode,
          notes: `Editable Word dirigido a ${state.recipientName}. Contrato ${state.contractNumber}.`,
          sourceType: 'system_sync',
          uploadedByEmail: actorLabel,
          createdAtIso: nowIso,
          updatedAtIso: nowIso,
          syncedToCloud: false,
        },
      ];

      saveLocalArchiveFiles([...newRecords, ...existing]);
      recordArchiveMovement(
        'file_upload',
        'Comunicado Paralización Provisional archivado',
        `Se guardaron ${pdf.fileName} y ${docx.fileName} en Centro Documental.`
      );
      notify('ok', 'Comunicado (PDF y Word) guardado en Centro Documental.');
    } catch {
      notify('err', 'No se pudo archivar el comunicado.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleReset = () => {
    const fresh = createInitialComunicadoParalizacionState();
    setState({ ...fresh, signatures: state.signatures });
    notify('ok', 'Contenido restablecido a la plantilla base (firmas conservadas).');
  };

  const updateField = <K extends keyof ComunicadoParalizacionState>(
    key: K,
    value: ComunicadoParalizacionState[K]
  ) => {
    setState((prev) => ({
      ...prev,
      [key]: value,
      updatedAtIso: new Date().toISOString(),
    }));
  };

  const addDeliveredRow = () => {
    setState((prev) => ({
      ...prev,
      deliveredDocuments: [
        ...prev.deliveredDocuments,
        {
          id: `doc-${Date.now()}`,
          item: '1',
          partida: '6.13.1',
          descripcion: '',
          unidad: 'JUG.',
          cantidad: '1',
        },
      ],
      updatedAtIso: new Date().toISOString(),
    }));
  };

  const updateDeliveredRow = (
    id: string,
    field: 'item' | 'partida' | 'descripcion' | 'unidad' | 'cantidad',
    value: string
  ) => {
    setState((prev) => ({
      ...prev,
      deliveredDocuments: prev.deliveredDocuments.map((d) =>
        d.id === id ? { ...d, [field]: value } : d
      ),
      updatedAtIso: new Date().toISOString(),
    }));
  };

  const removeDeliveredRow = (id: string) => {
    setState((prev) => ({
      ...prev,
      deliveredDocuments: prev.deliveredDocuments.filter((d) => d.id !== id),
      updatedAtIso: new Date().toISOString(),
    }));
  };

  const dateSlash = formatControlledDateSlash(state.dateYmd);
  const dateLong = formatControlledDateLongEs(state.dateYmd);
  const endDateYmd = buildEndDateYmd(state.startDateYmd, state.durationDays);
  const endDateSlash = endDateYmd ? formatControlledDateSlash(endDateYmd) : '';

  const wrapperClass = fullscreen
    ? 'fixed inset-0 z-50 flex flex-col bg-slate-100 overflow-hidden print:static print:bg-white'
    : 'space-y-4 print:space-y-0';

  return (
    <div className={wrapperClass}>
      {/* Action toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5">
            <button
              type="button"
              onClick={() => setEditMode(false)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold transition-colors ${
                !editMode
                  ? 'bg-white text-[#0F375F] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              Vista documento
            </button>
            <button
              type="button"
              onClick={() => setEditMode(true)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold transition-colors ${
                editMode
                  ? 'bg-white text-[#0F375F] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Edit3 className="h-3.5 w-3.5" />
              Editar comunicado
            </button>
          </div>

          <span className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-900">
            Paralización Provisional · {state.durationDays} día{state.durationDays === 1 ? '' : 's'} (≤ 20)
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={handleExportPdf}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#0F375F] px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#0B2947] disabled:opacity-55"
          >
            <FileDown className="h-3.5 w-3.5" />
            {busyAction === 'pdf' ? 'Generando...' : 'PDF'}
          </button>
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleExportDocx()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#0F375F] bg-white px-3 py-1.5 text-xs font-bold text-[#0F375F] transition-colors hover:bg-sky-50 disabled:opacity-55"
          >
            <FileText className="h-3.5 w-3.5" />
            {busyAction === 'docx' ? 'Generando...' : 'Word (.docx)'}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Printer className="h-3.5 w-3.5" />
            Imprimir
          </button>
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleArchiveBoth()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 disabled:opacity-55"
          >
            <Archive className="h-3.5 w-3.5" />
            {busyAction === 'archive' ? 'Guardando...' : 'Archivar'}
          </button>
          <button
            type="button"
            onClick={handleReset}
            title="Restablecer texto base"
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setFullscreen((v) => !v)}
            title={fullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            {fullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Cloud Signatures Sync Bar */}
      <div className={fullscreen ? 'px-4 pt-2 print:hidden' : 'print:hidden'}>
        <RemoteSignaturesBar
          cloudActive={cloudActive}
          canWriteCloud={canWriteCloud}
          isLoading={remoteLoading}
          isSyncing={remoteSyncing}
          lastError={remoteError}
          remoteCount={remoteCount}
          localPendingCount={localPendingCount}
          onShareDocument={() => openShareModal(signatureItems[1])}
          onUploadLocalPending={() => void handleUploadLocalPending()}
        />
      </div>

      {toast && (
        <div
          className={`flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold print:hidden ${
            fullscreen ? 'mx-4 mt-2' : ''
          } ${
            toast.tone === 'ok'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
              : 'border-rose-300 bg-rose-50 text-rose-900'
          }`}
        >
          <Check className="h-4 w-4 shrink-0" />
          <span>{toast.text}</span>
        </div>
      )}

      {/* Document body container */}
      <div className={fullscreen ? 'flex-1 overflow-y-auto p-4 sm:p-6 print:p-0' : ''}>
        {editMode ? (
          <div className="mx-auto max-w-5xl space-y-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm print:hidden">
            <div className="border-b border-slate-200 pb-3">
              <h2 className="text-base font-bold text-[#0F375F]">
                Editar Comunicado Oficial — Paralización Provisional
              </h2>
              <p className="text-xs text-slate-600">
                Los cambios se guardan automáticamente y se reflejan en la vista previa, PDF, Word e impresión.
              </p>
            </div>

            {/* Header & Control */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="space-y-1 text-xs">
                <span className="font-semibold text-slate-700">Código documento</span>
                <input
                  type="text"
                  value={state.documentCode}
                  onChange={(e) => updateField('documentCode', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-semibold text-slate-700">Revisión</span>
                <input
                  type="text"
                  value={state.revision}
                  onChange={(e) => updateField('revision', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-semibold text-slate-700">N° Correlativo</span>
                <input
                  type="text"
                  value={state.correlativo}
                  onChange={(e) => updateField('correlativo', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-semibold text-slate-700">Fecha emisión</span>
                <input
                  type="date"
                  value={state.dateYmd}
                  onChange={(e) => updateField('dateYmd', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
              </label>
            </div>

            {/* Contract & Stoppage duration */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="space-y-1 text-xs">
                <span className="font-semibold text-slate-700">Contrato N°</span>
                <input
                  type="text"
                  value={state.contractNumber}
                  onChange={(e) => updateField('contractNumber', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-semibold text-slate-700">Tanque(s)</span>
                <input
                  type="text"
                  value={state.tankCode}
                  onChange={(e) => updateField('tankCode', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-semibold text-slate-700">Fecha inicio propuesta</span>
                <input
                  type="date"
                  value={state.startDateYmd}
                  onChange={(e) => updateField('startDateYmd', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-semibold text-slate-700">Duración (1 a 20 días)</span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={state.durationDays}
                  onChange={(e) => {
                    const next = Math.max(1, Math.min(20, Number(e.target.value) || 1));
                    updateField('durationDays', next);
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
                />
              </label>
            </div>

            {/* Recipient & Signers (3 signers, no Samuel) */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <label className="space-y-1 text-xs">
                <span className="font-semibold text-slate-700">Destinatario (PDVSA)</span>
                <input
                  type="text"
                  value={state.recipientName}
                  onChange={(e) => updateField('recipientName', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-semibold text-slate-700">Cargo destinatario</span>
                <input
                  type="text"
                  value={state.recipientRole}
                  onChange={(e) => updateField('recipientRole', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-semibold text-slate-700">Dependencia PDVSA</span>
                <input
                  type="text"
                  value={state.recipientOrg}
                  onChange={(e) => updateField('recipientOrg', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-semibold text-slate-700">Remitente (Residente)</span>
                <input
                  type="text"
                  value={state.senderName}
                  onChange={(e) => updateField('senderName', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-semibold text-slate-700">Conocimiento (PDVSA)</span>
                <input
                  type="text"
                  value={state.pdvsaCcName}
                  onChange={(e) => updateField('pdvsaCcName', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-semibold text-slate-700">Con copia (C.C.)</span>
                <input
                  type="text"
                  value={state.ccRecipients}
                  onChange={(e) => updateField('ccRecipients', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
              </label>
            </div>

            {/* Texts */}
            <div className="space-y-3">
              <label className="block space-y-1 text-xs">
                <span className="font-semibold text-slate-700">Referencia Carta de Entrega (Ing. Freddy)</span>
                <input
                  type="text"
                  value={state.cartaEntregaRef}
                  onChange={(e) => updateField('cartaEntregaRef', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span className="font-semibold text-slate-700">Asunto</span>
                <textarea
                  rows={2}
                  value={state.subject}
                  onChange={(e) => updateField('subject', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span className="font-semibold text-slate-700">Párrafo de apertura</span>
                <textarea
                  rows={3}
                  value={state.openingParagraph}
                  onChange={(e) => updateField('openingParagraph', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span className="font-semibold text-slate-700">1. Antecedentes (Carta Ing. Freddy y revisiones de 2 días)</span>
                <textarea
                  rows={3}
                  value={state.backgroundParagraph}
                  onChange={(e) => updateField('backgroundParagraph', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span className="font-semibold text-slate-700">2. Propuesta de Paralización Provisional (mutuo acuerdo ≤ 20 días)</span>
                <textarea
                  rows={3}
                  value={state.proposalParagraph}
                  onChange={(e) => updateField('proposalParagraph', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span className="font-semibold text-slate-700">Solicitud de Formato Oficial PDVSA y Acuse de Recibo</span>
                <textarea
                  rows={3}
                  value={state.formatRequestParagraph}
                  onChange={(e) => updateField('formatRequestParagraph', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span className="font-semibold text-slate-700">3. Introducción Anexos / Documentos Entregados</span>
                <textarea
                  rows={2}
                  value={state.deliveredDocsIntro}
                  onChange={(e) => updateField('deliveredDocsIntro', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
              </label>
            </div>

            {/* Delivered Documents Editor */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#0F375F]">
                  Tabla de anexos y documentos entregados (Nota de Entrega T23-07)
                </span>
                <button
                  type="button"
                  onClick={addDeliveredRow}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#0F375F] bg-white px-2.5 py-1 text-[11px] font-bold text-[#0F375F] hover:bg-sky-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Agregar documento
                </button>
              </div>
              <div className="space-y-2">
                {state.deliveredDocuments.map((d) => (
                  <div
                    key={d.id}
                    className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 md:grid-cols-12"
                  >
                    <div className="md:col-span-1">
                      <label className="text-[10px] font-bold text-slate-500">Ítem</label>
                      <input
                        type="text"
                        value={d.item}
                        onChange={(e) => updateDeliveredRow(d.id, 'item', e.target.value)}
                        className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-center text-xs"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="text-[10px] font-bold text-slate-500">Partida</label>
                      <input
                        type="text"
                        value={d.partida}
                        onChange={(e) => updateDeliveredRow(d.id, 'partida', e.target.value)}
                        className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs"
                      />
                    </div>
                    <div className="md:col-span-6">
                      <label className="text-[10px] font-bold text-slate-500">Descripción</label>
                      <input
                        type="text"
                        value={d.descripcion}
                        onChange={(e) => updateDeliveredRow(d.id, 'descripcion', e.target.value)}
                        className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                      />
                    </div>
                    <div className="md:col-span-1">
                      <label className="text-[10px] font-bold text-slate-500">Unidad</label>
                      <input
                        type="text"
                        value={d.unidad}
                        onChange={(e) => updateDeliveredRow(d.id, 'unidad', e.target.value)}
                        className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-center text-xs"
                      />
                    </div>
                    <div className="md:col-span-1">
                      <label className="text-[10px] font-bold text-slate-500">Cant.</label>
                      <input
                        type="text"
                        value={d.cantidad}
                        onChange={(e) => updateDeliveredRow(d.id, 'cantidad', e.target.value)}
                        className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-center text-xs"
                      />
                    </div>
                    <div className="flex items-end justify-end md:col-span-1">
                      <button
                        type="button"
                        onClick={() => removeDeliveredRow(d.id)}
                        title="Eliminar fila"
                        className="cursor-pointer rounded border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <label className="block space-y-1 text-xs">
                <span className="font-semibold text-slate-700">Párrafo de cierre</span>
                <textarea
                  rows={2}
                  value={state.closingParagraph}
                  onChange={(e) => updateField('closingParagraph', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span className="font-semibold text-slate-700">Fecha / hora de recepción (opcional)</span>
                <input
                  type="text"
                  placeholder="Ej: 23/12/2026 10:30 AM — Recibido en oficina PDVSA Guatire"
                  value={state.receivedDateText}
                  onChange={(e) => updateField('receivedDateText', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
              </label>
            </div>
          </div>
        ) : (
          /* Formal Controlled Document Sheet Preview */
          <article className="mx-auto w-full max-w-[920px] space-y-5 rounded-xl border border-slate-300 bg-white p-5 shadow-md sm:p-8 print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none">
            <ControlledDocHeader
              title="COMUNICADO OFICIAL — PARALIZACIÓN PROVISIONAL"
              subtitle={`Solicitud de Formato PDVSA y Entrega de Anexos Certificados · Contrato ${state.contractNumber} · ${state.tankCode}`}
              documentCode={state.documentCode}
              revision={state.revision}
              issueDateLabel={dateSlash}
              pageLabel="1 de 1 (automática en PDF)"
              forceHorizontal
            />

            {/* Correlativo & Date */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-mono font-bold text-[#0F375F]">N° {state.correlativo}</span>
              <span className="text-slate-700">Guatire, {dateLong}</span>
            </div>

            {/* Metadata Grid */}
            <div className="overflow-hidden rounded border border-slate-300 text-xs">
              <div className="grid grid-cols-1 divide-y divide-slate-300 sm:grid-cols-12 sm:divide-x sm:divide-y-0">
                <div className="bg-slate-100 px-3 py-2 font-bold text-slate-900 sm:col-span-2">
                  PARA / ATN.:
                </div>
                <div className="px-3 py-2 text-slate-800 sm:col-span-4">
                  <div className="font-bold text-slate-950">{state.recipientName}</div>
                  <div>{state.recipientRole}</div>
                  <div className="text-[11px] text-slate-600">{state.recipientOrg}</div>
                </div>
                <div className="bg-slate-100 px-3 py-2 font-bold text-slate-900 sm:col-span-2">
                  CONTRATO N°:
                </div>
                <div className="px-3 py-2 text-slate-800 sm:col-span-4">
                  <div className="font-mono font-bold text-slate-950">{state.contractNumber}</div>
                  <div className="text-[11px] text-slate-600">Esp.: {state.specRef}</div>
                </div>
              </div>

              <div className="grid grid-cols-1 divide-y divide-slate-300 border-t border-slate-300 sm:grid-cols-12 sm:divide-x sm:divide-y-0">
                <div className="bg-slate-100 px-3 py-2 font-bold text-slate-900 sm:col-span-2">
                  DE:
                </div>
                <div className="px-3 py-2 text-slate-800 sm:col-span-4">
                  <div className="font-bold text-slate-950">{state.senderName}</div>
                  <div>{state.senderRole}</div>
                  <div className="text-[11px] text-slate-600">{INSTITUTIONAL_META.empresa}</div>
                </div>
                <div className="bg-slate-100 px-3 py-2 font-bold text-slate-900 sm:col-span-2">
                  TANQUE / PLANTA:
                </div>
                <div className="px-3 py-2 text-slate-800 sm:col-span-4">
                  <div className="font-bold text-slate-950">{state.tankCode}</div>
                  <div className="text-[11px] text-slate-600">{state.location}</div>
                </div>
              </div>

              <div className="grid grid-cols-1 divide-y divide-slate-300 border-t border-slate-300 sm:grid-cols-12 sm:divide-x sm:divide-y-0">
                <div className="bg-slate-100 px-3 py-2 font-bold text-slate-900 sm:col-span-2">
                  MODALIDAD:
                </div>
                <div className="px-3 py-2 text-slate-800 sm:col-span-4">
                  <div className="font-bold text-slate-950">{state.stoppageType} (Mutuo Acuerdo)</div>
                  <div className="text-[11px] text-slate-600">Carácter temporal — No definitiva</div>
                </div>
                <div className="bg-slate-100 px-3 py-2 font-bold text-slate-900 sm:col-span-2">
                  LAPSO PROPUESTO:
                </div>
                <div className="px-3 py-2 text-slate-800 sm:col-span-4">
                  <div className="font-bold text-slate-950">
                    Hasta {state.durationDays} días continuos (≤ 20 días)
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Desde {formatControlledDateSlash(state.startDateYmd)}
                    {endDateSlash ? ` hasta ${endDateSlash}` : ''}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 divide-y divide-slate-300 border-t border-slate-300 sm:grid-cols-12 sm:divide-x sm:divide-y-0">
                <div className="bg-slate-100 px-3 py-2 font-bold text-slate-900 sm:col-span-2">
                  REFERENCIAS:
                </div>
                <div className="px-3 py-2 text-slate-800 sm:col-span-10">
                  {state.cartaEntregaRef} · Minuta Técnica:{' '}
                  <span className="font-mono font-semibold">{state.minutaRef}</span>
                </div>
              </div>

              <div className="grid grid-cols-1 divide-y divide-slate-300 border-t border-slate-300 sm:grid-cols-12 sm:divide-x sm:divide-y-0">
                <div className="bg-slate-100 px-3 py-2 font-bold text-slate-900 sm:col-span-2">
                  CON COPIA (C.C.):
                </div>
                <div className="px-3 py-2 text-slate-700 sm:col-span-10">{state.ccRecipients}</div>
              </div>

              <div className="grid grid-cols-1 divide-y divide-slate-300 border-t border-slate-300 sm:grid-cols-12 sm:divide-x sm:divide-y-0">
                <div className="bg-slate-100 px-3 py-2 font-bold text-slate-900 sm:col-span-2">
                  ASUNTO:
                </div>
                <div className="bg-slate-50 px-3 py-2 font-bold text-slate-950 sm:col-span-10">
                  {state.subject}
                </div>
              </div>
            </div>

            {/* Greeting & Opening */}
            <div className="space-y-2.5 text-[13px] leading-relaxed text-slate-800">
              <p className="font-bold text-slate-950">{state.greetingText}</p>
              <p className="text-justify">{state.openingParagraph}</p>
            </div>

            {/* Section 1 */}
            <section className="space-y-2">
              <h3 className="border-b border-slate-400 pb-1 text-xs font-extrabold uppercase tracking-wide text-slate-950">
                1. Antecedentes y Referencia Documental en Carpeta
              </h3>
              <p className="text-justify text-[13px] leading-relaxed text-slate-800">
                {state.backgroundParagraph}
              </p>
            </section>

            {/* Section 2 */}
            <section className="space-y-3">
              <h3 className="border-b border-slate-400 pb-1 text-xs font-extrabold uppercase tracking-wide text-slate-950">
                2. Propuesta de Paralización Provisional de Mutuo Acuerdo (Hasta {state.durationDays} Días)
              </h3>
              <p className="text-justify text-[13px] leading-relaxed text-slate-800">
                {state.proposalParagraph}
              </p>

              <div className="rounded border border-amber-500 bg-amber-50 px-4 py-3 text-[12.5px] leading-relaxed text-amber-950">
                <strong className="font-extrabold text-amber-900">
                  SOLICITUD DEL FORMATO OFICIAL PDVSA:{' '}
                </strong>
                {state.formatRequestParagraph}
              </div>
            </section>

            {/* Section 3: Delivered Documents Table */}
            {state.deliveredDocuments.length > 0 && (
              <section className="space-y-2.5">
                <h3 className="border-b border-slate-400 pb-1 text-xs font-extrabold uppercase tracking-wide text-slate-950">
                  3. Anexos y Documentos Entregados (Nota de Entrega — Tanque T23-07)
                </h3>
                <p className="text-justify text-[13px] leading-relaxed text-slate-800">
                  {state.deliveredDocsIntro}
                </p>

                <div className="overflow-x-auto rounded border border-slate-300">
                  <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="bg-[#0F375F] text-white">
                        <th className="w-14 border-r border-white/20 px-2 py-2 text-center font-bold">
                          Ítem
                        </th>
                        <th className="w-24 border-r border-white/20 px-2 py-2 text-center font-bold">
                          Partida
                        </th>
                        <th className="border-r border-white/20 px-3 py-2 font-bold">
                          Descripción
                        </th>
                        <th className="w-20 border-r border-white/20 px-2 py-2 text-center font-bold">
                          Unidad
                        </th>
                        <th className="w-16 px-2 py-2 text-center font-bold">Cant.</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {state.deliveredDocuments.map((d, idx) => (
                        <tr key={d.id} className={idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}>
                          <td className="border-r border-slate-200 px-2 py-2.5 text-center font-bold text-slate-800">
                            {d.item}
                          </td>
                          <td className="border-r border-slate-200 px-2 py-2.5 text-center font-mono text-[11.5px] font-bold text-[#0F375F]">
                            {d.partida}
                          </td>
                          <td className="border-r border-slate-200 px-3 py-2.5 font-medium text-slate-900">
                            {d.descripcion}
                          </td>
                          <td className="border-r border-slate-200 px-2 py-2.5 text-center font-semibold text-slate-800">
                            {d.unidad}
                          </td>
                          <td className="px-2 py-2.5 text-center font-bold text-slate-900">
                            {d.cantidad}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* Closing */}
            <p className="text-justify text-[13px] leading-relaxed text-slate-800">
              {state.closingParagraph}
            </p>

            {/* Section 4: Signatures (3 slots, no Samuel) */}
            <section className="space-y-2">
              <h3 className="border-b border-slate-400 pb-1 text-xs font-extrabold uppercase tracking-wide text-slate-950">
                4. Constancia de Emisión y Acuse de Recibo
              </h3>
              <ControlledSignatureStrip
                signatures={signatureItems}
                onSignClick={(slot) => openSignModal(slot)}
                onClearClick={(slot) => handleClearSignature(slot)}
                onShareClick={(slot) => openShareModal(slot)}
                remoteSyncedIds={remoteSyncedIds}
              />
              {state.receivedDateText.trim() && (
                <p className="text-[11px] font-medium text-slate-600">
                  Fecha / hora de recepción registrada: {state.receivedDateText}
                </p>
              )}
            </section>

            {/* Footer line preview */}
            <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-300 pt-2.5 text-[10.5px] text-slate-500">
              <span>
                {INSTITUTIONAL_META.empresa.toUpperCase()} · {INSTITUTIONAL_META.rif} ·{' '}
                {state.documentCode} · Rev. {state.revision} · {dateSlash} · Contrato{' '}
                {state.contractNumber} ({state.tankCode})
              </span>
              <span className="font-bold text-slate-700">Formato Controlado SGM API 653</span>
            </footer>
          </article>
        )}
      </div>

      <SignaturePadModal
        target={sigTarget}
        onClose={() => setSigTarget(null)}
        onSave={handleSaveSignature}
        onClear={() => {
          if (!sigTarget) return;
          const slot = signatureItems.find((s) => s.id === sigTarget.id);
          if (slot) handleClearSignature(slot);
        }}
      />

      <RemoteSignShareModal
        target={shareTarget}
        onClose={() => setShareTarget(null)}
      />
    </div>
  );
}
