import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Eye,
  FileSignature,
  FileSpreadsheet,
  FileText,
  PenTool,
  Plus,
  Printer,
  RotateCcw,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { INSTITUTIONAL_META, TANK_INFO, TankId } from '../../data/activitiesData';
import {
  DigitalSignatureRecord,
  formatSignatureTimestamp,
  normalizeSignerName,
} from '../../data/cierreT2307Data';
import {
  CHECKLIST_GROUP_LABELS,
  CONTRACT_BOUNDARY_MATRIX,
  CONTRACT_META,
  INICIO_API653_FOUNDATION,
  InicioApi653Store,
  InicioChecklistGroupId,
  InicioChecklistPhoto,
  InicioChecklistStatus,
  InicioTankPhaseStatus,
  InicioTankRecord,
  computeInicioReadiness,
  createInitialTankInicioRecord,
  getTankStatusLabel,
  loadInicioApi653Store,
  saveInicioApi653Store,
} from '../../data/inicioApi653Data';
import { exportInicioDocx, exportInicioPdf } from '../../utils/inicioApi653Exports';
import { formatControlledDateSlash } from '../../utils/controlledDocPdfHeader';
import { ControlledDocHeader, ControlledSignatureStrip } from '../ControlledDocHeader';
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

type InicioTabId = 'resumen' | 'order' | 'minuta' | 'checklist' | 'report';

interface InicioApi653ModuleViewProps {
  activeUserName?: string;
  onOpenCierreT2307?: () => void;
}

const CHECKLIST_GROUP_ORDER: InicioChecklistGroupId[] = [
  'aislamiento_siho',
  'inertizacion_lodos',
  'apertura_api653',
  'accesorios_proteccion',
  'documentacion_contrato',
];

const STATUS_BADGE_CLASSES: Record<InicioTankPhaseStatus, string> = {
  cierre_completado: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  en_ejecucion: 'bg-sky-100 text-sky-800 border-sky-300',
  en_alistamiento: 'bg-amber-100 text-amber-800 border-amber-300',
  planificado: 'bg-slate-100 text-slate-700 border-slate-300',
};

const CHECKLIST_STATUS_STYLE: Record<InicioChecklistStatus, string> = {
  conforme: 'border-emerald-300 bg-emerald-50 text-emerald-800',
  en_proceso: 'border-amber-300 bg-amber-50 text-amber-800',
  pendiente: 'border-slate-300 bg-white text-slate-700',
  na: 'border-slate-200 bg-slate-100 text-slate-500',
};

async function compressImageToJpegDataUrl(
  file: File,
  maxDimension = 1024,
  quality = 0.75
): Promise<string> {
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    reader.readAsDataURL(file);
  });

  return new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const ratio = Math.min(1, maxDimension / Math.max(img.width || 1, img.height || 1));
      const width = Math.max(1, Math.round(img.width * ratio));
      const height = Math.max(1, Math.round(img.height * ratio));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('No se pudo inicializar el lienzo de compresión.'));
        return;
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => reject(new Error('Formato de imagen no válido.'));
    img.src = rawUrl;
  });
}

function nowDateTimeLabel(): string {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

export function InicioApi653ModuleView({
  activeUserName,
  onOpenCierreT2307,
}: InicioApi653ModuleViewProps) {
  const [store, setStore] = useState<InicioApi653Store>(() => loadInicioApi653Store());
  const [selectedTankId, setSelectedTankId] = useState<TankId>('T-23-04');
  const [activeTab, setActiveTab] = useState<InicioTabId>('resumen');
  const [storageWarning, setStorageWarning] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [checklistPreviewOpen, setChecklistPreviewOpen] = useState(false);
  const [busyExport, setBusyExport] = useState<string | null>(null);
  const [signatureTarget, setSignatureTarget] = useState<SignatureModalTarget | null>(null);
  const [shareTarget, setShareTarget] = useState<RemoteSignShareTarget | null>(null);
  const [pendingPhotoGroup, setPendingPhotoGroup] = useState<InicioChecklistGroupId | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const deepLinkHandledRef = useRef(false);

  const rec: InicioTankRecord = store.tanks[selectedTankId];
  const tankMeta = TANK_INFO[selectedTankId];
  const readiness = useMemo(() => computeInicioReadiness(rec), [rec]);
  const issueDateSlash = formatControlledDateSlash(rec.issueDateYmd);
  const inicioDocKey = `inicio_api653_${sanitizeRemoteKey(selectedTankId, 24)}`;
  const inicioDocTitle = `Inicio API 653 — ${tankMeta.displayCode}`;

  const persistStore = useCallback((next: InicioApi653Store) => {
    setStore(next);
    const ok = saveInicioApi653Store(next);
    setStorageWarning(!ok);
  }, []);

  const updateCurrentTank = useCallback(
    (updater: (prev: InicioTankRecord) => InicioTankRecord) => {
      setStore((prevStore) => {
        const current = prevStore.tanks[selectedTankId];
        const updated = {
          ...updater(current),
          updatedAt: new Date().toISOString(),
        };
        const nextStore: InicioApi653Store = {
          ...prevStore,
          tanks: {
            ...prevStore.tanks,
            [selectedTankId]: updated,
          },
        };
        const ok = saveInicioApi653Store(nextStore);
        setStorageWarning(!ok);
        return nextStore;
      });
    },
    [selectedTankId]
  );

  const applyIncomingRemoteSigs = useCallback(
    (bySlot: Record<string, RemoteSignatureDocRecord>) => {
      if (Object.keys(bySlot).length === 0) return;
      setStore((prevStore) => {
        const current = prevStore.tanks[selectedTankId];
        if (!current) return prevStore;
        let changed = false;

        const nextAttendees = current.minuta.attendees.map((att) => {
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

        const nextSignatures = current.signatures.map((sig) => {
          const remote = bySlot[sanitizeRemoteKey(sig.id, 80)];
          if (!remote) return sig;
          const localTime = sig.signature?.signedAt ? Date.parse(sig.signature.signedAt) : 0;
          const remoteTime = Date.parse(remote.signedAtIso || '') || 0;
          if (!sig.signature || remoteTime >= localTime) {
            if (sig.signature?.dataUrl !== remote.dataUrl || sig.signature?.signedAt !== remote.signedAtIso) {
              changed = true;
              return { ...sig, signature: remoteDocToDigitalSignature(remote) };
            }
          }
          return sig;
        });

        if (!changed) return prevStore;
        const nextStore: InicioApi653Store = {
          ...prevStore,
          tanks: {
            ...prevStore.tanks,
            [selectedTankId]: {
              ...current,
              minuta: { ...current.minuta, attendees: nextAttendees },
              signatures: nextSignatures,
            },
          },
        };
        saveInicioApi653Store(nextStore);
        return nextStore;
      });
    },
    [selectedTankId]
  );

  const remoteSigs = useRemoteDocumentSignatures(inicioDocKey, applyIncomingRemoteSigs);

  const remoteSyncedIds = useMemo<Record<string, boolean>>(() => {
    const map: Record<string, boolean> = {};
    Object.keys(remoteSigs.remoteBySlot).forEach((k) => {
      map[k] = true;
    });
    return map;
  }, [remoteSigs.remoteBySlot]);

  const localPendingSignatures = useMemo(() => {
    const items: Array<{
      docTitle: string;
      slotKey: string;
      slotKind: 'attendee' | 'approval';
      slotLabel: string;
      signerName: string;
      signerRole: string;
      signerOrg: string;
      record: DigitalSignatureRecord;
    }> = [];
    for (const att of rec.minuta.attendees) {
      const k = sanitizeRemoteKey(att.id, 80);
      if (att.signature?.dataUrl && !remoteSigs.remoteBySlot[k]) {
        items.push({
          docTitle: inicioDocTitle,
          slotKey: k,
          slotKind: 'attendee',
          slotLabel: 'Asistente',
          signerName: att.name,
          signerRole: att.role,
          signerOrg: att.organization,
          record: att.signature,
        });
      }
    }
    for (const sig of rec.signatures) {
      const k = sanitizeRemoteKey(sig.id, 80);
      if (sig.signature?.dataUrl && !remoteSigs.remoteBySlot[k]) {
        items.push({
          docTitle: inicioDocTitle,
          slotKey: k,
          slotKind: 'approval',
          slotLabel: sig.label,
          signerName: sig.name,
          signerRole: sig.role,
          signerOrg: sig.organization,
          record: sig.signature,
        });
      }
    }
    return items;
  }, [inicioDocTitle, rec.minuta.attendees, rec.signatures, remoteSigs.remoteBySlot]);

  const showNotice = useCallback((msg: string) => {
    setFeedbackMsg(msg);
  }, []);

  useEffect(() => {
    if (!feedbackMsg) return;
    const t = window.setTimeout(() => setFeedbackMsg(null), 4000);
    return () => window.clearTimeout(t);
  }, [feedbackMsg]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (signatureTarget) return;
      if (confirmResetOpen) {
        setConfirmResetOpen(false);
        return;
      }
      if (checklistPreviewOpen) {
        setChecklistPreviewOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [checklistPreviewOpen, confirmResetOpen, signatureTarget]);

  const countMatchingSigner = useCallback(
    (name: string): number => {
      const target = normalizeSignerName(name);
      if (!target) return 0;
      const inAtt = rec.minuta.attendees.filter((a) => normalizeSignerName(a.name) === target).length;
      const inSig = rec.signatures.filter((s) => normalizeSignerName(s.name) === target).length;
      return inAtt + inSig;
    },
    [rec.minuta.attendees, rec.signatures]
  );

  const openAttendeeSignatureModal = useCallback(
    (attId: string) => {
      const att = rec.minuta.attendees.find((a) => a.id === attId);
      if (!att) return;
      setSignatureTarget({
        kind: 'attendee',
        id: att.id,
        label: 'Asistente / Representante',
        name: att.name,
        role: att.role,
        organization: att.organization,
        contextTitle: `${rec.minutaCode} · ${tankMeta.displayCode}`,
        existing: att.signature,
        matchingCount: countMatchingSigner(att.name),
      });
    },
    [countMatchingSigner, rec.minuta.attendees, rec.minutaCode, tankMeta.displayCode]
  );

  const openApprovalSignatureModal = useCallback(
    (slotId: string) => {
      const slot = rec.signatures.find((s) => s.id === slotId);
      if (!slot) return;
      const docCode =
        activeTab === 'order'
          ? rec.orderCode
          : activeTab === 'minuta'
            ? rec.minutaCode
            : activeTab === 'checklist'
              ? rec.checklistCode
              : rec.reportCode;
      setSignatureTarget({
        kind: 'approval',
        id: slot.id,
        label: slot.label,
        name: slot.name,
        role: slot.role,
        organization: slot.organization,
        contextTitle: `${docCode} · ${tankMeta.displayCode}`,
        existing: slot.signature,
        matchingCount: countMatchingSigner(slot.name),
      });
    },
    [activeTab, countMatchingSigner, rec.checklistCode, rec.minutaCode, rec.orderCode, rec.reportCode, rec.signatures, tankMeta.displayCode]
  );

  const handleSaveSignature = useCallback(
    (sigRecord: DigitalSignatureRecord, syncMatchingName: boolean) => {
      if (!signatureTarget) return;
      const targetNorm = normalizeSignerName(signatureTarget.name);
      const toUpload: Array<{
        docTitle: string;
        slotKey: string;
        slotKind: 'attendee' | 'approval';
        slotLabel: string;
        signerName: string;
        signerRole: string;
        signerOrg: string;
        record: DigitalSignatureRecord;
      }> = [];

      rec.minuta.attendees.forEach((a) => {
        const isExact = signatureTarget.kind === 'attendee' && a.id === signatureTarget.id;
        const isMatch = syncMatchingName && targetNorm && normalizeSignerName(a.name) === targetNorm;
        if (isExact || isMatch) {
          toUpload.push({
            docTitle: inicioDocTitle,
            slotKey: sanitizeRemoteKey(a.id, 80),
            slotKind: 'attendee',
            slotLabel: 'Asistente',
            signerName: a.name,
            signerRole: a.role,
            signerOrg: a.organization,
            record: sigRecord,
          });
        }
      });
      rec.signatures.forEach((s) => {
        const isExact = signatureTarget.kind === 'approval' && s.id === signatureTarget.id;
        const isMatch = syncMatchingName && targetNorm && normalizeSignerName(s.name) === targetNorm;
        if (isExact || isMatch) {
          toUpload.push({
            docTitle: inicioDocTitle,
            slotKey: sanitizeRemoteKey(s.id, 80),
            slotKind: 'approval',
            slotLabel: s.label,
            signerName: s.name,
            signerRole: s.role,
            signerOrg: s.organization,
            record: sigRecord,
          });
        }
      });

      updateCurrentTank((prev) => {
        const attendees = prev.minuta.attendees.map((a) => {
          const isExact = signatureTarget.kind === 'attendee' && a.id === signatureTarget.id;
          const isMatch = syncMatchingName && targetNorm && normalizeSignerName(a.name) === targetNorm;
          return isExact || isMatch ? { ...a, signature: sigRecord } : a;
        });
        const signatures = prev.signatures.map((s) => {
          const isExact = signatureTarget.kind === 'approval' && s.id === signatureTarget.id;
          const isMatch = syncMatchingName && targetNorm && normalizeSignerName(s.name) === targetNorm;
          return isExact || isMatch ? { ...s, signature: sigRecord } : s;
        });
        return {
          ...prev,
          minuta: { ...prev.minuta, attendees },
          signatures,
        };
      });
      if (remoteSigs.canWriteCloud && toUpload.length > 0) {
        void remoteSigs.syncBatchToCloud(toUpload);
      }
      setSignatureTarget(null);
      showNotice(
        remoteSigs.canWriteCloud
          ? `Firma digital registrada y sincronizada para ${signatureTarget.name}.`
          : `Firma digital registrada para ${signatureTarget.name}.`
      );
    },
    [inicioDocTitle, rec.minuta.attendees, rec.signatures, remoteSigs, showNotice, signatureTarget, updateCurrentTank]
  );

  const handleClearSignature = useCallback(
    (syncMatchingName: boolean) => {
      if (!signatureTarget) return;
      const targetNorm = normalizeSignerName(signatureTarget.name);
      const toDelete: string[] = [];

      rec.minuta.attendees.forEach((a) => {
        const isExact = signatureTarget.kind === 'attendee' && a.id === signatureTarget.id;
        const isMatch = syncMatchingName && targetNorm && normalizeSignerName(a.name) === targetNorm;
        if (isExact || isMatch) toDelete.push(sanitizeRemoteKey(a.id, 80));
      });
      rec.signatures.forEach((s) => {
        const isExact = signatureTarget.kind === 'approval' && s.id === signatureTarget.id;
        const isMatch = syncMatchingName && targetNorm && normalizeSignerName(s.name) === targetNorm;
        if (isExact || isMatch) toDelete.push(sanitizeRemoteKey(s.id, 80));
      });

      updateCurrentTank((prev) => {
        const attendees = prev.minuta.attendees.map((a) => {
          const isExact = signatureTarget.kind === 'attendee' && a.id === signatureTarget.id;
          const isMatch = syncMatchingName && targetNorm && normalizeSignerName(a.name) === targetNorm;
          return isExact || isMatch ? { ...a, signature: undefined } : a;
        });
        const signatures = prev.signatures.map((s) => {
          const isExact = signatureTarget.kind === 'approval' && s.id === signatureTarget.id;
          const isMatch = syncMatchingName && targetNorm && normalizeSignerName(s.name) === targetNorm;
          return isExact || isMatch ? { ...s, signature: undefined } : s;
        });
        return {
          ...prev,
          minuta: { ...prev.minuta, attendees },
          signatures,
        };
      });
      if (remoteSigs.canWriteCloud) {
        toDelete.forEach((slotKey) => void remoteSigs.removeSignatureFromCloud(slotKey));
      }
      setSignatureTarget(null);
      showNotice('Firma removida correctamente.');
    },
    [rec.minuta.attendees, rec.signatures, remoteSigs, showNotice, signatureTarget, updateCurrentTank]
  );

  const handleQuickClearApproval = useCallback(
    (slotId: string) => {
      updateCurrentTank((prev) => ({
        ...prev,
        signatures: prev.signatures.map((s) => (s.id === slotId ? { ...s, signature: undefined } : s)),
      }));
      if (remoteSigs.canWriteCloud) {
        void remoteSigs.removeSignatureFromCloud(sanitizeRemoteKey(slotId, 80));
      }
      showNotice('Firma de aprobación eliminada.');
    },
    [remoteSigs, showNotice, updateCurrentTank]
  );

  useEffect(() => {
    if (deepLinkHandledRef.current) return;
    const link = readRemoteSignDeepLink();
    if (!link || !link.docKey.startsWith('inicio_api653')) return;
    deepLinkHandledRef.current = true;
    if (link.tank && link.tank in store.tanks) {
      setSelectedTankId(link.tank as TankId);
    }
    setActiveTab('minuta');
    if (link.slotKey) {
      clearRemoteSignSlotFromUrl();
      const targetRec = link.tank && link.tank in store.tanks ? store.tanks[link.tank as TankId] : rec;
      const att = targetRec.minuta.attendees.find((a) => sanitizeRemoteKey(a.id, 80) === link.slotKey);
      if (att) {
        openAttendeeSignatureModal(att.id);
      } else {
        const sig = targetRec.signatures.find((s) => sanitizeRemoteKey(s.id, 80) === link.slotKey);
        if (sig) openApprovalSignatureModal(sig.id);
      }
    }
  }, [openApprovalSignatureModal, openAttendeeSignatureModal, rec, store.tanks]);

  const activeDocType: 'order' | 'minuta' | 'checklist' | 'report' =
    activeTab === 'resumen' ? 'order' : activeTab;

  const handleExportPdf = useCallback(
    (docType: 'order' | 'minuta' | 'checklist' | 'report') => {
      try {
        exportInicioPdf(docType, rec);
        showNotice(`PDF generado para ${tankMeta.displayCode}.`);
      } catch {
        showNotice('No se pudo generar el PDF. Verifique los datos e intente nuevamente.');
      }
    },
    [rec, showNotice, tankMeta.displayCode]
  );

  const handleExportDocx = useCallback(
    async (docType: 'order' | 'minuta' | 'checklist' | 'report') => {
      setBusyExport(docType);
      try {
        await exportInicioDocx(docType, rec);
        showNotice(`Documento Word (.docx) generado para ${tankMeta.displayCode}.`);
      } catch {
        showNotice('No se pudo generar el documento Word. Intente nuevamente.');
      } finally {
        setBusyExport(null);
      }
    },
    [rec, showNotice, tankMeta.displayCode]
  );

  const handlePhotoUploadTrigger = useCallback((group: InicioChecklistGroupId) => {
    setPendingPhotoGroup(group);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  }, []);

  const handlePhotoFileChange = useCallback(
    async (e: ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      const group = pendingPhotoGroup;
      setPendingPhotoGroup(null);
      if (!file || !group) return;
      if (!file.type.startsWith('image/')) {
        showNotice('Seleccione un archivo de imagen válido (JPG, PNG o WebP).');
        return;
      }
      try {
        const dataUrl = await compressImageToJpegDataUrl(file, 1024, 0.75);
        const photo: InicioChecklistPhoto = {
          id: `ini-photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          group,
          title: file.name.replace(/\.[^.]+$/, '').slice(0, 60) || 'Evidencia de campo',
          caption: `Registrada el ${nowDateTimeLabel()}${activeUserName ? ` · ${activeUserName}` : ''}`,
          capturedAt: nowDateTimeLabel(),
          dataUrl,
        };
        updateCurrentTank((prev) => ({
          ...prev,
          checklistPhotos: [...prev.checklistPhotos, photo],
        }));
        showNotice(`Fotografía agregada al grupo "${CHECKLIST_GROUP_LABELS[group]}".`);
      } catch {
        showNotice('No se pudo procesar la fotografía seleccionada.');
      }
    },
    [activeUserName, pendingPhotoGroup, showNotice, updateCurrentTank]
  );

  const handleResetCurrentTank = useCallback(() => {
    const fresh = createInitialTankInicioRecord(selectedTankId);
    persistStore({
      ...store,
      tanks: {
        ...store.tanks,
        [selectedTankId]: fresh,
      },
    });
    setConfirmResetOpen(false);
    showNotice(`Expediente inicial de ${tankMeta.displayCode} restablecido a su formato base.`);
  }, [persistStore, selectedTankId, showNotice, store, tankMeta.displayCode]);

  const handleNextUnsignedClick = useCallback(() => {
    const unsignedSlot = rec.signatures.find((s) => !s.signature?.dataUrl) ?? rec.signatures[0];
    if (unsignedSlot) openApprovalSignatureModal(unsignedSlot.id);
  }, [openApprovalSignatureModal, rec.signatures]);

  const tabs: Array<{ id: InicioTabId; label: string; code?: string }> = [
    { id: 'resumen', label: 'Resumen y Alcance' },
    { id: 'order', label: 'Acta de Inicio', code: 'FOR-INI-01' },
    { id: 'minuta', label: 'Minuta de Apertura', code: 'FOR-INI-02' },
    { id: 'checklist', label: 'Checklist Inicial', code: 'FOR-INI-03' },
    { id: 'report', label: 'Informe Preliminar', code: 'FOR-INI-04' },
  ];

  const docCards: Array<{
    id: 'order' | 'minuta' | 'checklist' | 'report';
    code: string;
    title: string;
    desc: string;
  }> = [
    {
      id: 'order',
      code: rec.orderCode,
      title: 'Acta / Orden de Inicio y Límites Contractuales',
      desc: 'Formaliza el arranque preventivo, verificación LOTO/SIAHO y matriz Incluido vs. Fuera de Alcance.',
    },
    {
      id: 'minuta',
      code: rec.minutaCode,
      title: 'Minuta de Apertura (Con Firmas en Pantalla)',
      desc: 'Participantes con columna de Firma digital interactiva, agenda, acuerdos contractuales y compromisos.',
    },
    {
      id: 'checklist',
      code: rec.checklistCode,
      title: 'Checklist de Alistamiento e Inspección API 653',
      desc: '18 requisitos en 5 grupos con carga fotográfica por sección, vista previa imprimible y base API 653.',
    },
    {
      id: 'report',
      code: rec.reportCode,
      title: 'Informe Técnico Preliminar de Condición Inicial',
      desc: 'Telemetría atmosférica, hallazgos clasificados (En Contrato vs. Adenda) y conclusión contractual.',
    },
  ];

  const inScopeCount = CONTRACT_BOUNDARY_MATRIX.filter((m) => m.classification === 'incluido').length;
  const outScopeCount = CONTRACT_BOUNDARY_MATRIX.filter((m) => m.classification === 'fuera_alcance').length;

  return (
    <div className="space-y-4 text-slate-900">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handlePhotoFileChange}
      />

      {/* Top Institutional Contract Boundary Banner */}
      <div className="overflow-hidden rounded-xl border border-amber-300 bg-gradient-to-r from-amber-50 via-white to-slate-50 shadow-sm print:hidden">
        <div className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-800 border border-amber-300">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-amber-900">
                <span>Límite Contractual Estricto</span>
                <span className="text-amber-400">•</span>
                <span className="font-mono">Proyecto {CONTRACT_META.projectCode}</span>
                <span className="text-amber-400">•</span>
                <span className="font-mono">{CONTRACT_META.specCode}</span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-700">
                {CONTRACT_META.contractBoundaryStatement}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 text-[11px] font-semibold">
            <span className="rounded border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-emerald-800">
              {inScopeCount} partidas incluidas
            </span>
            <span className="rounded border border-rose-300 bg-rose-50 px-2.5 py-1 text-rose-800">
              {outScopeCount} fuera de alcance
            </span>
          </div>
        </div>
      </div>

      {storageWarning && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 print:hidden">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>
            El almacenamiento local está próximo al límite (posiblemente por fotografías pesadas). Exporte sus documentos PDF/Word o elimine imágenes antiguas.
          </span>
        </div>
      )}

      {feedbackMsg && (
        <div className="flex items-center justify-between rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900 shadow-sm print:hidden">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-700" />
            <span>{feedbackMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackMsg(null)}
            className="cursor-pointer rounded p-0.5 text-emerald-700 hover:bg-emerald-100"
            aria-label="Cerrar notificación"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* 8-Tank Selector Strip */}
      <section className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm print:hidden">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#0F375F]" />
            <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
              Tanques Disponibles en Contrato ({INSTITUTIONAL_META.tanques.length})
            </h2>
          </div>
          {selectedTankId === 'T-23-07' && onOpenCierreT2307 && (
            <button
              type="button"
              onClick={onOpenCierreT2307}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 transition-colors hover:bg-emerald-100"
            >
              <span>Ir a Cierre T23-07</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
          {INSTITUTIONAL_META.tanques.map((id) => {
            const meta = TANK_INFO[id];
            const itemRec = store.tanks[id];
            const itemStats = computeInicioReadiness(itemRec);
            const active = id === selectedTankId;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSelectedTankId(id)}
                className={`cursor-pointer rounded-lg border p-2 text-left transition-all ${
                  active
                    ? 'border-[#0F375F] bg-[#0F375F] text-white shadow-md'
                    : 'border-slate-200 bg-slate-50/70 text-slate-800 hover:border-slate-300 hover:bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono text-xs font-extrabold">{meta.displayCode}</span>
                  <span className={`font-mono text-[10px] font-bold ${active ? 'text-sky-200' : 'text-slate-500'}`}>
                    {itemStats.pct}%
                  </span>
                </div>
                <div className={`mt-0.5 truncate text-[10px] font-semibold ${active ? 'text-slate-200' : 'text-slate-600'}`}>
                  {meta.fuelType} · {meta.roofType}
                </div>
                <div className="mt-1.5">
                  <span
                    className={`inline-block rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-tight ${
                      active
                        ? 'bg-white/15 text-white'
                        : itemRec.tankStatus === 'cierre_completado'
                          ? 'bg-emerald-100 text-emerald-800'
                          : itemRec.tankStatus === 'en_ejecucion'
                            ? 'bg-sky-100 text-sky-800'
                            : itemRec.tankStatus === 'en_alistamiento'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-200/80 text-slate-700'
                    }`}
                  >
                    {itemRec.tankStatus === 'cierre_completado'
                      ? 'Cerrado'
                      : itemRec.tankStatus === 'en_ejecucion'
                        ? 'Ejecución'
                        : itemRec.tankStatus === 'en_alistamiento'
                          ? 'Alistamiento'
                          : 'Planificado'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Main Action Bar + Tab Navigation */}
      <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-3 lg:flex-row lg:items-center lg:justify-between print:hidden">
          <div className="flex flex-wrap gap-1.5">
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors ${
                    isActive
                      ? 'border-[#0F375F] bg-[#0F375F] text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.code && (
                    <span
                      className={`font-mono text-[10px] ${
                        isActive ? 'text-sky-200' : 'text-slate-500'
                      }`}
                    >
                      {tab.code}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleExportPdf(activeDocType)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-800 hover:bg-rose-100"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Exportar PDF</span>
            </button>
            <button
              type="button"
              disabled={busyExport === activeDocType}
              onClick={() => void handleExportDocx(activeDocType)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-blue-300 bg-blue-50 px-2.5 py-1.5 text-xs font-bold text-blue-800 hover:bg-blue-100 disabled:opacity-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>{busyExport === activeDocType ? 'Generando...' : 'Exportar Word'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Imprimir</span>
            </button>
            <button
              type="button"
              onClick={handleNextUnsignedClick}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
            >
              <FileSignature className="h-3.5 w-3.5" />
              <span>
                Firmar ({readiness.signedCount}/{readiness.totalSignatures})
              </span>
            </button>
            <button
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800"
              title="Restablecer expediente de este tanque"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reiniciar tanque</span>
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5">
          {/* ===================== TAB 1: RESUMEN Y ALCANCE ===================== */}
          {activeTab === 'resumen' && (
            <div className="space-y-5">
              <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#0F375F]">
                    Expediente Inicial de Mantenimiento Preventivo · API Std 653
                  </div>
                  <h3 className="mt-0.5 text-xl font-black text-slate-950">
                    Tanque {tankMeta.displayCode} — {tankMeta.fuelType} (Techo {tankMeta.roofType})
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {tankMeta.planta} · Ventana base: {formatControlledDateSlash(tankMeta.ventanaInicio)} al{' '}
                    {formatControlledDateSlash(tankMeta.ventanaFin)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="text-[11px] font-bold uppercase text-slate-600">Estado del tanque:</label>
                  <select
                    value={rec.tankStatus}
                    onChange={(e) =>
                      updateCurrentTank((prev) => ({
                        ...prev,
                        tankStatus: e.target.value as InicioTankPhaseStatus,
                      }))
                    }
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-bold focus:outline-none ${STATUS_BADGE_CLASSES[rec.tankStatus]}`}
                  >
                    <option value="planificado">Disponible / Planificado</option>
                    <option value="en_alistamiento">En Alistamiento</option>
                    <option value="en_ejecucion">En Ejecución</option>
                    <option value="cierre_completado">Cierre Completado</option>
                  </select>
                </div>
              </div>

              {/* KPI Grid */}
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Geometría</div>
                  <div className="mt-1 font-mono text-sm font-black text-slate-900">
                    Ø {tankMeta.diameterM.toFixed(2)} m
                  </div>
                  <div className="text-[11px] text-slate-600">Altura {tankMeta.heightM.toFixed(2)} m</div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Capacidad Nominal</div>
                  <div className="mt-1 font-mono text-sm font-black text-slate-900">
                    {tankMeta.volumeBarrels.toLocaleString('es-VE', { maximumFractionDigits: 0 })} bls
                  </div>
                  <div className="text-[11px] text-slate-600">
                    {tankMeta.volumeM3.toLocaleString('es-VE', { maximumFractionDigits: 1 })} m³
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Alistamiento Inicial</div>
                  <div className="mt-1 font-mono text-sm font-black text-[#0F375F]">{readiness.pct}%</div>
                  <div className="text-[11px] text-slate-600">
                    {readiness.conformeCount}/{readiness.totalActive} conformes
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Firmas Digitales</div>
                  <div className="mt-1 font-mono text-sm font-black text-emerald-700">
                    {readiness.signedCount} / {readiness.totalSignatures}
                  </div>
                  <div className="text-[11px] text-slate-600">
                    {rec.minuta.attendees.filter((a) => Boolean(a.signature?.dataUrl)).length}/
                    {rec.minuta.attendees.length} asistentes
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 col-span-2 lg:col-span-1">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Evidencia Fotográfica</div>
                  <div className="mt-1 font-mono text-sm font-black text-slate-900">
                    {rec.checklistPhotos.length} fotos
                  </div>
                  <div className="text-[11px] text-slate-600">{getTankStatusLabel(rec.tankStatus)}</div>
                </div>
              </div>

              {/* 4 Official Document Cards */}
              <div>
                <h4 className="mb-2.5 text-xs font-extrabold uppercase tracking-wider text-slate-900">
                  Documentación Oficial del Inicio (Formato Controlado · PDF y Word)
                </h4>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {docCards.map((d) => (
                    <div
                      key={d.id}
                      className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-xs transition-colors hover:border-[#0F375F]/40"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-bold text-[#0F375F]">{d.code}</span>
                          <span className="text-[10px] font-semibold text-slate-500">Rev. {rec.revision}</span>
                        </div>
                        <h5 className="mt-1 text-sm font-extrabold text-slate-950">{d.title}</h5>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">{d.desc}</p>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                        <button
                          type="button"
                          onClick={() => setActiveTab(d.id)}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#0F375F] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#0c2d4e]"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          <span>Abrir formato</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExportPdf(d.id)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold text-rose-800 hover:bg-rose-100"
                        >
                          <Download className="h-3 w-3" />
                          <span>PDF</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyExport === d.id}
                          onClick={() => void handleExportDocx(d.id)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-[11px] font-bold text-blue-800 hover:bg-blue-100 disabled:opacity-50"
                        >
                          <FileSpreadsheet className="h-3 w-3" />
                          <span>Word</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Contract Boundary Matrix */}
              <div>
                <h4 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-900">
                  Matriz de Límites Contractuales ({CONTRACT_META.projectCode} · {CONTRACT_META.specCode})
                </h4>
                <div className="overflow-x-auto rounded-lg border border-slate-300">
                  <table className="w-full min-w-[720px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="bg-slate-900 text-white">
                        <th className="border-r border-slate-700 px-3 py-2 font-bold">Capítulo</th>
                        <th className="border-r border-slate-700 px-3 py-2 font-bold">Actividad</th>
                        <th className="border-r border-slate-700 px-3 py-2 text-center font-bold">Clasificación</th>
                        <th className="border-r border-slate-700 px-3 py-2 font-bold">Ref. Norma</th>
                        <th className="px-3 py-2 font-bold">Alcance Contractual</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {CONTRACT_BOUNDARY_MATRIX.map((row) => (
                        <tr key={row.id} className={row.classification === 'fuera_alcance' ? 'bg-rose-50/40' : 'bg-white'}>
                          <td className="border-r border-slate-200 px-3 py-2 font-mono font-bold text-slate-800">
                            {row.chapter}
                          </td>
                          <td className="border-r border-slate-200 px-3 py-2 font-bold text-slate-900">
                            {row.activity}
                          </td>
                          <td className="border-r border-slate-200 px-3 py-2 text-center">
                            <span
                              className={`inline-block rounded border px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                                row.classification === 'incluido'
                                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                                  : 'border-rose-300 bg-rose-50 text-rose-800'
                              }`}
                            >
                              {row.classification === 'incluido' ? 'Incluido' : 'Fuera Alcance'}
                            </span>
                          </td>
                          <td className="border-r border-slate-200 px-3 py-2 font-mono text-[11px] text-slate-700">
                            {row.normRef}
                          </td>
                          <td className="px-3 py-2 text-slate-700">{row.detail}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ===================== TAB 2: ACTA DE INICIO (FOR-INI-01) ===================== */}
          {activeTab === 'order' && (
            <div className="space-y-4">
              <ControlledDocHeader
                title="Acta / Orden de Inicio y Límites Contractuales"
                subtitle={`Tanque ${tankMeta.displayCode} (${tankMeta.fuelType} · Techo ${tankMeta.roofType}) · Proyecto ${CONTRACT_META.projectCode} · ${CONTRACT_META.specCode}`}
                documentCode={rec.orderCode}
                onCodeChange={(val) => updateCurrentTank((prev) => ({ ...prev, orderCode: val }))}
                revision={rec.revision}
                onRevisionChange={(val) => updateCurrentTank((prev) => ({ ...prev, revision: val }))}
                issueDateLabel={issueDateSlash}
                companyName={CONTRACT_META.company}
                companyRif={CONTRACT_META.rif}
              />

              <div className="rounded border border-amber-300 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-950">
                <strong className="font-extrabold">ALCANCE CONTRACTUAL ESTRICTO: </strong>
                {CONTRACT_META.contractBoundaryStatement}
              </div>

              <div className="grid grid-cols-1 gap-3 rounded border border-slate-300 bg-slate-50/50 p-3.5 md:grid-cols-2 lg:grid-cols-3 text-xs">
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Fecha de Emisión</span>
                  <input
                    type="date"
                    value={rec.issueDateYmd}
                    onChange={(e) => updateCurrentTank((prev) => ({ ...prev, issueDateYmd: e.target.value }))}
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Hora de Inicio</span>
                  <input
                    type="text"
                    value={rec.order.startTime}
                    onChange={(e) =>
                      updateCurrentTank((prev) => ({ ...prev, order: { ...prev.order, startTime: e.target.value } }))
                    }
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Permiso SIAHO N.°</span>
                  <input
                    type="text"
                    value={rec.order.sihoPermitNumber}
                    onChange={(e) =>
                      updateCurrentTank((prev) => ({
                        ...prev,
                        order: { ...prev.order, sihoPermitNumber: e.target.value },
                      }))
                    }
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
                  />
                </label>
                <label className="space-y-1 md:col-span-2">
                  <span className="font-bold text-slate-700">Área / Instalación</span>
                  <input
                    type="text"
                    value={rec.order.processArea}
                    onChange={(e) =>
                      updateCurrentTank((prev) => ({
                        ...prev,
                        order: { ...prev.order, processArea: e.target.value },
                      }))
                    }
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Condición de Entrega</span>
                  <input
                    type="text"
                    value={rec.order.deliveryCondition}
                    onChange={(e) =>
                      updateCurrentTank((prev) => ({
                        ...prev,
                        order: { ...prev.order, deliveryCondition: e.target.value },
                      }))
                    }
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Ingeniero Residente</span>
                  <input
                    type="text"
                    value={rec.order.residentEngineer}
                    onChange={(e) =>
                      updateCurrentTank((prev) => ({
                        ...prev,
                        order: { ...prev.order, residentEngineer: e.target.value },
                      }))
                    }
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Gerencia de Operaciones</span>
                  <input
                    type="text"
                    value={rec.order.operationsManager}
                    onChange={(e) =>
                      updateCurrentTank((prev) => ({
                        ...prev,
                        order: { ...prev.order, operationsManager: e.target.value },
                      }))
                    }
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Planificación / SIHO-A</span>
                  <input
                    type="text"
                    value={rec.order.planningSiho}
                    onChange={(e) =>
                      updateCurrentTank((prev) => ({
                        ...prev,
                        order: { ...prev.order, planningSiho: e.target.value },
                      }))
                    }
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </label>
              </div>

              <div className="flex flex-wrap gap-4 rounded border border-slate-200 bg-white px-3.5 py-2.5 text-xs">
                <label className="inline-flex cursor-pointer items-center gap-2 font-semibold text-slate-800">
                  <input
                    type="checkbox"
                    checked={rec.order.lotoVerified}
                    onChange={(e) =>
                      updateCurrentTank((prev) => ({
                        ...prev,
                        order: { ...prev.order, lotoVerified: e.target.checked },
                      }))
                    }
                    className="h-4 w-4 accent-[#0F375F]"
                  />
                  <span>Aislamiento positivo (LOTO y bridas ciegas) verificado</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2 font-semibold text-slate-800">
                  <input
                    type="checkbox"
                    checked={rec.order.contractLimitConfirmed}
                    onChange={(e) =>
                      updateCurrentTank((prev) => ({
                        ...prev,
                        order: { ...prev.order, contractLimitConfirmed: e.target.checked },
                      }))
                    }
                    className="h-4 w-4 accent-[#0F375F]"
                  />
                  <span>Límite contractual preventivo confirmado por las partes</span>
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                <label className="space-y-1 text-xs">
                  <span className="font-extrabold uppercase tracking-wide text-slate-900">
                    Objeto y Alcance Autorizado
                  </span>
                  <textarea
                    rows={4}
                    value={rec.order.scopeSummary}
                    onChange={(e) =>
                      updateCurrentTank((prev) => ({
                        ...prev,
                        order: { ...prev.order, scopeSummary: e.target.value },
                      }))
                    }
                    className="w-full rounded border border-slate-300 bg-white p-2.5 text-xs leading-relaxed"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="font-extrabold uppercase tracking-wide text-rose-900">
                    Exclusiones Explícitas (Fuera de Contrato)
                  </span>
                  <textarea
                    rows={4}
                    value={rec.order.exclusionsNote}
                    onChange={(e) =>
                      updateCurrentTank((prev) => ({
                        ...prev,
                        order: { ...prev.order, exclusionsNote: e.target.value },
                      }))
                    }
                    className="w-full rounded border border-rose-200 bg-rose-50/40 p-2.5 text-xs leading-relaxed"
                  />
                </label>
              </div>

              <div className="overflow-x-auto rounded border border-slate-300">
                <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="bg-slate-900 text-white">
                      <th className="border-r border-slate-700 px-2.5 py-1.5">Capítulo</th>
                      <th className="border-r border-slate-700 px-2.5 py-1.5">Actividad</th>
                      <th className="border-r border-slate-700 px-2.5 py-1.5 text-center">Clasificación</th>
                      <th className="px-2.5 py-1.5">Detalle Contractual</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {CONTRACT_BOUNDARY_MATRIX.map((r) => (
                      <tr key={r.id}>
                        <td className="border-r border-slate-200 px-2.5 py-1.5 font-mono font-bold">{r.chapter}</td>
                        <td className="border-r border-slate-200 px-2.5 py-1.5 font-semibold">{r.activity}</td>
                        <td className="border-r border-slate-200 px-2.5 py-1.5 text-center font-bold">
                          {r.classification === 'incluido' ? (
                            <span className="text-emerald-700">INCLUIDO</span>
                          ) : (
                            <span className="text-rose-700">FUERA ALCANCE</span>
                          )}
                        </td>
                        <td className="px-2.5 py-1.5 text-slate-700">{r.detail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="space-y-2.5">
                <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
                  Control de Aprobación y Firmas
                </h4>
                <RemoteSignaturesBar
                  cloudActive={remoteSigs.cloudActive}
                  canWriteCloud={remoteSigs.canWriteCloud}
                  isLoading={remoteSigs.isLoading}
                  isSyncing={remoteSigs.isSyncing}
                  lastError={remoteSigs.lastError}
                  remoteCount={Object.keys(remoteSigs.remoteBySlot).length}
                  localPendingCount={localPendingSignatures.length}
                  onShareDocument={() =>
                    setShareTarget({ docKey: inicioDocKey, docTitle: inicioDocTitle, tank: selectedTankId })
                  }
                  onUploadLocalPending={() => void remoteSigs.syncBatchToCloud(localPendingSignatures)}
                />
                <ControlledSignatureStrip
                  signatures={rec.signatures}
                  remoteSyncedIds={remoteSyncedIds}
                  onSignClick={(slot) => slot.id && openApprovalSignatureModal(slot.id)}
                  onClearClick={(slot) => slot.id && handleQuickClearApproval(slot.id)}
                  onShareClick={(slot) =>
                    setShareTarget({
                      docKey: inicioDocKey,
                      docTitle: inicioDocTitle,
                      slotKey: slot.id,
                      slotLabel: slot.label,
                      signerName: slot.name,
                      tank: selectedTankId,
                    })
                  }
                />
              </div>
            </div>
          )}

          {/* ===================== TAB 3: MINUTA DE APERTURA (FOR-INI-02) ===================== */}
          {activeTab === 'minuta' && (
            <div className="space-y-4">
              <ControlledDocHeader
                title="Minuta de Apertura — Actividades Iniciales API 653"
                subtitle={`Tanque ${tankMeta.displayCode} · ${CONTRACT_META.projectCode} · ${CONTRACT_META.specCode}`}
                documentCode={rec.minutaCode}
                onCodeChange={(val) => updateCurrentTank((prev) => ({ ...prev, minutaCode: val }))}
                revision={rec.revision}
                onRevisionChange={(val) => updateCurrentTank((prev) => ({ ...prev, revision: val }))}
                issueDateLabel={issueDateSlash}
                companyName={CONTRACT_META.company}
                companyRif={CONTRACT_META.rif}
              />

              <div className="grid grid-cols-1 gap-3 rounded border border-slate-300 bg-slate-50/50 p-3.5 text-xs md:grid-cols-3">
                <label className="space-y-1 md:col-span-3">
                  <span className="font-bold text-slate-700">Asunto</span>
                  <input
                    type="text"
                    value={rec.minuta.subject}
                    onChange={(e) =>
                      updateCurrentTank((prev) => ({
                        ...prev,
                        minuta: { ...prev.minuta, subject: e.target.value },
                      }))
                    }
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Lugar</span>
                  <input
                    type="text"
                    value={rec.minuta.location}
                    onChange={(e) =>
                      updateCurrentTank((prev) => ({
                        ...prev,
                        minuta: { ...prev.minuta, location: e.target.value },
                      }))
                    }
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Hora Inicio</span>
                  <input
                    type="text"
                    value={rec.minuta.startTime}
                    onChange={(e) =>
                      updateCurrentTank((prev) => ({
                        ...prev,
                        minuta: { ...prev.minuta, startTime: e.target.value },
                      }))
                    }
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Hora Cierre</span>
                  <input
                    type="text"
                    value={rec.minuta.endTime}
                    onChange={(e) =>
                      updateCurrentTank((prev) => ({
                        ...prev,
                        minuta: { ...prev.minuta, endTime: e.target.value },
                      }))
                    }
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </label>
                <label className="space-y-1 md:col-span-3">
                  <span className="font-bold text-slate-700">Síntesis Ejecutiva</span>
                  <textarea
                    rows={3}
                    value={rec.minuta.executiveSummary}
                    onChange={(e) =>
                      updateCurrentTank((prev) => ({
                        ...prev,
                        minuta: { ...prev.minuta, executiveSummary: e.target.value },
                      }))
                    }
                    className="w-full rounded border border-slate-300 bg-white p-2 text-xs leading-relaxed"
                  />
                </label>
              </div>

              {/* Attendees table with interactive Firma column */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
                    Participantes y Registro de Firmas en Pantalla
                  </h4>
                  <button
                    type="button"
                    onClick={() =>
                      updateCurrentTank((prev) => ({
                        ...prev,
                        minuta: {
                          ...prev.minuta,
                          attendees: [
                            ...prev.minuta.attendees,
                            {
                              id: `ini-att-${Date.now()}`,
                              name: 'Nuevo Participante',
                              role: 'Especialista',
                              organization: CONTRACT_META.company,
                              attendance: 'Presencial',
                            },
                          ],
                        },
                      }))
                    }
                    className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#0F375F]/30 bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-[#0F375F] hover:bg-sky-100 print:hidden"
                  >
                    <Plus className="h-3 w-3" />
                    <span>Agregar asistente</span>
                  </button>
                </div>
                <div className="overflow-x-auto rounded border border-slate-300">
                  <table className="w-full min-w-[720px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="bg-slate-900 text-white">
                        <th className="border-r border-slate-700 px-2.5 py-2">Nombre</th>
                        <th className="border-r border-slate-700 px-2.5 py-2">Cargo / Rol</th>
                        <th className="border-r border-slate-700 px-2.5 py-2">Organización</th>
                        <th className="w-48 border-r border-slate-700 px-2.5 py-2 text-center">Firma</th>
                        <th className="w-10 px-2 py-2 text-center print:hidden"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 bg-white">
                      {rec.minuta.attendees.map((att) => (
                        <tr key={att.id}>
                          <td className="border-r border-slate-200 p-1.5">
                            <input
                              type="text"
                              value={att.name}
                              onChange={(e) =>
                                updateCurrentTank((prev) => ({
                                  ...prev,
                                  minuta: {
                                    ...prev.minuta,
                                    attendees: prev.minuta.attendees.map((x) =>
                                      x.id === att.id ? { ...x, name: e.target.value } : x
                                    ),
                                  },
                                }))
                              }
                              className="w-full rounded px-1.5 py-1 font-bold text-slate-900 focus:bg-sky-50 focus:outline-none"
                            />
                          </td>
                          <td className="border-r border-slate-200 p-1.5">
                            <input
                              type="text"
                              value={att.role}
                              onChange={(e) =>
                                updateCurrentTank((prev) => ({
                                  ...prev,
                                  minuta: {
                                    ...prev.minuta,
                                    attendees: prev.minuta.attendees.map((x) =>
                                      x.id === att.id ? { ...x, role: e.target.value } : x
                                    ),
                                  },
                                }))
                              }
                              className="w-full rounded px-1.5 py-1 text-slate-700 focus:bg-sky-50 focus:outline-none"
                            />
                          </td>
                          <td className="border-r border-slate-200 p-1.5">
                            <input
                              type="text"
                              value={att.organization}
                              onChange={(e) =>
                                updateCurrentTank((prev) => ({
                                  ...prev,
                                  minuta: {
                                    ...prev.minuta,
                                    attendees: prev.minuta.attendees.map((x) =>
                                      x.id === att.id ? { ...x, organization: e.target.value } : x
                                    ),
                                  },
                                }))
                              }
                              className="w-full rounded px-1.5 py-1 text-slate-700 focus:bg-sky-50 focus:outline-none"
                            />
                          </td>
                          <td className="border-r border-slate-200 px-2 py-1.5 text-center">
                            {att.signature?.dataUrl ? (
                              <button
                                type="button"
                                onClick={() => openAttendeeSignatureModal(att.id)}
                                className="mx-auto flex h-12 w-full cursor-pointer flex-col items-center justify-center rounded border border-emerald-200 bg-emerald-50/40 px-1 hover:bg-emerald-50"
                                title="Actualizar firma digital"
                              >
                                <img
                                  src={att.signature.dataUrl}
                                  alt={`Firma de ${att.name}`}
                                  className="max-h-8 max-w-[90%] object-contain mix-blend-multiply"
                                />
                                <span className="font-mono text-[8px] text-emerald-700">
                                  {formatSignatureTimestamp(att.signature.signedAt)}
                                </span>
                              </button>
                            ) : (
                              <div className="flex flex-col items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openAttendeeSignatureModal(att.id)}
                                  className="inline-flex cursor-pointer items-center gap-1 rounded border border-dashed border-slate-300 bg-slate-50 px-2.5 py-1 text-[10px] font-bold text-slate-700 hover:border-[#0F375F] hover:bg-sky-50 hover:text-[#0F375F] print:hidden"
                                >
                                  <PenTool className="h-3 w-3" />
                                  <span>Firmar en pantalla</span>
                                </button>
                                <div className="hidden h-7 w-full border-b border-slate-400 print:block" />
                              </div>
                            )}
                          </td>
                          <td className="px-1 text-center print:hidden">
                            <div className="flex items-center justify-center gap-0.5">
                              <button
                                type="button"
                                title="Enviar enlace / QR para firma remota"
                                aria-label={`Compartir enlace de firma para ${att.name}`}
                                onClick={() =>
                                  setShareTarget({
                                    docKey: inicioDocKey,
                                    docTitle: inicioDocTitle,
                                    slotKey: att.id,
                                    slotLabel: 'Asistente',
                                    signerName: att.name,
                                    tank: selectedTankId,
                                  })
                                }
                                className="cursor-pointer rounded p-1 text-slate-400 hover:bg-sky-50 hover:text-[#0F375F]"
                              >
                                <Share2 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateCurrentTank((prev) => ({
                                    ...prev,
                                    minuta: {
                                      ...prev.minuta,
                                      attendees: prev.minuta.attendees.filter((x) => x.id !== att.id),
                                    },
                                  }))
                                }
                                className="cursor-pointer rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              title="Eliminar participante"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Agenda */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">Agenda Tratada</h4>
                  <button
                    type="button"
                    onClick={() =>
                      updateCurrentTank((prev) => ({
                        ...prev,
                        minuta: {
                          ...prev.minuta,
                          agenda: [...prev.minuta.agenda, 'Nuevo punto de agenda.'],
                        },
                      }))
                    }
                    className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-50 print:hidden"
                  >
                    <Plus className="h-3 w-3" />
                    <span>Punto</span>
                  </button>
                </div>
                <div className="space-y-1.5">
                  {rec.minuta.agenda.map((point, idx) => (
                    <div key={idx} className="flex items-center gap-2 text-xs">
                      <span className="w-7 shrink-0 rounded bg-slate-900 py-1 text-center font-mono text-[10px] font-bold text-white">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <input
                        type="text"
                        value={point}
                        onChange={(e) =>
                          updateCurrentTank((prev) => ({
                            ...prev,
                            minuta: {
                              ...prev.minuta,
                              agenda: prev.minuta.agenda.map((p, i) => (i === idx ? e.target.value : p)),
                            },
                          }))
                        }
                        className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateCurrentTank((prev) => ({
                            ...prev,
                            minuta: {
                              ...prev.minuta,
                              agenda: prev.minuta.agenda.filter((_, i) => i !== idx),
                            },
                          }))
                        }
                        className="cursor-pointer rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 print:hidden"
                        title="Quitar punto"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Agreements */}
              <div className="space-y-2">
                <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
                  Acuerdos y Delimitación Contractual
                </h4>
                {rec.minuta.agreements.map((ag) => (
                  <div key={ag.id} className="rounded border border-slate-300 bg-slate-50/70 p-2.5 text-xs space-y-1">
                    <input
                      type="text"
                      value={ag.title}
                      onChange={(e) =>
                        updateCurrentTank((prev) => ({
                          ...prev,
                          minuta: {
                            ...prev.minuta,
                            agreements: prev.minuta.agreements.map((a) =>
                              a.id === ag.id ? { ...a, title: e.target.value } : a
                            ),
                          },
                        }))
                      }
                      className="w-full bg-transparent font-extrabold text-slate-900 focus:bg-white focus:outline-none"
                    />
                    <textarea
                      rows={2}
                      value={ag.body}
                      onChange={(e) =>
                        updateCurrentTank((prev) => ({
                          ...prev,
                          minuta: {
                            ...prev.minuta,
                            agreements: prev.minuta.agreements.map((a) =>
                              a.id === ag.id ? { ...a, body: e.target.value } : a
                            ),
                          },
                        }))
                      }
                      className="w-full rounded border border-slate-200 bg-white p-1.5 text-xs leading-relaxed text-slate-700"
                    />
                  </div>
                ))}
              </div>

              {/* Commitments */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
                    Matriz de Compromisos Iniciales
                  </h4>
                  <button
                    type="button"
                    onClick={() =>
                      updateCurrentTank((prev) => ({
                        ...prev,
                        minuta: {
                          ...prev.minuta,
                          commitments: [
                            ...prev.minuta.commitments,
                            {
                              id: `ini-com-${Date.now()}`,
                              description: 'Nuevo compromiso de apertura.',
                              responsible: activeUserName || 'Ing. Danny Sánchez',
                              dueDate: rec.issueDateYmd,
                              scopeType: 'Dentro de Contrato',
                              status: 'Pendiente',
                            },
                          ],
                        },
                      }))
                    }
                    className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-50 print:hidden"
                  >
                    <Plus className="h-3 w-3" />
                    <span>Compromiso</span>
                  </button>
                </div>
                <div className="overflow-x-auto rounded border border-slate-300">
                  <table className="w-full min-w-[740px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="bg-slate-900 text-white">
                        <th className="border-r border-slate-700 px-2 py-1.5">Compromiso</th>
                        <th className="w-40 border-r border-slate-700 px-2 py-1.5">Responsable</th>
                        <th className="w-36 border-r border-slate-700 px-2 py-1.5">Alcance</th>
                        <th className="w-28 border-r border-slate-700 px-2 py-1.5">Estado</th>
                        <th className="w-9 px-1 py-1.5 print:hidden"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 bg-white">
                      {rec.minuta.commitments.map((c) => (
                        <tr key={c.id}>
                          <td className="border-r border-slate-200 p-1">
                            <input
                              type="text"
                              value={c.description}
                              onChange={(e) =>
                                updateCurrentTank((prev) => ({
                                  ...prev,
                                  minuta: {
                                    ...prev.minuta,
                                    commitments: prev.minuta.commitments.map((x) =>
                                      x.id === c.id ? { ...x, description: e.target.value } : x
                                    ),
                                  },
                                }))
                              }
                              className="w-full rounded px-1.5 py-1 text-xs focus:bg-sky-50 focus:outline-none"
                            />
                          </td>
                          <td className="border-r border-slate-200 p-1">
                            <input
                              type="text"
                              value={c.responsible}
                              onChange={(e) =>
                                updateCurrentTank((prev) => ({
                                  ...prev,
                                  minuta: {
                                    ...prev.minuta,
                                    commitments: prev.minuta.commitments.map((x) =>
                                      x.id === c.id ? { ...x, responsible: e.target.value } : x
                                    ),
                                  },
                                }))
                              }
                              className="w-full rounded px-1.5 py-1 text-xs focus:bg-sky-50 focus:outline-none"
                            />
                          </td>
                          <td className="border-r border-slate-200 p-1">
                            <select
                              value={c.scopeType}
                              onChange={(e) =>
                                updateCurrentTank((prev) => ({
                                  ...prev,
                                  minuta: {
                                    ...prev.minuta,
                                    commitments: prev.minuta.commitments.map((x) =>
                                      x.id === c.id
                                        ? {
                                            ...x,
                                            scopeType: e.target.value as 'Dentro de Contrato' | 'Escalamiento PDVSA',
                                          }
                                        : x
                                    ),
                                  },
                                }))
                              }
                              className="w-full rounded border border-slate-200 bg-white px-1 py-1 text-[11px] font-semibold"
                            >
                              <option value="Dentro de Contrato">Dentro de Contrato</option>
                              <option value="Escalamiento PDVSA">Escalamiento PDVSA</option>
                            </select>
                          </td>
                          <td className="border-r border-slate-200 p-1">
                            <select
                              value={c.status}
                              onChange={(e) =>
                                updateCurrentTank((prev) => ({
                                  ...prev,
                                  minuta: {
                                    ...prev.minuta,
                                    commitments: prev.minuta.commitments.map((x) =>
                                      x.id === c.id
                                        ? { ...x, status: e.target.value as 'Pendiente' | 'En Proceso' | 'Cumplido' }
                                        : x
                                    ),
                                  },
                                }))
                              }
                              className="w-full rounded border border-slate-200 bg-white px-1 py-1 text-[11px] font-semibold"
                            >
                              <option value="Pendiente">Pendiente</option>
                              <option value="En Proceso">En Proceso</option>
                              <option value="Cumplido">Cumplido</option>
                            </select>
                          </td>
                          <td className="text-center print:hidden">
                            <button
                              type="button"
                              onClick={() =>
                                updateCurrentTank((prev) => ({
                                  ...prev,
                                  minuta: {
                                    ...prev.minuta,
                                    commitments: prev.minuta.commitments.filter((x) => x.id !== c.id),
                                  },
                                }))
                              }
                              className="cursor-pointer rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <label className="block space-y-1 text-xs">
                <span className="font-bold text-slate-700">Observaciones Generales</span>
                <textarea
                  rows={2}
                  value={rec.minuta.generalRemarks}
                  onChange={(e) =>
                    updateCurrentTank((prev) => ({
                      ...prev,
                      minuta: { ...prev.minuta, generalRemarks: e.target.value },
                    }))
                  }
                  className="w-full rounded border border-slate-300 bg-white p-2 text-xs"
                />
              </label>

              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
                    Firma de Conformidad
                  </h4>
                  <span className="text-[11px] font-semibold text-slate-500 print:hidden">
                    Los participantes firman en la tabla superior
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
                    setShareTarget({ docKey: inicioDocKey, docTitle: inicioDocTitle, tank: selectedTankId })
                  }
                  onUploadLocalPending={() => void remoteSigs.syncBatchToCloud(localPendingSignatures)}
                />
                {(() => {
                  const confSlot =
                    rec.signatures.find((s) => /PDVSA/i.test(s.label)) ??
                    rec.signatures[rec.signatures.length - 1];
                  if (!confSlot) return null;
                  const hasSig = Boolean(confSlot.signature?.dataUrl);
                  return (
                    <div className="rounded border border-slate-300 border-l-4 border-l-[#0F375F] bg-slate-50/80 p-3.5 text-xs">
                      <div className="grid grid-cols-1 items-center gap-3 sm:grid-cols-12">
                        <div className="space-y-1 sm:col-span-7">
                          <div className="text-[10.5px] font-extrabold uppercase tracking-wide text-[#0F375F]">
                            Firma de Conformidad — {confSlot.label}
                          </div>
                          <p className="font-bold text-slate-900">{confSlot.name}</p>
                          <p className="text-[11px] text-slate-600">
                            {confSlot.role} · {confSlot.organization}
                          </p>
                          {hasSig && confSlot.signature?.signedAt && (
                            <p className="font-mono text-[9.5px] text-emerald-700 print:text-slate-500">
                              Firmado conforme: {formatSignatureTimestamp(confSlot.signature.signedAt)}
                            </p>
                          )}
                        </div>
                        <div className="sm:col-span-5">
                          <div className="flex flex-col items-center rounded border border-slate-300 bg-white px-3 py-2 text-center">
                            <div className="flex h-16 w-full items-center justify-center">
                              {hasSig && confSlot.signature ? (
                                <button
                                  type="button"
                                  onClick={() => openApprovalSignatureModal(confSlot.id)}
                                  title="Ver o actualizar firma de conformidad"
                                  className="flex h-full w-full cursor-pointer items-center justify-center rounded hover:bg-sky-50/70 print:pointer-events-none"
                                >
                                  <img
                                    src={confSlot.signature.dataUrl}
                                    alt={`Firma de conformidad de ${confSlot.name}`}
                                    className="max-h-full max-w-[92%] object-contain mix-blend-multiply"
                                  />
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => openApprovalSignatureModal(confSlot.id)}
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
                                    docKey: inicioDocKey,
                                    docTitle: inicioDocTitle,
                                    slotKey: confSlot.id,
                                    slotLabel: 'Firma de Conformidad',
                                    signerName: confSlot.name,
                                    tank: selectedTankId,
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
                                  onClick={() => handleQuickClearApproval(confSlot.id)}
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
              </div>
            </div>
          )}

          {/* ===================== TAB 4: CHECKLIST INICIAL (FOR-INI-03) ===================== */}
          {activeTab === 'checklist' && (
            <div className="space-y-4">
              <ControlledDocHeader
                title="Checklist de Alistamiento e Inspección Inicial API 653"
                subtitle={`Tanque ${tankMeta.displayCode} (${tankMeta.fuelType} · Techo ${tankMeta.roofType}) · ${CONTRACT_META.specCode}`}
                documentCode={rec.checklistCode}
                onCodeChange={(val) => updateCurrentTank((prev) => ({ ...prev, checklistCode: val }))}
                revision={rec.revision}
                onRevisionChange={(val) => updateCurrentTank((prev) => ({ ...prev, revision: val }))}
                issueDateLabel={issueDateSlash}
                companyName={CONTRACT_META.company}
                companyRif={CONTRACT_META.rif}
              />

              {/* Progress + Preview button */}
              <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
                <div className="flex-1">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                    <span>Avance de Verificación Inicial ({readiness.conformeCount} conformes · {readiness.enProcesoCount} en proceso · {readiness.pendienteCount} pendientes)</span>
                    <span className="font-mono text-[#0F375F]">{readiness.pct}%</span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-[#0F375F] transition-all"
                      style={{ width: `${readiness.pct}%` }}
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setChecklistPreviewOpen(true)}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-[#0F375F]/40 bg-white px-3 py-1.5 text-xs font-bold text-[#0F375F] hover:bg-sky-50"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Vista Previa Imprimible</span>
                </button>
              </div>

              {/* 5 Grouped Sections with Photo Upload Slots */}
              <div className="space-y-4">
                {CHECKLIST_GROUP_ORDER.map((groupId) => {
                  const groupItems = rec.checklist.filter((i) => i.group === groupId);
                  const groupPhotos = rec.checklistPhotos.filter((p) => p.group === groupId);
                  return (
                    <div key={groupId} className="overflow-hidden rounded-lg border border-slate-300 bg-white">
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900 px-3 py-2 text-white">
                        <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide">
                          <ClipboardCheck className="h-4 w-4 text-amber-300" />
                          <span>{CHECKLIST_GROUP_LABELS[groupId]}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handlePhotoUploadTrigger(groupId)}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-white/25 bg-white/10 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-white/20 print:hidden"
                        >
                          <Upload className="h-3 w-3" />
                          <span>Subir foto ({groupPhotos.length})</span>
                        </button>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[740px] border-collapse text-left text-xs">
                          <thead>
                            <tr className="bg-slate-100 text-[11px] font-bold text-slate-700 border-b border-slate-300">
                              <th className="w-20 border-r border-slate-200 px-2.5 py-1.5 text-center">Código</th>
                              <th className="border-r border-slate-200 px-2.5 py-1.5">Requisito / Verificación Inicial</th>
                              <th className="w-36 border-r border-slate-200 px-2.5 py-1.5">Referencia</th>
                              <th className="w-28 border-r border-slate-200 px-2.5 py-1.5 text-center">Alcance</th>
                              <th className="w-32 border-r border-slate-200 px-2.5 py-1.5 text-center">Estado</th>
                              <th className="w-56 px-2.5 py-1.5">Observaciones</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            {groupItems.map((item) => (
                              <tr key={item.id}>
                                <td className="border-r border-slate-200 px-2 py-2 text-center font-mono text-[11px] font-bold text-slate-800">
                                  {item.code}
                                </td>
                                <td className="border-r border-slate-200 px-2.5 py-2 text-slate-900">
                                  {item.description}
                                </td>
                                <td className="border-r border-slate-200 px-2 py-2 font-mono text-[10px] text-slate-600">
                                  {item.normRef}
                                </td>
                                <td className="border-r border-slate-200 px-2 py-2 text-center">
                                  <span
                                    className={`inline-block rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                                      item.contractTag === 'Dentro de Contrato'
                                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                        : 'border-amber-300 bg-amber-50 text-amber-800'
                                    }`}
                                  >
                                    {item.contractTag === 'Dentro de Contrato' ? 'En Contrato' : 'Adenda'}
                                  </span>
                                </td>
                                <td className="border-r border-slate-200 p-1.5">
                                  <select
                                    value={item.status}
                                    onChange={(e) =>
                                      updateCurrentTank((prev) => ({
                                        ...prev,
                                        checklist: prev.checklist.map((x) =>
                                          x.id === item.id
                                            ? { ...x, status: e.target.value as InicioChecklistStatus }
                                            : x
                                        ),
                                      }))
                                    }
                                    className={`w-full rounded border px-1.5 py-1 text-[11px] font-bold focus:outline-none ${CHECKLIST_STATUS_STYLE[item.status]}`}
                                  >
                                    <option value="conforme">Conforme</option>
                                    <option value="en_proceso">En Proceso</option>
                                    <option value="pendiente">Pendiente</option>
                                    <option value="na">N/A</option>
                                  </select>
                                </td>
                                <td className="p-1.5">
                                  <input
                                    type="text"
                                    placeholder="Anotación de campo..."
                                    value={item.observation}
                                    onChange={(e) =>
                                      updateCurrentTank((prev) => ({
                                        ...prev,
                                        checklist: prev.checklist.map((x) =>
                                          x.id === item.id ? { ...x, observation: e.target.value } : x
                                        ),
                                      }))
                                    }
                                    className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-[11px] focus:border-[#0F375F] focus:outline-none"
                                  />
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {/* Photo evidence tray for this group */}
                      {groupPhotos.length > 0 && (
                        <div className="border-t border-slate-200 bg-slate-50 p-3">
                          <div className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase text-slate-600">
                            <Camera className="h-3.5 w-3.5" />
                            <span>Evidencia Fotográfica del Grupo ({groupPhotos.length})</span>
                          </div>
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            {groupPhotos.map((photo) => (
                              <div
                                key={photo.id}
                                className="overflow-hidden rounded-lg border border-slate-300 bg-white"
                              >
                                <div className="relative h-40 bg-slate-100">
                                  <img
                                    src={photo.dataUrl}
                                    alt={photo.title}
                                    className="h-full w-full object-cover"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateCurrentTank((prev) => ({
                                        ...prev,
                                        checklistPhotos: prev.checklistPhotos.filter((p) => p.id !== photo.id),
                                      }))
                                    }
                                    className="absolute right-2 top-2 cursor-pointer rounded-full bg-slate-900/75 p-1 text-white hover:bg-rose-600 print:hidden"
                                    title="Eliminar fotografía"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                                <div className="space-y-1 p-2">
                                  <input
                                    type="text"
                                    value={photo.title}
                                    onChange={(e) =>
                                      updateCurrentTank((prev) => ({
                                        ...prev,
                                        checklistPhotos: prev.checklistPhotos.map((p) =>
                                          p.id === photo.id ? { ...p, title: e.target.value } : p
                                        ),
                                      }))
                                    }
                                    className="w-full rounded border border-slate-200 px-1.5 py-0.5 text-[11px] font-bold text-slate-900"
                                  />
                                  <input
                                    type="text"
                                    value={photo.caption}
                                    onChange={(e) =>
                                      updateCurrentTank((prev) => ({
                                        ...prev,
                                        checklistPhotos: prev.checklistPhotos.map((p) =>
                                          p.id === photo.id ? { ...p, caption: e.target.value } : p
                                        ),
                                      }))
                                    }
                                    className="w-full rounded border border-slate-200 px-1.5 py-0.5 text-[10px] text-slate-600"
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* API Std 653 Foundation Table */}
              <div>
                <h4 className="mb-2 text-xs font-extrabold uppercase tracking-wide text-slate-900">
                  Fundamentación Técnica — API Std 653 y Relación Contractual
                </h4>
                <div className="overflow-x-auto rounded border border-slate-300">
                  <table className="w-full min-w-[700px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="bg-slate-900 text-white">
                        <th className="border-r border-slate-700 px-3 py-2">Área / Sistema</th>
                        <th className="border-r border-slate-700 px-3 py-2">Sección Normativa</th>
                        <th className="border-r border-slate-700 px-3 py-2">Criterio Técnico Aplicable</th>
                        <th className="px-3 py-2">Relación Contractual</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 bg-white">
                      {INICIO_API653_FOUNDATION.map((row) => (
                        <tr key={row.area}>
                          <td className="border-r border-slate-200 px-3 py-2 font-bold text-slate-900">{row.area}</td>
                          <td className="border-r border-slate-200 px-3 py-2 font-mono text-[11px] text-slate-700">
                            {row.section}
                          </td>
                          <td className="border-r border-slate-200 px-3 py-2 text-slate-700">{row.requirement}</td>
                          <td className="px-3 py-2 font-semibold text-[#0F375F]">{row.contractRelation}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <label className="block space-y-1 text-xs">
                <span className="font-bold text-slate-700">Observaciones del Checklist</span>
                <textarea
                  rows={2}
                  value={rec.checklistRemarks}
                  onChange={(e) =>
                    updateCurrentTank((prev) => ({ ...prev, checklistRemarks: e.target.value }))
                  }
                  className="w-full rounded border border-slate-300 bg-white p-2 text-xs"
                />
              </label>

              <div className="space-y-2.5">
                <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
                  Control de Aprobación y Firmas
                </h4>
                <RemoteSignaturesBar
                  cloudActive={remoteSigs.cloudActive}
                  canWriteCloud={remoteSigs.canWriteCloud}
                  isLoading={remoteSigs.isLoading}
                  isSyncing={remoteSigs.isSyncing}
                  lastError={remoteSigs.lastError}
                  remoteCount={Object.keys(remoteSigs.remoteBySlot).length}
                  localPendingCount={localPendingSignatures.length}
                  onShareDocument={() =>
                    setShareTarget({ docKey: inicioDocKey, docTitle: inicioDocTitle, tank: selectedTankId })
                  }
                  onUploadLocalPending={() => void remoteSigs.syncBatchToCloud(localPendingSignatures)}
                />
                <ControlledSignatureStrip
                  signatures={rec.signatures}
                  remoteSyncedIds={remoteSyncedIds}
                  onSignClick={(slot) => slot.id && openApprovalSignatureModal(slot.id)}
                  onClearClick={(slot) => slot.id && handleQuickClearApproval(slot.id)}
                  onShareClick={(slot) =>
                    setShareTarget({
                      docKey: inicioDocKey,
                      docTitle: inicioDocTitle,
                      slotKey: slot.id,
                      slotLabel: slot.label,
                      signerName: slot.name,
                      tank: selectedTankId,
                    })
                  }
                />
              </div>
            </div>
          )}

          {/* ===================== TAB 5: INFORME PRELIMINAR (FOR-INI-04) ===================== */}
          {activeTab === 'report' && (
            <div className="space-y-4">
              <ControlledDocHeader
                title="Informe Técnico Preliminar de Condición Inicial"
                subtitle={`Tanque ${tankMeta.displayCode} (${tankMeta.fuelType} · Techo ${tankMeta.roofType}) · API Std 653`}
                documentCode={rec.reportCode}
                onCodeChange={(val) => updateCurrentTank((prev) => ({ ...prev, reportCode: val }))}
                revision={rec.revision}
                onRevisionChange={(val) => updateCurrentTank((prev) => ({ ...prev, revision: val }))}
                issueDateLabel={issueDateSlash}
                companyName={CONTRACT_META.company}
                companyRif={CONTRACT_META.rif}
              />

              <label className="block space-y-1 text-xs">
                <span className="font-extrabold uppercase tracking-wide text-slate-900">Resumen Ejecutivo</span>
                <textarea
                  rows={3}
                  value={rec.preliminaryReport.executiveSummary}
                  onChange={(e) =>
                    updateCurrentTank((prev) => ({
                      ...prev,
                      preliminaryReport: { ...prev.preliminaryReport, executiveSummary: e.target.value },
                    }))
                  }
                  className="w-full rounded border border-slate-300 bg-white p-2.5 text-xs leading-relaxed"
                />
              </label>

              {/* Atmosphere & Tank Condition Grid */}
              <div className="grid grid-cols-2 gap-3 rounded border border-slate-300 bg-slate-50/60 p-3.5 text-xs md:grid-cols-4">
                <label className="space-y-1 col-span-2">
                  <span className="font-bold text-slate-700">Condición Actual de Producto</span>
                  <input
                    type="text"
                    value={rec.preliminaryReport.currentProductLevel}
                    onChange={(e) =>
                      updateCurrentTank((prev) => ({
                        ...prev,
                        preliminaryReport: { ...prev.preliminaryReport, currentProductLevel: e.target.value },
                      }))
                    }
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </label>
                <label className="space-y-1 col-span-2">
                  <span className="font-bold text-slate-700">Estimado de Lodos (m³)</span>
                  <input
                    type="text"
                    value={rec.preliminaryReport.sludgeEstimateM3}
                    onChange={(e) =>
                      updateCurrentTank((prev) => ({
                        ...prev,
                        preliminaryReport: { ...prev.preliminaryReport, sludgeEstimateM3: e.target.value },
                      }))
                    }
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Oxígeno (O₂)</span>
                  <input
                    type="text"
                    value={rec.preliminaryReport.atmosphereO2}
                    onChange={(e) =>
                      updateCurrentTank((prev) => ({
                        ...prev,
                        preliminaryReport: { ...prev.preliminaryReport, atmosphereO2: e.target.value },
                      }))
                    }
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Explosividad (LEL)</span>
                  <input
                    type="text"
                    value={rec.preliminaryReport.atmosphereLel}
                    onChange={(e) =>
                      updateCurrentTank((prev) => ({
                        ...prev,
                        preliminaryReport: { ...prev.preliminaryReport, atmosphereLel: e.target.value },
                      }))
                    }
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">H₂S</span>
                  <input
                    type="text"
                    value={rec.preliminaryReport.atmosphereH2s}
                    onChange={(e) =>
                      updateCurrentTank((prev) => ({
                        ...prev,
                        preliminaryReport: { ...prev.preliminaryReport, atmosphereH2s: e.target.value },
                      }))
                    }
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">CO</span>
                  <input
                    type="text"
                    value={rec.preliminaryReport.atmosphereCo}
                    onChange={(e) =>
                      updateCurrentTank((prev) => ({
                        ...prev,
                        preliminaryReport: { ...prev.preliminaryReport, atmosphereCo: e.target.value },
                      }))
                    }
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
                  />
                </label>
                <label className="space-y-1 col-span-2 md:col-span-4">
                  <span className="font-bold text-slate-700">Condición Preliminar de Cubierta / Techo ({tankMeta.roofType})</span>
                  <textarea
                    rows={2}
                    value={rec.preliminaryReport.roofConditionSummary}
                    onChange={(e) =>
                      updateCurrentTank((prev) => ({
                        ...prev,
                        preliminaryReport: { ...prev.preliminaryReport, roofConditionSummary: e.target.value },
                      }))
                    }
                    className="w-full rounded border border-slate-300 bg-white p-2 text-xs"
                  />
                </label>
              </div>

              {/* Findings table */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
                    Hallazgos Preliminares y Clasificación Contractual
                  </h4>
                  <button
                    type="button"
                    onClick={() =>
                      updateCurrentTank((prev) => ({
                        ...prev,
                        preliminaryReport: {
                          ...prev.preliminaryReport,
                          findings: [
                            ...prev.preliminaryReport.findings,
                            {
                              id: `ini-fnd-${Date.now()}`,
                              component: 'Componente / Zona',
                              finding: 'Descripción técnica del hallazgo inicial.',
                              normRef: 'API Std 653',
                              severity: 'Baja',
                              actionClassification: 'Preventivo en Contrato',
                              recommendedAction: 'Acción recomendada dentro o fuera de alcance.',
                            },
                          ],
                        },
                      }))
                    }
                    className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#0F375F]/30 bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-[#0F375F] hover:bg-sky-100 print:hidden"
                  >
                    <Plus className="h-3 w-3" />
                    <span>Agregar hallazgo</span>
                  </button>
                </div>
                <div className="overflow-x-auto rounded border border-slate-300">
                  <table className="w-full min-w-[820px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="bg-slate-900 text-white">
                        <th className="w-40 border-r border-slate-700 px-2 py-2">Componente</th>
                        <th className="border-r border-slate-700 px-2 py-2">Hallazgo Inicial</th>
                        <th className="w-28 border-r border-slate-700 px-2 py-2">Norma</th>
                        <th className="w-24 border-r border-slate-700 px-2 py-2 text-center">Severidad</th>
                        <th className="w-44 border-r border-slate-700 px-2 py-2">Clasificación</th>
                        <th className="w-48 border-r border-slate-700 px-2 py-2">Acción Recomendada</th>
                        <th className="w-9 px-1 py-2 print:hidden"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 bg-white">
                      {rec.preliminaryReport.findings.map((f) => (
                        <tr
                          key={f.id}
                          className={
                            f.actionClassification === 'Escalar a Ingeniería / Adenda'
                              ? 'bg-amber-50/40'
                              : 'bg-white'
                          }
                        >
                          <td className="border-r border-slate-200 p-1">
                            <input
                              type="text"
                              value={f.component}
                              onChange={(e) =>
                                updateCurrentTank((prev) => ({
                                  ...prev,
                                  preliminaryReport: {
                                    ...prev.preliminaryReport,
                                    findings: prev.preliminaryReport.findings.map((x) =>
                                      x.id === f.id ? { ...x, component: e.target.value } : x
                                    ),
                                  },
                                }))
                              }
                              className="w-full rounded px-1.5 py-1 font-bold text-slate-900 focus:bg-sky-50 focus:outline-none"
                            />
                          </td>
                          <td className="border-r border-slate-200 p-1">
                            <textarea
                              rows={2}
                              value={f.finding}
                              onChange={(e) =>
                                updateCurrentTank((prev) => ({
                                  ...prev,
                                  preliminaryReport: {
                                    ...prev.preliminaryReport,
                                    findings: prev.preliminaryReport.findings.map((x) =>
                                      x.id === f.id ? { ...x, finding: e.target.value } : x
                                    ),
                                  },
                                }))
                              }
                              className="w-full rounded px-1.5 py-1 text-[11px] focus:bg-sky-50 focus:outline-none"
                            />
                          </td>
                          <td className="border-r border-slate-200 p-1">
                            <input
                              type="text"
                              value={f.normRef}
                              onChange={(e) =>
                                updateCurrentTank((prev) => ({
                                  ...prev,
                                  preliminaryReport: {
                                    ...prev.preliminaryReport,
                                    findings: prev.preliminaryReport.findings.map((x) =>
                                      x.id === f.id ? { ...x, normRef: e.target.value } : x
                                    ),
                                  },
                                }))
                              }
                              className="w-full rounded px-1.5 py-1 font-mono text-[10px] focus:bg-sky-50 focus:outline-none"
                            />
                          </td>
                          <td className="border-r border-slate-200 p-1">
                            <select
                              value={f.severity}
                              onChange={(e) =>
                                updateCurrentTank((prev) => ({
                                  ...prev,
                                  preliminaryReport: {
                                    ...prev.preliminaryReport,
                                    findings: prev.preliminaryReport.findings.map((x) =>
                                      x.id === f.id
                                        ? { ...x, severity: e.target.value as 'Baja' | 'Media' | 'Alta' }
                                        : x
                                    ),
                                  },
                                }))
                              }
                              className="w-full rounded border border-slate-200 bg-white px-1 py-1 text-[11px] font-bold"
                            >
                              <option value="Baja">Baja</option>
                              <option value="Media">Media</option>
                              <option value="Alta">Alta</option>
                            </select>
                          </td>
                          <td className="border-r border-slate-200 p-1">
                            <select
                              value={f.actionClassification}
                              onChange={(e) =>
                                updateCurrentTank((prev) => ({
                                  ...prev,
                                  preliminaryReport: {
                                    ...prev.preliminaryReport,
                                    findings: prev.preliminaryReport.findings.map((x) =>
                                      x.id === f.id
                                        ? {
                                            ...x,
                                            actionClassification: e.target.value as
                                              | 'Preventivo en Contrato'
                                              | 'Escalar a Ingeniería / Adenda',
                                          }
                                        : x
                                    ),
                                  },
                                }))
                              }
                              className="w-full rounded border border-slate-200 bg-white px-1 py-1 text-[10px] font-bold"
                            >
                              <option value="Preventivo en Contrato">Preventivo en Contrato</option>
                              <option value="Escalar a Ingeniería / Adenda">Escalar a Ingeniería / Adenda</option>
                            </select>
                          </td>
                          <td className="border-r border-slate-200 p-1">
                            <textarea
                              rows={2}
                              value={f.recommendedAction}
                              onChange={(e) =>
                                updateCurrentTank((prev) => ({
                                  ...prev,
                                  preliminaryReport: {
                                    ...prev.preliminaryReport,
                                    findings: prev.preliminaryReport.findings.map((x) =>
                                      x.id === f.id ? { ...x, recommendedAction: e.target.value } : x
                                    ),
                                  },
                                }))
                              }
                              className="w-full rounded px-1.5 py-1 text-[11px] focus:bg-sky-50 focus:outline-none"
                            />
                          </td>
                          <td className="text-center print:hidden">
                            <button
                              type="button"
                              onClick={() =>
                                updateCurrentTank((prev) => ({
                                  ...prev,
                                  preliminaryReport: {
                                    ...prev.preliminaryReport,
                                    findings: prev.preliminaryReport.findings.filter((x) => x.id !== f.id),
                                  },
                                }))
                              }
                              className="cursor-pointer rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <label className="block space-y-1 rounded border border-amber-300 bg-amber-50/70 p-3 text-xs">
                <span className="font-extrabold uppercase tracking-wide text-amber-950">
                  Conclusión y Límite Contractual
                </span>
                <textarea
                  rows={3}
                  value={rec.preliminaryReport.contractualConclusion}
                  onChange={(e) =>
                    updateCurrentTank((prev) => ({
                      ...prev,
                      preliminaryReport: { ...prev.preliminaryReport, contractualConclusion: e.target.value },
                    }))
                  }
                  className="w-full rounded border border-amber-200 bg-white p-2 text-xs leading-relaxed text-slate-800"
                />
              </label>

              <div className="space-y-2.5">
                <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
                  Control de Aprobación y Firmas
                </h4>
                <RemoteSignaturesBar
                  cloudActive={remoteSigs.cloudActive}
                  canWriteCloud={remoteSigs.canWriteCloud}
                  isLoading={remoteSigs.isLoading}
                  isSyncing={remoteSigs.isSyncing}
                  lastError={remoteSigs.lastError}
                  remoteCount={Object.keys(remoteSigs.remoteBySlot).length}
                  localPendingCount={localPendingSignatures.length}
                  onShareDocument={() =>
                    setShareTarget({ docKey: inicioDocKey, docTitle: inicioDocTitle, tank: selectedTankId })
                  }
                  onUploadLocalPending={() => void remoteSigs.syncBatchToCloud(localPendingSignatures)}
                />
                <ControlledSignatureStrip
                  signatures={rec.signatures}
                  remoteSyncedIds={remoteSyncedIds}
                  onSignClick={(slot) => slot.id && openApprovalSignatureModal(slot.id)}
                  onClearClick={(slot) => slot.id && handleQuickClearApproval(slot.id)}
                  onShareClick={(slot) =>
                    setShareTarget({
                      docKey: inicioDocKey,
                      docTitle: inicioDocTitle,
                      slotKey: slot.id,
                      slotLabel: slot.label,
                      signerName: slot.name,
                      tank: selectedTankId,
                    })
                  }
                />
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Inline Reset Confirmation Modal */}
      {confirmResetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          onClick={() => setConfirmResetOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-800">
                <RotateCcw className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-950">
                  Restablecer expediente de {tankMeta.displayCode}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Esta acción restaurará el Acta, Minuta, Checklist, Informe Preliminar, fotografías cargadas y firmas de este tanque a su estado inicial. Los demás tanques no se verán afectados.
                </p>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleResetCurrentTank}
                className="cursor-pointer rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-amber-700"
              >
                Sí, restablecer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Checklist Printable Preview Modal */}
      {checklistPreviewOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
          onClick={() => setChecklistPreviewOpen(false)}
        >
          <div
            className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-300 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3 print:hidden">
              <div>
                <h3 className="text-sm font-extrabold text-slate-950">
                  Vista Previa Imprimible — {rec.checklistCode} ({tankMeta.displayCode})
                </h3>
                <p className="text-[11px] text-slate-600">
                  Lista de verificación, registro fotográfico, fundamentación API Std 653 y firmas digitales.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleExportPdf('checklist')}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-800 hover:bg-rose-100"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#0F375F] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#0c2d4e]"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Imprimir</span>
                </button>
                <button
                  type="button"
                  onClick={() => setChecklistPreviewOpen(false)}
                  className="cursor-pointer rounded-lg border border-slate-300 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
                  aria-label="Cerrar vista previa"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="space-y-4 overflow-y-auto p-5">
              <ControlledDocHeader
                forceHorizontal
                title="Checklist de Alistamiento e Inspección Inicial API 653"
                subtitle={`Tanque ${tankMeta.displayCode} · ${CONTRACT_META.specCode}`}
                documentCode={rec.checklistCode}
                revision={rec.revision}
                issueDateLabel={issueDateSlash}
                companyName={CONTRACT_META.company}
                companyRif={CONTRACT_META.rif}
              />
              <table className="w-full border-collapse border border-slate-300 text-[11px]">
                <thead>
                  <tr className="bg-slate-900 text-white">
                    <th className="border border-slate-700 px-2 py-1.5">Código</th>
                    <th className="border border-slate-700 px-2 py-1.5 text-left">Requisito</th>
                    <th className="border border-slate-700 px-2 py-1.5">Referencia</th>
                    <th className="border border-slate-700 px-2 py-1.5">Alcance</th>
                    <th className="border border-slate-700 px-2 py-1.5">Estado</th>
                    <th className="border border-slate-700 px-2 py-1.5 text-left">Observación</th>
                  </tr>
                </thead>
                <tbody>
                  {rec.checklist.map((item) => (
                    <tr key={item.id}>
                      <td className="border border-slate-300 px-2 py-1 text-center font-mono font-bold">
                        {item.code}
                      </td>
                      <td className="border border-slate-300 px-2 py-1">{item.description}</td>
                      <td className="border border-slate-300 px-2 py-1 text-center font-mono text-[10px]">
                        {item.normRef}
                      </td>
                      <td className="border border-slate-300 px-2 py-1 text-center text-[10px] font-bold">
                        {item.contractTag === 'Dentro de Contrato' ? 'En Contrato' : 'Adenda'}
                      </td>
                      <td className="border border-slate-300 px-2 py-1 text-center font-bold uppercase">
                        {item.status === 'en_proceso' ? 'EN PROCESO' : item.status.toUpperCase()}
                      </td>
                      <td className="border border-slate-300 px-2 py-1">{item.observation || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {rec.checklistPhotos.length > 0 && (
                <div className="grid grid-cols-2 gap-3">
                  {rec.checklistPhotos.map((p) => (
                    <div key={p.id} className="overflow-hidden rounded border border-slate-300">
                      <img src={p.dataUrl} alt={p.title} className="h-44 w-full object-cover" />
                      <div className="p-2 text-[10px]">
                        <div className="font-bold text-slate-900">
                          {CHECKLIST_GROUP_LABELS[p.group]} · {p.title}
                        </div>
                        <div className="text-slate-600">{p.caption}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <ControlledSignatureStrip signatures={rec.signatures} compact />
            </div>
          </div>
        </div>
      )}

      {/* Interactive Digital Touch Signature Pad Modal */}
      <SignaturePadModal
        target={signatureTarget}
        onClose={() => setSignatureTarget(null)}
        onSave={handleSaveSignature}
        onClear={handleClearSignature}
      />

      <RemoteSignShareModal target={shareTarget} onClose={() => setShareTarget(null)} />
    </div>
  );
}
