import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  Check,
  Edit3,
  Eye,
  FileDown,
  FileText,
  Maximize2,
  Minimize2,
  PenTool,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Share2,
  Trash2,
} from 'lucide-react';
import { INSTITUTIONAL_META } from '../../data/activitiesData';
import { CommitmentStatus, DigitalSignatureRecord, formatSignatureTimestamp } from '../../data/cierreT2307Data';
import {
  MinutaScopeStatus,
  MinutaT2301State,
  T2301_ASSET_INFO,
  T2301_KEY_DISCREPANCY_618_ROWS,
  T2301_PISO_ITEMS_610,
  T2301_TECHNICAL_REFERENCE_ITEMS,
  createInitialMinutaT2301State,
  loadMinutaT2301State,
  saveMinutaT2301State,
} from '../../data/minutaT2301Data';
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
  formatControlledDateLongEsWithWeekday,
  formatControlledDateSlash,
} from '../../utils/controlledDocPdfHeader';
import {
  buildMinutaT2301DocxBlob,
  buildMinutaT2301PdfBlob,
  exportMinutaT2301Docx,
  exportMinutaT2301Pdf,
} from '../../utils/minutaT2301Exports';
import {
  ControlledDocHeader,
  ControlledSignatureItem,
  ControlledSignatureStrip,
} from '../ControlledDocHeader';
import { FoamTestSchematicSvg } from '../FoamTestSchematicSvg';
import { SignatureModalTarget, SignaturePadModal } from '../SignaturePadModal';
import {
  RemoteSignShareModal,
  RemoteSignShareTarget,
  RemoteSignaturesBar,
} from '../RemoteSignShareModal';
import {
  RemoteSignatureDocRecord,
  clearRemoteSignSlotFromUrl,
  readRemoteSignDeepLink,
  remoteDocToDigitalSignature,
  sanitizeRemoteKey,
  useRemoteDocumentSignatures,
} from '../../utils/remoteSignatureSync';

interface MinutaT2301ModuleViewProps {
  activeUserName?: string;
  onPopupOpenChange?: (isOpen: boolean) => void;
}

const SCOPE_STATUS_OPTIONS: MinutaScopeStatus[] = [
  'Incluido',
  'Brecha Contractual',
  'Aclaratoria / Revisión',
  'Acción PDVSA',
];

const COMMITMENT_STATUS_OPTIONS: CommitmentStatus[] = [
  'Pendiente',
  'En seguimiento',
  'Cumplido',
];

function formatQtyVe(n: number): string {
  return new Intl.NumberFormat('es-VE', { maximumFractionDigits: 2 }).format(n);
}

function scopeBadgeClass(status: MinutaScopeStatus): string {
  if (status === 'Incluido') return 'border-emerald-300 bg-emerald-50 text-emerald-800';
  if (status === 'Brecha Contractual') return 'border-red-300 bg-red-50 text-red-800';
  if (status === 'Acción PDVSA') return 'border-blue-300 bg-blue-50 text-blue-900';
  return 'border-amber-300 bg-amber-50 text-amber-900';
}

function commitmentBadgeClass(status: CommitmentStatus): string {
  if (status === 'Cumplido') return 'border-emerald-300 bg-emerald-50 text-emerald-800';
  if (status === 'Pendiente') return 'border-red-300 bg-red-50 text-red-800';
  return 'border-amber-300 bg-amber-50 text-amber-900';
}

function normSignerName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function MinutaT2301ModuleView({
  activeUserName,
  onPopupOpenChange,
}: MinutaT2301ModuleViewProps) {
  const [state, setState] = useState<MinutaT2301State>(() => loadMinutaT2301State());
  const [editMode, setEditMode] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [busyAction, setBusyAction] = useState<'pdf' | 'docx' | 'archive' | null>(null);
  const [toast, setToast] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [sigTarget, setSigTarget] = useState<SignatureModalTarget | null>(null);
  const [shareTarget, setShareTarget] = useState<RemoteSignShareTarget | null>(null);
  const deepLinkHandledRef = useRef(false);

  const MINUTA_DOC_KEY = 'minuta_t2301';
  const MINUTA_DOC_TITLE = 'Minuta Técnica de Alcance y Revisión T-23-01';

  const notify = useCallback((tone: 'ok' | 'err', text: string) => {
    setToast({ tone, text });
    window.setTimeout(() => {
      setToast((prev) => (prev && prev.text === text ? null : prev));
    }, 4200);
  }, []);

  useEffect(() => {
    saveMinutaT2301State(state);
  }, [state]);

  const applyIncomingRemoteSigs = useCallback(
    (bySlot: Record<string, RemoteSignatureDocRecord>) => {
      if (Object.keys(bySlot).length === 0) return;
      setState((prev) => {
        let changed = false;
        const nextAttendees = prev.attendees.map((att) => {
          const remote = bySlot[sanitizeRemoteKey(att.id, 80)];
          if (!remote) return att;
          const localTime = att.signature?.signedAt ? Date.parse(att.signature.signedAt) : 0;
          const remoteTime = Date.parse(remote.signedAtIso || '') || 0;
          if (!att.signature || remoteTime >= localTime) {
            if (att.signature?.dataUrl !== remote.dataUrl || att.signature?.signedAt !== remote.signedAtIso) {
              changed = true;
              return { ...att, signature: remoteDocToDigitalSignature(remote) };
            }
          }
          return att;
        });

        const nextSigs = { ...prev.signatures };
        (['elaborado', 'revisado', 'pdvsa'] as const).forEach((key) => {
          const remote = bySlot[key];
          if (!remote) return;
          const localSig = prev.signatures[key];
          const localTime = localSig?.signedAt ? Date.parse(localSig.signedAt) : 0;
          const remoteTime = Date.parse(remote.signedAtIso || '') || 0;
          if (!localSig || remoteTime >= localTime) {
            if (localSig?.dataUrl !== remote.dataUrl || localSig?.signedAt !== remote.signedAtIso) {
              changed = true;
              nextSigs[key] = remoteDocToDigitalSignature(remote);
            }
          }
        });

        if (!changed) return prev;
        return { ...prev, attendees: nextAttendees, signatures: nextSigs };
      });
    },
    []
  );

  const remoteSigs = useRemoteDocumentSignatures(MINUTA_DOC_KEY, applyIncomingRemoteSigs);

  const remoteSyncedIds = useMemo<Record<string, boolean>>(() => {
    const map: Record<string, boolean> = {};
    Object.keys(remoteSigs.remoteBySlot).forEach((k) => {
      map[k] = true;
    });
    return map;
  }, [remoteSigs.remoteBySlot]);

  const localPendingSignatures = useMemo(() => {
    const items: Array<{
      slotKey: string;
      slotKind: 'attendee' | 'approval';
      slotLabel: string;
      signerName: string;
      signerRole: string;
      signerOrg: string;
      record: DigitalSignatureRecord;
    }> = [];
    for (const att of state.attendees) {
      const k = sanitizeRemoteKey(att.id, 80);
      if (att.signature?.dataUrl && !remoteSigs.remoteBySlot[k]) {
        items.push({
          slotKey: k,
          slotKind: 'attendee',
          slotLabel: 'Participante',
          signerName: att.name,
          signerRole: att.role,
          signerOrg: att.organization,
          record: att.signature,
        });
      }
    }
    const approvalMeta: Array<{
      key: 'elaborado' | 'revisado' | 'pdvsa';
      label: string;
      name: string;
      role: string;
      org: string;
    }> = [
      {
        key: 'elaborado',
        label: 'ELABORADO POR',
        name: state.residentEngineer,
        role: 'Ingeniero Residente',
        org: INSTITUTIONAL_META.empresa,
      },
      {
        key: 'revisado',
        label: 'REVISADO POR',
        name: state.operationsManager,
        role: 'Gerencia de Operaciones',
        org: INSTITUTIONAL_META.empresa,
      },
      {
        key: 'pdvsa',
        label: 'POR PDVSA (CLIENTE)',
        name: state.pdvsaRepresentative,
        role: 'Inspector / Representante PDVSA',
        org: 'PDVSA — Planta Guatire',
      },
    ];
    for (const m of approvalMeta) {
      const sig = state.signatures[m.key];
      if (sig?.dataUrl && !remoteSigs.remoteBySlot[m.key]) {
        items.push({
          slotKey: m.key,
          slotKind: 'approval',
          slotLabel: m.label,
          signerName: m.name,
          signerRole: m.role,
          signerOrg: m.org,
          record: sig,
        });
      }
    }
    return items;
  }, [remoteSigs.remoteBySlot, state.attendees, state.operationsManager, state.pdvsaRepresentative, state.residentEngineer, state.signatures]);

  const handleUploadLocalPending = useCallback(async () => {
    const count = await remoteSigs.syncBatchToCloud(
      localPendingSignatures.map((it) => ({ docTitle: MINUTA_DOC_TITLE, ...it }))
    );
    if (count > 0) notify('ok', `${count} firma(s) sincronizada(s) en la nube.`);
  }, [localPendingSignatures, notify, remoteSigs]);

  useEffect(() => {
    onPopupOpenChange?.(fullscreen || Boolean(sigTarget));
  }, [fullscreen, sigTarget, onPopupOpenChange]);

  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !sigTarget) setFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullscreen, sigTarget]);

  const metrics = useMemo(() => {
    const brechas = state.scopePoints.filter((p) => p.estado === 'Brecha Contractual').length;
    const revisiones = state.scopePoints.filter((p) => p.estado === 'Aclaratoria / Revisión').length;
    const accionPdvsa = state.scopePoints.filter((p) => p.estado === 'Acción PDVSA').length;
    return {
      total: state.scopePoints.length,
      brechas,
      revisiones,
      accionPdvsa,
    };
  }, [state.scopePoints]);

  const approvalSlots = useMemo<ControlledSignatureItem[]>(
    () => [
      {
        id: 'elaborado',
        label: 'ELABORADO POR',
        name: state.residentEngineer,
        role: 'Ingeniero Residente',
        organization: INSTITUTIONAL_META.empresa,
        signature: state.signatures.elaborado
          ? {
              dataUrl: state.signatures.elaborado.dataUrl,
              signedAt: state.signatures.elaborado.signedAt,
            }
          : undefined,
      },
      {
        id: 'revisado',
        label: 'REVISADO POR',
        name: state.operationsManager,
        role: 'Gerencia de Operaciones',
        organization: INSTITUTIONAL_META.empresa,
        signature: state.signatures.revisado
          ? {
              dataUrl: state.signatures.revisado.dataUrl,
              signedAt: state.signatures.revisado.signedAt,
            }
          : undefined,
      },
      {
        id: 'pdvsa',
        label: 'POR PDVSA (CLIENTE)',
        name: state.pdvsaRepresentative,
        role: 'Inspector / Representante PDVSA',
        organization: 'PDVSA — Planta Guatire',
        signature: state.signatures.pdvsa
          ? {
              dataUrl: state.signatures.pdvsa.dataUrl,
              signedAt: state.signatures.pdvsa.signedAt,
            }
          : undefined,
      },
    ],
    [state]
  );

  const countMatchingSignerSpaces = useCallback(
    (name: string, excludeKind: 'attendee' | 'approval', excludeId: string) => {
      const target = normSignerName(name);
      if (!target) return 0;
      let count = 0;
      state.attendees.forEach((a) => {
        if (excludeKind === 'attendee' && a.id === excludeId) return;
        if (normSignerName(a.name) === target) count += 1;
      });
      approvalSlots.forEach((slot) => {
        if (excludeKind === 'approval' && slot.id === excludeId) return;
        if (normSignerName(slot.name) === target) count += 1;
      });
      return count;
    },
    [state.attendees, approvalSlots]
  );

  const handleOpenAttendeeSig = (attId: string) => {
    const att = state.attendees.find((a) => a.id === attId);
    if (!att) return;
    setSigTarget({
      kind: 'attendee',
      id: att.id,
      label: 'Participante',
      name: att.name,
      role: att.role,
      organization: att.organization,
      contextTitle: `Firma de Minuta Técnica ${state.tankCode}`,
      existing: att.signature,
      matchingCount: countMatchingSignerSpaces(att.name, 'attendee', att.id),
    });
  };

  const handleOpenApprovalSig = (slot: ControlledSignatureItem) => {
    const key = (slot.id || 'elaborado') as 'elaborado' | 'revisado' | 'pdvsa';
    setSigTarget({
      kind: 'approval',
      id: key,
      label: slot.label,
      name: slot.name,
      role: slot.role,
      organization: slot.organization,
      contextTitle: `Aprobación Minuta Técnica ${state.tankCode}`,
      existing: state.signatures[key],
      matchingCount: countMatchingSignerSpaces(slot.name, 'approval', key),
    });
  };

  const applySignatureUpdate = useCallback(
    (record: DigitalSignatureRecord | undefined, syncMatchingName: boolean) => {
      if (!sigTarget) return;
      const targetNorm = normSignerName(sigTarget.name);
      const toUpload: Array<{
        slotKey: string;
        slotKind: 'attendee' | 'approval';
        slotLabel: string;
        signerName: string;
        signerRole: string;
        signerOrg: string;
      }> = [];
      const toDelete: string[] = [];

      state.attendees.forEach((a) => {
        const isDirect = sigTarget.kind === 'attendee' && a.id === sigTarget.id;
        const isMatch = syncMatchingName && targetNorm && normSignerName(a.name) === targetNorm;
        if (!isDirect && !isMatch) return;
        const slotKey = sanitizeRemoteKey(a.id, 80);
        if (record) {
          toUpload.push({
            slotKey,
            slotKind: 'attendee',
            slotLabel: 'Participante',
            signerName: a.name,
            signerRole: a.role,
            signerOrg: a.organization,
          });
        } else {
          toDelete.push(slotKey);
        }
      });

      const approvalList: Array<{
        key: 'elaborado' | 'revisado' | 'pdvsa';
        label: string;
        name: string;
        role: string;
        org: string;
      }> = [
        {
          key: 'elaborado',
          label: 'ELABORADO POR',
          name: state.residentEngineer,
          role: 'Ingeniero Residente',
          org: INSTITUTIONAL_META.empresa,
        },
        {
          key: 'revisado',
          label: 'REVISADO POR',
          name: state.operationsManager,
          role: 'Gerencia de Operaciones',
          org: INSTITUTIONAL_META.empresa,
        },
        {
          key: 'pdvsa',
          label: 'POR PDVSA (CLIENTE)',
          name: state.pdvsaRepresentative,
          role: 'Inspector / Representante PDVSA',
          org: 'PDVSA — Planta Guatire',
        },
      ];
      approvalList.forEach((item) => {
        const isDirect = sigTarget.kind === 'approval' && item.key === sigTarget.id;
        const isMatch = syncMatchingName && targetNorm && normSignerName(item.name) === targetNorm;
        if (!isDirect && !isMatch) return;
        if (record) {
          toUpload.push({
            slotKey: item.key,
            slotKind: 'approval',
            slotLabel: item.label,
            signerName: item.name,
            signerRole: item.role,
            signerOrg: item.org,
          });
        } else {
          toDelete.push(item.key);
        }
      });

      setState((prev) => {
        const nextAttendees = prev.attendees.map((a) => {
          const isDirect = sigTarget.kind === 'attendee' && a.id === sigTarget.id;
          const isMatch =
            syncMatchingName && targetNorm && normSignerName(a.name) === targetNorm;
          if (!isDirect && !isMatch) return a;
          return { ...a, signature: record };
        });

        const nextSigs = { ...prev.signatures };
        const approvalMap: Array<{ key: 'elaborado' | 'revisado' | 'pdvsa'; name: string }> = [
          { key: 'elaborado', name: prev.residentEngineer },
          { key: 'revisado', name: prev.operationsManager },
          { key: 'pdvsa', name: prev.pdvsaRepresentative },
        ];
        approvalMap.forEach(({ key, name }) => {
          const isDirect = sigTarget.kind === 'approval' && key === sigTarget.id;
          const isMatch =
            syncMatchingName && targetNorm && normSignerName(name) === targetNorm;
          if (isDirect || isMatch) {
            if (record) nextSigs[key] = record;
            else delete nextSigs[key];
          }
        });

        return {
          ...prev,
          attendees: nextAttendees,
          signatures: nextSigs,
          updatedAtIso: new Date().toISOString(),
        };
      });

      if (remoteSigs.canWriteCloud) {
        if (record && toUpload.length > 0) {
          void remoteSigs.syncBatchToCloud(
            toUpload.map((u) => ({ docTitle: MINUTA_DOC_TITLE, ...u, record }))
          );
        } else if (!record && toDelete.length > 0) {
          toDelete.forEach((slotKey) => {
            void remoteSigs.removeSignatureFromCloud(slotKey);
          });
        }
      }

      setSigTarget(null);
      notify(
        'ok',
        record
          ? remoteSigs.canWriteCloud
            ? 'Firma registrada y sincronizada en la nube.'
            : 'Firma digital registrada en la minuta.'
          : 'Firma eliminada.'
      );
    },
    [remoteSigs, sigTarget, state.attendees, state.operationsManager, state.pdvsaRepresentative, state.residentEngineer, notify]
  );

  // Auto-open signature pad from shared link (?signDoc=minuta_t2301&signSlot=...)
  useEffect(() => {
    if (deepLinkHandledRef.current) return;
    const link = readRemoteSignDeepLink();
    if (!link || link.docKey !== MINUTA_DOC_KEY) return;
    deepLinkHandledRef.current = true;
    if (!link.slotKey) return;
    const targetSlot = link.slotKey;
    clearRemoteSignSlotFromUrl();
    const att = state.attendees.find((a) => sanitizeRemoteKey(a.id, 80) === targetSlot);
    if (att) {
      handleOpenAttendeeSig(att.id);
      return;
    }
    const approval = approvalSlots.find((s) => s.id === targetSlot);
    if (approval) {
      handleOpenApprovalSig(approval);
    }
  });

  const handleSaveManual = () => {
    const next = { ...state, updatedAtIso: new Date().toISOString() };
    setState(next);
    saveMinutaT2301State(next);
    notify('ok', 'Cambios guardados localmente en este dispositivo.');
  };

  const handleExportPdf = async () => {
    try {
      setBusyAction('pdf');
      await exportMinutaT2301Pdf(state);
      notify('ok', 'PDF oficial de la Minuta Técnica T-23-01 descargado.');
    } catch {
      notify('err', 'No se pudo generar el PDF oficial.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportDocx = async () => {
    try {
      setBusyAction('docx');
      await exportMinutaT2301Docx(state);
      notify('ok', 'Documento Word (.docx) de la Minuta Técnica T-23-01 descargado.');
    } catch {
      notify('err', 'No se pudo generar el archivo Word (.docx).');
    } finally {
      setBusyAction(null);
    }
  };

  const handleArchiveBoth = async () => {
    try {
      setBusyAction('archive');
      const [pdfBlob, docxBlob] = await Promise.all([
        buildMinutaT2301PdfBlob(state),
        buildMinutaT2301DocxBlob(state),
      ]);
      const nowIso = new Date().toISOString();
      const folderId = '10_reportes_qa_qc';
      const pdfId = generateUniqueArchiveId('min_t2301_pdf');
      const docxId = generateUniqueArchiveId('min_t2301_docx');
      const pdfName = `MINUTA_TECNICA_T23-01_${state.dateYmd}.pdf`;
      const docxName = `MINUTA_TECNICA_T23-01_${state.dateYmd}.docx`;

      await Promise.all([
        saveLocalArchiveBlob(pdfId, pdfBlob),
        saveLocalArchiveBlob(docxId, docxBlob),
      ]);

      const newRecords: ArchiveFileRecord[] = [
        {
          id: pdfId,
          ownerId: activeUserName || 'dispositivo',
          folderId,
          name: pdfName,
          extension: 'PDF',
          mimeType: 'application/pdf',
          fileCategory: 'document',
          sizeBytes: pdfBlob.size,
          chunkCount: 1,
          tankTag: 'T-23-01',
          otCode: state.documentCode,
          notes: 'Minuta Técnica T-23-01: Brechas contractuales, 6.10.8, UT, 6.17.1 y solicitud Gerencia Técnica.',
          sourceType: 'system_sync',
          uploadedByEmail: activeUserName || 'local',
          createdAtIso: nowIso,
          updatedAtIso: nowIso,
          syncedToCloud: false,
        },
        {
          id: docxId,
          ownerId: activeUserName || 'dispositivo',
          folderId,
          name: docxName,
          extension: 'DOCX',
          mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          fileCategory: 'word',
          sizeBytes: docxBlob.size,
          chunkCount: 1,
          tankTag: 'T-23-01',
          otCode: state.documentCode,
          notes: 'Versión editable Word (.docx) de la Minuta Técnica T-23-01.',
          sourceType: 'system_sync',
          uploadedByEmail: activeUserName || 'local',
          createdAtIso: nowIso,
          updatedAtIso: nowIso,
          syncedToCloud: false,
        },
      ];

      const existing = loadLocalArchiveFiles();
      saveLocalArchiveFiles([...newRecords, ...existing]);
      recordArchiveMovement(
        'file_upload',
        'Minuta Técnica T-23-01 archivada',
        `Se guardaron ${pdfName} y ${docxName} en Centro Documental.`
      );
      notify('ok', 'PDF y Word archivados en Centro Documental.');
    } catch {
      notify('err', 'No se pudo archivar la minuta en el Centro Documental.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleReset = () => {
    const fresh = createInitialMinutaT2301State();
    setState(fresh);
    saveMinutaT2301State(fresh);
    notify('ok', 'Se restauró la plantilla base de la Minuta Técnica T-23-01.');
  };

  const cycleCommitmentStatus = (id: string) => {
    setState((prev) => ({
      ...prev,
      commitments: prev.commitments.map((c) => {
        if (c.id !== id) return c;
        const idx = COMMITMENT_STATUS_OPTIONS.indexOf(c.status);
        const next = COMMITMENT_STATUS_OPTIONS[(idx + 1) % COMMITMENT_STATUS_OPTIONS.length];
        return { ...c, status: next };
      }),
      updatedAtIso: new Date().toISOString(),
    }));
  };

  const cycleScopeStatus = (id: string) => {
    setState((prev) => ({
      ...prev,
      scopePoints: prev.scopePoints.map((p) => {
        if (p.id !== id) return p;
        const idx = SCOPE_STATUS_OPTIONS.indexOf(p.estado);
        const next = SCOPE_STATUS_OPTIONS[(idx + 1) % SCOPE_STATUS_OPTIONS.length];
        return { ...p, estado: next };
      }),
      updatedAtIso: new Date().toISOString(),
    }));
  };

  const longDate = formatControlledDateLongEs(state.dateYmd);
  const weekdayLongDate = formatControlledDateLongEsWithWeekday(state.dateYmd);
  const issueDateSlash = formatControlledDateSlash(state.issueDateYmd || state.dateYmd);

  const paperContent = (
    <div className="mx-auto w-full max-w-[980px] space-y-5 bg-white p-4 text-slate-800 shadow-sm sm:p-7 print:max-w-none print:p-0 print:shadow-none">
      {/* Encabezado Controlado Oficial */}
      <ControlledDocHeader
        title={`MINUTA TÉCNICA DE ALCANCE — TANQUE ${state.tankCode}`}
        subtitle={`Cómputos GTEC Rev. 4 · Prueba de Espuma 6.17.1 · Múltiples 6.18 | ${weekdayLongDate}`}
        documentCode={state.documentCode}
        onCodeChange={editMode ? (v) => setState((p) => ({ ...p, documentCode: v })) : undefined}
        revision={state.revision}
        onRevisionChange={editMode ? (v) => setState((p) => ({ ...p, revision: v })) : undefined}
        issueDateLabel={issueDateSlash}
        pageLabel="1 de N (automática en PDF/Word)"
      />

      {/* 1. DATOS GENERALES Y RESUMEN EJECUTIVO */}
      <section className="space-y-3">
        <h2 className="border-b border-slate-400 pb-1 text-xs font-extrabold uppercase tracking-wide text-slate-900 sm:text-sm">
          1. Datos Generales y Resumen Ejecutivo
        </h2>

        <div className="overflow-x-auto rounded border border-slate-300">
          <table className="w-full min-w-[600px] border-collapse text-xs">
            <tbody className="divide-y divide-slate-300">
              <tr className="divide-x divide-slate-300">
                <th className="w-[18%] bg-slate-100 px-2.5 py-1.5 text-left font-bold text-slate-900">
                  Empresa Ejecutora:
                </th>
                <td className="w-[32%] px-2.5 py-1.5">{INSTITUTIONAL_META.empresa}</td>
                <th className="w-[18%] bg-slate-100 px-2.5 py-1.5 text-left font-bold text-slate-900">
                  Fecha de Minuta:
                </th>
                <td className="w-[32%] px-2.5 py-1.5">
                  {editMode ? (
                    <input
                      type="date"
                      value={state.dateYmd}
                      onChange={(e) => setState((p) => ({ ...p, dateYmd: e.target.value, issueDateYmd: e.target.value }))}
                      className="w-full rounded border border-slate-300 px-1.5 py-0.5 text-xs"
                    />
                  ) : (
                    longDate
                  )}
                </td>
              </tr>
              <tr className="divide-x divide-slate-300">
                <th className="bg-slate-100 px-2.5 py-1.5 text-left font-bold text-slate-900">
                  Instalación / Área:
                </th>
                <td className="px-2.5 py-1.5">
                  {editMode ? (
                    <input
                      value={state.location}
                      onChange={(e) => setState((p) => ({ ...p, location: e.target.value }))}
                      className="w-full rounded border border-slate-300 px-1.5 py-0.5 text-xs"
                    />
                  ) : (
                    state.location
                  )}
                </td>
                <th className="bg-slate-100 px-2.5 py-1.5 text-left font-bold text-slate-900">
                  Representante PDVSA:
                </th>
                <td className="px-2.5 py-1.5 font-semibold text-blue-950">
                  {editMode ? (
                    <input
                      value={state.pdvsaRepresentative}
                      onChange={(e) => setState((p) => ({ ...p, pdvsaRepresentative: e.target.value }))}
                      className="w-full rounded border border-slate-300 px-1.5 py-0.5 text-xs"
                    />
                  ) : (
                    state.pdvsaRepresentative
                  )}
                </td>
              </tr>
              <tr className="divide-x divide-slate-300">
                <th className="bg-slate-100 px-2.5 py-1.5 text-left font-bold text-slate-900">
                  Ing. Residente:
                </th>
                <td className="px-2.5 py-1.5">
                  {editMode ? (
                    <input
                      value={state.residentEngineer}
                      onChange={(e) => setState((p) => ({ ...p, residentEngineer: e.target.value }))}
                      className="w-full rounded border border-slate-300 px-1.5 py-0.5 text-xs"
                    />
                  ) : (
                    state.residentEngineer
                  )}
                </td>
                <th className="bg-slate-100 px-2.5 py-1.5 text-left font-bold text-slate-900">
                  Gerencia Operaciones:
                </th>
                <td className="px-2.5 py-1.5">
                  {editMode ? (
                    <input
                      value={state.operationsManager}
                      onChange={(e) => setState((p) => ({ ...p, operationsManager: e.target.value }))}
                      className="w-full rounded border border-slate-300 px-1.5 py-0.5 text-xs"
                    />
                  ) : (
                    state.operationsManager
                  )}
                </td>
              </tr>
              <tr className="divide-x divide-slate-300">
                <th className="bg-slate-100 px-2.5 py-1.5 text-left font-bold text-slate-900">
                  Activo / Tanque:
                </th>
                <td className="px-2.5 py-1.5">
                  <strong>{state.tankCode}</strong> ({T2301_ASSET_INFO.tipoTecho} · Ø {T2301_ASSET_INFO.diametroM} m × H {T2301_ASSET_INFO.alturaM} m · {T2301_ASSET_INFO.producto})
                </td>
                <th className="bg-slate-100 px-2.5 py-1.5 text-left font-bold text-slate-900">
                  Estado del Registro:
                </th>
                <td className="px-2.5 py-1.5 font-bold text-blue-900">
                  {editMode ? (
                    <input
                      value={state.documentStatus}
                      onChange={(e) => setState((p) => ({ ...p, documentStatus: e.target.value }))}
                      className="w-full rounded border border-slate-300 px-1.5 py-0.5 text-xs"
                    />
                  ) : (
                    state.documentStatus
                  )}
                </td>
              </tr>
              <tr className="divide-x divide-slate-300">
                <th className="bg-slate-100 px-2.5 py-1.5 text-left font-bold text-slate-900">
                  Contrato / Spec:
                </th>
                <td className="px-2.5 py-1.5">{state.contractRef}</td>
                <th className="bg-slate-100 px-2.5 py-1.5 text-left font-bold text-slate-900">
                  Planificación / SIHO:
                </th>
                <td className="px-2.5 py-1.5">{state.planningSiho}</td>
              </tr>
              <tr className="divide-x divide-slate-300">
                <th className="bg-slate-100 px-2.5 py-1.5 text-left font-bold text-slate-900">
                  Asunto:
                </th>
                <td colSpan={3} className="px-2.5 py-1.5 font-bold text-slate-900">
                  {editMode ? (
                    <input
                      value={state.subject}
                      onChange={(e) => setState((p) => ({ ...p, subject: e.target.value }))}
                      className="w-full rounded border border-slate-300 px-1.5 py-0.5 text-xs font-bold"
                    />
                  ) : (
                    state.subject
                  )}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="text-xs leading-relaxed text-slate-800">
          {editMode ? (
            <label className="block space-y-1">
              <span className="font-bold text-slate-900">Resumen Ejecutivo:</span>
              <textarea
                rows={4}
                value={state.executiveSummary}
                onChange={(e) => setState((p) => ({ ...p, executiveSummary: e.target.value }))}
                className="w-full rounded border border-slate-300 p-2 text-xs leading-relaxed"
              />
            </label>
          ) : (
            <p>
              <strong className="text-slate-900">Resumen Ejecutivo: </strong>
              {state.executiveSummary}
            </p>
          )}
        </div>

        {/* KPI Strip */}
        <div className="grid grid-cols-2 divide-x divide-y divide-slate-300 overflow-hidden rounded border border-slate-300 bg-slate-50/70 sm:grid-cols-4 sm:divide-y-0">
          <div className="px-3 py-2 text-center">
            <div className="text-[10px] font-bold uppercase text-slate-500">Puntos Revisados</div>
            <div className="text-lg font-extrabold text-slate-900 tabular-nums">{metrics.total}</div>
          </div>
          <div className="px-3 py-2 text-center">
            <div className="text-[10px] font-bold uppercase text-slate-500">Brechas Contractuales</div>
            <div className="text-lg font-extrabold text-red-700 tabular-nums">{metrics.brechas}</div>
          </div>
          <div className="px-3 py-2 text-center">
            <div className="text-[10px] font-bold uppercase text-slate-500">Aclaratorias / 6.18</div>
            <div className="text-lg font-extrabold text-amber-700 tabular-nums">{metrics.revisiones}</div>
          </div>
          <div className="px-3 py-2 text-center">
            <div className="text-[10px] font-bold uppercase text-slate-500">Acción PDVSA</div>
            <div className="text-lg font-extrabold text-blue-900 tabular-nums">{metrics.accionPdvsa}</div>
          </div>
        </div>
      </section>

      {/* 2. PARTICIPANTES */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between border-b border-slate-400 pb-1">
          <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-900 sm:text-sm">
            2. Participantes y Representación
          </h2>
          {editMode && (
            <button
              type="button"
              onClick={() =>
                setState((p) => ({
                  ...p,
                  attendees: [
                    ...p.attendees,
                    {
                      id: `att-${Date.now()}`,
                      name: 'Nuevo Participante',
                      role: 'Cargo / Especialidad',
                      organization: INSTITUTIONAL_META.empresa,
                      attendance: 'Presencial',
                    },
                  ],
                }))
              }
              className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 print:hidden"
            >
              <Plus className="h-3 w-3" /> Añadir
            </button>
          )}
        </div>
        <div className="overflow-x-auto rounded border border-slate-300">
          <table className="w-full min-w-[580px] border-collapse text-xs">
            <thead>
              <tr className="bg-[#1E1E1E] text-white">
                <th className="px-2.5 py-2 text-left font-bold">Nombre</th>
                <th className="px-2.5 py-2 text-left font-bold">Cargo / Rol</th>
                <th className="px-2.5 py-2 text-left font-bold">Organización</th>
                <th className="w-40 px-2.5 py-2 text-center font-bold">Firma</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-300">
              {state.attendees.map((att) => (
                <tr key={att.id} className="divide-x divide-slate-300">
                  <td className="px-2.5 py-2 font-semibold text-slate-900">
                    {editMode ? (
                      <div className="flex items-center gap-1">
                        <input
                          value={att.name}
                          onChange={(e) =>
                            setState((p) => ({
                              ...p,
                              attendees: p.attendees.map((x) =>
                                x.id === att.id ? { ...x, name: e.target.value } : x
                              ),
                            }))
                          }
                          className="w-full rounded border border-slate-300 px-1.5 py-0.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setState((p) => ({
                              ...p,
                              attendees: p.attendees.filter((x) => x.id !== att.id),
                            }))
                          }
                          className="cursor-pointer rounded p-1 text-red-600 hover:bg-red-50"
                          title="Eliminar participante"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      att.name
                    )}
                  </td>
                  <td className="px-2.5 py-2">
                    {editMode ? (
                      <input
                        value={att.role}
                        onChange={(e) =>
                          setState((p) => ({
                            ...p,
                            attendees: p.attendees.map((x) =>
                              x.id === att.id ? { ...x, role: e.target.value } : x
                            ),
                          }))
                        }
                        className="w-full rounded border border-slate-300 px-1.5 py-0.5 text-xs"
                      />
                    ) : (
                      att.role
                    )}
                  </td>
                  <td className="px-2.5 py-2">
                    {editMode ? (
                      <input
                        value={att.organization}
                        onChange={(e) =>
                          setState((p) => ({
                            ...p,
                            attendees: p.attendees.map((x) =>
                              x.id === att.id ? { ...x, organization: e.target.value } : x
                            ),
                          }))
                        }
                        className="w-full rounded border border-slate-300 px-1.5 py-0.5 text-xs"
                      />
                    ) : (
                      att.organization
                    )}
                  </td>
                  <td className="px-2.5 py-1.5 text-center">
                    <div className="flex items-center justify-center gap-1.5">
                      {att.signature ? (
                        <button
                          type="button"
                          onClick={() => handleOpenAttendeeSig(att.id)}
                          className="mx-auto flex flex-col items-center cursor-pointer print:pointer-events-none"
                        >
                          <img
                            src={att.signature.dataUrl}
                            alt={`Firma de ${att.name}`}
                            className="h-9 max-w-[130px] object-contain mix-blend-multiply"
                          />
                          <span className="border-t border-slate-400 px-2 pt-0.5 font-mono text-[9px] text-emerald-700 print:text-slate-500">
                            {formatSignatureTimestamp(att.signature.signedAt)}
                          </span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleOpenAttendeeSig(att.id)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded border border-dashed border-slate-300 px-2 py-1 text-[10.5px] font-semibold text-slate-600 hover:border-[#0F375F] hover:bg-sky-50 hover:text-[#0F375F] print:hidden"
                        >
                          <PenTool className="h-3 w-3" /> Firmar
                        </button>
                      )}
                      <button
                        type="button"
                        title="Enviar enlace / QR para firma remota"
                        aria-label={`Compartir enlace de firma para ${att.name}`}
                        onClick={() =>
                          setShareTarget({
                            docKey: MINUTA_DOC_KEY,
                            docTitle: MINUTA_DOC_TITLE,
                            slotKey: att.id,
                            slotLabel: 'Participante',
                            signerName: att.name,
                          })
                        }
                        className="cursor-pointer rounded p-1 text-slate-400 hover:bg-sky-50 hover:text-[#0F375F] print:hidden"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 3. PUNTOS DE REVISIÓN TÉCNICA Y BRECHAS CONTRACTUALES */}
      <section className="space-y-2.5">
        <h2 className="border-b border-slate-400 pb-1 text-xs font-extrabold uppercase tracking-wide text-slate-900 sm:text-sm">
          3. Puntos de Revisión Técnica y Brechas Contractuales ({state.tankCode})
        </h2>
        <div className="overflow-x-auto rounded border border-slate-300">
          <table className="w-full min-w-[740px] border-collapse text-[11.5px]">
            <thead>
              <tr className="bg-[#0F375F] text-white">
                <th className="w-10 px-2 py-2 text-center font-bold">N°</th>
                <th className="w-28 px-2 py-2 text-left font-bold">Partida / Ref.</th>
                <th className="w-40 px-2 py-2 text-left font-bold">Área / Frente</th>
                <th className="px-2 py-2 text-left font-bold">Alcance Revisado</th>
                <th className="px-2 py-2 text-left font-bold">Brecha / Observación Técnica</th>
                <th className="w-32 px-2 py-2 text-center font-bold">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-300">
              {state.scopePoints.map((pt, idx) => (
                <tr key={pt.id} className={`divide-x divide-slate-300 ${idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}`}>
                  <td className="px-2 py-2 text-center font-bold text-slate-900 tabular-nums">
                    {String(pt.orden).padStart(2, '0')}
                  </td>
                  <td className="px-2 py-2 font-mono text-[11px] font-bold text-[#0F375F]">
                    {pt.capituloRef}
                  </td>
                  <td className="px-2 py-2 font-bold text-slate-900">{pt.area}</td>
                  <td className="px-2 py-2 leading-snug">
                    {editMode ? (
                      <textarea
                        rows={2}
                        value={pt.alcanceRevisado}
                        onChange={(e) =>
                          setState((p) => ({
                            ...p,
                            scopePoints: p.scopePoints.map((x) =>
                              x.id === pt.id ? { ...x, alcanceRevisado: e.target.value } : x
                            ),
                          }))
                        }
                        className="w-full rounded border border-slate-300 p-1 text-[11px]"
                      />
                    ) : (
                      pt.alcanceRevisado
                    )}
                  </td>
                  <td className="px-2 py-2 leading-snug">
                    {editMode ? (
                      <textarea
                        rows={2}
                        value={pt.brechaObservacion}
                        onChange={(e) =>
                          setState((p) => ({
                            ...p,
                            scopePoints: p.scopePoints.map((x) =>
                              x.id === pt.id ? { ...x, brechaObservacion: e.target.value } : x
                            ),
                          }))
                        }
                        className="w-full rounded border border-slate-300 p-1 text-[11px]"
                      />
                    ) : (
                      pt.brechaObservacion
                    )}
                  </td>
                  <td className="px-2 py-2 text-center">
                    <button
                      type="button"
                      onClick={() => cycleScopeStatus(pt.id)}
                      title="Clic para cambiar estado"
                      className={`inline-block cursor-pointer rounded border px-2 py-0.5 text-[10.5px] font-bold print:border-0 ${scopeBadgeClass(pt.estado)}`}
                    >
                      {pt.estado}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 4. VISUALIZACIÓN COMPLETA CAPÍTULO 6.10 — PISO */}
      <section className="space-y-2.5">
        <h2 className="border-b border-slate-400 pb-1 text-xs font-extrabold uppercase tracking-wide text-slate-900 sm:text-sm">
          4. Visualización Completa Capítulo 6.10 — Piso del Tanque (Incluye 6.10.8)
        </h2>
        <div className="overflow-x-auto rounded border border-slate-300">
          <table className="w-full min-w-[660px] border-collapse text-[11.5px]">
            <thead>
              <tr className="bg-[#1E1E1E] text-white">
                <th className="w-20 px-2 py-2 text-center font-bold">Partida</th>
                <th className="px-2 py-2 text-left font-bold">Descripción Contractual (GTEC-IM-ET-2023-009 Rev. 4)</th>
                <th className="w-20 px-2 py-2 text-center font-bold">Unidad</th>
                <th className="w-20 px-2 py-2 text-right font-bold">Cant.</th>
                <th className="w-60 px-2 py-2 text-left font-bold">Observación Alcance T-23-01</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-300">
              {T2301_PISO_ITEMS_610.map((it) => {
                const hl = it.codigo === '6.10.8';
                return (
                  <tr
                    key={it.codigo}
                    className={`divide-x divide-slate-300 ${hl ? 'bg-amber-100/90 font-semibold text-amber-950' : 'bg-white'}`}
                  >
                    <td className="px-2 py-1.5 text-center font-mono font-bold">{it.codigo}</td>
                    <td className="px-2 py-1.5">{it.descripcion}</td>
                    <td className="px-2 py-1.5 text-center">{it.unidad}</td>
                    <td className="px-2 py-1.5 text-right font-bold tabular-nums">{formatQtyVe(it.cantidad)}</td>
                    <td className="px-2 py-1.5 text-[11px]">
                      {hl
                        ? 'INCLUIDA EXPRESAMENTE EN EL ALCANCE DE ESTA MINUTA.'
                        : it.formaPagoNota || 'Vigente en tabla Rev. 4.'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="rounded border border-amber-500 bg-amber-50 px-3 py-2 text-xs text-amber-950">
          <strong>Brecha Identificada en Piso (6.10): </strong>
          No figuran partidas contractuales explícitas de <strong>limpieza / lavado específico del piso</strong>,{' '}
          <strong>ultrasonido (UT)</strong> ni <strong>caja de vacío (Vacuum Box)</strong>.
        </div>
      </section>

      {/* 5. REFERENCIA DE PARTIDAS REV. 4 */}
      <section className="space-y-2.5">
        <h2 className="border-b border-slate-400 pb-1 text-xs font-extrabold uppercase tracking-wide text-slate-900 sm:text-sm">
          5. Referencia de Partidas Rev. 4 (6.2.7, 6.8, 6.9, 6.11 a 6.17)
        </h2>
        <div className="overflow-x-auto rounded border border-slate-300">
          <table className="w-full min-w-[620px] border-collapse text-[11px]">
            <thead>
              <tr className="bg-[#0F375F] text-white">
                <th className="w-20 px-2 py-1.5 text-center font-bold">Partida</th>
                <th className="w-16 px-2 py-1.5 text-center font-bold">Cap.</th>
                <th className="px-2 py-1.5 text-left font-bold">Descripción (GTEC Rev. 4)</th>
                <th className="w-18 px-2 py-1.5 text-center font-bold">Unidad</th>
                <th className="w-20 px-2 py-1.5 text-right font-bold">Cant.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-300">
              {T2301_TECHNICAL_REFERENCE_ITEMS.map((it) => {
                const hl =
                  it.codigo === '6.2.7' || it.codigo === '6.10.8' || it.codigo === '6.17.1';
                return (
                  <tr
                    key={`${it.codigo}-${it.capituloCodigo}`}
                    className={`divide-x divide-slate-300 ${hl ? 'bg-blue-50 font-semibold text-blue-950' : 'bg-white'}`}
                  >
                    <td className="px-2 py-1 text-center font-mono font-bold">{it.codigo}</td>
                    <td className="px-2 py-1 text-center font-mono text-slate-500">{it.capituloCodigo}</td>
                    <td className="px-2 py-1">{it.descripcion}</td>
                    <td className="px-2 py-1 text-center">{it.unidad}</td>
                    <td className="px-2 py-1 text-right font-bold tabular-nums">{formatQtyVe(it.cantidad)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* 6. AUDITORÍA DE NUMERACIÓN MÚLTIPLE 6.18 / 6.17.x */}
      <section className="space-y-2.5">
        <h2 className="border-b border-slate-400 pb-1 text-xs font-extrabold uppercase tracking-wide text-slate-900 sm:text-sm">
          6. Auditoría de Numeración Múltiple 6.18 / 6.17.x (Tabla PDF vs. Alcance)
        </h2>
        <div className="overflow-x-auto rounded border border-slate-300">
          <table className="w-full min-w-[680px] border-collapse text-[11.5px]">
            <thead>
              <tr className="bg-[#1E1E1E] text-white">
                <th className="w-36 px-2 py-2 text-left font-bold">Tabla PDF (pág. 11)</th>
                <th className="w-24 px-2 py-2 text-center font-bold">Cód. Alcance</th>
                <th className="w-36 px-2 py-2 text-left font-bold">Capítulo</th>
                <th className="px-2 py-2 text-left font-bold">Descripción / Cant.</th>
                <th className="px-2 py-2 text-left font-bold">Observación Editorial</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-300">
              {T2301_KEY_DISCREPANCY_618_ROWS.map((r) => (
                <tr key={r.codigoAlcance} className="divide-x divide-slate-300">
                  <td className="px-2 py-1.5 font-mono font-bold text-red-700">{r.codigoTablaPdf}</td>
                  <td className="px-2 py-1.5 text-center font-mono font-bold text-emerald-800">{r.codigoAlcance}</td>
                  <td className="px-2 py-1.5 font-bold text-slate-900">{r.capitulo}</td>
                  <td className="px-2 py-1.5">
                    {r.descripcion} <strong>({r.unidadCant})</strong>
                  </td>
                  <td className="px-2 py-1.5 text-slate-700">{r.observacion}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 7. DISEÑO ESQUEMATIZADO PRUEBA DE ESPUMA Ø 4" (6.17.1) */}
      <section className="space-y-2.5">
        <h2 className="border-b border-slate-400 pb-1 text-xs font-extrabold uppercase tracking-wide text-slate-900 sm:text-sm">
          7. Diseño Esquemático Conceptual — Arreglo de Prueba de Espuma Ø 4&quot; (Partida 6.17.1)
        </h2>
        <FoamTestSchematicSvg />
      </section>

      {/* 8. SOLICITUD FORMAL A ING. GUSTAVO FAJARDO → GERENCIA TÉCNICA */}
      <section className="space-y-2.5">
        <h2 className="border-b border-slate-400 pb-1 text-xs font-extrabold uppercase tracking-wide text-slate-900 sm:text-sm">
          8. Solicitud Formal a PDVSA / Gerencia Técnica (Arreglo Interno de Espuma)
        </h2>
        <div className="rounded border-2 border-amber-500 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-950">
          <div className="mb-1 font-extrabold uppercase tracking-wide text-amber-900">
            Para {state.pdvsaRepresentative} (PDVSA) → Gerencia Técnica:
          </div>
          {editMode ? (
            <textarea
              rows={4}
              value={state.formalRequestText}
              onChange={(e) => setState((p) => ({ ...p, formalRequestText: e.target.value }))}
              className="w-full rounded border border-amber-400 bg-white p-2 text-xs text-slate-900"
            />
          ) : (
            <p>{state.formalRequestText}</p>
          )}
        </div>
      </section>

      {/* 9. COMPROMISOS Y SEGUIMIENTO */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between border-b border-slate-400 pb-1">
          <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-900 sm:text-sm">
            9. Compromisos, Acciones y Seguimiento
          </h2>
          {editMode && (
            <button
              type="button"
              onClick={() =>
                setState((p) => ({
                  ...p,
                  commitments: [
                    ...p.commitments,
                    {
                      id: `cmp-${Date.now()}`,
                      action: 'Nueva acción o compromiso de seguimiento.',
                      responsible: 'PDVSA / Contratista',
                      targetDate: '',
                      status: 'Pendiente',
                    },
                  ],
                }))
              }
              className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 print:hidden"
            >
              <Plus className="h-3 w-3" /> Añadir
            </button>
          )}
        </div>
        <div className="overflow-x-auto rounded border border-slate-300">
          <table className="w-full min-w-[660px] border-collapse text-[11.5px]">
            <thead>
              <tr className="bg-[#1E1E1E] text-white">
                <th className="w-10 px-2 py-2 text-center font-bold">N°</th>
                <th className="px-2 py-2 text-left font-bold">Acción / Compromiso</th>
                <th className="w-44 px-2 py-2 text-left font-bold">Responsable</th>
                <th className="w-28 px-2 py-2 text-center font-bold">Fecha Obj.</th>
                <th className="w-32 px-2 py-2 text-center font-bold">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-300">
              {state.commitments.map((c, idx) => (
                <tr key={c.id} className="divide-x divide-slate-300">
                  <td className="px-2 py-2 text-center font-bold text-slate-900 tabular-nums">
                    {String(idx + 1).padStart(2, '0')}
                  </td>
                  <td className="px-2 py-2">
                    {editMode ? (
                      <div className="flex items-start gap-1">
                        <textarea
                          rows={2}
                          value={c.action}
                          onChange={(e) =>
                            setState((p) => ({
                              ...p,
                              commitments: p.commitments.map((x) =>
                                x.id === c.id ? { ...x, action: e.target.value } : x
                              ),
                            }))
                          }
                          className="w-full rounded border border-slate-300 p-1 text-[11px]"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setState((p) => ({
                              ...p,
                              commitments: p.commitments.filter((x) => x.id !== c.id),
                            }))
                          }
                          className="cursor-pointer rounded p-1 text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      c.action
                    )}
                  </td>
                  <td className="px-2 py-2">
                    {editMode ? (
                      <input
                        value={c.responsible}
                        onChange={(e) =>
                          setState((p) => ({
                            ...p,
                            commitments: p.commitments.map((x) =>
                              x.id === c.id ? { ...x, responsible: e.target.value } : x
                            ),
                          }))
                        }
                        className="w-full rounded border border-slate-300 px-1.5 py-0.5 text-[11px]"
                      />
                    ) : (
                      c.responsible
                    )}
                  </td>
                  <td className="px-2 py-2 text-center">
                    {editMode ? (
                      <input
                        type="date"
                        value={c.targetDate}
                        onChange={(e) =>
                          setState((p) => ({
                            ...p,
                            commitments: p.commitments.map((x) =>
                              x.id === c.id ? { ...x, targetDate: e.target.value } : x
                            ),
                          }))
                        }
                        className="w-full rounded border border-slate-300 px-1 py-0.5 text-[11px]"
                      />
                    ) : (
                      <span>{c.targetDate ? formatControlledDateSlash(c.targetDate) : 'Por definir'}</span>
                    )}
                  </td>
                  <td className="px-2 py-2 text-center">
                    <button
                      type="button"
                      onClick={() => cycleCommitmentStatus(c.id)}
                      title="Clic para cambiar estado"
                      className={`inline-block cursor-pointer rounded border px-2 py-0.5 text-[10.5px] font-bold print:border-0 ${commitmentBadgeClass(c.status)}`}
                    >
                      {c.status}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="rounded border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-700">
          <strong className="text-slate-900">Notas de Trazabilidad: </strong>
          {editMode ? (
            <textarea
              rows={2}
              value={state.additionalNotes}
              onChange={(e) => setState((p) => ({ ...p, additionalNotes: e.target.value }))}
              className="mt-1 w-full rounded border border-slate-300 bg-white p-1.5 text-xs text-slate-800"
            />
          ) : (
            <span>{state.additionalNotes}</span>
          )}
        </div>
      </section>

      {/* 10. FIRMA DE CONFORMIDAD */}
      <section className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-400 pb-1">
          <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-900 sm:text-sm">
            10. Firma de Conformidad
          </h2>
          <span className="text-[11px] font-semibold text-slate-500 print:hidden">
            Los participantes firman en la Sección 2
          </span>
        </div>
        <RemoteSignaturesBar
          cloudActive={remoteSigs.cloudActive}
          canWriteCloud={remoteSigs.canWriteCloud}
          isLoading={remoteSigs.isLoading}
          isSyncing={remoteSigs.isSyncing}
          lastError={remoteSigs.lastError}
          remoteCount={Object.keys(remoteSigs.remoteBySlot).length}
          localPendingCount={localPendingSignatures.length}
          onShareDocument={() =>
            setShareTarget({ docKey: MINUTA_DOC_KEY, docTitle: MINUTA_DOC_TITLE })
          }
          onUploadLocalPending={() => void handleUploadLocalPending()}
        />
        {(() => {
          const pdvsaSlot = approvalSlots.find((s) => s.id === 'pdvsa');
          if (!pdvsaSlot) return null;
          const hasSig = Boolean(pdvsaSlot.signature?.dataUrl);
          return (
            <div className="rounded border border-slate-300 border-l-4 border-l-[#0F375F] bg-slate-50/80 p-3.5 text-xs">
              <div className="grid grid-cols-1 items-center gap-3 sm:grid-cols-12">
                <div className="space-y-1 sm:col-span-7">
                  <div className="text-[10.5px] font-extrabold uppercase tracking-wide text-[#0F375F]">
                    Firma de Conformidad — {pdvsaSlot.label}
                  </div>
                  <p className="font-bold text-slate-900">{pdvsaSlot.name}</p>
                  <p className="text-[11px] text-slate-600">
                    {pdvsaSlot.role} · {pdvsaSlot.organization}
                  </p>
                  {hasSig && pdvsaSlot.signature?.signedAt && (
                    <p className="font-mono text-[9.5px] text-emerald-700 print:text-slate-500">
                      Firmado conforme: {formatSignatureTimestamp(pdvsaSlot.signature.signedAt)}
                    </p>
                  )}
                </div>
                <div className="sm:col-span-5">
                  <div className="flex flex-col items-center rounded border border-slate-300 bg-white px-3 py-2 text-center">
                    <div className="flex h-16 w-full items-center justify-center">
                      {hasSig && pdvsaSlot.signature ? (
                        <button
                          type="button"
                          onClick={() => handleOpenApprovalSig(pdvsaSlot)}
                          title="Ver o actualizar firma de conformidad"
                          className="flex h-full w-full cursor-pointer items-center justify-center rounded hover:bg-sky-50/70 print:pointer-events-none"
                        >
                          <img
                            src={pdvsaSlot.signature.dataUrl}
                            alt={`Firma de conformidad de ${pdvsaSlot.name}`}
                            className="max-h-full max-w-[92%] object-contain mix-blend-multiply"
                          />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleOpenApprovalSig(pdvsaSlot)}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-dashed border-[#0F375F]/50 bg-sky-50/40 px-3 py-1.5 text-[11px] font-semibold text-[#0F375F] hover:border-[#0F375F] hover:bg-sky-50 print:hidden"
                        >
                          <PenTool className="h-3.5 w-3.5" />
                          Firmar conformidad
                        </button>
                      )}
                    </div>
                    <div className="mt-1 flex w-full items-center justify-center gap-1.5 border-t border-slate-400 pt-1">
                      <span className="text-[10px] font-bold uppercase tracking-wide text-slate-700">
                        Recibido / Aprobado Conforme
                      </span>
                      <button
                        type="button"
                        title="Enviar enlace / QR para firma de conformidad remota"
                        onClick={() =>
                          setShareTarget({
                            docKey: MINUTA_DOC_KEY,
                            docTitle: MINUTA_DOC_TITLE,
                            slotKey: pdvsaSlot.id,
                            slotLabel: 'Firma de Conformidad',
                            signerName: pdvsaSlot.name,
                          })
                        }
                        className="cursor-pointer rounded p-0.5 text-slate-400 hover:bg-sky-50 hover:text-[#0F375F] print:hidden"
                      >
                        <Share2 className="h-3 w-3" />
                      </button>
                      {hasSig && (
                        <button
                          type="button"
                          title="Borrar firma de conformidad"
                          onClick={() => {
                            setState((prev) => {
                              const nextSigs = { ...prev.signatures };
                              delete nextSigs.pdvsa;
                              return { ...prev, signatures: nextSigs, updatedAtIso: new Date().toISOString() };
                            });
                            if (remoteSigs.canWriteCloud) {
                              void remoteSigs.removeSignatureFromCloud('pdvsa');
                            }
                          }}
                          className="cursor-pointer rounded p-0.5 text-slate-400 hover:bg-red-50 hover:text-red-600 print:hidden"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}
      </section>
    </div>
  );

  const toolbar = (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2.5 print:hidden">
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setEditMode((v) => !v)}
          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
            editMode
              ? 'bg-[#0F375F] text-white'
              : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
          }`}
        >
          {editMode ? <Eye className="h-3.5 w-3.5" /> : <Edit3 className="h-3.5 w-3.5" />}
          {editMode ? 'Vista Previa' : 'Editar'}
        </button>

        <button
          type="button"
          onClick={handleSaveManual}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
        >
          <Save className="h-3.5 w-3.5" /> Guardar
        </button>

        <button
          type="button"
          disabled={busyAction !== null}
          onClick={() => void handleExportPdf()}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-red-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-800 disabled:opacity-60"
        >
          <FileDown className="h-3.5 w-3.5" />
          {busyAction === 'pdf' ? 'Generando...' : 'PDF Oficial'}
        </button>

        <button
          type="button"
          disabled={busyAction !== null}
          onClick={() => void handleExportDocx()}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-800 disabled:opacity-60"
        >
          <FileText className="h-3.5 w-3.5" />
          {busyAction === 'docx' ? 'Generando...' : 'Word (.docx)'}
        </button>

        <button
          type="button"
          disabled={busyAction !== null}
          onClick={() => void handleArchiveBoth()}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60"
        >
          <Archive className="h-3.5 w-3.5" />
          {busyAction === 'archive' ? 'Archivando...' : 'Archivar'}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
        >
          <Printer className="h-3.5 w-3.5" /> Imprimir
        </button>

        <button
          type="button"
          onClick={() => setFullscreen((v) => !v)}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
        >
          {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          {fullscreen ? 'Salir' : 'Pantalla Completa'}
        </button>

        <button
          type="button"
          onClick={handleReset}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-red-50 hover:text-red-700"
          title="Restaurar contenido base de la minuta"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Restaurar
        </button>
      </div>
    </div>
  );

  return (
    <>
      {fullscreen ? (
        <div className="fixed inset-0 z-[60] flex h-[100dvh] w-screen flex-col rounded-none border-0 bg-slate-200">
          {toolbar}
          <div className="flex-1 overflow-y-auto p-3 sm:p-6">{paperContent}</div>
        </div>
      ) : (
        <div className="space-y-3">
          {toast && (
            <div
              className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold print:hidden ${
                toast.tone === 'ok'
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                  : 'border-red-300 bg-red-50 text-red-900'
              }`}
            >
              <Check className="h-4 w-4 shrink-0" />
              <span>{toast.text}</span>
            </div>
          )}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100 shadow-sm print:rounded-none print:border-0 print:bg-white print:shadow-none">
            {toolbar}
            <div className="p-2 sm:p-5 print:p-0">{paperContent}</div>
          </div>
        </div>
      )}

      <SignaturePadModal
        target={sigTarget}
        onClose={() => setSigTarget(null)}
        onSave={(rec, sync) => applySignatureUpdate(rec, sync)}
        onClear={(sync) => applySignatureUpdate(undefined, sync)}
      />

      <RemoteSignShareModal target={shareTarget} onClose={() => setShareTarget(null)} />
    </>
  );
}
