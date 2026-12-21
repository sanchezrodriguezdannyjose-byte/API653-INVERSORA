import { ChangeEvent, useEffect, useRef, useState } from 'react';
import { Camera, Check, Video, X } from 'lucide-react';
import { Modality, TankId } from '../data/activitiesData';
import {
  EvidenceRecord,
  optimizeCapturedImage,
  saveEvidence,
} from '../utils/evidenceStorage';

interface CameraPhotoCaptureControlProps {
  otCode: string;
  tank: TankId;
  modality: Modality;
  defaultTitle?: string;
  defaultNotes?: string;
  buttonLabel?: string;
  liveButtonLabel?: string;
  compact?: boolean;
  onPhotoSaved: (record: EvidenceRecord) => void;
}

export function CameraPhotoCaptureControl({
  otCode,
  tank,
  modality,
  defaultTitle,
  defaultNotes = 'Evidencia fotográfica de cierre técnico Nivel IV (QA/QC)',
  buttonLabel = 'Capturar Foto (Cámara)',
  liveButtonLabel = 'Cámara en Vivo',
  compact = false,
  onPhotoSaved,
}: CameraPhotoCaptureControlProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [liveModalOpen, setLiveModalOpen] = useState(false);
  const [liveReady, setLiveReady] = useState(false);

  const stopLiveStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setLiveReady(false);
  };

  useEffect(() => {
    return () => {
      stopLiveStream();
    };
  }, []);

  useEffect(() => {
    if (!liveModalOpen) {
      stopLiveStream();
      return;
    }

    let cancelled = false;
    async function startCamera() {
      setErrorMsg(null);
      setLiveReady(false);
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        setErrorMsg(
          'Este navegador no expone cámara en vivo (getUserMedia). Use "Capturar Foto (Cámara)".'
        );
        setLiveModalOpen(false);
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
          setLiveReady(true);
        }
      } catch {
        if (!cancelled) {
          setErrorMsg(
            'No se pudo acceder a la cámara en vivo (permiso denegado o sin dispositivo). Use "Capturar Foto (Cámara)".'
          );
          setLiveModalOpen(false);
        }
      }
    }

    void startCamera();
    return () => {
      cancelled = true;
      stopLiveStream();
    };
  }, [liveModalOpen]);

  const persistBlobAsEvidence = async (blob: Blob, mimeType: string) => {
    const file = new File([blob], `evidencia_${otCode}_${Date.now()}.jpg`, {
      type: mimeType || 'image/jpeg',
    });
    const processed = await optimizeCapturedImage(file);
    const record: EvidenceRecord = {
      id: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      otCode,
      tank,
      modality,
      kind: 'image',
      title: defaultTitle?.trim() || `Evidencia Técnica Nivel IV · ${otCode}`,
      notes: defaultNotes,
      mimeType: processed.mimeType,
      sizeBytes: processed.blob.size,
      createdAt: new Date().toISOString(),
      blob: processed.blob,
    };
    await saveEvidence(record);
    onPhotoSaved(record);
  };

  const handleFileInputChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;

    setSaving(true);
    setErrorMsg(null);
    try {
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        if (!file.type.startsWith('image/')) continue;
        await persistBlobAsEvidence(file, file.type || 'image/jpeg');
      }
    } catch {
      setErrorMsg('No se pudo guardar la fotografía en el almacenamiento local del dispositivo.');
    } finally {
      setSaving(false);
      event.target.value = '';
    }
  };

  const handleCaptureLiveFrame = async () => {
    const video = videoRef.current;
    if (!video || !liveReady) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const vw = video.videoWidth || 1280;
      const vh = video.videoHeight || 720;
      const canvas = document.createElement('canvas');
      canvas.width = vw;
      canvas.height = vh;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Canvas no disponible');
      }
      ctx.drawImage(video, 0, 0, vw, vh);
      const snapshotBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.88)
      );
      if (!snapshotBlob) {
        throw new Error('No se pudo capturar el cuadro de la cámara');
      }
      await persistBlobAsEvidence(snapshotBlob, 'image/jpeg');
      setLiveModalOpen(false);
    } catch {
      setErrorMsg('Error al capturar la fotografía desde la cámara en vivo.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-1.5">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileInputChange}
        className="hidden"
      />

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={saving}
          onClick={() => fileInputRef.current?.click()}
          className={`inline-flex items-center gap-1.5 rounded-md bg-sky-700 font-bold text-white transition-colors hover:bg-sky-800 disabled:opacity-60 ${
            compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-2 text-xs'
          }`}
        >
          <Camera className="h-3.5 w-3.5 shrink-0" />
          <span>{saving ? 'Guardando...' : buttonLabel}</span>
        </button>

        <button
          type="button"
          disabled={saving}
          onClick={() => setLiveModalOpen(true)}
          className={`inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white font-semibold text-slate-800 transition-colors hover:border-sky-600 hover:text-sky-700 disabled:opacity-60 ${
            compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-2 text-xs'
          }`}
        >
          <Video className="h-3.5 w-3.5 shrink-0 text-sky-700" />
          <span>{liveButtonLabel}</span>
        </button>
      </div>

      {errorMsg && (
        <div className="rounded border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-800">
          {errorMsg}
        </div>
      )}

      {liveModalOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-stretch justify-stretch bg-slate-950 p-0"
          role="dialog"
          aria-modal="true"
          aria-label={`Cámara en vivo para evidencia técnica ${otCode}`}
          onClick={() => setLiveModalOpen(false)}
        >
          <div
            className="flex h-[100dvh] w-screen max-w-none flex-col overflow-hidden rounded-none border-0 bg-slate-900 text-white shadow-none"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex shrink-0 items-center justify-between border-b border-slate-800 px-3 py-2.5 sm:px-5 sm:py-3">
              <div className="min-w-0">
                <div className="text-xs font-bold uppercase tracking-wider text-sky-300">
                  Evidencia Fotográfica Nivel IV · {otCode}
                </div>
                <div className="truncate text-[11px] text-slate-300">
                  Enfoque el trabajo terminado en {tank} y pulse &quot;Tomar Fotografía&quot;
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLiveModalOpen(false)}
                aria-label="Cerrar cámara en vivo"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="relative flex min-h-0 flex-1 items-center justify-center bg-black">
              <video
                ref={videoRef}
                playsInline
                muted
                className="h-full w-full object-cover"
              />
              {!liveReady && (
                <div className="absolute inset-0 flex items-center justify-center bg-slate-950/70 text-xs text-slate-300">
                  Iniciando cámara del dispositivo...
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 px-4 py-3">
              <span className="text-[11px] text-slate-400">
                Se vinculará automáticamente al reporte PDF QA/QC de {otCode}.
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setLiveModalOpen(false)}
                  className="rounded-md border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={!liveReady || saving}
                  onClick={() => void handleCaptureLiveFrame()}
                  className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
                >
                  <Check className="h-3.5 w-3.5" />
                  {saving ? 'Guardando...' : 'Tomar Fotografía'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
