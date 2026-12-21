import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Eye,
  FileText,
  Film,
  Loader2,
  PenTool,
  Play,
  Plus,
  Printer,
  RotateCcw,
  Ruler,
  Share2,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { INSTITUTIONAL_META, withBaseUrl } from '../../data/activitiesData';
import {
  API653_CONCLUSION_SUMMARY,
  CHECKLIST_API653_FOUNDATION,
  CHECKLIST_PHOTO_GROUPS,
  CHECKLIST_VERIFIED_PHOTOS,
  CIERRE_INTERIOR_CLOSURE_PHOTOS,
  CIERRE_PHOTO_GALLERY,
  CIERRE_STUD_SPEC_DRAWINGS,
  ChecklistCategory,
  ChecklistPhotoGroup,
  ChecklistStatus,
  ChecklistUploadedPhoto,
  CierreT2307State,
  CONFORMITY_SIGNATURE_ID,
  CommitmentStatus,
  DrainPhotoEvidence,
  NORMATIVE_CALLOUTS,
  ORIGINAL_FIELD_CLIPS,
  OriginalFieldClip,
  REPORTAJE_VIDEO_META,
  T2307_ASSET_SUMMARY,
  T2307_CONFORMITY_DECLARATION,
  VIDEO_CHAPTERS,
  checklistUploadedToFieldPhoto,
  computeHydraulicMetrics,
  createDefaultConformitySignature,
  createInitialCierreT2307State,
  formatDateLongEsWithWeekday,
  formatDateSlash,
  formatNumVe,
  formatSecondsMmSs,
  formatSignatureTimestamp,
  loadCierreT2307State,
  normalizeSignerName,
  saveCierreT2307State,
} from '../../data/cierreT2307Data';
import {
  CHECKLIST_T2307_DOC_CODE,
  exportChecklistCierreT2307Pdf,
  exportInformeDrenajeT2307Pdf,
  exportMinutaCierreT2307Pdf,
} from '../../utils/cierreT2307PdfExport';
import {
  exportChecklistCierreT2307Docx,
  exportInformeDrenajeT2307Docx,
  exportMinutaCierreT2307Docx,
} from '../../utils/cierreT2307DocxExport';
import {
  ControlledDocHeader,
  ControlledSignatureItem,
  ControlledSignatureStrip,
} from '../ControlledDocHeader';
import { DrainHeightSchematicSvg } from '../DrainHeightSchematicSvg';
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
import type { DigitalSignatureRecord, MinutaAttendee } from '../../data/cierreT2307Data';

type ActiveTab = 'minuta' | 'checklist' | 'drenaje' | 'reportaje';

interface CierreT2307ModuleViewProps {
  activeUserName?: string;
}

const CHECKLIST_CATEGORIES: Array<'Todas' | ChecklistCategory> = [
  'Todas',
  'Seguridad y Permisos',
  'Interior y Drenaje',
  'Cierre y Torqueo',
  'Válvulas y Bridas',
  'Orden y Documentación',
];

const CHECKLIST_STATUSES: ChecklistStatus[] = [
  'Conforme',
  'Pendiente',
  'No conforme',
  'No aplica',
];

const COMMITMENT_STATUSES: CommitmentStatus[] = [
  'Cumplido',
  'En seguimiento',
  'Pendiente',
];

type DrainFieldPhotoStage = Exclude<DrainPhotoEvidence['stage'], 'Planos Técnicos'>;

const DRAIN_FIELD_PHOTOS = CIERRE_PHOTO_GALLERY.filter(
  (p) => p.stage !== 'Planos Técnicos'
);

const PHOTO_STAGES: Array<'Todas' | DrainFieldPhotoStage> = [
  'Todas',
  'Antes',
  'Ejecución',
  'Verificación',
  'Inspección Interna',
  'Bridas y Válvulas',
  'Manholes',
];

function checklistStatusClass(status: ChecklistStatus): string {
  if (status === 'Conforme') return 'bg-emerald-50 text-emerald-800 border-emerald-200';
  if (status === 'No conforme') return 'bg-red-50 text-red-800 border-red-200';
  if (status === 'Pendiente') return 'bg-amber-50 text-amber-800 border-amber-200';
  return 'bg-slate-100 text-slate-700 border-slate-200';
}

function commitmentStatusClass(status: CommitmentStatus): string {
  if (status === 'Cumplido') return 'bg-emerald-50 text-emerald-800 border-emerald-200';
  if (status === 'Pendiente') return 'bg-red-50 text-red-800 border-red-200';
  return 'bg-amber-50 text-amber-800 border-amber-200';
}

function resolvePhotoSrc(imageUrl: string): string {
  return imageUrl.startsWith('data:') ? imageUrl : withBaseUrl(imageUrl);
}

function compressImageFileToJpeg(
  file: File,
  maxDim = 900,
  quality = 0.78
): Promise<{ dataUrl: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer el archivo seleccionado.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('El archivo no es una imagen válida.'));
      img.onload = () => {
        const naturalW = img.naturalWidth || img.width || 1;
        const naturalH = img.naturalHeight || img.height || 1;
        const scale = Math.min(1, maxDim / Math.max(naturalW, naturalH));
        const targetW = Math.max(1, Math.round(naturalW * scale));
        const targetH = Math.max(1, Math.round(naturalH * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('No se pudo procesar la imagen.'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        resolve({
          dataUrl: canvas.toDataURL('image/jpeg', quality),
          width: targetW,
          height: targetH,
        });
      };
      img.src = String(reader.result ?? '');
    };
    reader.readAsDataURL(file);
  });
}

export function CierreT2307ModuleView({ activeUserName }: CierreT2307ModuleViewProps) {
  const [state, setState] = useState<CierreT2307State>(() => loadCierreT2307State());
  const [activeTab, setActiveTab] = useState<ActiveTab>('minuta');
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<'Todas' | ChecklistCategory>('Todas');
  const [showChecklistPreview, setShowChecklistPreview] = useState(false);
  const [photoStageFilter, setPhotoStageFilter] = useState<'Todas' | DrainFieldPhotoStage>('Todas');
  const [lightboxPhoto, setLightboxPhoto] = useState<DrainPhotoEvidence | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [uploadingGroup, setUploadingGroup] = useState<ChecklistPhotoGroup | null>(null);
  const [photoUploadError, setPhotoUploadError] = useState<string | null>(null);
  const [storageFullWarning, setStorageFullWarning] = useState(false);
  const [signatureTarget, setSignatureTarget] = useState<SignatureModalTarget | null>(null);
  const [shareTarget, setShareTarget] = useState<RemoteSignShareTarget | null>(null);
  const deepLinkHandledRef = useRef(false);

  const CIERRE_DOC_KEY = 'cierre_t2307';
  const CIERRE_DOC_TITLE = 'Minuta y Checklist de Cierre T-23-07';

  // Video reportage state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [videoDuration, setVideoDuration] = useState(REPORTAJE_VIDEO_META.durationSec);
  const [voiceoverEnabled, setVoiceoverEnabled] = useState(false);
  const [showFullScript, setShowFullScript] = useState(false);
  const [activeClipModal, setActiveClipModal] = useState<OriginalFieldClip | null>(null);
  const lastSpokenChapterRef = useRef<number | null>(null);

  const speechSupported =
    typeof window !== 'undefined' &&
    typeof window.speechSynthesis !== 'undefined' &&
    typeof window.SpeechSynthesisUtterance !== 'undefined';

  // Persist edits offline-first to localStorage
  useEffect(() => {
    const saved = saveCierreT2307State(state);
    setStorageFullWarning(!saved);
  }, [state]);

  // Apply incoming Firestore signatures from any device worldwide (never writes back inside onSnapshot)
  const applyIncomingRemoteSignatures = useCallback(
    (bySlot: Record<string, RemoteSignatureDocRecord>) => {
      if (Object.keys(bySlot).length === 0) return;
      setState((prev) => {
        let changed = false;

        const nextAttendees = prev.minuta.attendees.map((att) => {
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

        const nextSignatures = prev.minuta.signatures.map((sig) => {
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

        const prevConf = prev.minuta.conformitySignature ?? createDefaultConformitySignature();
        let nextConf = prevConf;
        const remoteConf = bySlot[sanitizeRemoteKey(CONFORMITY_SIGNATURE_ID, 80)];
        if (remoteConf) {
          const localTime = prevConf.signature?.signedAt ? Date.parse(prevConf.signature.signedAt) : 0;
          const remoteTime = Date.parse(remoteConf.signedAtIso || '') || 0;
          if (!prevConf.signature || remoteTime >= localTime) {
            if (
              prevConf.signature?.dataUrl !== remoteConf.dataUrl ||
              prevConf.signature?.signedAt !== remoteConf.signedAtIso
            ) {
              changed = true;
              nextConf = {
                ...prevConf,
                signature: remoteDocToDigitalSignature(remoteConf),
              };
            }
          }
        }

        if (!changed) return prev;
        return {
          ...prev,
          minuta: {
            ...prev.minuta,
            attendees: nextAttendees,
            signatures: nextSignatures,
            conformitySignature: nextConf,
          },
        };
      });
    },
    []
  );

  const remoteSigs = useRemoteDocumentSignatures(CIERRE_DOC_KEY, applyIncomingRemoteSignatures);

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
      slotKind: 'attendee' | 'approval' | 'conformity';
      slotLabel: string;
      signerName: string;
      signerRole: string;
      signerOrg: string;
      record: DigitalSignatureRecord;
    }> = [];
    for (const att of state.minuta.attendees) {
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
    for (const sig of state.minuta.signatures) {
      const k = sanitizeRemoteKey(sig.id, 80);
      if (sig.signature?.dataUrl && !remoteSigs.remoteBySlot[k]) {
        items.push({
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
    const conf = state.minuta.conformitySignature;
    const confKey = sanitizeRemoteKey(CONFORMITY_SIGNATURE_ID, 80);
    if (conf?.signature?.dataUrl && !remoteSigs.remoteBySlot[confKey]) {
      items.push({
        slotKey: confKey,
        slotKind: 'conformity',
        slotLabel: conf.label || 'Firma de Conformidad',
        signerName: conf.name,
        signerRole: conf.role,
        signerOrg: conf.organization,
        record: conf.signature,
      });
    }
    return items;
  }, [remoteSigs.remoteBySlot, state.minuta.attendees, state.minuta.conformitySignature, state.minuta.signatures]);

  const handleUploadLocalPending = useCallback(async () => {
    await remoteSigs.syncBatchToCloud(
      localPendingSignatures.map((it) => ({
        docTitle: CIERRE_DOC_TITLE,
        ...it,
      }))
    );
  }, [localPendingSignatures, remoteSigs]);

  const stopSpeech = useCallback(() => {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
  }, []);

  // Stop narration cleanly on unmount or leaving the video tab
  useEffect(() => {
    if (activeTab !== 'reportaje') {
      stopSpeech();
      lastSpokenChapterRef.current = null;
    }
    return () => {
      stopSpeech();
    };
  }, [activeTab, stopSpeech]);

  // Close modals on Escape key (only top-most modal closes)
  useEffect(() => {
    if (!lightboxPhoto && !activeClipModal && !showChecklistPreview) return;
    if (signatureTarget) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        if (lightboxPhoto) {
          setLightboxPhoto(null);
        } else if (activeClipModal) {
          setActiveClipModal(null);
        } else if (showChecklistPreview) {
          setShowChecklistPreview(false);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxPhoto, activeClipModal, showChecklistPreview, signatureTarget]);

  const updateState = useCallback((updater: (prev: CierreT2307State) => CierreT2307State) => {
    setState((prev) => ({
      ...updater(prev),
      updatedAt: new Date().toISOString(),
    }));
  }, []);

  const handleReset = useCallback(() => {
    setState(createInitialCierreT2307State());
    setConfirmReset(false);
  }, []);

  const metrics = useMemo(
    () =>
      computeHydraulicMetrics(
        state.drainReport.pipeNominalIn,
        state.drainReport.beforeIn,
        state.drainReport.afterIn
      ),
    [state.drainReport.pipeNominalIn, state.drainReport.beforeIn, state.drainReport.afterIn]
  );

  const checklistSummary = useMemo(() => {
    const total = state.checklist.length;
    const ok = state.checklist.filter((i) => i.status === 'Conforme').length;
    const pending = state.checklist.filter((i) => i.status === 'Pendiente').length;
    const nonConf = state.checklist.filter((i) => i.status === 'No conforme').length;
    const na = state.checklist.filter((i) => i.status === 'No aplica').length;
    const applicable = Math.max(1, total - na);
    const pct = Math.round((ok / applicable) * 100);
    return { total, ok, pending, nonConf, na, pct };
  }, [state.checklist]);

  const filteredChecklist = useMemo(
    () =>
      categoryFilter === 'Todas'
        ? state.checklist
        : state.checklist.filter((item) => item.category === categoryFilter),
    [state.checklist, categoryFilter]
  );

  const filteredPhotos = useMemo(
    () =>
      photoStageFilter === 'Todas'
        ? DRAIN_FIELD_PHOTOS
        : DRAIN_FIELD_PHOTOS.filter((p) => p.stage === photoStageFilter),
    [photoStageFilter]
  );

  const activeChapter = useMemo(() => {
    const found = VIDEO_CHAPTERS.find(
      (ch) => currentTime >= ch.startSec && currentTime < ch.endSec
    );
    return found ?? VIDEO_CHAPTERS[VIDEO_CHAPTERS.length - 1];
  }, [currentTime]);

  const speakChapter = useCallback(
    (chapterNumber: number) => {
      if (!speechSupported || !voiceoverEnabled) return;
      const chapter = VIDEO_CHAPTERS.find((c) => c.number === chapterNumber);
      if (!chapter) return;
      window.speechSynthesis.cancel();
      const utterance = new window.SpeechSynthesisUtterance(chapter.narrationEs);
      const voices = window.speechSynthesis.getVoices();
      const spanishVoice =
        voices.find((v) => v.lang.toLowerCase() === 'es-ve') ||
        voices.find((v) => v.lang.toLowerCase() === 'es-co') ||
        voices.find((v) => v.lang.toLowerCase() === 'es-mx') ||
        voices.find((v) => v.lang.toLowerCase().startsWith('es'));
      if (spanishVoice) utterance.voice = spanishVoice;
      utterance.lang = spanishVoice?.lang ?? 'es-ES';
      utterance.rate = 1.04;
      lastSpokenChapterRef.current = chapterNumber;
      window.speechSynthesis.speak(utterance);
    },
    [speechSupported, voiceoverEnabled]
  );

  // Trigger voiceover when active chapter changes while playing
  useEffect(() => {
    const video = videoRef.current;
    if (!voiceoverEnabled || !speechSupported || !video || video.paused) return;
    if (lastSpokenChapterRef.current !== activeChapter.number) {
      speakChapter(activeChapter.number);
    }
  }, [activeChapter.number, voiceoverEnabled, speechSupported, speakChapter]);

  const handleToggleVoiceover = useCallback(() => {
    if (!speechSupported) return;
    setVoiceoverEnabled((prev) => {
      const next = !prev;
      if (!next) {
        stopSpeech();
        lastSpokenChapterRef.current = null;
      } else {
        const video = videoRef.current;
        if (video && !video.paused) {
          lastSpokenChapterRef.current = null;
        }
      }
      return next;
    });
  }, [speechSupported, stopSpeech]);

  const handleJumpToChapter = useCallback(
    (startSec: number, chapterNumber: number) => {
      const video = videoRef.current;
      if (!video) return;
      video.currentTime = startSec + 0.05;
      setCurrentTime(startSec + 0.05);
      lastSpokenChapterRef.current = null;
      void video.play().then(() => {
        if (voiceoverEnabled) {
          speakChapter(chapterNumber);
        }
      }).catch(() => {
        // Ignore autoplay restrictions cleanly
      });
    },
    [voiceoverEnabled, speakChapter]
  );

  const handleExportActivePdf = useCallback(async () => {
    if (exportingPdf || exportingDocx) return;
    setExportError(null);
    setExportingPdf(true);
    try {
      if (activeTab === 'minuta') {
        await exportMinutaCierreT2307Pdf(state);
      } else if (activeTab === 'checklist') {
        await exportChecklistCierreT2307Pdf(state);
      } else {
        await exportInformeDrenajeT2307Pdf(state);
      }
    } catch {
      setExportError('No se pudo generar el archivo PDF. Intente nuevamente.');
    } finally {
      setExportingPdf(false);
    }
  }, [activeTab, exportingDocx, exportingPdf, state]);

  const handleExportActiveDocx = useCallback(async () => {
    if (exportingDocx || exportingPdf) return;
    setExportError(null);
    setExportingDocx(true);
    try {
      if (activeTab === 'minuta') {
        await exportMinutaCierreT2307Docx(state);
      } else if (activeTab === 'checklist') {
        await exportChecklistCierreT2307Docx(state);
      } else {
        await exportInformeDrenajeT2307Docx(state);
      }
    } catch {
      setExportError('No se pudo generar el archivo Word (.docx). Intente nuevamente.');
    } finally {
      setExportingDocx(false);
    }
  }, [activeTab, exportingDocx, exportingPdf, state]);

  const handleExportChecklistDocx = useCallback(async () => {
    if (exportingDocx) return;
    setExportError(null);
    setExportingDocx(true);
    try {
      await exportChecklistCierreT2307Docx(state);
    } catch {
      setExportError('No se pudo generar el Checklist en Word (.docx).');
    } finally {
      setExportingDocx(false);
    }
  }, [exportingDocx, state]);

  const markImageFailed = useCallback((id: string) => {
    setFailedImages((prev) => ({ ...prev, [id]: true }));
  }, []);

  const handleChecklistPhotoUpload = useCallback(
    async (group: ChecklistPhotoGroup, files: FileList | null) => {
      if (!files || files.length === 0) return;
      setPhotoUploadError(null);
      setUploadingGroup(group);
      try {
        const meta = CHECKLIST_PHOTO_GROUPS.find((g) => g.key === group);
        const prefix = meta?.codePrefix ?? 'FLD';
        const hasBundled = CHECKLIST_VERIFIED_PHOTOS.some((p) => p.group === group);
        const existingCount = (state.checklistPhotos ?? []).filter((p) => p.group === group).length;
        const added: ChecklistUploadedPhoto[] = [];
        const capturedAt = formatDateSlash(new Date().toISOString().slice(0, 10));

        for (let idx = 0; idx < files.length; idx += 1) {
          const file = files[idx];
          if (!file.type.startsWith('image/')) continue;
          const compressed = await compressImageFileToJpeg(file, 900, 0.78);
          const seq = String(existingCount + added.length + 1).padStart(2, '0');
          const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
          const code = hasBundled ? `${prefix}-U${seq}` : `${prefix}-${seq}`;
          added.push({
            id: `chk-up-${group}-${Date.now()}-${idx}`,
            group,
            code,
            title: cleanName || `${meta?.title ?? 'Evidencia'} ${seq}`,
            caption: `Evidencia fotográfica de campo cargada para ${meta?.title ?? 'Checklist'} — Tanque ${T2307_ASSET_SUMMARY.tankCode} (${capturedAt}).`,
            dataUrl: compressed.dataUrl,
            width: compressed.width,
            height: compressed.height,
            capturedAt,
          });
        }

        if (added.length > 0) {
          updateState((prev) => ({
            ...prev,
            checklistPhotos: [...(prev.checklistPhotos ?? []), ...added],
          }));
        } else {
          setPhotoUploadError('Seleccione uno o más archivos de imagen válidos (JPG, PNG o WebP).');
        }
      } catch {
        setPhotoUploadError('No se pudo procesar la fotografía seleccionada. Intente con otra imagen.');
      } finally {
        setUploadingGroup(null);
      }
    },
    [state.checklistPhotos, updateState]
  );

  const handleDeleteChecklistPhoto = useCallback(
    (photoId: string) => {
      updateState((prev) => ({
        ...prev,
        checklistPhotos: (prev.checklistPhotos ?? []).filter((p) => p.id !== photoId),
      }));
    },
    [updateState]
  );

  const conformitySignature = useMemo(
    () => state.minuta.conformitySignature ?? createDefaultConformitySignature(),
    [state.minuta.conformitySignature]
  );

  const countMatchingSignerSlots = useCallback(
    (kind: 'attendee' | 'approval', id: string, name: string): number => {
      const targetNorm = normalizeSignerName(name);
      if (!targetNorm) return 0;
      let count = 0;
      for (const att of state.minuta.attendees) {
        if (kind === 'attendee' && att.id === id) continue;
        if (normalizeSignerName(att.name) === targetNorm) count += 1;
      }
      for (const sig of state.minuta.signatures) {
        if (kind === 'approval' && sig.id === id) continue;
        if (normalizeSignerName(sig.name) === targetNorm) count += 1;
      }
      if (
        !(kind === 'approval' && conformitySignature.id === id) &&
        normalizeSignerName(conformitySignature.name) === targetNorm
      ) {
        count += 1;
      }
      return count;
    },
    [conformitySignature.id, conformitySignature.name, state.minuta.attendees, state.minuta.signatures]
  );

  const openAttendeeSignature = useCallback(
    (att: MinutaAttendee) => {
      setSignatureTarget({
        kind: 'attendee',
        id: att.id,
        label: 'Asistencia — Minuta de Cierre',
        name: att.name,
        role: att.role,
        organization: att.organization,
        contextTitle: 'Firma de Participante (Minuta T-23-07)',
        existing: att.signature,
        matchingCount: countMatchingSignerSlots('attendee', att.id, att.name),
      });
    },
    [countMatchingSignerSlots]
  );

  const openApprovalSignature = useCallback(
    (slot: ControlledSignatureItem, _index: number, contextTitle: string) => {
      const fullSlot =
        state.minuta.signatures.find((s) => s.id === slot.id) ?? state.minuta.signatures[_index];
      if (!fullSlot) return;
      setSignatureTarget({
        kind: 'approval',
        id: fullSlot.id,
        label: fullSlot.label,
        name: fullSlot.name,
        role: fullSlot.role,
        organization: fullSlot.organization,
        contextTitle,
        existing: fullSlot.signature,
        matchingCount: countMatchingSignerSlots('approval', fullSlot.id, fullSlot.name),
      });
    },
    [countMatchingSignerSlots, state.minuta.signatures]
  );

  const openConformitySignature = useCallback(
    (contextTitle: string) => {
      setSignatureTarget({
        kind: 'approval',
        id: CONFORMITY_SIGNATURE_ID,
        label: conformitySignature.label || 'Firma de Conformidad:',
        name: conformitySignature.name,
        role: conformitySignature.role,
        organization: conformitySignature.organization,
        contextTitle,
        existing: conformitySignature.signature,
        matchingCount: countMatchingSignerSlots(
          'approval',
          CONFORMITY_SIGNATURE_ID,
          conformitySignature.name
        ),
      });
    },
    [conformitySignature, countMatchingSignerSlots]
  );

  const handleSaveSignature = useCallback(
    (record: DigitalSignatureRecord, syncMatchingName: boolean) => {
      if (!signatureTarget) return;
      const targetNorm = normalizeSignerName(signatureTarget.name);
      const shouldSync = syncMatchingName && Boolean(targetNorm);
      const toUpload: Array<{
        slotKey: string;
        slotKind: 'attendee' | 'approval' | 'conformity';
        slotLabel: string;
        signerName: string;
        signerRole: string;
        signerOrg: string;
      }> = [];

      const prevConformity = state.minuta.conformitySignature ?? createDefaultConformitySignature();
      for (const att of state.minuta.attendees) {
        const direct = signatureTarget.kind === 'attendee' && att.id === signatureTarget.id;
        const synced = shouldSync && normalizeSignerName(att.name) === targetNorm;
        if (direct || synced) {
          toUpload.push({
            slotKey: sanitizeRemoteKey(att.id, 80),
            slotKind: 'attendee',
            slotLabel: 'Participante',
            signerName: att.name,
            signerRole: att.role,
            signerOrg: att.organization,
          });
        }
      }
      for (const sig of state.minuta.signatures) {
        const direct = signatureTarget.kind === 'approval' && sig.id === signatureTarget.id;
        const synced = shouldSync && normalizeSignerName(sig.name) === targetNorm;
        if (direct || synced) {
          toUpload.push({
            slotKey: sanitizeRemoteKey(sig.id, 80),
            slotKind: 'approval',
            slotLabel: sig.label,
            signerName: sig.name,
            signerRole: sig.role,
            signerOrg: sig.organization,
          });
        }
      }
      const directConf =
        signatureTarget.kind === 'approval' && signatureTarget.id === CONFORMITY_SIGNATURE_ID;
      const syncedConf = shouldSync && normalizeSignerName(prevConformity.name) === targetNorm;
      if (directConf || syncedConf) {
        toUpload.push({
          slotKey: sanitizeRemoteKey(CONFORMITY_SIGNATURE_ID, 80),
          slotKind: 'conformity',
          slotLabel: prevConformity.label || 'Firma de Conformidad',
          signerName: prevConformity.name,
          signerRole: prevConformity.role,
          signerOrg: prevConformity.organization,
        });
      }

      updateState((prev) => {
        const curConformity = prev.minuta.conformitySignature ?? createDefaultConformitySignature();
        return {
          ...prev,
          minuta: {
            ...prev.minuta,
            attendees: prev.minuta.attendees.map((att) => {
              const direct = signatureTarget.kind === 'attendee' && att.id === signatureTarget.id;
              const synced = shouldSync && normalizeSignerName(att.name) === targetNorm;
              return direct || synced ? { ...att, signature: record } : att;
            }),
            signatures: prev.minuta.signatures.map((sig) => {
              const direct = signatureTarget.kind === 'approval' && sig.id === signatureTarget.id;
              const synced = shouldSync && normalizeSignerName(sig.name) === targetNorm;
              return direct || synced ? { ...sig, signature: record } : sig;
            }),
            conformitySignature:
              directConf || syncedConf ? { ...curConformity, signature: record } : curConformity,
          },
        };
      });

      if (remoteSigs.canWriteCloud && toUpload.length > 0) {
        void remoteSigs.syncBatchToCloud(
          toUpload.map((u) => ({ docTitle: CIERRE_DOC_TITLE, ...u, record }))
        );
      }
      setSignatureTarget(null);
    },
    [remoteSigs, signatureTarget, state.minuta.attendees, state.minuta.conformitySignature, state.minuta.signatures, updateState]
  );

  const handleClearSignatureTarget = useCallback(
    (syncMatchingName: boolean) => {
      if (!signatureTarget) return;
      const targetNorm = normalizeSignerName(signatureTarget.name);
      const shouldSync = syncMatchingName && Boolean(targetNorm);
      const toDelete: string[] = [];
      const curConf = state.minuta.conformitySignature ?? createDefaultConformitySignature();

      for (const att of state.minuta.attendees) {
        const direct = signatureTarget.kind === 'attendee' && att.id === signatureTarget.id;
        const synced = shouldSync && normalizeSignerName(att.name) === targetNorm;
        if (direct || synced) toDelete.push(sanitizeRemoteKey(att.id, 80));
      }
      for (const sig of state.minuta.signatures) {
        const direct = signatureTarget.kind === 'approval' && sig.id === signatureTarget.id;
        const synced = shouldSync && normalizeSignerName(sig.name) === targetNorm;
        if (direct || synced) toDelete.push(sanitizeRemoteKey(sig.id, 80));
      }
      const directConf =
        signatureTarget.kind === 'approval' && signatureTarget.id === CONFORMITY_SIGNATURE_ID;
      const syncedConf = shouldSync && normalizeSignerName(curConf.name) === targetNorm;
      if (directConf || syncedConf) toDelete.push(sanitizeRemoteKey(CONFORMITY_SIGNATURE_ID, 80));

      updateState((prev) => {
        const prevConformity = prev.minuta.conformitySignature ?? createDefaultConformitySignature();
        return {
          ...prev,
          minuta: {
            ...prev.minuta,
            attendees: prev.minuta.attendees.map((att) => {
              const direct = signatureTarget.kind === 'attendee' && att.id === signatureTarget.id;
              const synced = shouldSync && normalizeSignerName(att.name) === targetNorm;
              return direct || synced ? { ...att, signature: undefined } : att;
            }),
            signatures: prev.minuta.signatures.map((sig) => {
              const direct = signatureTarget.kind === 'approval' && sig.id === signatureTarget.id;
              const synced = shouldSync && normalizeSignerName(sig.name) === targetNorm;
              return direct || synced ? { ...sig, signature: undefined } : sig;
            }),
            conformitySignature:
              directConf || syncedConf
                ? { ...prevConformity, signature: undefined }
                : prevConformity,
          },
        };
      });
      if (remoteSigs.canWriteCloud) {
        toDelete.forEach((slotKey) => {
          void remoteSigs.removeSignatureFromCloud(slotKey);
        });
      }
      setSignatureTarget(null);
    },
    [remoteSigs, signatureTarget, state.minuta.attendees, state.minuta.conformitySignature, state.minuta.signatures, updateState]
  );

  const handleQuickClearApproval = useCallback(
    (slot: ControlledSignatureItem, index: number) => {
      const fullSlot =
        state.minuta.signatures.find((s) => s.id === slot.id) ?? state.minuta.signatures[index];
      if (!fullSlot) return;
      updateState((prev) => ({
        ...prev,
        minuta: {
          ...prev.minuta,
          signatures: prev.minuta.signatures.map((s) =>
            s.id === fullSlot.id ? { ...s, signature: undefined } : s
          ),
        },
      }));
      if (remoteSigs.canWriteCloud) {
        void remoteSigs.removeSignatureFromCloud(sanitizeRemoteKey(fullSlot.id, 80));
      }
    },
    [remoteSigs, state.minuta.signatures, updateState]
  );

  const handleClearConformitySignature = useCallback(() => {
    updateState((prev) => ({
      ...prev,
      minuta: {
        ...prev.minuta,
        conformitySignature: {
          ...(prev.minuta.conformitySignature ?? createDefaultConformitySignature()),
          signature: undefined,
        },
      },
    }));
    if (remoteSigs.canWriteCloud) {
      void remoteSigs.removeSignatureFromCloud(sanitizeRemoteKey(CONFORMITY_SIGNATURE_ID, 80));
    }
  }, [remoteSigs, updateState]);

  // Auto-open signature pad when arriving from a shared remote signing link (?signDoc=cierre_t2307&signSlot=...)
  useEffect(() => {
    if (deepLinkHandledRef.current) return;
    const link = readRemoteSignDeepLink();
    if (!link || link.docKey !== CIERRE_DOC_KEY) return;
    deepLinkHandledRef.current = true;
    if (!link.slotKey) return;
    const targetSlot = link.slotKey;
    clearRemoteSignSlotFromUrl();
    if (targetSlot === sanitizeRemoteKey(CONFORMITY_SIGNATURE_ID, 80)) {
      openConformitySignature('Firma de Conformidad — Minuta de Cierre T-23-07');
      return;
    }
    const att = state.minuta.attendees.find((a) => sanitizeRemoteKey(a.id, 80) === targetSlot);
    if (att) {
      openAttendeeSignature(att);
      return;
    }
    const sigIdx = state.minuta.signatures.findIndex(
      (s) => sanitizeRemoteKey(s.id, 80) === targetSlot
    );
    if (sigIdx >= 0) {
      openApprovalSignature(
        state.minuta.signatures[sigIdx],
        sigIdx,
        'Aprobación — Minuta de Cierre T-23-07'
      );
    }
  }, [openApprovalSignature, openAttendeeSignature, openConformitySignature, state.minuta.attendees, state.minuta.signatures]);

  const handleUpdateConformityField = useCallback(
    (field: 'name' | 'role' | 'organization', value: string) => {
      updateState((prev) => ({
        ...prev,
        minuta: {
          ...prev.minuta,
          conformitySignature: {
            ...(prev.minuta.conformitySignature ?? createDefaultConformitySignature()),
            [field]: value,
          },
        },
      }));
    },
    [updateState]
  );

  const attendeeSignedCount = useMemo(
    () => state.minuta.attendees.filter((a) => Boolean(a.signature?.dataUrl)).length,
    [state.minuta.attendees]
  );

  const approvalSignedCount = useMemo(
    () => state.minuta.signatures.filter((s) => Boolean(s.signature?.dataUrl)).length,
    [state.minuta.signatures]
  );

  const renderConformitySignatureBlock = (contextTitle: string, compact = false) => {
    const hasSig = Boolean(conformitySignature.signature?.dataUrl);
    return (
      <div
        className={`rounded border border-slate-300 border-l-4 border-l-[#0F375F] bg-slate-50/80 ${
          compact ? 'p-2.5 text-[10px]' : 'p-3.5 text-xs'
        } print:rounded-none`}
      >
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-1.5">
          <div className="flex items-center gap-2">
            <span
              className={`font-extrabold uppercase tracking-wider text-[#0F375F] ${
                compact ? 'text-[9.5px]' : 'text-[11px]'
              }`}
            >
              Firma de Conformidad
            </span>
            {hasSig ? (
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 text-[10px]">
                <Check className="h-3 w-3" /> Firmado conforme
              </span>
            ) : (
              <span className="text-[10px] font-medium text-amber-700 print:hidden">
                Pendiente de firma
              </span>
            )}
          </div>
          {hasSig && (
            <button
              type="button"
              onClick={handleClearConformitySignature}
              className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-slate-500 hover:bg-red-50 hover:text-red-600 print:hidden"
            >
              <Trash2 className="h-3 w-3" /> Limpiar
            </button>
          )}
        </div>

        <p
          className={`leading-relaxed text-slate-700 ${
            compact ? 'mb-2 text-[9px]' : 'mb-3 text-[11px]'
          }`}
        >
          <strong className="text-slate-900">Declaración de Conformidad: </strong>
          {T2307_CONFORMITY_DECLARATION}
        </p>

        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-12">
          <div className="space-y-1.5 sm:col-span-7">
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
              <div>
                <label className="block text-[9.5px] font-semibold uppercase tracking-wide text-slate-500">
                  Nombre y Apellido
                </label>
                {compact ? (
                  <p className="font-bold text-slate-900">{conformitySignature.name}</p>
                ) : (
                  <input
                    type="text"
                    value={conformitySignature.name}
                    onChange={(e) => handleUpdateConformityField('name', e.target.value)}
                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-900 focus:border-[#0F375F] focus:outline-none print:border-0 print:bg-transparent print:px-0"
                  />
                )}
              </div>
              <div>
                <label className="block text-[9.5px] font-semibold uppercase tracking-wide text-slate-500">
                  Cargo / Rol
                </label>
                {compact ? (
                  <p className="text-slate-700">{conformitySignature.role}</p>
                ) : (
                  <input
                    type="text"
                    value={conformitySignature.role}
                    onChange={(e) => handleUpdateConformityField('role', e.target.value)}
                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-800 focus:border-[#0F375F] focus:outline-none print:border-0 print:bg-transparent print:px-0"
                  />
                )}
              </div>
              <div>
                <label className="block text-[9.5px] font-semibold uppercase tracking-wide text-slate-500">
                  Organización
                </label>
                {compact ? (
                  <p className="text-slate-700">{conformitySignature.organization}</p>
                ) : (
                  <input
                    type="text"
                    value={conformitySignature.organization}
                    onChange={(e) => handleUpdateConformityField('organization', e.target.value)}
                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-800 focus:border-[#0F375F] focus:outline-none print:border-0 print:bg-transparent print:px-0"
                  />
                )}
              </div>
            </div>
            {hasSig && conformitySignature.signature?.signedAt && (
              <p className="font-mono text-[9.5px] text-emerald-700 print:text-slate-500">
                Fecha y hora de conformidad:{' '}
                {formatSignatureTimestamp(conformitySignature.signature.signedAt)}
              </p>
            )}
          </div>

          <div className="sm:col-span-5">
            <div className="flex flex-col items-center rounded border border-slate-300 bg-white px-3 py-2 text-center">
              <div
                className={`flex w-full items-center justify-center ${
                  compact ? 'h-12' : 'h-16'
                }`}
              >
                {hasSig && conformitySignature.signature ? (
                  <button
                    type="button"
                    onClick={() => openConformitySignature(contextTitle)}
                    title="Ver o actualizar firma de conformidad"
                    className="flex h-full w-full cursor-pointer items-center justify-center rounded transition-colors hover:bg-sky-50/70 print:pointer-events-none"
                  >
                    <img
                      src={conformitySignature.signature.dataUrl}
                      alt={`Firma de conformidad de ${conformitySignature.name}`}
                      className="max-h-full max-w-[92%] object-contain mix-blend-multiply"
                    />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => openConformitySignature(contextTitle)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-dashed border-[#0F375F]/50 bg-sky-50/40 px-3 py-1.5 text-[11px] font-semibold text-[#0F375F] transition-colors hover:border-[#0F375F] hover:bg-sky-50 print:hidden"
                  >
                    <PenTool className="h-3.5 w-3.5" />
                    Firmar conformidad
                  </button>
                )}
              </div>
              <div className="mt-1 flex w-full items-center justify-center gap-1.5 border-t border-slate-400 pt-1">
                <p className="text-[10px] font-bold uppercase tracking-wide text-slate-700">
                  Recibido / Aprobado Conforme
                </p>
                <button
                  type="button"
                  title="Enviar enlace / QR para firma de conformidad remota"
                  onClick={() =>
                    setShareTarget({
                      docKey: CIERRE_DOC_KEY,
                      docTitle: CIERRE_DOC_TITLE,
                      slotKey: CONFORMITY_SIGNATURE_ID,
                      slotLabel: conformitySignature.label || 'Firma de Conformidad',
                      signerName: conformitySignature.name,
                    })
                  }
                  className="cursor-pointer rounded p-0.5 text-slate-400 transition-colors hover:bg-sky-50 hover:text-[#0F375F] print:hidden"
                >
                  <Share2 className="h-3 w-3" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const reportageUrl = withBaseUrl(REPORTAJE_VIDEO_META.fileUrl);
  const reportagePosterUrl = withBaseUrl(REPORTAJE_VIDEO_META.posterUrl);
  const logoSrc = INSTITUTIONAL_META.officialLogoPath;

  const progressRatio = Math.max(0, Math.min(1, currentTime / Math.max(1, videoDuration)));

  const primaryPdfLabel =
    activeTab === 'minuta'
      ? 'Descargar Minuta PDF'
      : activeTab === 'checklist'
      ? 'Descargar Checklist PDF'
      : 'Descargar Informe PDF';

  const primaryDocxLabel =
    activeTab === 'minuta'
      ? 'Descargar Minuta Word'
      : activeTab === 'checklist'
      ? 'Descargar Checklist Word'
      : 'Descargar Informe Word';

  return (
    <div className="w-full max-w-[1320px] mx-auto px-4 sm:px-6 py-5 space-y-5 text-slate-900">
      {/* Institutional Header */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden print:hidden">
        <div className="bg-[#0F3D56] text-white px-5 py-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start sm:items-center gap-4 min-w-0">
            <div className="bg-white rounded-lg p-2 shrink-0 border border-white/20">
              <img
                src={logoSrc}
                alt={T2307_ASSET_SUMMARY.contractor}
                referrerPolicy="no-referrer"
                className="h-11 w-auto object-contain block"
              />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-sky-200 font-medium">
                {T2307_ASSET_SUMMARY.tankCode} · {T2307_ASSET_SUMMARY.plant} · {T2307_ASSET_SUMMARY.closureDateLabel}
              </p>
              <h1 className="text-lg sm:text-xl font-bold tracking-tight text-white text-balance">
                Cierre y Entrega — Tanque T-23-07
              </h1>
              <p className="text-xs text-slate-200 mt-0.5">
                {T2307_ASSET_SUMMARY.product} · {T2307_ASSET_SUMMARY.roofType} · {T2307_ASSET_SUMMARY.capacity}
                {activeUserName ? ` · Sesión: ${activeUserName}` : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {activeTab !== 'reportaje' ? (
              <>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-white/25 text-white hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Imprimir
                </button>
                <button
                  type="button"
                  onClick={() => void handleExportActiveDocx()}
                  disabled={exportingDocx || exportingPdf}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-white text-[#0F3D56] border border-white/30 hover:bg-sky-50 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {exportingDocx ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <FileText className="h-3.5 w-3.5" />
                  )}
                  {primaryDocxLabel}
                </button>
                <button
                  type="button"
                  onClick={() => void handleExportActivePdf()}
                  disabled={exportingPdf || exportingDocx}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#0284C7] text-white hover:bg-sky-500 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {exportingPdf ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  {primaryPdfLabel}
                </button>
              </>
            ) : (
              <a
                href={reportageUrl}
                download={REPORTAJE_VIDEO_META.downloadName}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#0284C7] text-white hover:bg-sky-500 transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                Descargar MP4 HD ({REPORTAJE_VIDEO_META.sizeLabel})
              </a>
            )}
          </div>
        </div>
        {exportError ? (
          <div className="px-5 py-2 bg-red-50 border-t border-red-200 text-xs text-red-800 flex items-center justify-between gap-2">
            <span>{exportError}</span>
            <button
              type="button"
              onClick={() => setExportError(null)}
              className="text-red-700 hover:text-red-900 font-semibold cursor-pointer"
            >
              Cerrar
            </button>
          </div>
        ) : null}

        {/* 4-Tab Navigation + Inline KPI summary */}
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto" role="tablist" aria-label="Secciones de cierre T23-07">
            {(
              [
                { id: 'minuta', label: 'Minuta de Cierre', icon: FileText },
                { id: 'checklist', label: `Checklist Entrega (${checklistSummary.total})`, icon: ClipboardCheck },
                { id: 'drenaje', label: 'Informe Drenaje Ø 6"', icon: Ruler },
                { id: 'reportaje', label: 'Video Reportaje HD', icon: Film },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-white text-[#0F3D56] shadow-sm font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 font-mono tabular-nums">
            <span>
              Drenaje: <strong className="text-emerald-700">{formatNumVe(metrics.afterIn, 2)}&quot; ({formatNumVe(metrics.afterMm, 1)} mm)</strong>
            </span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span>
              Checklist: <strong className="text-[#0F3D56]">{checklistSummary.ok}/{checklistSummary.total} conformes</strong>
            </span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span>
              Reportaje: <strong className="text-slate-800">7 cap. · {formatSecondsMmSs(REPORTAJE_VIDEO_META.durationSec)}</strong>
            </span>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* TAB 1: MINUTA DE CIERRE                                           */}
      {/* ================================================================= */}
      {activeTab === 'minuta' && (
        <section className="space-y-6 rounded-xl border border-slate-200 bg-white p-4 sm:p-6 print:border-0 print:p-0 print:rounded-none">
          {/* Compact utility bar above the controlled document sheet */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 print:hidden">
            <span className="font-medium text-slate-600">
              Formato oficial estructurado · Campos editables con guardado local automático
            </span>
            {confirmReset ? (
              <div className="flex items-center gap-2">
                <span className="text-xs text-amber-800">¿Restablecer borrador original?</span>
                <button
                  type="button"
                  onClick={handleReset}
                  className="cursor-pointer whitespace-nowrap rounded-md bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700"
                >
                  Confirmar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="cursor-pointer whitespace-nowrap rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Restablecer
              </button>
            )}
          </div>

          <ControlledDocHeader
            title={`MINUTA DE CIERRE Y ENTREGA — TANQUE ${T2307_ASSET_SUMMARY.tankCode}`}
            subtitle={
              <>
                Activo:{' '}
                <strong className="font-semibold text-slate-800">
                  Tanque {T2307_ASSET_SUMMARY.tankCode} ({T2307_ASSET_SUMMARY.product})
                </strong>{' '}
                | Fecha:{' '}
                <strong className="font-semibold text-slate-800">
                  {formatDateLongEsWithWeekday(state.minuta.dateYmd)}
                </strong>
              </>
            }
            documentCode={state.minuta.documentCode}
            onCodeChange={(value) =>
              updateState((s) => ({
                ...s,
                minuta: { ...s.minuta, documentCode: value },
              }))
            }
            revision={state.minuta.revision}
            onRevisionChange={(value) =>
              updateState((s) => ({
                ...s,
                minuta: { ...s.minuta, revision: value },
              }))
            }
            issueDateLabel={formatDateSlash(state.minuta.issueDateYmd || state.minuta.dateYmd)}
          />

          {/* 1. DATOS GENERALES Y RESUMEN EJECUTIVO */}
          <div className="space-y-4">
            <h4 className="border-b border-slate-300 pb-1 text-xs font-extrabold uppercase tracking-wider text-slate-900">
              1. DATOS GENERALES Y RESUMEN EJECUTIVO
            </h4>

            <div className="overflow-x-auto rounded border border-slate-300">
              <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                <tbody className="divide-y divide-slate-200">
                  <tr>
                    <th className="w-40 bg-slate-100 px-3 py-2 font-bold text-slate-800">
                      Empresa Ejecutora:
                    </th>
                    <td className="px-3 py-2 font-medium text-slate-900">
                      {INSTITUTIONAL_META.empresa}
                    </td>
                    <th className="w-40 border-l border-slate-200 bg-slate-100 px-3 py-2 font-bold text-slate-800">
                      Fecha de Cierre:
                    </th>
                    <td className="px-2 py-1 text-slate-900">
                      <input
                        type="date"
                        aria-label="Fecha de cierre"
                        value={state.minuta.dateYmd}
                        onChange={(e) =>
                          updateState((s) => ({
                            ...s,
                            minuta: {
                              ...s.minuta,
                              dateYmd: e.target.value,
                              issueDateYmd: e.target.value,
                            },
                          }))
                        }
                        className="w-full rounded border border-transparent px-1.5 py-1 font-mono text-xs text-slate-900 hover:border-slate-200 focus:border-slate-400 focus:outline-none"
                      />
                    </td>
                  </tr>
                  <tr>
                    <th className="bg-slate-100 px-3 py-2 font-bold text-slate-800">
                      Instalación / Área:
                    </th>
                    <td className="px-2 py-1 text-slate-900">
                      <input
                        type="text"
                        aria-label="Instalación o área"
                        value={state.minuta.location}
                        onChange={(e) =>
                          updateState((s) => ({
                            ...s,
                            minuta: { ...s.minuta, location: e.target.value },
                          }))
                        }
                        className="w-full rounded border border-transparent px-1.5 py-1 text-xs text-slate-900 hover:border-slate-200 focus:border-slate-400 focus:outline-none"
                      />
                    </td>
                    <th className="border-l border-slate-200 bg-slate-100 px-3 py-2 font-bold text-slate-800">
                      Ing. Residente:
                    </th>
                    <td className="px-2 py-1 text-slate-900">
                      <input
                        type="text"
                        aria-label="Ingeniero residente"
                        value={state.minuta.residentEngineer}
                        onChange={(e) =>
                          updateState((s) => ({
                            ...s,
                            minuta: { ...s.minuta, residentEngineer: e.target.value },
                          }))
                        }
                        className="w-full rounded border border-transparent px-1.5 py-1 text-xs text-slate-900 hover:border-slate-200 focus:border-slate-400 focus:outline-none"
                      />
                    </td>
                  </tr>
                  <tr>
                    <th className="bg-slate-100 px-3 py-2 font-bold text-slate-800">
                      Gerencia Operaciones:
                    </th>
                    <td className="px-2 py-1 text-slate-900">
                      <input
                        type="text"
                        aria-label="Gerencia de operaciones"
                        value={state.minuta.operationsManager}
                        onChange={(e) =>
                          updateState((s) => ({
                            ...s,
                            minuta: { ...s.minuta, operationsManager: e.target.value },
                          }))
                        }
                        className="w-full rounded border border-transparent px-1.5 py-1 text-xs text-slate-900 hover:border-slate-200 focus:border-slate-400 focus:outline-none"
                      />
                    </td>
                    <th className="border-l border-slate-200 bg-slate-100 px-3 py-2 font-bold text-slate-800">
                      Planificación / SIHO:
                    </th>
                    <td className="px-2 py-1 text-slate-900">
                      <input
                        type="text"
                        aria-label="Planificación y SIHO"
                        value={state.minuta.planningSiho}
                        onChange={(e) =>
                          updateState((s) => ({
                            ...s,
                            minuta: { ...s.minuta, planningSiho: e.target.value },
                          }))
                        }
                        className="w-full rounded border border-transparent px-1.5 py-1 text-xs text-slate-900 hover:border-slate-200 focus:border-slate-400 focus:outline-none"
                      />
                    </td>
                  </tr>
                  <tr>
                    <th className="bg-slate-100 px-3 py-2 font-bold text-slate-800">
                      Proceso / Área:
                    </th>
                    <td className="px-2 py-1 text-slate-900">
                      <input
                        type="text"
                        aria-label="Proceso o área"
                        value={state.minuta.processArea}
                        onChange={(e) =>
                          updateState((s) => ({
                            ...s,
                            minuta: { ...s.minuta, processArea: e.target.value },
                          }))
                        }
                        className="w-full rounded border border-transparent px-1.5 py-1 text-xs text-slate-900 hover:border-slate-200 focus:border-slate-400 focus:outline-none"
                      />
                    </td>
                    <th className="border-l border-slate-200 bg-slate-100 px-3 py-2 font-bold text-slate-800">
                      Estado del Registro:
                    </th>
                    <td className="px-2 py-1 text-slate-900">
                      <select
                        aria-label="Estado del registro"
                        value={state.minuta.documentStatus}
                        onChange={(e) =>
                          updateState((s) => ({
                            ...s,
                            minuta: { ...s.minuta, documentStatus: e.target.value },
                          }))
                        }
                        className="w-full rounded border border-transparent bg-white px-1.5 py-1 text-xs font-semibold text-emerald-800 hover:border-slate-200 focus:border-slate-400 focus:outline-none"
                      >
                        <option value="Vigente">Vigente</option>
                        <option value="En revisión">En revisión</option>
                        <option value="Emitido para firma">Emitido para firma</option>
                        <option value="Aprobado">Aprobado</option>
                      </select>
                    </td>
                  </tr>
                  <tr>
                    <th className="bg-slate-100 px-3 py-2 font-bold text-slate-800">
                      Activo / Tanque:
                    </th>
                    <td className="px-3 py-2 text-slate-900">{state.minuta.tankCode}</td>
                    <th className="border-l border-slate-200 bg-slate-100 px-3 py-2 font-bold text-slate-800">
                      Referencia / Contrato:
                    </th>
                    <td className="px-2 py-1 text-slate-900">
                      <input
                        type="text"
                        aria-label="Referencia o contrato"
                        value={state.minuta.contractRef}
                        onChange={(e) =>
                          updateState((s) => ({
                            ...s,
                            minuta: { ...s.minuta, contractRef: e.target.value },
                          }))
                        }
                        className="w-full rounded border border-transparent px-1.5 py-1 text-xs text-slate-900 hover:border-slate-200 focus:border-slate-400 focus:outline-none"
                      />
                    </td>
                  </tr>
                  <tr>
                    <th className="bg-slate-100 px-3 py-2 font-bold text-slate-800">Asunto:</th>
                    <td colSpan={3} className="px-2 py-1 font-semibold text-slate-900">
                      <input
                        type="text"
                        aria-label="Asunto de la minuta"
                        value={state.minuta.subject}
                        onChange={(e) =>
                          updateState((s) => ({
                            ...s,
                            minuta: { ...s.minuta, subject: e.target.value },
                          }))
                        }
                        className="w-full rounded border border-transparent px-1.5 py-1 text-xs font-semibold text-slate-900 hover:border-slate-200 focus:border-slate-400 focus:outline-none"
                      />
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-950">Síntesis Ejecutiva:</label>
              <textarea
                rows={3}
                value={state.minuta.executiveSummary}
                onChange={(e) =>
                  updateState((s) => ({
                    ...s,
                    minuta: { ...s.minuta, executiveSummary: e.target.value },
                  }))
                }
                className="w-full rounded border border-slate-200 bg-white px-3 py-2 text-xs leading-relaxed text-slate-800 focus:border-slate-400 focus:outline-none"
              />
            </div>

            {/* 3-Column KPI Highlight Strip matching Official Daily Report */}
            <div className="grid grid-cols-1 divide-y divide-slate-300 overflow-hidden rounded border border-slate-300 bg-slate-50 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
              <div className="px-4 py-3 text-center">
                <div className="text-lg font-extrabold text-emerald-700 tabular-nums">Cerrado</div>
                <div className="mt-0.5 text-xs font-bold text-slate-800">
                  Tanque T-23-07 (2 Manholes)
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  MH-1 (42 esp.) y MH-2 (22 esp.) · 0 incidentes
                </div>
              </div>
              <div className="px-4 py-3 text-center">
                <div className="text-lg font-extrabold text-emerald-700 tabular-nums">
                  {formatNumVe(metrics.afterIn, 2)}&quot;
                </div>
                <div className="mt-0.5 text-xs font-bold text-slate-800">
                  Drenaje de Fondo Ø 6&quot; ({formatNumVe(metrics.afterMm, 1)} mm)
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  Antes {formatNumVe(metrics.beforeIn, 2)}&quot; · h = {formatNumVe(metrics.hdAfter, 2)}·D · Cortina{' '}
                  {formatNumVe(metrics.areaRatioAfter, 2)}× A tubo
                </div>
              </div>
              <div className="px-4 py-3 text-center">
                <div className="text-lg font-extrabold text-slate-900 tabular-nums">
                  {checklistSummary.ok} / {checklistSummary.total}
                </div>
                <div className="mt-0.5 text-xs font-bold text-slate-800">
                  Checklist de Entrega T23-07
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  {checklistSummary.ok} conformes · {checklistSummary.pending} pendiente(s)
                </div>
              </div>
            </div>
          </div>

          {/* 2. PARTICIPANTES Y REPRESENTACIÓN */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-300 pb-1">
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                  2. PARTICIPANTES Y REPRESENTACIÓN
                </h4>
                <span className="text-[11px] font-semibold text-slate-500 print:hidden">
                  · {attendeeSignedCount}/{state.minuta.attendees.length} firmas registradas
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 print:hidden">
                <button
                  type="button"
                  onClick={() => {
                    const nextPending =
                      state.minuta.attendees.find((a) => !a.signature?.dataUrl) ??
                      state.minuta.attendees[0];
                    if (nextPending) openAttendeeSignature(nextPending);
                  }}
                  className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded border border-[#0F375F]/40 bg-sky-50/70 px-2.5 py-1 text-[11px] font-semibold text-[#0F375F] hover:bg-sky-100"
                >
                  <PenTool className="h-3.5 w-3.5" />
                  Firmar en pantalla
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateState((s) => ({
                      ...s,
                      minuta: {
                        ...s.minuta,
                        attendees: [
                          ...s.minuta.attendees,
                          {
                            id: `att-${Date.now()}`,
                            name: '',
                            role: '',
                            organization: '',
                            attendance: 'Presencial',
                          },
                        ],
                      },
                    }))
                  }
                  className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded border border-slate-300 px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Agregar participante
                </button>
              </div>
            </div>
            <div className="overflow-x-auto rounded border border-slate-300">
              <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-neutral-900 text-[11px] font-bold text-white">
                    <th className="border-r border-neutral-700 px-3 py-2.5">Nombre</th>
                    <th className="border-r border-neutral-700 px-3 py-2.5">Cargo / Rol</th>
                    <th className="border-r border-neutral-700 px-3 py-2.5">Organización</th>
                    <th className="w-52 border-r border-neutral-700 px-3 py-2.5 text-center print:border-r-0">
                      Firma
                    </th>
                    <th className="w-10 px-2 py-2.5 print:hidden" aria-label="Quitar" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {state.minuta.attendees.map((att) => (
                    <tr key={att.id} className="hover:bg-slate-50/70">
                      <td className="border-r border-slate-200 p-1.5">
                        <input
                          type="text"
                          value={att.name}
                          placeholder="Nombre completo"
                          onChange={(e) =>
                            updateState((s) => ({
                              ...s,
                              minuta: {
                                ...s.minuta,
                                attendees: s.minuta.attendees.map((a) =>
                                  a.id === att.id ? { ...a, name: e.target.value } : a
                                ),
                              },
                            }))
                          }
                          className="w-full rounded border border-transparent px-2 py-1 font-semibold text-slate-900 hover:border-slate-200 focus:border-slate-400 focus:outline-none"
                        />
                      </td>
                      <td className="border-r border-slate-200 p-1.5">
                        <input
                          type="text"
                          value={att.role}
                          placeholder="Cargo"
                          onChange={(e) =>
                            updateState((s) => ({
                              ...s,
                              minuta: {
                                ...s.minuta,
                                attendees: s.minuta.attendees.map((a) =>
                                  a.id === att.id ? { ...a, role: e.target.value } : a
                                ),
                              },
                            }))
                          }
                          className="w-full rounded border border-transparent px-2 py-1 text-slate-800 hover:border-slate-200 focus:border-slate-400 focus:outline-none"
                        />
                      </td>
                      <td className="border-r border-slate-200 p-1.5">
                        <input
                          type="text"
                          value={att.organization}
                          placeholder="Empresa / Ente"
                          onChange={(e) =>
                            updateState((s) => ({
                              ...s,
                              minuta: {
                                ...s.minuta,
                                attendees: s.minuta.attendees.map((a) =>
                                  a.id === att.id ? { ...a, organization: e.target.value } : a
                                ),
                              },
                            }))
                          }
                          className="w-full rounded border border-transparent px-2 py-1 text-slate-800 hover:border-slate-200 focus:border-slate-400 focus:outline-none"
                        />
                      </td>
                      <td
                        className="relative border-r border-slate-200 px-2.5 pb-1.5 pt-1 align-bottom print:border-r-0"
                        aria-label={`Espacio para firma de ${att.name || 'participante'}`}
                      >
                        {att.signature?.dataUrl ? (
                          <div className="relative flex min-h-[46px] flex-col justify-end border-b border-slate-400 pb-0.5">
                            <button
                              type="button"
                              title="Ver o actualizar firma"
                              onClick={() => openAttendeeSignature(att)}
                              className="flex h-10 w-full cursor-pointer items-center justify-center rounded transition-colors hover:bg-sky-50/70 print:pointer-events-none"
                            >
                              <img
                                src={att.signature.dataUrl}
                                alt={`Firma de ${att.name || 'participante'}`}
                                className="max-h-9 max-w-[92%] object-contain mix-blend-multiply"
                              />
                            </button>
                            <span className="text-center font-mono text-[8.5px] leading-none text-emerald-700 print:text-slate-500">
                              {formatSignatureTimestamp(att.signature.signedAt)}
                            </span>
                            <button
                              type="button"
                              aria-label={`Borrar firma de ${att.name || 'participante'}`}
                              onClick={() => {
                                updateState((s) => ({
                                  ...s,
                                  minuta: {
                                    ...s.minuta,
                                    attendees: s.minuta.attendees.map((a) =>
                                      a.id === att.id ? { ...a, signature: undefined } : a
                                    ),
                                  },
                                }));
                                if (remoteSigs.canWriteCloud) {
                                  void remoteSigs.removeSignatureFromCloud(
                                    sanitizeRemoteKey(att.id, 80)
                                  );
                                }
                              }}
                              className="absolute right-0 top-0 cursor-pointer rounded p-0.5 text-slate-400 hover:bg-red-50 hover:text-red-600 print:hidden"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openAttendeeSignature(att)}
                            className="group flex min-h-[44px] w-full cursor-pointer items-end justify-center border-b border-slate-400 pb-1.5 transition-colors hover:border-[#0F375F] hover:bg-sky-50/50 print:pointer-events-none print:hover:bg-transparent"
                          >
                            <span className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10.5px] font-semibold text-slate-500 group-hover:text-[#0F375F] print:hidden">
                              <PenTool className="h-3 w-3" />
                              Firmar aquí
                            </span>
                          </button>
                        )}
                      </td>
                      <td className="p-1.5 text-center print:hidden">
                        <div className="flex items-center justify-center gap-0.5">
                          <button
                            type="button"
                            title="Enviar enlace / QR para firma remota"
                            aria-label={`Compartir enlace de firma para ${att.name || 'participante'}`}
                            onClick={() =>
                              setShareTarget({
                                docKey: CIERRE_DOC_KEY,
                                docTitle: CIERRE_DOC_TITLE,
                                slotKey: att.id,
                                slotLabel: 'Participante',
                                signerName: att.name,
                              })
                            }
                            className="cursor-pointer rounded p-1 text-slate-400 hover:bg-sky-50 hover:text-[#0F375F]"
                          >
                            <Share2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Eliminar ${att.name || 'participante'}`}
                            onClick={() =>
                              updateState((s) => ({
                                ...s,
                                minuta: {
                                  ...s.minuta,
                                  attendees: s.minuta.attendees.filter((a) => a.id !== att.id),
                                },
                              }))
                            }
                            className="cursor-pointer rounded p-1 text-slate-400 hover:text-red-600"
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

          {/* 3. AGENDA TRATADA */}
          <div className="space-y-3">
            <h4 className="border-b border-slate-300 pb-1 text-xs font-extrabold uppercase tracking-wider text-slate-900">
              3. AGENDA TRATADA
            </h4>
            <div className="overflow-x-auto rounded border border-slate-300">
              <table className="w-full min-w-[520px] border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-sky-950 text-[11px] font-bold text-white">
                    <th className="w-14 border-r border-sky-800 px-3 py-2 text-center">N°</th>
                    <th className="px-3 py-2">Punto de Agenda</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {state.minuta.agenda.map((point, idx) => (
                    <tr key={idx}>
                      <td className="border-r border-slate-200 px-3 py-2 text-center font-mono font-bold text-slate-800 tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </td>
                      <td className="p-1.5">
                        <input
                          type="text"
                          aria-label={`Punto de agenda ${idx + 1}`}
                          value={point}
                          onChange={(e) =>
                            updateState((s) => ({
                              ...s,
                              minuta: {
                                ...s.minuta,
                                agenda: s.minuta.agenda.map((item, i) =>
                                  i === idx ? e.target.value : item
                                ),
                              },
                            }))
                          }
                          className="w-full rounded border border-transparent px-2 py-1 text-xs leading-relaxed text-slate-800 hover:border-slate-200 focus:border-slate-400 focus:outline-none"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* 4. DESARROLLO TÉCNICO DE LA JORNADA */}
          <div className="space-y-3">
            <h4 className="border-b border-slate-300 pb-1 text-xs font-extrabold uppercase tracking-wider text-slate-900">
              4. DESARROLLO TÉCNICO DE LA JORNADA
            </h4>
            <div className="divide-y divide-slate-300 overflow-hidden rounded border border-slate-300 bg-white">
              {state.minuta.sections.map((sec) => (
                <div key={sec.id}>
                  <div className="border-b border-slate-200 bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-900">
                    {sec.title}
                  </div>
                  <div className="p-2">
                    <textarea
                      rows={4}
                      aria-label={sec.title}
                      value={sec.body}
                      onChange={(e) =>
                        updateState((s) => ({
                          ...s,
                          minuta: {
                            ...s.minuta,
                            sections: s.minuta.sections.map((item) =>
                              item.id === sec.id ? { ...item, body: e.target.value } : item
                            ),
                          },
                        }))
                      }
                      className="w-full rounded border border-transparent bg-white px-2 py-1 text-xs leading-relaxed text-slate-800 hover:border-slate-200 focus:border-slate-400 focus:outline-none"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 5. ACUERDOS Y COMPROMISOS */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-300 pb-1">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                5. ACUERDOS Y COMPROMISOS
              </h4>
              <button
                type="button"
                onClick={() =>
                  updateState((s) => {
                    const nextNum = String(s.minuta.commitments.length + 1).padStart(2, '0');
                    return {
                      ...s,
                      minuta: {
                        ...s.minuta,
                        commitments: [
                          ...s.minuta.commitments,
                          {
                            id: `com-${Date.now()}`,
                            code: `AC-${nextNum}`,
                            description: '',
                            responsible: '',
                            dueDate: 'Enero 2027',
                            status: 'Pendiente',
                          },
                        ],
                      },
                    };
                  })
                }
                className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded border border-slate-300 px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Agregar acuerdo
              </button>
            </div>
            <div className="overflow-x-auto rounded border border-slate-300">
              <table className="w-full min-w-[700px] border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-neutral-900 text-[11px] font-bold text-white">
                    <th className="w-20 border-r border-neutral-700 px-3 py-2.5 text-center">Cód.</th>
                    <th className="border-r border-neutral-700 px-3 py-2.5">Acuerdo / Acción</th>
                    <th className="w-48 border-r border-neutral-700 px-3 py-2.5">Responsable</th>
                    <th className="w-32 border-r border-neutral-700 px-3 py-2.5 text-center">Plazo</th>
                    <th className="w-36 border-r border-neutral-700 px-3 py-2.5 text-center">Estado</th>
                    <th className="w-10 px-2 py-2.5" aria-label="Quitar" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {state.minuta.commitments.map((com) => (
                    <tr key={com.id} className="align-top hover:bg-slate-50/70">
                      <td className="border-r border-slate-200 px-3 py-2.5 text-center font-mono font-bold text-slate-900 tabular-nums">
                        {com.code}
                      </td>
                      <td className="border-r border-slate-200 p-1.5">
                        <textarea
                          rows={2}
                          value={com.description}
                          placeholder="Descripción del acuerdo"
                          onChange={(e) =>
                            updateState((s) => ({
                              ...s,
                              minuta: {
                                ...s.minuta,
                                commitments: s.minuta.commitments.map((c) =>
                                  c.id === com.id ? { ...c, description: e.target.value } : c
                                ),
                              },
                            }))
                          }
                          className="w-full rounded border border-transparent px-2 py-1 text-xs leading-snug text-slate-800 hover:border-slate-200 focus:border-slate-400 focus:outline-none"
                        />
                      </td>
                      <td className="border-r border-slate-200 p-1.5">
                        <input
                          type="text"
                          value={com.responsible}
                          onChange={(e) =>
                            updateState((s) => ({
                              ...s,
                              minuta: {
                                ...s.minuta,
                                commitments: s.minuta.commitments.map((c) =>
                                  c.id === com.id ? { ...c, responsible: e.target.value } : c
                                ),
                              },
                            }))
                          }
                          className="w-full rounded border border-transparent px-2 py-1 text-xs text-slate-800 hover:border-slate-200 focus:border-slate-400 focus:outline-none"
                        />
                      </td>
                      <td className="border-r border-slate-200 p-1.5">
                        <input
                          type="text"
                          value={com.dueDate}
                          onChange={(e) =>
                            updateState((s) => ({
                              ...s,
                              minuta: {
                                ...s.minuta,
                                commitments: s.minuta.commitments.map((c) =>
                                  c.id === com.id ? { ...c, dueDate: e.target.value } : c
                                ),
                              },
                            }))
                          }
                          className="w-full rounded border border-transparent px-2 py-1 text-center font-mono text-xs text-slate-800 hover:border-slate-200 focus:border-slate-400 focus:outline-none"
                        />
                      </td>
                      <td className="border-r border-slate-200 p-1.5">
                        <select
                          value={com.status}
                          onChange={(e) =>
                            updateState((s) => ({
                              ...s,
                              minuta: {
                                ...s.minuta,
                                commitments: s.minuta.commitments.map((c) =>
                                  c.id === com.id ? { ...c, status: e.target.value as CommitmentStatus } : c
                                ),
                              },
                            }))
                          }
                          className={`w-full rounded border px-2 py-1 text-xs font-semibold focus:outline-none ${commitmentStatusClass(com.status)}`}
                        >
                          {COMMITMENT_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="p-1.5 text-center">
                        <button
                          type="button"
                          aria-label={`Eliminar acuerdo ${com.code}`}
                          onClick={() =>
                            updateState((s) => ({
                              ...s,
                              minuta: {
                                ...s.minuta,
                                commitments: s.minuta.commitments.filter((c) => c.id !== com.id),
                              },
                            }))
                          }
                          className="cursor-pointer rounded p-1 text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Amber Callout Box matching Official Daily Report */}
            <div className="rounded border border-amber-600 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-950">
              <label className="mb-1 block font-bold text-amber-900">
                Observaciones Generales y Cierre:
              </label>
              <textarea
                rows={3}
                value={state.minuta.generalRemarks}
                onChange={(e) =>
                  updateState((s) => ({
                    ...s,
                    minuta: { ...s.minuta, generalRemarks: e.target.value },
                  }))
                }
                className="w-full rounded border border-amber-300/70 bg-amber-50/60 px-2 py-1 text-xs leading-relaxed text-amber-950 focus:border-amber-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {/* 6. ANEXO: REGISTRO FOTOGRÁFICO — INSPECCIÓN INTERNA DE CIERRE (FIG-16 A FIG-20) */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-300 pb-1">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                6. ANEXO: REGISTRO FOTOGRÁFICO — INSPECCIÓN INTERNA DE CIERRE (FIG-16 A FIG-20)
              </h4>
              <span className="text-[11px] text-slate-500">
                Inspección conjunta con Ing. Gustavo Fajardo · Incluidas en PDF y Word
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {CIERRE_INTERIOR_CLOSURE_PHOTOS.map((photo) => {
                const url = withBaseUrl(photo.imageUrl);
                const failed = Boolean(failedImages[photo.id]);
                return (
                  <button
                    key={photo.id}
                    type="button"
                    onClick={() => setLightboxPhoto(photo)}
                    className="group flex cursor-pointer flex-col overflow-hidden rounded border border-slate-300 bg-white text-left transition-colors hover:border-slate-500"
                  >
                    <div className="flex aspect-[3/4] w-full items-center justify-center overflow-hidden border-b border-slate-200 bg-slate-900">
                      {failed ? (
                        <div className="px-3 text-center text-xs text-slate-300">{photo.title}</div>
                      ) : (
                        <img
                          src={url}
                          alt={photo.title}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          onError={() => markImageFailed(photo.id)}
                          className="h-full w-full object-contain transition-transform duration-200 group-hover:scale-[1.02]"
                        />
                      )}
                    </div>
                    <div className="flex-1 space-y-1 bg-slate-50/70 p-2.5">
                      <p className="font-mono text-[11px] text-slate-500">
                        {photo.code} · {photo.stage}
                      </p>
                      <p className="text-xs font-bold leading-snug text-slate-900">{photo.title}</p>
                      <p className="line-clamp-2 text-[11px] leading-relaxed text-slate-600">{photo.caption}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 7. ANEXO: PLANOS DE ESPECIFICACIÓN TÉCNICA DE TORNILLERÍA (B7/2H) */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-300 pb-1">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                7. ANEXO: PLANOS DE ESPECIFICACIÓN TÉCNICA DE TORNILLERÍA (B7/2H)
              </h4>
              <span className="text-[11px] text-slate-500">
                Incluidos en PDF y Word · clic para ampliar
              </span>
            </div>
            <div className="grid grid-cols-1 divide-y divide-slate-300 overflow-hidden rounded border border-slate-300 bg-white md:grid-cols-2 md:divide-x md:divide-y-0">
              {CIERRE_STUD_SPEC_DRAWINGS.map((drawing) => {
                const url = withBaseUrl(drawing.imageUrl);
                const failed = Boolean(failedImages[drawing.id]);
                return (
                  <button
                    key={drawing.id}
                    type="button"
                    onClick={() => setLightboxPhoto(drawing)}
                    className="group flex cursor-pointer flex-col bg-white text-left transition-colors hover:bg-slate-50/60"
                  >
                    <div className="flex aspect-[4/3] w-full items-center justify-center overflow-hidden border-b border-slate-200 bg-white p-2">
                      {failed ? (
                        <div className="px-3 text-center text-xs text-slate-500">{drawing.title}</div>
                      ) : (
                        <img
                          src={url}
                          alt={drawing.title}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          onError={() => markImageFailed(drawing.id)}
                          className="h-full w-full object-contain transition-transform duration-200 group-hover:scale-[1.01]"
                        />
                      )}
                    </div>
                    <div className="space-y-1 bg-slate-50/70 p-3">
                      <p className="font-mono text-[11px] text-slate-500">
                        {drawing.code} · {drawing.id === 'ph-18' ? 'Req. ILE-00308 · Manhole 2' : 'Bridas / Manholes'}
                      </p>
                      <p className="text-xs font-bold leading-snug text-slate-950">{drawing.title}</p>
                      <p className="line-clamp-2 text-[11px] leading-relaxed text-slate-600">{drawing.caption}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 8. ANEXO: TESTIGOS FOTOGRÁFICOS DEL CHECKLIST DE ENTREGA (T-23-07) */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-300 pb-1">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                8. ANEXO: TESTIGOS FOTOGRÁFICOS DEL CHECKLIST DE ENTREGA (T-23-07)
              </h4>
              <span className="text-[11px] text-slate-500">
                Sincronizados desde el Checklist · Incluidos en PDF y Word
              </span>
            </div>
            <div className="space-y-4">
              {CHECKLIST_PHOTO_GROUPS.map((group) => {
                const groupPhotos = [
                  ...CHECKLIST_VERIFIED_PHOTOS.filter((p) => p.group === group.key),
                  ...(state.checklistPhotos ?? [])
                    .filter((p) => p.group === group.key)
                    .map(checklistUploadedToFieldPhoto),
                ];
                return (
                  <div
                    key={group.key}
                    className="overflow-hidden rounded border border-slate-300 bg-white"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-100 px-3 py-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h5 className="text-xs font-bold text-slate-900">
                            {group.number} {group.title}
                          </h5>
                          <span className="text-[11px] text-slate-500">{group.checklistRef}</span>
                          <span
                            className={`text-[11px] font-semibold ${
                              groupPhotos.length > 0 ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {groupPhotos.length > 0
                              ? `· ${groupPhotos.length} foto(s)`
                              : '· Pendiente de foto'}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-600">{group.description}</p>
                      </div>
                    </div>
                    <div className="space-y-2.5 p-3">
                      {groupPhotos.length > 0 ? (
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                          {groupPhotos.map((photo) => {
                            const url = resolvePhotoSrc(photo.imageUrl);
                            const failed = Boolean(failedImages[photo.id]);
                            return (
                              <button
                                key={photo.id}
                                type="button"
                                onClick={() =>
                                  setLightboxPhoto({
                                    id: photo.id,
                                    code: photo.code,
                                    stage:
                                      photo.group === 'manholes'
                                        ? 'Manholes'
                                        : 'Bridas y Válvulas',
                                    title: photo.title,
                                    caption: photo.caption,
                                    imageUrl: photo.imageUrl,
                                    width: photo.width,
                                    height: photo.height,
                                  })
                                }
                                className="group flex cursor-pointer flex-col overflow-hidden rounded border border-slate-300 bg-white text-left transition-colors hover:border-slate-500"
                              >
                                <div className="flex aspect-[3/4] w-full items-center justify-center overflow-hidden border-b border-slate-200 bg-slate-900">
                                  {failed ? (
                                    <div className="px-2 text-center text-[11px] text-slate-300">
                                      {photo.code}
                                    </div>
                                  ) : (
                                    <img
                                      src={url}
                                      alt={photo.title}
                                      loading="lazy"
                                      referrerPolicy="no-referrer"
                                      onError={() => markImageFailed(photo.id)}
                                      className="h-full w-full object-contain transition-transform duration-200 group-hover:scale-[1.02]"
                                    />
                                  )}
                                </div>
                                <div className="flex-1 space-y-0.5 bg-slate-50/70 p-2">
                                  <p className="font-mono text-[10px] font-semibold text-slate-500">
                                    {photo.code} · {photo.dateLabel}
                                  </p>
                                  <p className="line-clamp-2 text-[11px] font-bold leading-snug text-slate-900">
                                    {photo.title}
                                  </p>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="rounded border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-xs text-slate-600">
                          <span className="font-semibold text-slate-800">
                            Pendiente de carga:{' '}
                          </span>
                          {group.pendingNote}
                        </div>
                      )}
                      {groupPhotos.length > 0 && group.extraPendingNote && (
                        <div className="rounded border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                          {group.extraPendingNote}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 9. CONTROL DE APROBACIÓN Y FIRMAS */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-300 pb-1">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                9. CONTROL DE APROBACIÓN Y FIRMAS
              </h4>
              <span className="text-[11px] font-semibold text-slate-500 print:hidden">
                {approvalSignedCount}/{state.minuta.signatures.length} firmas registradas · Toque cada recuadro para firmar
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
                setShareTarget({ docKey: CIERRE_DOC_KEY, docTitle: CIERRE_DOC_TITLE })
              }
              onUploadLocalPending={() => void handleUploadLocalPending()}
            />
            <ControlledSignatureStrip
              signatures={state.minuta.signatures}
              remoteSyncedIds={remoteSyncedIds}
              onSignClick={(slot, idx) =>
                openApprovalSignature(slot, idx, 'Aprobación — Minuta de Cierre T-23-07')
              }
              onClearClick={handleQuickClearApproval}
              onShareClick={(slot) =>
                setShareTarget({
                  docKey: CIERRE_DOC_KEY,
                  docTitle: CIERRE_DOC_TITLE,
                  slotKey: slot.id,
                  slotLabel: slot.label,
                  signerName: slot.name,
                })
              }
            />
            {renderConformitySignatureBlock('Firma de Conformidad — Minuta de Cierre T-23-07')}
          </div>
        </section>
      )}

      {/* ================================================================= */}
      {/* TAB 2: CHECKLIST DE ENTREGA (15 PUNTOS)                           */}
      {/* ================================================================= */}
      {activeTab === 'checklist' && (
        <section className="space-y-6 rounded-xl border border-slate-200 bg-white p-4 sm:p-6 print:border-0 print:p-0 print:rounded-none">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 print:hidden">
            <span className="font-medium text-slate-600">
              Formato oficial estructurado · {checklistSummary.total} puntos editables con guardado local automático
            </span>
            <button
              type="button"
              onClick={() => setShowChecklistPreview(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              <Eye className="h-3.5 w-3.5" />
              Vista previa imprimible
            </button>
          </div>

          <ControlledDocHeader
            title={`CHECKLIST DE ENTREGA — TANQUE ${T2307_ASSET_SUMMARY.tankCode} (${checklistSummary.total} PUNTOS)`}
            subtitle={
              <>
                Activo:{' '}
                <strong className="font-semibold text-slate-800">
                  Tanque {T2307_ASSET_SUMMARY.tankCode} ({T2307_ASSET_SUMMARY.product})
                </strong>{' '}
                | Fecha:{' '}
                <strong className="font-semibold text-slate-800">
                  {formatDateLongEsWithWeekday(state.minuta.dateYmd)}
                </strong>
              </>
            }
            documentCode={CHECKLIST_T2307_DOC_CODE}
            revision={state.minuta.revision}
            issueDateLabel={formatDateSlash(state.minuta.issueDateYmd || state.minuta.dateYmd)}
          />

          {/* 1. DATOS GENERALES Y RESUMEN DE VERIFICACIÓN */}
          <div className="space-y-4">
            <h4 className="border-b border-slate-300 pb-1 text-xs font-extrabold uppercase tracking-wider text-slate-900">
              1. DATOS GENERALES Y RESUMEN DE VERIFICACIÓN
            </h4>

            <div className="overflow-x-auto rounded border border-slate-300">
              <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                <tbody className="divide-y divide-slate-200">
                  <tr>
                    <th className="w-40 bg-slate-100 px-3 py-2 font-bold text-slate-800">
                      Empresa Ejecutora:
                    </th>
                    <td className="px-3 py-2 font-medium text-slate-900">
                      {INSTITUTIONAL_META.empresa}
                    </td>
                    <th className="w-40 border-l border-slate-200 bg-slate-100 px-3 py-2 font-bold text-slate-800">
                      Fecha de Cierre:
                    </th>
                    <td className="px-3 py-2 text-slate-900 tabular-nums">
                      {formatDateSlash(state.minuta.dateYmd)}
                    </td>
                  </tr>
                  <tr>
                    <th className="bg-slate-100 px-3 py-2 font-bold text-slate-800">
                      Activo / Tanque:
                    </th>
                    <td className="px-3 py-2 text-slate-900">
                      {state.minuta.tankCode} ({T2307_ASSET_SUMMARY.product})
                    </td>
                    <th className="border-l border-slate-200 bg-slate-100 px-3 py-2 font-bold text-slate-800">
                      Instalación / Área:
                    </th>
                    <td className="px-3 py-2 text-slate-900">{state.minuta.location}</td>
                  </tr>
                  <tr>
                    <th className="bg-slate-100 px-3 py-2 font-bold text-slate-800">
                      Normativa Aplicable:
                    </th>
                    <td className="px-3 py-2 font-mono text-[11px] text-slate-800">
                      API 650 / API 653 / ASME PCC-1
                    </td>
                    <th className="border-l border-slate-200 bg-slate-100 px-3 py-2 font-bold text-slate-800">
                      Referencia / Contrato:
                    </th>
                    <td className="px-3 py-2 text-slate-900">{state.minuta.contractRef}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-2 divide-y divide-slate-300 overflow-hidden rounded border border-slate-300 bg-slate-50 text-center sm:grid-cols-5 sm:divide-x sm:divide-y-0">
              <div className="px-3 py-2.5">
                <p className="text-[11px] font-semibold text-slate-500">Conformes</p>
                <p className="mt-0.5 font-mono text-lg font-extrabold text-emerald-700 tabular-nums">
                  {checklistSummary.ok} / {checklistSummary.total}
                </p>
              </div>
              <div className="px-3 py-2.5">
                <p className="text-[11px] font-semibold text-slate-500">Pendientes</p>
                <p className="mt-0.5 font-mono text-lg font-extrabold text-amber-700 tabular-nums">
                  {checklistSummary.pending}
                </p>
              </div>
              <div className="px-3 py-2.5">
                <p className="text-[11px] font-semibold text-slate-500">No conformes</p>
                <p className={`mt-0.5 font-mono text-lg font-extrabold tabular-nums ${checklistSummary.nonConf > 0 ? 'text-red-700' : 'text-slate-400'}`}>
                  {checklistSummary.nonConf}
                </p>
              </div>
              <div className="px-3 py-2.5">
                <p className="text-[11px] font-semibold text-slate-500">No aplica</p>
                <p className="mt-0.5 font-mono text-lg font-extrabold text-slate-700 tabular-nums">
                  {checklistSummary.na}
                </p>
              </div>
              <div className="col-span-2 px-3 py-2.5 sm:col-span-1">
                <p className="text-[11px] font-semibold text-slate-500">Cumplimiento</p>
                <p className="mt-0.5 font-mono text-lg font-extrabold text-slate-900 tabular-nums">
                  {checklistSummary.pct}%
                </p>
                <svg viewBox="0 0 100 6" className="mx-auto mt-1 block h-1.5 w-24" role="img" aria-label={`Cumplimiento ${checklistSummary.pct} por ciento`}>
                  <rect x="0" y="0" width="100" height="6" rx="3" fill="#CBD5E1" />
                  <rect x="0" y="0" width={checklistSummary.pct} height="6" rx="3" fill="#059669" />
                </svg>
              </div>
            </div>
          </div>

          {/* 2. LISTA DE VERIFICACIÓN INTEGRAL */}
          <div className="space-y-3">
            <div className="flex flex-col gap-2 border-b border-slate-300 pb-1.5 lg:flex-row lg:items-center lg:justify-between">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                2. LISTA DE VERIFICACIÓN INTEGRAL ({checklistSummary.total} PUNTOS)
              </h4>
              <div className="flex items-center gap-1 overflow-x-auto rounded bg-slate-100 p-1 print:hidden">
                {CHECKLIST_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`shrink-0 cursor-pointer whitespace-nowrap rounded px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      categoryFilter === cat
                        ? 'bg-white font-semibold text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto rounded border border-slate-300">
              <table className="w-full min-w-[920px] border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-neutral-900 text-[11px] font-bold text-white">
                    <th className="w-20 border-r border-neutral-700 px-3 py-2.5 text-center">Cód.</th>
                    <th className="border-r border-neutral-700 px-3 py-2.5">Categoría / Punto de verificación y criterio</th>
                    <th className="w-36 border-r border-neutral-700 px-3 py-2.5">Norma / Ref.</th>
                    <th className="w-44 border-r border-neutral-700 px-3 py-2.5">Medición / Registro</th>
                    <th className="w-36 border-r border-neutral-700 px-3 py-2.5 text-center">Estado</th>
                    <th className="w-56 px-3 py-2.5">Observaciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {filteredChecklist.map((row) => (
                    <tr key={row.id} className="align-top odd:bg-white even:bg-slate-50/50 hover:bg-slate-50">
                      <td className="border-r border-slate-200 px-3 py-2.5 text-center font-mono font-bold text-slate-900 tabular-nums">
                        {row.code}
                      </td>
                      <td className="border-r border-slate-200 px-3 py-2.5">
                        <p className="text-[11px] font-medium text-slate-500">{row.category}</p>
                        <p className="mt-0.5 font-semibold text-slate-900">{row.item}</p>
                        <p className="mt-0.5 text-[11px] text-slate-600">Criterio: {row.criteria}</p>
                      </td>
                      <td className="border-r border-slate-200 px-3 py-2.5 font-mono text-[11px] text-slate-700">
                        {row.standardRef}
                      </td>
                      <td className="border-r border-slate-200 p-1.5">
                        <input
                          type="text"
                          value={row.measurement}
                          onChange={(e) =>
                            updateState((s) => ({
                              ...s,
                              checklist: s.checklist.map((i) =>
                                i.id === row.id ? { ...i, measurement: e.target.value } : i
                              ),
                            }))
                          }
                          className="w-full rounded border border-transparent bg-transparent px-2 py-1 font-mono text-xs font-semibold text-slate-900 hover:border-slate-200 focus:border-slate-400 focus:bg-white focus:outline-none"
                        />
                      </td>
                      <td className="border-r border-slate-200 p-1.5">
                        <select
                          value={row.status}
                          aria-label={`Estado de ${row.code}`}
                          onChange={(e) =>
                            updateState((s) => ({
                              ...s,
                              checklist: s.checklist.map((i) =>
                                i.id === row.id ? { ...i, status: e.target.value as ChecklistStatus } : i
                              ),
                            }))
                          }
                          className={`w-full rounded border px-2 py-1 text-xs font-semibold focus:outline-none ${checklistStatusClass(row.status)}`}
                        >
                          {CHECKLIST_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="p-1.5">
                        <textarea
                          rows={2}
                          value={row.notes}
                          onChange={(e) =>
                            updateState((s) => ({
                              ...s,
                              checklist: s.checklist.map((i) =>
                                i.id === row.id ? { ...i, notes: e.target.value } : i
                              ),
                            }))
                          }
                          className="w-full rounded border border-transparent bg-transparent px-2 py-1 text-xs text-slate-700 hover:border-slate-200 focus:border-slate-400 focus:bg-white focus:outline-none"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* 3. EVIDENCIA FOTOGRÁFICA DE REVISIÓN DE CAMPO (5 GRUPOS SOLICITADOS) */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-300 pb-1">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                3. EVIDENCIA FOTOGRÁFICA DE REVISIÓN DE CAMPO (T-23-07)
              </h4>
              <span className="text-[11px] text-slate-500">
                Válvulas · Sellos · Igualación de potencial · Puesta a tierra · Manholes · Incluidas en PDF y Word
              </span>
            </div>

            {photoUploadError && (
              <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 print:hidden">
                {photoUploadError}
              </div>
            )}

            {storageFullWarning && (
              <div className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 print:hidden">
                El almacenamiento local del navegador está lleno. Exporte el PDF/Word o elimine alguna fotografía adjunta para seguir guardando cambios.
              </div>
            )}

            <div className="space-y-4">
              {CHECKLIST_PHOTO_GROUPS.map((group) => {
                const bundled = CHECKLIST_VERIFIED_PHOTOS.filter((p) => p.group === group.key);
                const uploaded = (state.checklistPhotos ?? [])
                  .filter((p) => p.group === group.key)
                  .map((p) => ({ raw: p, photo: checklistUploadedToFieldPhoto(p) }));
                const totalCount = bundled.length + uploaded.length;
                const isUploading = uploadingGroup === group.key;

                return (
                  <div
                    key={group.key}
                    className="rounded border border-slate-300 bg-white overflow-hidden"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-100 px-3 py-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h5 className="text-xs font-bold text-slate-900">
                            {group.number} {group.title}
                          </h5>
                          <span className="text-[11px] text-slate-500">{group.checklistRef}</span>
                          <span
                            className={`text-[11px] font-semibold ${
                              totalCount > 0 ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {totalCount > 0 ? `· ${totalCount} foto(s)` : '· Pendiente de foto'}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-600">{group.description}</p>
                      </div>

                      <label
                        className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-50 print:hidden ${
                          isUploading ? 'pointer-events-none opacity-60' : ''
                        }`}
                      >
                        {isUploading ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Upload className="h-3.5 w-3.5" />
                        )}
                        Adjuntar foto
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          className="hidden"
                          onChange={(e) => {
                            void handleChecklistPhotoUpload(group.key, e.target.files);
                            e.currentTarget.value = '';
                          }}
                        />
                      </label>
                    </div>

                    <div className="p-3 space-y-2.5">
                      {totalCount > 0 ? (
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                          {bundled.map((photo) => {
                            const url = resolvePhotoSrc(photo.imageUrl);
                            const failed = Boolean(failedImages[photo.id]);
                            return (
                              <button
                                key={photo.id}
                                type="button"
                                onClick={() =>
                                  setLightboxPhoto({
                                    id: photo.id,
                                    code: photo.code,
                                    stage:
                                      photo.group === 'manholes'
                                        ? 'Manholes'
                                        : 'Bridas y Válvulas',
                                    title: photo.title,
                                    caption: photo.caption,
                                    imageUrl: photo.imageUrl,
                                    width: photo.width,
                                    height: photo.height,
                                  })
                                }
                                className="group flex cursor-pointer flex-col overflow-hidden rounded border border-slate-300 bg-white text-left transition-colors hover:border-slate-500"
                              >
                                <div className="flex aspect-[3/4] w-full items-center justify-center overflow-hidden border-b border-slate-200 bg-slate-900">
                                  {failed ? (
                                    <div className="px-2 text-center text-[11px] text-slate-300">
                                      {photo.code}
                                    </div>
                                  ) : (
                                    <img
                                      src={url}
                                      alt={photo.title}
                                      loading="lazy"
                                      referrerPolicy="no-referrer"
                                      onError={() => markImageFailed(photo.id)}
                                      className="h-full w-full object-contain transition-transform duration-200 group-hover:scale-[1.02]"
                                    />
                                  )}
                                </div>
                                <div className="flex-1 space-y-0.5 bg-slate-50/70 p-2">
                                  <p className="font-mono text-[10px] font-semibold text-slate-500">
                                    {photo.code} · {photo.dateLabel}
                                  </p>
                                  <p className="line-clamp-2 text-[11px] font-bold leading-snug text-slate-900">
                                    {photo.title}
                                  </p>
                                </div>
                              </button>
                            );
                          })}

                          {uploaded.map(({ raw, photo }) => (
                            <div
                              key={photo.id}
                              className="group relative flex flex-col overflow-hidden rounded border border-sky-300 bg-white text-left"
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setLightboxPhoto({
                                    id: photo.id,
                                    code: photo.code,
                                    stage:
                                      photo.group === 'manholes'
                                        ? 'Manholes'
                                        : 'Bridas y Válvulas',
                                    title: photo.title,
                                    caption: photo.caption,
                                    imageUrl: photo.imageUrl,
                                    width: photo.width,
                                    height: photo.height,
                                  })
                                }
                                className="flex h-full cursor-pointer flex-col text-left"
                              >
                                <div className="flex aspect-[3/4] w-full items-center justify-center overflow-hidden border-b border-slate-200 bg-slate-900">
                                  <img
                                    src={photo.imageUrl}
                                    alt={photo.title}
                                    className="h-full w-full object-contain transition-transform duration-200 group-hover:scale-[1.02]"
                                  />
                                </div>
                                <div className="flex-1 space-y-0.5 bg-sky-50/40 p-2">
                                  <p className="font-mono text-[10px] font-semibold text-sky-700">
                                    {photo.code} · {photo.dateLabel}
                                  </p>
                                  <p className="line-clamp-2 text-[11px] font-bold leading-snug text-slate-900">
                                    {photo.title}
                                  </p>
                                </div>
                              </button>
                              <button
                                type="button"
                                aria-label={`Eliminar fotografía ${raw.code}`}
                                onClick={() => handleDeleteChecklistPhoto(raw.id)}
                                className="absolute right-1.5 top-1.5 cursor-pointer rounded bg-slate-900/75 p-1 text-white hover:bg-red-600 print:hidden"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="flex flex-col items-start gap-2 rounded border border-dashed border-slate-300 bg-slate-50 px-3.5 py-4 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex items-start gap-2.5">
                            <Camera className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                            <div className="space-y-0.5">
                              <p className="font-semibold text-slate-700">
                                Evidencia fotográfica pendiente de carga (T-23-07)
                              </p>
                              <p className="text-[11px] leading-relaxed text-slate-500">
                                {group.pendingNote}
                              </p>
                            </div>
                          </div>
                        </div>
                      )}

                      {totalCount > 0 && group.extraPendingNote && (
                        <div className="flex items-start gap-2 rounded border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                          <Camera className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span>{group.extraPendingNote}</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 4. EVIDENCIA FOTOGRÁFICA — INSPECCIÓN INTERNA PREVIA AL CIERRE (CHK-03 / CHK-04) */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-300 pb-1">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                4. EVIDENCIA FOTOGRÁFICA — INSPECCIÓN INTERNA PREVIA AL CIERRE (CHK-03 / CHK-04)
              </h4>
              <span className="text-[11px] text-slate-500">
                Inspección conjunta con Ing. Gustavo Fajardo · Incluidas en PDF y Word
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {CIERRE_INTERIOR_CLOSURE_PHOTOS.map((photo) => {
                const url = withBaseUrl(photo.imageUrl);
                const failed = Boolean(failedImages[photo.id]);
                return (
                  <button
                    key={photo.id}
                    type="button"
                    onClick={() => setLightboxPhoto(photo)}
                    className="group flex cursor-pointer flex-col overflow-hidden rounded border border-slate-300 bg-white text-left transition-colors hover:border-slate-500"
                  >
                    <div className="flex aspect-[3/4] w-full items-center justify-center overflow-hidden border-b border-slate-200 bg-slate-900">
                      {failed ? (
                        <div className="px-2 text-center text-[11px] text-slate-300">{photo.code}</div>
                      ) : (
                        <img
                          src={url}
                          alt={photo.title}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          onError={() => markImageFailed(photo.id)}
                          className="h-full w-full object-contain transition-transform duration-200 group-hover:scale-[1.02]"
                        />
                      )}
                    </div>
                    <div className="flex-1 space-y-0.5 bg-slate-50/70 p-2">
                      <p className="font-mono text-[10px] font-semibold text-slate-500">{photo.code}</p>
                      <p className="line-clamp-2 text-[11px] font-bold leading-snug text-slate-900">{photo.title}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 5. FUNDAMENTACIÓN TÉCNICA SEGÚN API Std 653 */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-300 pb-1">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                5. FUNDAMENTACIÓN TÉCNICA SEGÚN API Std 653
              </h4>
              <span className="text-[11px] text-slate-500">
                Sustento normativo de válvulas, sellos, igualación de potencial, tierra y manholes
              </span>
            </div>
            <div className="overflow-x-auto rounded border border-slate-300">
              <table className="w-full min-w-[740px] border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-[#0F375F] text-[11px] font-bold text-white">
                    <th className="w-48 border-r border-slate-600 px-3 py-2.5">Actividad / Sistema</th>
                    <th className="w-44 border-r border-slate-600 px-3 py-2.5">
                      Base Normativa API 653 / Ref.
                    </th>
                    <th className="border-r border-slate-600 px-3 py-2.5">
                      Fundamentación Técnica y Alcance
                    </th>
                    <th className="w-56 px-3 py-2.5">Seguimiento / Observación</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {CHECKLIST_API653_FOUNDATION.map((row, idx) => (
                    <tr key={row.id} className={idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}>
                      <td className="border-r border-slate-200 p-2.5 align-top">
                        <p className="font-bold text-slate-900">{row.activity}</p>
                        <p className="mt-1 font-mono text-[10px] text-slate-500">
                          {row.evidenceCodes}
                        </p>
                      </td>
                      <td className="border-r border-slate-200 p-2.5 align-top">
                        <p className="font-bold text-[#0F375F]">{row.api653Clause}</p>
                        <p className="mt-1 text-[10.5px] text-slate-500">
                          Ref.: {row.complementaryRef}
                        </p>
                      </td>
                      <td className="border-r border-slate-200 p-2.5 align-top leading-relaxed text-slate-800">
                        {row.justification}
                      </td>
                      <td className="p-2.5 align-top leading-relaxed text-slate-600">
                        {row.operationalNote}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="rounded border border-slate-300 border-l-4 border-l-[#0F375F] bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-800">
              <p className="mb-1 text-[11px] font-extrabold uppercase tracking-wide text-slate-900">
                Conclusión técnica de conformidad (API Std 653)
              </p>
              <p>{API653_CONCLUSION_SUMMARY}</p>
            </div>
          </div>

          {/* 6. CONTROL DE APROBACIÓN Y FIRMAS */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-300 pb-1">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                6. CONTROL DE APROBACIÓN Y FIRMAS
              </h4>
              <span className="text-[11px] font-semibold text-slate-500 print:hidden">
                {approvalSignedCount}/{state.minuta.signatures.length} firmas registradas · Toque cada recuadro para firmar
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
                setShareTarget({ docKey: CIERRE_DOC_KEY, docTitle: CIERRE_DOC_TITLE })
              }
              onUploadLocalPending={() => void handleUploadLocalPending()}
            />
            <ControlledSignatureStrip
              signatures={state.minuta.signatures}
              remoteSyncedIds={remoteSyncedIds}
              onSignClick={(slot, idx) =>
                openApprovalSignature(slot, idx, 'Aprobación — Checklist de Entrega T-23-07')
              }
              onClearClick={handleQuickClearApproval}
              onShareClick={(slot) =>
                setShareTarget({
                  docKey: CIERRE_DOC_KEY,
                  docTitle: CIERRE_DOC_TITLE,
                  slotKey: slot.id,
                  slotLabel: slot.label,
                  signerName: slot.name,
                })
              }
            />
            {renderConformitySignatureBlock('Firma de Conformidad — Checklist de Entrega T-23-07')}
          </div>
        </section>
      )}

      {/* ================================================================= */}
      {/* TAB 3: INFORME TÉCNICO DRENAJE DE FONDO Ø 6"                      */}
      {/* ================================================================= */}
      {activeTab === 'drenaje' && (
        <section className="space-y-6 rounded-xl border border-slate-200 bg-white p-4 sm:p-6 print:border-0 print:p-0 print:rounded-none">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 print:hidden">
            <span className="font-medium text-slate-600">
              Formato oficial estructurado · Mediciones hidráulicas editables con cálculo y guardado automático
            </span>
          </div>

          <ControlledDocHeader
            title={'INFORME TÉCNICO — AJUSTE DRENAJE DE FONDO Ø 6"'}
            subtitle={
              <>
                Activo:{' '}
                <strong className="font-semibold text-slate-800">
                  Tanque {T2307_ASSET_SUMMARY.tankCode} ({T2307_ASSET_SUMMARY.product})
                </strong>{' '}
                | Fecha:{' '}
                <strong className="font-semibold text-slate-800">
                  {formatDateLongEsWithWeekday(state.drainReport.dateYmd)}
                </strong>
              </>
            }
            documentCode={state.drainReport.documentCode}
            onCodeChange={(value) =>
              updateState((s) => ({
                ...s,
                drainReport: { ...s.drainReport, documentCode: value },
              }))
            }
            revision={state.drainReport.revision}
            onRevisionChange={(value) =>
              updateState((s) => ({
                ...s,
                drainReport: { ...s.drainReport, revision: value },
              }))
            }
            issueDateLabel={formatDateSlash(state.drainReport.dateYmd)}
          />

          {/* 1. DATOS GENERALES Y RESUMEN EJECUTIVO */}
          <div className="space-y-4">
            <h4 className="border-b border-slate-300 pb-1 text-xs font-extrabold uppercase tracking-wider text-slate-900">
              1. DATOS GENERALES Y RESUMEN EJECUTIVO
            </h4>

            <div className="overflow-x-auto rounded border border-slate-300">
              <table className="w-full min-w-[620px] border-collapse text-left text-xs">
                <tbody className="divide-y divide-slate-200">
                  <tr>
                    <th className="w-40 bg-slate-100 px-3 py-2 font-bold text-slate-800">
                      Empresa Ejecutora:
                    </th>
                    <td className="px-3 py-2 font-medium text-slate-900">
                      {INSTITUTIONAL_META.empresa}
                    </td>
                    <th className="w-44 border-l border-slate-200 bg-slate-100 px-3 py-2 font-bold text-slate-800">
                      Fecha de Emisión:
                    </th>
                    <td className="px-3 py-2 font-mono text-slate-900 tabular-nums">
                      {formatDateSlash(state.drainReport.dateYmd)}
                    </td>
                  </tr>
                  <tr>
                    <th className="bg-slate-100 px-3 py-2 font-bold text-slate-800">
                      Activo / Tanque:
                    </th>
                    <td className="px-3 py-2 text-slate-900">
                      Tanque {T2307_ASSET_SUMMARY.tankCode} ({T2307_ASSET_SUMMARY.product} · Techo Flotante)
                    </td>
                    <th className="border-l border-slate-200 bg-slate-100 px-3 py-2 font-bold text-slate-800">
                      Instalación / Área:
                    </th>
                    <td className="px-3 py-2 text-slate-900">{state.minuta.location}</td>
                  </tr>
                  <tr>
                    <th className="bg-slate-100 px-3 py-2 font-bold text-slate-800">
                      Tubería / Calibre:
                    </th>
                    <td className="px-3 py-2 font-mono text-slate-900 tabular-nums">
                      Ø {formatNumVe(state.drainReport.pipeNominalIn, 0)}&quot; NPS Sch 40
                    </td>
                    <th className="border-l border-slate-200 bg-slate-100 px-3 py-2 font-bold text-slate-800">
                      Material:
                    </th>
                    <td className="px-3 py-2 text-slate-900">{state.drainReport.pipeMaterial}</td>
                  </tr>
                  <tr>
                    <th className="bg-slate-100 px-3 py-2 font-bold text-slate-800">
                      OD / ID / Espesor:
                    </th>
                    <td className="px-3 py-2 font-mono text-slate-900 tabular-nums">
                      {formatNumVe(state.drainReport.pipeOdMm, 2)} / {formatNumVe(state.drainReport.pipeIdMm, 2)} / {formatNumVe(state.drainReport.pipeWallMm, 2)} mm
                    </td>
                    <th className="border-l border-slate-200 bg-slate-100 px-3 py-2 font-bold text-slate-800">
                      Referencia / Contrato:
                    </th>
                    <td className="px-3 py-2 text-slate-900">{state.minuta.contractRef}</td>
                  </tr>
                  <tr>
                    <th className="bg-slate-100 px-3 py-2 font-bold text-slate-800">
                      Altura Inicial (pulg.):
                    </th>
                    <td className="px-2 py-1">
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          aria-label="Altura inicial antes en pulgadas"
                          step="0.125"
                          min="0.5"
                          max="12"
                          value={state.drainReport.beforeIn}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            if (Number.isFinite(val)) {
                              updateState((s) => ({ ...s, drainReport: { ...s.drainReport, beforeIn: val } }));
                            }
                          }}
                          className="w-24 rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs font-bold text-amber-800 tabular-nums focus:border-slate-500 focus:outline-none"
                        />
                        <span className="font-mono text-[11px] text-slate-600 tabular-nums">
                          ({formatNumVe(metrics.beforeMm, 1)} mm · h₀ = {formatNumVe(metrics.hdBefore, 2)}·D)
                        </span>
                      </div>
                    </td>
                    <th className="border-l border-slate-200 bg-emerald-50 px-3 py-2 font-bold text-emerald-900">
                      Altura Final (pulg.):
                    </th>
                    <td className="bg-emerald-50/40 px-2 py-1">
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          aria-label="Altura final verificada en pulgadas"
                          step="0.125"
                          min="0.5"
                          max="12"
                          value={state.drainReport.afterIn}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            if (Number.isFinite(val)) {
                              updateState((s) => ({ ...s, drainReport: { ...s.drainReport, afterIn: val } }));
                            }
                          }}
                          className="w-24 rounded border border-emerald-300 bg-white px-2 py-1 font-mono text-xs font-bold text-emerald-800 tabular-nums focus:border-emerald-600 focus:outline-none"
                        />
                        <span className="font-mono text-[11px] font-semibold text-emerald-800 tabular-nums">
                          ({formatNumVe(metrics.afterMm, 1)} mm · h = {formatNumVe(metrics.hdAfter, 2)}·D)
                        </span>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <p className="text-xs leading-relaxed text-slate-800 sm:text-[13px]">
              <strong className="font-bold text-slate-950">Síntesis Ejecutiva: </strong>
              {state.drainReport.executiveSummary}
            </p>

            {/* Contiguous 3-Column KPI Strip matching Minuta & Daily Report */}
            <div className="grid grid-cols-1 divide-y divide-slate-300 overflow-hidden rounded border border-slate-300 bg-slate-50 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
              <div className="px-4 py-3 text-center">
                <div className="font-mono text-lg font-extrabold text-amber-800 tabular-nums">
                  ~{formatNumVe(metrics.beforeIn, 2)}&quot;
                </div>
                <div className="mt-0.5 text-xs font-bold text-slate-800">
                  Condición Inicial (Antes)
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  {formatNumVe(metrics.beforeMm, 1)} mm · h₀ = {formatNumVe(metrics.hdBefore, 2)}·D · Cortina {formatNumVe(metrics.areaRatioBefore, 2)}×
                </div>
              </div>
              <div className="px-4 py-3 text-center">
                <div className="font-mono text-lg font-extrabold text-emerald-700 tabular-nums">
                  {formatNumVe(metrics.afterIn, 2)}&quot;
                </div>
                <div className="mt-0.5 text-xs font-bold text-slate-800">
                  Altura Final Verificada ({formatNumVe(metrics.afterMm, 1)} mm)
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  h = {formatNumVe(metrics.hdAfter, 2)}·D · Anillo retirado {formatNumVe(metrics.cutIn, 2)}&quot; ({formatNumVe(metrics.cutMm, 1)} mm)
                </div>
              </div>
              <div className="px-4 py-3 text-center">
                <div className="font-mono text-lg font-extrabold text-emerald-700 tabular-nums">
                  {formatNumVe(metrics.areaRatioAfter, 2)}×
                </div>
                <div className="mt-0.5 text-xs font-bold text-slate-800">
                  Relación A cortina / A tubo
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  +{formatNumVe(metrics.areaGainPct, 0)}% área · v radial = {formatNumVe(metrics.velFactorAfter * 100, 0)}% de v tubo
                </div>
              </div>
            </div>
          </div>

          {/* 2. ESQUEMA COMPARATIVO EN SUMIDERO */}
          <div className="space-y-3">
            <h4 className="border-b border-slate-300 pb-1 text-xs font-extrabold uppercase tracking-wider text-slate-900">
              2. ESQUEMA COMPARATIVO EN SUMIDERO (ANTES VS. DESPUÉS)
            </h4>
            <DrainHeightSchematicSvg metrics={metrics} />
            <div className="grid grid-cols-1 gap-3 pt-1 text-xs text-slate-600 md:grid-cols-2">
              <p><strong className="text-amber-800">Antes:</strong> {state.drainReport.beforeReadingNote}</p>
              <p><strong className="text-emerald-800">Después:</strong> {state.drainReport.afterReadingNote}</p>
            </div>
          </div>

          {/* 3. JUSTIFICACIÓN HIDRÁULICA */}
          <div className="space-y-3">
            <h4 className="border-b border-slate-300 pb-1 text-xs font-extrabold uppercase tracking-wider text-slate-900">
              3. JUSTIFICACIÓN HIDRÁULICA (h = 1·D · BASE NOMINAL D = {formatNumVe(metrics.pipeNominalIn, 2)}&quot;)
            </h4>
            <div className="overflow-x-auto rounded border border-slate-300">
              <table className="w-full min-w-[680px] border-collapse font-mono text-xs tabular-nums">
                <thead>
                  <tr className="bg-neutral-900 font-sans text-[11px] font-bold text-white">
                    <th className="border-r border-neutral-700 px-3 py-2.5 text-left">Condición</th>
                    <th className="border-r border-neutral-700 px-3 py-2.5 text-center">Holgura h</th>
                    <th className="border-r border-neutral-700 px-3 py-2.5 text-center">Relación h / D</th>
                    <th className="border-r border-neutral-700 px-3 py-2.5 text-center">Área cortina (π·D·h)</th>
                    <th className="border-r border-neutral-700 px-3 py-2.5 text-center">A cortina / A tubo</th>
                    <th className="px-3 py-2.5 text-center">v radial / v tubo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  <tr>
                    <td className="border-r border-slate-200 px-3 py-2 font-sans text-slate-800">Sección transversal del tubo</td>
                    <td className="border-r border-slate-200 px-3 py-2 text-center">D = {formatNumVe(metrics.pipeNominalIn, 2)}&quot;</td>
                    <td className="border-r border-slate-200 px-3 py-2 text-center text-slate-400">—</td>
                    <td className="border-r border-slate-200 px-3 py-2 text-center">{formatNumVe(metrics.pipeAreaIn2, 2)} in² ({formatNumVe(metrics.pipeAreaCm2, 1)} cm²)</td>
                    <td className="border-r border-slate-200 px-3 py-2 text-center">1,00× (ref.)</td>
                    <td className="px-3 py-2 text-center">100%</td>
                  </tr>
                  <tr className="bg-slate-50/70">
                    <td className="border-r border-slate-200 px-3 py-2 font-sans text-slate-800">Mínimo geométrico (h = D/4)</td>
                    <td className="border-r border-slate-200 px-3 py-2 text-center">{formatNumVe(metrics.minEqualAreaIn, 2)}&quot; ({formatNumVe(metrics.minEqualAreaMm, 1)} mm)</td>
                    <td className="border-r border-slate-200 px-3 py-2 text-center">0,25·D</td>
                    <td className="border-r border-slate-200 px-3 py-2 text-center">{formatNumVe(metrics.pipeAreaIn2, 2)} in² ({formatNumVe(metrics.pipeAreaCm2, 1)} cm²)</td>
                    <td className="border-r border-slate-200 px-3 py-2 text-center">1,00×</td>
                    <td className="px-3 py-2 text-center">100%</td>
                  </tr>
                  <tr className="bg-amber-50/80 text-amber-950">
                    <td className="border-r border-amber-200/70 px-3 py-2 font-sans font-semibold">Condición inicial (antes)</td>
                    <td className="border-r border-amber-200/70 px-3 py-2 text-center">~{formatNumVe(metrics.beforeIn, 2)}&quot; ({formatNumVe(metrics.beforeMm, 1)} mm)</td>
                    <td className="border-r border-amber-200/70 px-3 py-2 text-center">{formatNumVe(metrics.hdBefore, 2)}·D</td>
                    <td className="border-r border-amber-200/70 px-3 py-2 text-center">{formatNumVe(metrics.curtainBeforeIn2, 2)} in² ({formatNumVe(metrics.curtainBeforeCm2, 1)} cm²)</td>
                    <td className="border-r border-amber-200/70 px-3 py-2 text-center font-bold">{formatNumVe(metrics.areaRatioBefore, 2)}×</td>
                    <td className="px-3 py-2 text-center">{formatNumVe(metrics.velFactorBefore * 100, 0)}%</td>
                  </tr>
                  <tr className="bg-emerald-50/80 font-semibold text-emerald-950">
                    <td className="border-r border-emerald-200/70 px-3 py-2 font-sans">Condición final (verificada)</td>
                    <td className="border-r border-emerald-200/70 px-3 py-2 text-center">{formatNumVe(metrics.afterIn, 2)}&quot; ({formatNumVe(metrics.afterMm, 1)} mm)</td>
                    <td className="border-r border-emerald-200/70 px-3 py-2 text-center">{formatNumVe(metrics.hdAfter, 2)}·D</td>
                    <td className="border-r border-emerald-200/70 px-3 py-2 text-center">{formatNumVe(metrics.curtainAfterIn2, 2)} in² ({formatNumVe(metrics.curtainAfterCm2, 1)} cm²)</td>
                    <td className="border-r border-emerald-200/70 px-3 py-2 text-center">{formatNumVe(metrics.areaRatioAfter, 2)}×</td>
                    <td className="px-3 py-2 text-center">{formatNumVe(metrics.velFactorAfter * 100, 0)}%</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* 4. MARCO Y LLAMADOS NORMATIVOS */}
          <div className="space-y-3">
            <h4 className="border-b border-slate-300 pb-1 text-xs font-extrabold uppercase tracking-wider text-slate-900">
              4. MARCO Y LLAMADOS NORMATIVOS
            </h4>
            <div className="overflow-x-auto rounded border border-slate-300">
              <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-sky-950 text-[11px] font-bold text-white">
                    <th className="w-36 border-r border-sky-800 px-3 py-2">Norma</th>
                    <th className="w-56 border-r border-sky-800 px-3 py-2">Cláusula / Alcance</th>
                    <th className="px-3 py-2">Aplicación directa en el Tanque T-23-07</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {NORMATIVE_CALLOUTS.map((norm) => (
                    <tr key={norm.id} className="align-top odd:bg-white even:bg-slate-50/50">
                      <td className="border-r border-slate-200 px-3 py-2.5 font-bold text-slate-900">{norm.standard}</td>
                      <td className="border-r border-slate-200 px-3 py-2.5">
                        <p className="font-mono text-[11px] font-semibold text-slate-800">{norm.clause}</p>
                        <p className="mt-0.5 text-[11px] text-slate-500">{norm.scope}</p>
                      </td>
                      <td className="px-3 py-2.5 leading-relaxed text-slate-700">{norm.application}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* 5. SECUENCIA DE EJECUCIÓN EN CAMPO */}
          <div className="space-y-3">
            <h4 className="border-b border-slate-300 pb-1 text-xs font-extrabold uppercase tracking-wider text-slate-900">
              5. SECUENCIA DE EJECUCIÓN EN CAMPO
            </h4>
            <div className="overflow-x-auto rounded border border-slate-300">
              <table className="w-full min-w-[520px] border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-sky-950 text-[11px] font-bold text-white">
                    <th className="w-14 border-r border-sky-800 px-3 py-2 text-center">N°</th>
                    <th className="px-3 py-2">Actividad Ejecutada en Sitio</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {state.drainReport.executionSteps.map((step, i) => (
                    <tr key={i} className="odd:bg-white even:bg-slate-50/50">
                      <td className="border-r border-slate-200 px-3 py-2 text-center font-mono font-bold text-slate-900 tabular-nums">
                        {String(i + 1).padStart(2, '0')}
                      </td>
                      <td className="px-3 py-2 leading-relaxed text-slate-800">{step}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* 6. CONSIDERACIONES TÉCNICAS Y OPERATIVAS */}
          <div className="space-y-3">
            <h4 className="border-b border-slate-300 pb-1 text-xs font-extrabold uppercase tracking-wider text-slate-900">
              6. CONSIDERACIONES TÉCNICAS Y OPERATIVAS
            </h4>
            <div className="overflow-x-auto rounded border border-slate-300">
              <table className="w-full min-w-[520px] border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-neutral-900 text-[11px] font-bold text-white">
                    <th className="w-14 border-r border-neutral-700 px-3 py-2 text-center">N°</th>
                    <th className="px-3 py-2">Consideración Técnica / Operativa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {state.drainReport.considerations.map((note, i) => (
                    <tr key={i} className="odd:bg-white even:bg-slate-50/50">
                      <td className="border-r border-slate-200 px-3 py-2 text-center font-mono font-bold text-slate-900 tabular-nums">
                        {String(i + 1).padStart(2, '0')}
                      </td>
                      <td className="px-3 py-2 leading-relaxed text-slate-800">{note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* 7. CONCLUSIÓN TÉCNICA */}
          <div className="space-y-3">
            <h4 className="border-b border-slate-300 pb-1 text-xs font-extrabold uppercase tracking-wider text-slate-900">
              7. CONCLUSIÓN TÉCNICA
            </h4>
            <div className="rounded border border-emerald-600 bg-emerald-50 px-3.5 py-2.5 text-xs leading-relaxed text-emerald-950">
              <strong className="font-bold text-emerald-900">Conclusión Técnica: </strong>
              {state.drainReport.conclusions}
            </div>
          </div>

          {/* 8. REGISTRO FOTOGRÁFICO DE CAMPO (excluye planos técnicos de tornillería) */}
          <div className="space-y-3">
            <div className="flex flex-col gap-2 border-b border-slate-300 pb-1.5 sm:flex-row sm:items-center sm:justify-between">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                8. REGISTRO FOTOGRÁFICO DE CAMPO ({filteredPhotos.length} de {DRAIN_FIELD_PHOTOS.length})
              </h4>
              <div className="flex items-center gap-1 overflow-x-auto rounded bg-slate-100 p-1 print:hidden">
                {PHOTO_STAGES.map((stage) => (
                  <button
                    key={stage}
                    type="button"
                    onClick={() => setPhotoStageFilter(stage)}
                    className={`shrink-0 cursor-pointer whitespace-nowrap rounded px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      photoStageFilter === stage
                        ? 'bg-white font-semibold text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {stage}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredPhotos.map((photo) => {
                const url = withBaseUrl(photo.imageUrl);
                const failed = Boolean(failedImages[photo.id]);
                return (
                  <button
                    key={photo.id}
                    type="button"
                    onClick={() => setLightboxPhoto(photo)}
                    className="group flex cursor-pointer flex-col overflow-hidden rounded border border-slate-300 bg-white text-left transition-colors hover:border-slate-500"
                  >
                    <div className="flex aspect-[4/3] w-full items-center justify-center overflow-hidden border-b border-slate-200 bg-slate-100">
                      {failed ? (
                        <div className="px-3 text-center text-xs text-slate-500">{photo.title}</div>
                      ) : (
                        <img
                          src={url}
                          alt={photo.title}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          onError={() => markImageFailed(photo.id)}
                          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                        />
                      )}
                    </div>
                    <div className="flex-1 space-y-1 bg-slate-50/70 p-2.5">
                      <p className="font-mono text-[11px] text-slate-500">
                        {photo.code} · {photo.stage}
                      </p>
                      <p className="text-xs font-bold leading-snug text-slate-900">{photo.title}</p>
                      <p className="line-clamp-2 text-[11px] leading-relaxed text-slate-600">{photo.caption}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 9. CONTROL DE APROBACIÓN Y FIRMAS */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-300 pb-1">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                9. CONTROL DE APROBACIÓN Y FIRMAS
              </h4>
              <span className="text-[11px] font-semibold text-slate-500 print:hidden">
                {approvalSignedCount}/{state.minuta.signatures.length} firmas registradas
              </span>
            </div>
            <ControlledSignatureStrip
              signatures={state.minuta.signatures}
              remoteSyncedIds={remoteSyncedIds}
              onSignClick={(slot, idx) =>
                openApprovalSignature(slot, idx, 'Aprobación — Informe Técnico T-23-07')
              }
              onClearClick={handleQuickClearApproval}
              onShareClick={(slot) =>
                setShareTarget({
                  docKey: CIERRE_DOC_KEY,
                  docTitle: CIERRE_DOC_TITLE,
                  slotKey: slot.id,
                  slotLabel: slot.label,
                  signerName: slot.name,
                })
              }
            />
          </div>
        </section>
      )}

      {/* ================================================================= */}
      {/* TAB 4: VIDEO REPORTAJE HD + 7 CAPÍTULOS + CLIPS ORIGINALES        */}
      {/* ================================================================= */}
      {activeTab === 'reportaje' && (
        <section className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* Main HD Player */}
            <div className="xl:col-span-8 bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="aspect-video w-full bg-[#0A2B3D] relative">
                <video
                  ref={videoRef}
                  src={reportageUrl}
                  poster={reportagePosterUrl}
                  controls
                  playsInline
                  preload="metadata"
                  onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                  onLoadedMetadata={(e) => {
                    if (Number.isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0) {
                      setVideoDuration(e.currentTarget.duration);
                    }
                  }}
                  onPlay={() => {
                    if (voiceoverEnabled) {
                      speakChapter(activeChapter.number);
                    }
                  }}
                  onPause={() => stopSpeech()}
                  onEnded={() => {
                    stopSpeech();
                    lastSpokenChapterRef.current = null;
                  }}
                  className="w-full h-full object-contain block"
                />
              </div>

              {/* SVG chapter progress bar */}
              <div className="px-4 pt-3">
                <svg
                  viewBox="0 0 1000 10"
                  className="w-full h-2.5 block cursor-pointer"
                  role="img"
                  aria-label="Línea de tiempo del reportaje por capítulos"
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
                    const targetSec = ratio * videoDuration;
                    const ch =
                      VIDEO_CHAPTERS.find((c) => targetSec >= c.startSec && targetSec < c.endSec) ??
                      VIDEO_CHAPTERS[0];
                    handleJumpToChapter(targetSec, ch.number);
                  }}
                >
                  <rect x="0" y="2" width="1000" height="6" rx="3" fill="#E2E8F0" />
                  <rect x="0" y="2" width={progressRatio * 1000} height="6" rx="3" fill="#0284C7" />
                  {VIDEO_CHAPTERS.slice(1).map((ch) => {
                    const x = (ch.startSec / Math.max(1, videoDuration)) * 1000;
                    return <rect key={ch.id} x={x - 1} y="1" width="2" height="8" fill="#FFFFFF" />;
                  })}
                </svg>
              </div>

              {/* Active chapter readout + controls */}
              <div className="p-4 sm:p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                  <div>
                    <p className="text-xs font-mono text-[#0284C7] font-semibold">
                      Capítulo 0{activeChapter.number} de 07 · {formatSecondsMmSs(currentTime)} / {formatSecondsMmSs(videoDuration)}
                    </p>
                    <h2 className="text-base font-bold text-[#0F3D56] mt-0.5">{activeChapter.title}</h2>
                    <p className="text-xs text-slate-600 mt-0.5">{activeChapter.subtitle}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleToggleVoiceover}
                      disabled={!speechSupported}
                      title={
                        speechSupported
                          ? 'Activar o desactivar locución en español sincronizada por capítulo'
                          : 'Tu navegador no soporta síntesis de voz'
                      }
                      className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                        voiceoverEnabled
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-800 font-semibold'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {voiceoverEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                      {voiceoverEnabled ? 'Locución ES activa' : 'Locución ES (opcional)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowFullScript((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      {showFullScript ? 'Ocultar guión' : 'Ver guión'}
                    </button>
                  </div>
                </div>

                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed bg-slate-50 rounded-lg border border-slate-200 p-3">
                  {activeChapter.narrationEs}
                </p>

                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span>{REPORTAJE_VIDEO_META.resolution}</span>
                  <span aria-hidden="true">·</span>
                  <span>{REPORTAJE_VIDEO_META.codec}</span>
                  <span aria-hidden="true">·</span>
                  <span>Audio original de campo en fases de torqueo</span>
                  {!speechSupported && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Locución automática no disponible en este navegador</span>
                    </>
                  )}
                </div>

                {showFullScript && (
                  <div className="pt-3 border-t border-slate-200 space-y-2.5">
                    <h3 className="text-xs font-bold text-[#0F3D56]">Guión completo (7 capítulos)</h3>
                    {VIDEO_CHAPTERS.map((ch) => (
                      <div key={ch.id} className="text-xs text-slate-700 leading-relaxed">
                        <span className="font-mono font-semibold text-[#0F3D56]">
                          0{ch.number}. {formatSecondsMmSs(ch.startSec)} — {ch.title}:
                        </span>{' '}
                        {ch.narrationEs}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* 7 Synchronized Chapters sidebar */}
            <aside className="xl:col-span-4 bg-white rounded-xl border border-slate-200 p-4 space-y-2">
              <div className="pb-2 border-b border-slate-200">
                <h3 className="text-sm font-bold text-[#0F3D56]">Capítulos sincronizados (7)</h3>
                <p className="text-xs text-slate-500">Selecciona un capítulo para saltar en el video</p>
              </div>
              <div className="divide-y divide-slate-100">
                {VIDEO_CHAPTERS.map((ch) => {
                  const isCurrent = ch.number === activeChapter.number;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => handleJumpToChapter(ch.startSec, ch.number)}
                      className={`w-full text-left py-2.5 px-2.5 rounded-lg transition-colors cursor-pointer flex items-start gap-2.5 ${
                        isCurrent ? 'bg-sky-50 text-[#0F3D56]' : 'hover:bg-slate-50 text-slate-800'
                      }`}
                    >
                      <span
                        className={`font-mono text-xs font-bold mt-0.5 w-6 shrink-0 tabular-nums ${
                          isCurrent ? 'text-[#0284C7]' : 'text-slate-400'
                        }`}
                      >
                        0{ch.number}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold leading-snug">{ch.title}</span>
                          <span className="text-[11px] font-mono text-slate-500 shrink-0 tabular-nums">
                            {formatSecondsMmSs(ch.startSec)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">{ch.subtitle}</p>
                        <p className="text-[10px] text-slate-400 mt-0.5 font-mono">
                          {ch.keyTags.join(' · ')}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </aside>
          </div>

          {/* 4 Unique Original Field Clips */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2 pb-3 border-b border-slate-200">
              <div>
                <h3 className="text-sm font-bold text-[#0F3D56]">
                  Clips originales de la jornada (4 videos únicos · fuente HD)
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Registro completo de las cuatro fases de torqueo del Manhole N° 2 (Ø 24&quot; · 22 espárragos). Las 3 copias duplicadas en baja resolución enviadas por WhatsApp se omitieron conservando la mejor versión de cada clip.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {ORIGINAL_FIELD_CLIPS.map((clip) => {
                const clipUrl = withBaseUrl(clip.fileUrl);
                const posterUrl = withBaseUrl(clip.posterUrl);
                return (
                  <div
                    key={clip.id}
                    className="rounded-lg border border-slate-200 bg-white overflow-hidden flex flex-col"
                  >
                    <button
                      type="button"
                      onClick={() => setActiveClipModal(clip)}
                      className="group relative aspect-[9/12] max-h-60 w-full bg-slate-900 overflow-hidden cursor-pointer"
                      aria-label={`Reproducir ${clip.title}`}
                    >
                      <img
                        src={posterUrl}
                        alt={clip.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover opacity-90 group-hover:opacity-100 transition-opacity"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent flex items-center justify-center">
                        <span className="h-11 w-11 rounded-lg bg-[#0F3D56]/90 text-white flex items-center justify-center group-hover:bg-[#0284C7] transition-colors">
                          <Play className="h-5 w-5 ml-0.5" />
                        </span>
                      </div>
                      <span className="absolute bottom-2 left-2.5 right-2.5 text-[11px] font-mono text-white flex items-center justify-between">
                        <span>{clip.code}</span>
                        <span>{formatNumVe(clip.durationSec, 1)} s</span>
                      </span>
                    </button>
                    <div className="p-3 flex-1 flex flex-col justify-between gap-2.5">
                      <div className="space-y-1">
                        <p className="text-[11px] text-[#0284C7] font-semibold">{clip.phase}</p>
                        <p className="text-xs font-bold text-slate-900 leading-snug">{clip.title}</p>
                        <p className="text-[11px] text-slate-600 leading-snug">{clip.description}</p>
                        <p className="text-[10px] text-slate-400 font-mono">{clip.originalWaRef}</p>
                      </div>
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setActiveClipModal(clip)}
                          className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 text-[#0F3D56] hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                        >
                          <Play className="h-3 w-3" />
                          Ver
                        </button>
                        <a
                          href={clipUrl}
                          download={clip.downloadName}
                          className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md bg-[#0F3D56] text-white hover:bg-[#0A2B3D] whitespace-nowrap"
                        >
                          <Download className="h-3 w-3" />
                          MP4
                        </a>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* ================================================================= */}
      {/* MODAL: PRINTABLE CHECKLIST PREVIEW                                */}
      {/* ================================================================= */}
      {showChecklistPreview && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Vista previa imprimible del Checklist de Entrega"
          onClick={() => setShowChecklistPreview(false)}
        >
          <div
            className="bg-white rounded-xl border border-slate-300 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-bold text-[#0F3D56]">
                <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                Vista previa imprimible — Checklist T-23-07
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const pending =
                      state.minuta.signatures.find((s) => !s.signature?.dataUrl) ??
                      state.minuta.signatures[0];
                    if (pending) {
                      openApprovalSignature(
                        pending,
                        state.minuta.signatures.indexOf(pending),
                        'Aprobación — Checklist de Entrega T-23-07'
                      );
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-[#0F375F]/40 bg-sky-50 text-[#0F375F] hover:bg-sky-100 cursor-pointer whitespace-nowrap"
                >
                  <PenTool className="h-3.5 w-3.5" />
                  Firmar ({approvalSignedCount}/{state.minuta.signatures.length})
                </button>
                <button
                  type="button"
                  disabled={exportingDocx}
                  onClick={() => void handleExportChecklistDocx()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-[#0F3D56]/30 bg-white text-[#0F3D56] hover:bg-sky-50 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  {exportingDocx ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <FileText className="h-3.5 w-3.5" />
                  )}
                  Exportar Word
                </button>
                <button
                  type="button"
                  disabled={exportingPdf}
                  onClick={() => void handleExportActivePdf()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-[#0284C7] text-white hover:bg-sky-600 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  {exportingPdf ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  Exportar PDF
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 text-slate-700 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Imprimir
                </button>
                <button
                  type="button"
                  aria-label="Cerrar vista previa"
                  onClick={() => setShowChecklistPreview(false)}
                  className="p-1.5 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="space-y-4 overflow-y-auto p-6">
              <ControlledDocHeader
                forceHorizontal
                title={`CHECKLIST DE ENTREGA — TANQUE ${T2307_ASSET_SUMMARY.tankCode} (${checklistSummary.total} PUNTOS)`}
                subtitle={`${T2307_ASSET_SUMMARY.plant} · API 650 / API 653 / ASME PCC-1`}
                documentCode={CHECKLIST_T2307_DOC_CODE}
                revision={state.minuta.revision}
                issueDateLabel={formatDateSlash(state.minuta.issueDateYmd || state.minuta.dateYmd)}
                pageLabel="1 de 1 (impresión)"
              />

              <div className="grid grid-cols-4 divide-x divide-slate-300 overflow-hidden rounded border border-slate-300 bg-slate-50 text-center font-mono text-xs tabular-nums">
                <div className="px-2 py-2">
                  <span className="block font-sans text-[10px] font-semibold text-slate-500">Conformes</span>
                  <strong className="text-emerald-700">{checklistSummary.ok}/{checklistSummary.total}</strong>
                </div>
                <div className="px-2 py-2">
                  <span className="block font-sans text-[10px] font-semibold text-slate-500">Pendientes</span>
                  <strong className="text-amber-700">{checklistSummary.pending}</strong>
                </div>
                <div className="px-2 py-2">
                  <span className="block font-sans text-[10px] font-semibold text-slate-500">No conformes</span>
                  <strong className={checklistSummary.nonConf > 0 ? 'text-red-700' : 'text-slate-500'}>{checklistSummary.nonConf}</strong>
                </div>
                <div className="px-2 py-2">
                  <span className="block font-sans text-[10px] font-semibold text-slate-500">Cumplimiento</span>
                  <strong className="text-slate-900">{checklistSummary.pct}%</strong>
                </div>
              </div>

              <div className="overflow-hidden rounded border border-slate-300">
                <table className="w-full border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-neutral-900 text-left text-white">
                      <th className="w-14 border-r border-neutral-700 p-1.5 text-center">Cód.</th>
                      <th className="border-r border-neutral-700 p-1.5">Verificación</th>
                      <th className="w-32 border-r border-neutral-700 p-1.5">Medición</th>
                      <th className="w-24 border-r border-neutral-700 p-1.5 text-center">Estado</th>
                      <th className="w-44 p-1.5">Observaciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {state.checklist.map((row) => (
                      <tr key={row.id} className="odd:bg-white even:bg-slate-50/50">
                        <td className="border-r border-slate-200 p-1.5 text-center font-mono font-bold text-slate-900">{row.code}</td>
                        <td className="border-r border-slate-200 p-1.5">
                          <span className="font-semibold text-slate-900">{row.item}</span>
                          <span className="block text-[10px] text-slate-500">{row.standardRef}</span>
                        </td>
                        <td className="border-r border-slate-200 p-1.5 font-mono">{row.measurement}</td>
                        <td className="border-r border-slate-200 p-1.5 text-center font-semibold">
                          {row.status === 'Conforme' ? (
                            <span className="inline-flex items-center gap-0.5 text-emerald-800">
                              <Check className="h-3 w-3" /> Conforme
                            </span>
                          ) : (
                            row.status
                          )}
                        </td>
                        <td className="p-1.5 text-slate-700">{row.notes}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="space-y-3">
                <h5 className="border-b border-slate-300 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-900">
                  3. Evidencia Fotográfica de Revisión de Campo (T-23-07)
                </h5>
                {CHECKLIST_PHOTO_GROUPS.map((group) => {
                  const groupPhotos = [
                    ...CHECKLIST_VERIFIED_PHOTOS.filter((p) => p.group === group.key),
                    ...(state.checklistPhotos ?? [])
                      .filter((p) => p.group === group.key)
                      .map(checklistUploadedToFieldPhoto),
                  ];
                  return (
                    <div key={group.key} className="space-y-1.5">
                      <div className="flex items-center justify-between border border-slate-300 bg-slate-100 px-2 py-1 text-[10px]">
                        <span className="font-bold text-slate-900">
                          {group.number} {group.title}
                        </span>
                        <span className="text-slate-600">
                          {groupPhotos.length > 0 ? `${groupPhotos.length} foto(s)` : 'Pendiente'}
                        </span>
                      </div>
                      {groupPhotos.length > 0 ? (
                        <div className="grid grid-cols-3 gap-2">
                          {groupPhotos.map((photo) => (
                            <div
                              key={photo.id}
                              className="overflow-hidden rounded border border-slate-300 bg-white"
                            >
                              <div className="flex aspect-[4/3] w-full items-center justify-center bg-slate-900">
                                <img
                                  src={resolvePhotoSrc(photo.imageUrl)}
                                  alt={photo.title}
                                  referrerPolicy="no-referrer"
                                  className="h-full w-full object-contain"
                                />
                              </div>
                              <p className="p-1 text-[8.5px] leading-tight text-slate-700">
                                <span className="font-mono font-bold">{photo.code}</span> · {photo.title}
                              </p>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="rounded border border-dashed border-slate-300 bg-slate-50 px-2.5 py-2 text-[9px] text-slate-500">
                          <span className="font-semibold text-slate-700">
                            Pendiente de carga:
                          </span>{' '}
                          {group.pendingNote}
                        </div>
                      )}
                      {groupPhotos.length > 0 && group.extraPendingNote && (
                        <div className="rounded border border-dashed border-slate-300 bg-slate-50 px-2.5 py-1.5 text-[8.5px] text-slate-500">
                          {group.extraPendingNote}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="space-y-2">
                <h5 className="border-b border-slate-300 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-900">
                  4. Evidencia Fotográfica — Inspección Interna Previa al Cierre (FIG-16 a FIG-20)
                </h5>
                <div className="grid grid-cols-5 gap-2">
                  {CIERRE_INTERIOR_CLOSURE_PHOTOS.map((photo) => (
                    <div
                      key={photo.id}
                      className="overflow-hidden rounded border border-slate-300 bg-white"
                    >
                      <div className="flex aspect-[3/4] w-full items-center justify-center bg-slate-900">
                        <img
                          src={withBaseUrl(photo.imageUrl)}
                          alt={photo.title}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-contain"
                        />
                      </div>
                      <p className="p-1 text-center font-mono text-[9px] font-semibold text-slate-700">
                        {photo.code}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <h5 className="border-b border-slate-300 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-900">
                  5. Fundamentación Técnica según API Std 653
                </h5>
                <table className="w-full border-collapse border border-slate-300 text-[8.5px]">
                  <thead>
                    <tr className="bg-[#0F375F] text-white">
                      <th className="border border-slate-600 p-1 text-left">Actividad / Evidencia</th>
                      <th className="border border-slate-600 p-1 text-left">API 653 / Ref.</th>
                      <th className="border border-slate-600 p-1 text-left">Fundamentación</th>
                    </tr>
                  </thead>
                  <tbody>
                    {CHECKLIST_API653_FOUNDATION.map((row) => (
                      <tr key={row.id} className="border-b border-slate-200">
                        <td className="border-r border-slate-200 p-1 align-top font-bold text-slate-900">
                          {row.activity}
                          <div className="font-mono text-[8px] font-normal text-slate-500">
                            {row.evidenceCodes}
                          </div>
                        </td>
                        <td className="border-r border-slate-200 p-1 align-top font-semibold text-[#0F375F]">
                          {row.api653Clause}
                          <div className="text-[7.5px] font-normal text-slate-500">
                            {row.complementaryRef}
                          </div>
                        </td>
                        <td className="p-1 align-top text-slate-700 leading-snug">
                          {row.justification}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="rounded border border-slate-300 border-l-2 border-l-[#0F375F] bg-slate-50 p-2 text-[8.5px] leading-snug text-slate-800">
                  <span className="font-bold text-slate-900">Conclusión (API Std 653): </span>
                  {API653_CONCLUSION_SUMMARY}
                </div>
              </div>

              <div className="space-y-3 pt-2">
                <ControlledSignatureStrip
                  signatures={state.minuta.signatures}
                  compact
                  onSignClick={(slot, idx) =>
                    openApprovalSignature(slot, idx, 'Aprobación — Checklist de Entrega T-23-07')
                  }
                  onClearClick={handleQuickClearApproval}
                />
                {renderConformitySignatureBlock(
                  'Firma de Conformidad — Checklist de Entrega T-23-07',
                  true
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: PHOTO LIGHTBOX                                             */}
      {/* ================================================================= */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-50 flex items-stretch justify-stretch bg-slate-950 p-0"
          role="dialog"
          aria-modal="true"
          aria-label={lightboxPhoto.title}
          onClick={() => setLightboxPhoto(null)}
        >
          <div
            className="flex h-[100dvh] w-screen max-w-none flex-col overflow-hidden rounded-none border-0 bg-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex shrink-0 items-center justify-between gap-3 bg-[#0F3D56] px-3 py-2.5 text-white sm:px-5">
              <div className="min-w-0">
                <p className="font-mono text-[11px] text-sky-200">
                  {lightboxPhoto.code} · {lightboxPhoto.stage}
                </p>
                <p className="truncate text-sm font-bold">{lightboxPhoto.title}</p>
              </div>
              <button
                type="button"
                aria-label="Cerrar fotografía"
                onClick={() => setLightboxPhoto(null)}
                className="shrink-0 cursor-pointer rounded p-1.5 hover:bg-white/15"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div
              className={`flex min-h-0 flex-1 items-center justify-center overflow-auto p-2 sm:p-4 ${
                lightboxPhoto.stage === 'Planos Técnicos' ? 'bg-white' : 'bg-slate-950'
              }`}
            >
              <img
                src={resolvePhotoSrc(lightboxPhoto.imageUrl)}
                alt={lightboxPhoto.title}
                referrerPolicy="no-referrer"
                className="max-h-full max-w-full object-contain"
              />
            </div>
            <div className="shrink-0 border-t border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-700 sm:px-5">
              {lightboxPhoto.caption}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: ORIGINAL CLIP PLAYER                                       */}
      {/* ================================================================= */}
      {activeClipModal && (
        <div
          className="fixed inset-0 z-50 flex items-stretch justify-stretch bg-slate-950 p-0"
          role="dialog"
          aria-modal="true"
          aria-label={activeClipModal.title}
          onClick={() => setActiveClipModal(null)}
        >
          <div
            className="flex h-[100dvh] w-screen max-w-none flex-col overflow-hidden rounded-none border-0 bg-slate-950"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex shrink-0 items-center justify-between gap-3 bg-[#0F3D56] px-3 py-2.5 text-white sm:px-5">
              <div className="min-w-0">
                <p className="font-mono text-[11px] text-sky-200">
                  {activeClipModal.code} · {activeClipModal.phase}
                </p>
                <p className="truncate text-xs font-bold sm:text-sm">{activeClipModal.title}</p>
              </div>
              <button
                type="button"
                aria-label="Cerrar video"
                onClick={() => setActiveClipModal(null)}
                className="shrink-0 cursor-pointer rounded p-1.5 hover:bg-white/15"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex min-h-0 flex-1 items-center justify-center bg-black p-1 sm:p-4">
              <video
                src={withBaseUrl(activeClipModal.fileUrl)}
                poster={withBaseUrl(activeClipModal.posterUrl)}
                controls
                autoPlay
                playsInline
                className="max-h-full max-w-full object-contain"
              />
            </div>
            <div className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-3 py-2.5 sm:px-5">
              <p className="truncate text-[11px] text-slate-600">{activeClipModal.originalWaRef}</p>
              <a
                href={withBaseUrl(activeClipModal.fileUrl)}
                download={activeClipModal.downloadName}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md bg-[#0284C7] px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-600"
              >
                <Download className="h-3.5 w-3.5" />
                Descargar
              </a>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: INTERACTIVE DIGITAL SIGNATURE PAD                          */}
      {/* ================================================================= */}
      <SignaturePadModal
        target={signatureTarget}
        onClose={() => setSignatureTarget(null)}
        onSave={handleSaveSignature}
        onClear={handleClearSignatureTarget}
      />

      <RemoteSignShareModal target={shareTarget} onClose={() => setShareTarget(null)} />
    </div>
  );
}
