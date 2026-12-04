import { ChangeEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Clapperboard,
  Clock,
  Download,
  ExternalLink,
  Film,
  FolderArchive,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
  Square,
  Trash2,
  Upload,
  Video,
} from 'lucide-react';
import {
  ActivityArchetype,
  INSTITUTIONAL_META,
  Modality,
  TankId,
  WorkOrder,
  buildLevelsForArchetype,
} from '../../data/activitiesData';
import { FieldStateMap, SignatureRole, getOrderStatus } from '../../types/fieldState';
import {
  EvidenceRecord,
  deleteEvidence,
  formatBytes,
  listAllEvidences,
  saveEvidence,
} from '../../utils/evidenceStorage';
import {
  TpmRecordedFlowRecord,
  TpmRecordedFlowStep,
  getTodayYmd,
} from '../../utils/tpmAuditStorage';

export interface ProcessVideoToOrderPayload {
  otCode: string;
  checkedStepKeys: string[];
  noteAppend: string;
  signRole?: SignatureRole;
}

interface TpmVideoWorkflowRecorderProps {
  workOrders: WorkOrder[];
  archetypes: ActivityArchetype[];
  fieldStateMap: FieldStateMap;
  recordedFlows: TpmRecordedFlowRecord[];
  activeUserName: string;
  onSaveRecordedFlow: (record: TpmRecordedFlowRecord) => void;
  onDeleteRecordedFlow: (id: string) => void;
  onProcessVideoToOrder?: (payload: ProcessVideoToOrderPayload) => void;
  onVideoArchived?: (otCode: string, addedImageCount: number) => void;
  onSelectWorkOrder?: (wo: WorkOrder) => void;
}

interface FlatOperationalStep {
  stepKey: string;
  levelTitle: string;
  stepText: string;
}

function formatMmSs(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function pickSupportedRecorderMime(): string | undefined {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return undefined;
  }
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
    'video/mp4',
  ];
  return candidates.find((c) => MediaRecorder.isTypeSupported(c));
}

async function extractVideoKeyframes(
  blob: Blob
): Promise<{ durationSec: number; frames: string[]; firstFrameBlob: Blob | null }> {
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    return { durationSec: 0, frames: [], firstFrameBlob: null };
  }
  const url = URL.createObjectURL(blob);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'metadata';
  video.src = url;

  try {
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => resolve(), 3500);
      video.onloadedmetadata = () => {
        window.clearTimeout(timer);
        resolve();
      };
      video.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error('video_meta_error'));
      };
    });

    const rawDuration =
      Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
    const durationSec = Math.max(1, Math.round(rawDuration));
    const width = Math.min(640, video.videoWidth || 480);
    const height = Math.max(
      180,
      Math.round((width / Math.max(1, video.videoWidth || 640)) * (video.videoHeight || 360))
    );

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { durationSec, frames: [], firstFrameBlob: null };
    }

    const targets = rawDuration >= 2 ? [0.15, 0.5, 0.85] : [0.2];
    const frames: string[] = [];
    let firstFrameBlob: Blob | null = null;

    for (let i = 0; i < targets.length; i += 1) {
      const seekTime = Math.min(Math.max(0.05, rawDuration * targets[i]), Math.max(0.1, rawDuration - 0.05));
      await new Promise<void>((resolve) => {
        const t = window.setTimeout(() => resolve(), 900);
        video.onseeked = () => {
          window.clearTimeout(t);
          resolve();
        };
        try {
          video.currentTime = seekTime;
        } catch {
          window.clearTimeout(t);
          resolve();
        }
      });

      try {
        ctx.drawImage(video, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        if (dataUrl.startsWith('data:image/')) {
          frames.push(dataUrl);
          if (i === 0) {
            firstFrameBlob = await new Promise<Blob | null>((res) =>
              canvas.toBlob((b) => res(b), 'image/jpeg', 0.8)
            );
          }
        }
      } catch {
        // Ignore single frame capture error
      }
    }

    return { durationSec, frames, firstFrameBlob };
  } catch {
    return { durationSec: 1, frames: [], firstFrameBlob: null };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function TpmVideoWorkflowRecorder({
  workOrders,
  archetypes,
  fieldStateMap,
  recordedFlows,
  activeUserName,
  onSaveRecordedFlow,
  onDeleteRecordedFlow,
  onProcessVideoToOrder,
  onVideoArchived,
  onSelectWorkOrder,
}: TpmVideoWorkflowRecorderProps) {
  const [tankFilter, setTankFilter] = useState<'Todos' | TankId>('Todos');
  const [modalityFilter, setModalityFilter] = useState<'Todas' | Modality>('Todas');
  const [otQuery, setOtQuery] = useState('');
  const [selectedOtCode, setSelectedOtCode] = useState<string>(
    () => workOrders[0]?.otCode ?? ''
  );

  // Camera & MediaRecorder state
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [recordAudio, setRecordAudio] = useState(true);
  const [cameraReady, setCameraReady] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [cameraError, setCameraError] = useState<string | null>(null);

  // Captured/uploaded video ready for step processing
  const [pendingBlob, setPendingBlob] = useState<Blob | null>(null);
  const [pendingVideoUrl, setPendingVideoUrl] = useState<string | null>(null);
  const [pendingDurationSec, setPendingDurationSec] = useState<number>(0);

  // Operational step stamps captured during or after recording
  const [stampedSteps, setStampedSteps] = useState<Record<string, number>>({});
  const [autoSignRole, setAutoSignRole] = useState<'' | SignatureRole>('frente');
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);
  const [storedVideos, setStoredVideos] = useState<EvidenceRecord[]>([]);
  const [playingVideoId, setPlayingVideoId] = useState<string | null>(null);
  const [playingVideoUrl, setPlayingVideoUrl] = useState<string | null>(null);

  const liveVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const elapsedRef = useRef<number>(0);
  const nativeInputRef = useRef<HTMLInputElement | null>(null);

  const archetypeByCode = useMemo(
    () => new Map(archetypes.map((a) => [a.code, a])),
    [archetypes]
  );

  const filteredOrders = useMemo(() => {
    const q = otQuery.trim().toLowerCase();
    return workOrders.filter((wo) => {
      if (tankFilter !== 'Todos' && wo.tank !== tankFilter) return false;
      if (modalityFilter !== 'Todas' && wo.modality !== modalityFilter) return false;
      if (q) {
        return (
          wo.otCode.toLowerCase().includes(q) ||
          wo.name.toLowerCase().includes(q) ||
          wo.tank.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [workOrders, tankFilter, modalityFilter, otQuery]);

  const selectedOrder = useMemo(
    () =>
      workOrders.find((w) => w.otCode === selectedOtCode) ??
      filteredOrders[0] ??
      workOrders[0],
    [workOrders, filteredOrders, selectedOtCode]
  );

  const selectedArchetype = selectedOrder
    ? archetypeByCode.get(selectedOrder.archetypeCode)
    : undefined;

  const flatSteps = useMemo<FlatOperationalStep[]>(() => {
    if (!selectedArchetype) return [];
    const levels = buildLevelsForArchetype(selectedArchetype);
    const out: FlatOperationalStep[] = [];
    levels.forEach((lvl, lIdx) => {
      lvl.steps.forEach((stepText, sIdx) => {
        out.push({
          stepKey: `${lIdx}-${sIdx}`,
          levelTitle: lvl.levelTitle,
          stepText,
        });
      });
    });
    return out;
  }, [selectedArchetype]);

  const refreshVideoEvidences = async () => {
    const all = await listAllEvidences();
    setStoredVideos(all.filter((r) => r.kind === 'video'));
  };

  useEffect(() => {
    void refreshVideoEvidences();
  }, []);

  // Pre-populate already checked steps only on explicit OT change? No, keep stampedSteps clean for new capture
  useEffect(() => {
    setStampedSteps({});
  }, [selectedOrder?.otCode]);

  const stopCameraStream = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // Ignore stop race
      }
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (liveVideoRef.current) {
      liveVideoRef.current.srcObject = null;
    }
    setCameraReady(false);
    setIsRecording(false);
  };

  useEffect(() => {
    return () => {
      stopCameraStream();
      if (pendingVideoUrl) URL.revokeObjectURL(pendingVideoUrl);
      if (playingVideoUrl) URL.revokeObjectURL(playingVideoUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startLiveCamera = async (targetFacing = facingMode) => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Este navegador no soporta cámara directa. Usa el botón "Subir / Cámara Nativa" para grabar y procesar.'
      );
      return;
    }
    try {
      stopCameraStream();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: targetFacing },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: recordAudio
          ? { echoCancellation: true, noiseSuppression: true }
          : false,
      });
      streamRef.current = stream;
      if (liveVideoRef.current) {
        liveVideoRef.current.srcObject = stream;
        void liveVideoRef.current.play().catch(() => {});
      }
      setCameraReady(true);
    } catch {
      setCameraError(
        'No se pudo acceder a la cámara/micrófono. Verifica los permisos o usa "Subir / Cámara Nativa".'
      );
    }
  };

  const handleStartRecording = async () => {
    setStatusFeedback(null);
    if (!streamRef.current) {
      await startLiveCamera(facingMode);
    }
    const stream = streamRef.current;
    if (!stream) return;

    if (pendingVideoUrl) {
      URL.revokeObjectURL(pendingVideoUrl);
      setPendingVideoUrl(null);
    }
    setPendingBlob(null);
    chunksRef.current = [];
    elapsedRef.current = 0;
    setElapsedSec(0);

    try {
      const mimeType = pickSupportedRecorderMime();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const finalMime = recorder.mimeType || mimeType || 'video/webm';
        const blob = new Blob(chunksRef.current, { type: finalMime });
        if (blob.size > 0) {
          const url = URL.createObjectURL(blob);
          setPendingBlob(blob);
          setPendingVideoUrl(url);
          setPendingDurationSec(Math.max(1, elapsedRef.current));
        }
        setIsRecording(false);
        if (timerRef.current) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
      };

      recorderRef.current = recorder;
      recorder.start(500);
      setIsRecording(true);
      timerRef.current = window.setInterval(() => {
        elapsedRef.current += 1;
        setElapsedSec(elapsedRef.current);
      }, 1000);
    } catch {
      setCameraError(
        'Tu navegador no permite MediaRecorder en vivo. Usa el botón "Subir / Cámara Nativa".'
      );
    }
  };

  const handleStopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  };

  const handleNativeVideoPicked = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (pendingVideoUrl) URL.revokeObjectURL(pendingVideoUrl);
    const url = URL.createObjectURL(file);
    setPendingBlob(file);
    setPendingVideoUrl(url);
    setPendingDurationSec(0);
    setCameraError(null);
    setStatusFeedback(`Video "${file.name}" cargado. Marca los pasos operativos y presiona Procesar y Archivar.`);
  };

  const handleToggleStampStep = (stepKey: string) => {
    setStampedSteps((prev) => {
      const next = { ...prev };
      if (stepKey in next) {
        delete next[stepKey];
      } else {
        next[stepKey] = isRecording ? elapsedRef.current : pendingDurationSec;
      }
      return next;
    });
  };

  const handleAutoSelectPendingSteps = () => {
    if (!selectedOrder) return;
    const currentChecked = fieldStateMap[selectedOrder.otCode]?.checkedSteps ?? {};
    const next: Record<string, number> = { ...stampedSteps };
    let secCursor = 2;
    flatSteps.forEach((st) => {
      if (!currentChecked[st.stepKey] && !(st.stepKey in next)) {
        next[st.stepKey] = secCursor;
        secCursor += 3;
      }
    });
    if (Object.keys(next).length === 0) {
      flatSteps.slice(0, 4).forEach((st, idx) => {
        next[st.stepKey] = (idx + 1) * 3;
      });
    }
    setStampedSteps(next);
  };

  const handleProcessAndArchive = async () => {
    if (!selectedOrder || !pendingBlob) {
      setStatusFeedback('Graba o selecciona primero un video de ejecución operativa.');
      return;
    }

    const keysToProcess = Object.keys(stampedSteps);
    if (keysToProcess.length === 0) {
      setStatusFeedback(
        'Marca al menos 1 paso operativo ejecutado (o usa "Auto-marcar pasos") antes de archivar.'
      );
      return;
    }

    setIsProcessing(true);
    setStatusFeedback(null);

    try {
      const { durationSec, frames, firstFrameBlob } = await extractVideoKeyframes(pendingBlob);
      const effectiveDuration = Math.max(1, pendingDurationSec || durationSec);
      const nowIso = new Date().toISOString();
      const flowCode = `VID-${selectedOrder.otCode}-${Date.now().toString().slice(-4)}`;
      const videoEvidenceId = `ev-vid-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      const capturedSteps: TpmRecordedFlowStep[] = keysToProcess
        .map((key) => {
          const meta = flatSteps.find((s) => s.stepKey === key);
          const sec = stampedSteps[key] ?? 0;
          return {
            stepKey: key,
            levelTitle: meta?.levelTitle ?? 'Ejecución Operativa',
            stepText: meta?.stepText ?? key,
            timestampSec: sec,
            timestampLabel: formatMmSs(sec),
          };
        })
        .sort((a, b) => a.timestampSec - b.timestampSec);

      const stepSummaryLines = capturedSteps
        .map((s) => `[${s.timestampLabel}] ${s.stepText}`)
        .join(' | ');

      // 1. Archive video Blob in IndexedDB (visible in Galería Multimedia & Archivador Global)
      const videoRecord: EvidenceRecord = {
        id: videoEvidenceId,
        otCode: selectedOrder.otCode,
        tank: selectedOrder.tank,
        modality: selectedOrder.modality,
        kind: 'video',
        title: `${flowCode} · Flujo Operativo Automático (${capturedSteps.length} pasos)`,
        notes: `Grabado por ${activeUserName}. Pasos verificados: ${stepSummaryLines}`,
        mimeType: pendingBlob.type || 'video/webm',
        sizeBytes: pendingBlob.size,
        createdAt: nowIso,
        blob: pendingBlob,
      };
      await saveEvidence(videoRecord);

      // 2. Also archive first extracted keyframe image witness if extracted so Nivel IV photo witness gate is satisfied automatically
      let addedImageCount = 0;
      if (firstFrameBlob) {
        const frameId = `ev-vframe-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        await saveEvidence({
          id: frameId,
          otCode: selectedOrder.otCode,
          tank: selectedOrder.tank,
          modality: selectedOrder.modality,
          kind: 'image',
          title: `Fotograma Clave ${flowCode} (${selectedOrder.otCode})`,
          notes: `Fotograma extraído automáticamente del video operativo ${flowCode}.`,
          mimeType: 'image/jpeg',
          sizeBytes: firstFrameBlob.size,
          createdAt: nowIso,
          blob: firstFrameBlob,
        });
        addedImageCount = 1;
      }

      // 3. Notify Nivel IV witness counter before applying steps/signature onto OT
      if (addedImageCount > 0) {
        onVideoArchived?.(selectedOrder.otCode, addedImageCount);
      }

      // 4. Apply checked steps + timestamped operational log + optional role signature directly onto OrderFieldState
      onProcessVideoToOrder?.({
        otCode: selectedOrder.otCode,
        checkedStepKeys: keysToProcess,
        noteAppend: `[${getTodayYmd()} · ${flowCode} · Video ${formatMmSs(effectiveDuration)}] Pasos procesados: ${capturedSteps
          .map((s) => `${s.timestampLabel} ${s.stepText.slice(0, 60)}`)
          .join('; ')}`,
        signRole: autoSignRole || undefined,
      });

      // 5. Archive structured flow record into TPM Audit state
      const flowRecord: TpmRecordedFlowRecord = {
        id: `flow-${Date.now()}`,
        flowCode,
        otCode: selectedOrder.otCode,
        tank: selectedOrder.tank,
        modality: selectedOrder.modality,
        activityName: selectedOrder.name,
        evidenceId: videoEvidenceId,
        durationSec: effectiveDuration,
        fileSizeBytes: pendingBlob.size,
        mimeType: pendingBlob.type || 'video/webm',
        capturedSteps,
        signedRole: autoSignRole || undefined,
        recordedAtIso: nowIso,
        recordedBy: activeUserName,
        previewFramesDataUrls: frames,
      };
      onSaveRecordedFlow(flowRecord);
      await refreshVideoEvidences();

      if (pendingVideoUrl) URL.revokeObjectURL(pendingVideoUrl);
      setPendingBlob(null);
      setPendingVideoUrl(null);
      setPendingDurationSec(0);
      setStampedSteps({});
      setStatusFeedback(
        `Flujo ${flowCode} procesado: ${capturedSteps.length} pasos marcados en ${selectedOrder.otCode} y video archivado en el sistema.`
      );
    } catch {
      setStatusFeedback('Ocurrió un error al procesar y archivar el video.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handlePlayArchivedVideo = (evidenceId: string) => {
    const ev = storedVideos.find((v) => v.id === evidenceId);
    if (!ev) return;
    if (playingVideoUrl) URL.revokeObjectURL(playingVideoUrl);
    const nextUrl = URL.createObjectURL(ev.blob);
    setPlayingVideoId(evidenceId);
    setPlayingVideoUrl(nextUrl);
  };

  const handleDownloadArchivedVideo = (evidenceId: string, flowCode: string) => {
    const ev = storedVideos.find((v) => v.id === evidenceId);
    if (!ev) return;
    const url = URL.createObjectURL(ev.blob);
    const ext = ev.mimeType.includes('mp4') ? 'mp4' : 'webm';
    const a = document.createElement('a');
    a.href = url;
    a.download = `${flowCode}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const currentOtState = selectedOrder ? fieldStateMap[selectedOrder.otCode] : undefined;
  const currentOtStatus = getOrderStatus(currentOtState);

  return (
    <div className="space-y-4">
      {/* Top OT Selector Strip */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
          <div>
            <div className="flex items-center gap-2">
              <Clapperboard className="h-4 w-4 text-blue-800" />
              <h3 className="text-sm font-bold text-slate-900 sm:text-base">
                Automatización de Flujos en Video → Órdenes de Trabajo
              </h3>
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              Graba la ejecución en campo, marca los pasos operativos con sello de tiempo y archiva el video automáticamente en la OT, Galería Multimedia y Auditoría TPM.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-semibold text-slate-700">
              Flujos archivados: <strong className="font-mono text-slate-900">{recordedFlows.length}</strong>
            </span>
          </div>
        </div>

        <div className="mt-3 grid gap-2 border-t border-slate-100 pt-3 sm:grid-cols-12">
          <div className="relative sm:col-span-4">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={otQuery}
              onChange={(e) => setOtQuery(e.target.value)}
              placeholder="Buscar OT o actividad..."
              className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-2.5 text-xs focus:border-blue-800 focus:outline-none"
            />
          </div>
          <select
            value={tankFilter}
            onChange={(e) => setTankFilter(e.target.value as 'Todos' | TankId)}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:col-span-2"
          >
            <option value="Todos">Todos Tanques</option>
            {INSTITUTIONAL_META.tanques.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <select
            value={modalityFilter}
            onChange={(e) => setModalityFilter(e.target.value as 'Todas' | Modality)}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:col-span-2"
          >
            <option value="Todas">Todas Mod.</option>
            <option value="Preventivo">Preventivo</option>
            <option value="Predictivo">Predictivo</option>
            <option value="Correctivo">Correctivo</option>
          </select>
          <select
            value={selectedOrder?.otCode ?? ''}
            onChange={(e) => setSelectedOtCode(e.target.value)}
            className="rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-900 sm:col-span-4"
          >
            {filteredOrders.map((wo) => (
              <option key={wo.otCode} value={wo.otCode}>
                {wo.otCode} · {wo.tank} · {wo.name.slice(0, 42)}
              </option>
            ))}
          </select>
        </div>

        {selectedOrder && (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-100 bg-blue-50/70 px-3 py-2 text-xs">
            <div className="min-w-0">
              <span className="font-mono font-bold text-blue-950">{selectedOrder.otCode}</span>
              <span className="mx-1.5 text-slate-400">·</span>
              <span className="font-semibold text-slate-900">{selectedOrder.name}</span>
              <span className="ml-2 text-[11px] text-slate-600">
                ({selectedOrder.modality} · {currentOtStatus})
              </span>
            </div>
            {onSelectWorkOrder && (
              <button
                type="button"
                onClick={() => onSelectWorkOrder(selectedOrder)}
                className="inline-flex shrink-0 items-center gap-1 rounded border border-blue-300 bg-white px-2.5 py-1 text-[11px] font-bold text-blue-900 hover:bg-blue-100"
              >
                <span>Abrir Ficha OT</span>
                <ExternalLink className="h-3 w-3" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Main Capture + Step Processing Split */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* LEFT: Video Recorder / Preview Stage */}
        <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950 p-4 text-white lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold">
              <Video className="h-4 w-4 text-sky-400" />
              <span>Estudio de Captura Operativa</span>
            </div>
            {isRecording && (
              <span className="inline-flex items-center gap-1.5 rounded bg-rose-700 px-2.5 py-0.5 font-mono text-xs font-bold text-white">
                <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
                REC {formatMmSs(elapsedSec)}
              </span>
            )}
          </div>

          <div className="relative aspect-video w-full overflow-hidden rounded-lg border border-slate-800 bg-slate-900 flex items-center justify-center">
            {pendingVideoUrl ? (
              <video
                src={pendingVideoUrl}
                controls
                playsInline
                className="h-full w-full object-contain bg-black"
              />
            ) : (
              <>
                <video
                  ref={liveVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className={`h-full w-full object-cover ${
                    facingMode === 'user' ? '-scale-x-100' : ''
                  } ${cameraReady ? 'block' : 'hidden'}`}
                />
                {!cameraReady && (
                  <div className="flex flex-col items-center justify-center p-4 text-center">
                    <Camera className="h-10 w-10 text-slate-500" />
                    <p className="mt-2 text-xs font-semibold text-slate-300">
                      Activa la cámara en vivo o importa un clip de campo
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      Cámara seleccionada: {facingMode === 'environment' ? 'Trasera (Campo)' : 'Frontal'}
                    </p>
                  </div>
                )}
              </>
            )}
          </div>

          {cameraError && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-950/60 px-3 py-2 text-[11px] text-amber-200">
              {cameraError}
            </div>
          )}

          {/* Recorder Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {!pendingVideoUrl && !isRecording && (
              <>
                {!cameraReady ? (
                  <button
                    type="button"
                    onClick={() => void startLiveCamera(facingMode)}
                    className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-3 py-2 text-xs font-bold text-white hover:bg-sky-500"
                  >
                    <Camera className="h-4 w-4" />
                    <span>Activar Cámara</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleStartRecording()}
                    className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-3 py-2 text-xs font-bold text-white hover:bg-rose-500"
                  >
                    <Video className="h-4 w-4" />
                    <span>Iniciar Grabación</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    const next = facingMode === 'environment' ? 'user' : 'environment';
                    setFacingMode(next);
                    if (cameraReady) void startLiveCamera(next);
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>{facingMode === 'environment' ? 'Trasera' : 'Frontal'}</span>
                </button>
              </>
            )}

            {isRecording && (
              <button
                type="button"
                onClick={handleStopRecording}
                className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-rose-700 px-4 py-2 text-xs font-bold text-white hover:bg-rose-600"
              >
                <Square className="h-4 w-4 fill-white" />
                <span>Detener y Preparar Flujo ({formatMmSs(elapsedSec)})</span>
              </button>
            )}

            {pendingVideoUrl && (
              <button
                type="button"
                onClick={() => {
                  if (pendingVideoUrl) URL.revokeObjectURL(pendingVideoUrl);
                  setPendingVideoUrl(null);
                  setPendingBlob(null);
                  setPendingDurationSec(0);
                }}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Descartar Clip</span>
              </button>
            )}

            <input
              ref={nativeInputRef}
              type="file"
              accept="video/*"
              capture="environment"
              onChange={handleNativeVideoPicked}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => nativeInputRef.current?.click()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Subir / Cámara Nativa</span>
            </button>
          </div>

          <label className="inline-flex items-center gap-2 text-[11px] text-slate-300">
            <input
              type="checkbox"
              checked={recordAudio}
              onChange={(e) => setRecordAudio(e.target.checked)}
              disabled={isRecording}
            />
            <span>Capturar audio de voz del técnico / inspector durante la grabación</span>
          </label>
        </div>

        {/* RIGHT: Operational Steps Synchronization & Automatic Archiving */}
        <div className="flex flex-col justify-between space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-900">
                  Pasos Operativos de {selectedOrder?.otCode} ({Object.keys(stampedSteps).length}/{flatSteps.length} marcados)
                </h4>
                <p className="text-[11px] text-slate-500">
                  Toca cada paso mientras grabas (o al revisar) para sellar el minuto exacto en la OT.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAutoSelectPendingSteps}
                className="rounded border border-sky-300 bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-sky-900 hover:bg-sky-100"
              >
                Auto-marcar pendientes
              </button>
            </div>

            <div className="max-h-72 space-y-1.5 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-2">
              {flatSteps.length === 0 ? (
                <p className="p-3 text-center text-xs text-slate-500">
                  No se encontraron pasos definidos para esta OT.
                </p>
              ) : (
                flatSteps.map((step) => {
                  const alreadyInOt = Boolean(currentOtState?.checkedSteps?.[step.stepKey]);
                  const isStamped = step.stepKey in stampedSteps;
                  const stampSec = stampedSteps[step.stepKey];
                  return (
                    <button
                      key={step.stepKey}
                      type="button"
                      onClick={() => handleToggleStampStep(step.stepKey)}
                      className={`flex w-full items-start justify-between gap-2 rounded-lg border p-2 text-left text-xs transition-colors ${
                        isStamped
                          ? 'border-emerald-400 bg-emerald-50 text-emerald-950'
                          : alreadyInOt
                            ? 'border-slate-200 bg-slate-100/70 text-slate-600'
                            : 'border-slate-200 bg-white text-slate-800 hover:border-blue-300'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold uppercase text-slate-500">
                          {step.levelTitle}
                        </div>
                        <div className="font-medium leading-snug">{step.stepText}</div>
                      </div>
                      <div className="shrink-0 text-right">
                        {isStamped ? (
                          <span className="inline-flex items-center gap-1 rounded bg-emerald-700 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                            <Clock className="h-3 w-3" />
                            {formatMmSs(stampSec)}
                          </span>
                        ) : alreadyInOt ? (
                          <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                            Ya marcado
                          </span>
                        ) : (
                          <span className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                            Marcar
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div className="space-y-2.5 border-t border-slate-100 pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <label className="font-semibold text-slate-700" htmlFor="video-auto-sign-role">
                Firma automática al archivar:
              </label>
              <select
                id="video-auto-sign-role"
                value={autoSignRole}
                onChange={(e) => setAutoSignRole(e.target.value as '' | SignatureRole)}
                className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800"
              >
                <option value="">Solo marcar pasos (sin firma)</option>
                <option value="frente">Firmar Supervisor de Frente</option>
                <option value="qaqc">Firmar Inspector QA/QC</option>
                <option value="siaho">Firmar Supervisor SIAHO</option>
                <option value="residente">Firmar Ing. Residente</option>
              </select>
            </div>

            {statusFeedback && (
              <div className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-medium text-sky-950">
                {statusFeedback}
              </div>
            )}

            <button
              type="button"
              disabled={!pendingBlob || isProcessing}
              onClick={() => void handleProcessAndArchive()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>
                {isProcessing
                  ? 'Procesando fotogramas y archivando en OT...'
                  : 'Procesar Pasos y Archivar Automáticamente en OT'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Archived Video Flows Table */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FolderArchive className="h-4 w-4 text-slate-700" />
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-900">
              Archivo Automático de Flujos en Video Procesados ({recordedFlows.length})
            </h4>
          </div>
        </div>

        {playingVideoUrl && playingVideoId && (
          <div className="mb-4 rounded-lg border border-slate-800 bg-slate-950 p-3">
            <div className="mb-2 flex items-center justify-between text-xs text-white">
              <span className="font-mono font-bold">Reproduciendo Evidencia Archivada</span>
              <button
                type="button"
                onClick={() => {
                  if (playingVideoUrl) URL.revokeObjectURL(playingVideoUrl);
                  setPlayingVideoUrl(null);
                  setPlayingVideoId(null);
                }}
                className="rounded bg-slate-800 px-2 py-1 text-[11px] hover:bg-slate-700"
              >
                Cerrar reproductor
              </button>
            </div>
            <video
              src={playingVideoUrl}
              controls
              autoPlay
              playsInline
              className="max-h-72 w-full rounded bg-black"
            />
          </div>
        )}

        {recordedFlows.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
            Aún no hay flujos operativos en video archivados. Selecciona una OT arriba, graba o sube un clip y procésalo para vincularlo automáticamente.
          </div>
        ) : (
          <div className="space-y-2.5">
            {recordedFlows.map((flow) => (
              <div
                key={flow.id}
                className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-center"
              >
                <div className="flex items-start gap-3 min-w-0">
                  {flow.previewFramesDataUrls[0] ? (
                    <img
                      src={flow.previewFramesDataUrls[0]}
                      alt={flow.flowCode}
                      className="h-16 w-24 shrink-0 rounded border border-slate-300 object-cover"
                    />
                  ) : (
                    <div className="flex h-16 w-24 shrink-0 items-center justify-center rounded border border-slate-300 bg-slate-900 text-slate-400">
                      <Film className="h-6 w-6" />
                    </div>
                  )}
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-xs font-bold text-blue-900">
                        {flow.flowCode}
                      </span>
                      <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                        {flow.otCode}
                      </span>
                      <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-900">
                        <CheckCircle2 className="mr-0.5 inline h-3 w-3" />
                        {flow.capturedSteps.length} pasos · {formatMmSs(flow.durationSec)}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {formatBytes(flow.fileSizeBytes)}
                      </span>
                    </div>
                    <div className="truncate text-xs font-semibold text-slate-900">
                      {flow.activityName}
                    </div>
                    <div className="text-[11px] text-slate-600">
                      {flow.capturedSteps
                        .slice(0, 3)
                        .map((s) => `[${s.timestampLabel}] ${s.stepText}`)
                        .join(' · ')}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handlePlayArchivedVideo(flow.evidenceId)}
                    className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-800 hover:bg-slate-100"
                  >
                    <Play className="h-3.5 w-3.5 text-emerald-700" />
                    <span>Ver Video</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadArchivedVideo(flow.evidenceId, flow.flowCode)}
                    className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-800 hover:bg-slate-100"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Descargar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteRecordedFlow(flow.id);
                      void deleteEvidence(flow.evidenceId).then(refreshVideoEvidences);
                    }}
                    aria-label="Eliminar flujo grabado"
                    className="rounded border border-slate-200 bg-white p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
