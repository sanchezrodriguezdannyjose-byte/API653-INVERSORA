import { ChangeEvent, DragEvent, PointerEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Crop,
  ImagePlus,
  Loader2,
  Maximize2,
  RotateCcw,
  Sparkles,
  Upload,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  BrochureCropAreaNorm,
  BrochureCustomPhotoEntry,
  BrochureResolutionTier,
  cropAndFitBrochureImageDataUrl,
} from '../../utils/brochureDataAndStorage';

export type CropAspectPresetId = '4_3' | '3_2' | '16_9' | '1_1' | 'original';

interface CropTargetState {
  targetSlotId: string;
  isDualSlot: boolean;
  fileName: string;
  sourceUrl: string;
  naturalWidth: number;
  naturalHeight: number;
}

const ASPECT_PRESETS: {
  id: CropAspectPresetId;
  label: string;
  ratio: number | null;
}[] = [
  { id: '4_3', label: '4:3 (Carta)', ratio: 4 / 3 },
  { id: '3_2', label: '3:2 (Estándar)', ratio: 3 / 2 },
  { id: '16_9', label: '16:9 (Portada)', ratio: 16 / 9 },
  { id: '1_1', label: '1:1 (Doble)', ratio: 1 },
  { id: 'original', label: 'Original', ratio: null },
];

function computeNormalizedCropBox(params: {
  natW: number;
  natH: number;
  targetRatio: number | null;
  zoom: number;
  panX: number; // -1 .. 1
  panY: number; // -1 .. 1
}): BrochureCropAreaNorm {
  const { natW, natH, targetRatio, zoom, panX, panY } = params;
  const srcRatio = natW / Math.max(1, natH);
  const desiredRatio = targetRatio ?? srcRatio;

  let baseW = 1;
  let baseH = 1;
  if (desiredRatio > srcRatio) {
    baseW = 1;
    baseH = srcRatio / desiredRatio;
  } else {
    baseH = 1;
    baseW = desiredRatio / srcRatio;
  }

  const safeZoom = Math.max(1, Math.min(3, zoom));
  const w = Math.max(0.1, Math.min(1, baseW / safeZoom));
  const h = Math.max(0.1, Math.min(1, baseH / safeZoom));

  const maxOffsetX = Math.max(0, 1 - w);
  const maxOffsetY = Math.max(0, 1 - h);
  const x = Math.max(0, Math.min(maxOffsetX, (maxOffsetX / 2) * (1 + panX)));
  const y = Math.max(0, Math.min(maxOffsetY, (maxOffsetY / 2) * (1 + panY)));

  return { x, y, width: w, height: h };
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer el archivo seleccionado.'));
    reader.onload = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      if (!res) reject(new Error('Archivo de imagen vacío.'));
      else resolve(res);
    };
    reader.readAsDataURL(file);
  });
}

function loadImageDimensions(url: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () =>
      resolve({
        width: Math.max(1, img.naturalWidth || img.width),
        height: Math.max(1, img.naturalHeight || img.height),
      });
    img.onerror = () =>
      reject(new Error('No se pudo cargar la imagen para edición.'));
    img.src = url;
  });
}

export interface BrochureImageSlotManagerProps {
  slotId: string;
  primaryUrl: string;
  secondaryUrl?: string;
  alt: string;
  caption?: string;
  singleHeightClass?: string;
  dualHeightClass?: string;
  compact?: boolean;
  customPhotos: Record<string, BrochureCustomPhotoEntry>;
  onSaveCroppedPhoto: (
    targetSlotId: string,
    dataUrl: string,
    fileName: string
  ) => Promise<void>;
  onBatchAutoFitTwoPhotos: (
    primaryFile: File,
    secondaryFile: File,
    baseSlotId: string
  ) => Promise<void>;
  onRestorePhoto: (targetSlotId: string, customMsg?: string) => Promise<void>;
  onError?: (message: string) => void;
}

export function BrochureImageSlotManager({
  slotId,
  primaryUrl,
  secondaryUrl,
  alt,
  caption,
  singleHeightClass = 'h-56 sm:h-60',
  dualHeightClass = 'h-52 sm:h-56',
  compact = false,
  customPhotos,
  onSaveCroppedPhoto,
  onBatchAutoFitTwoPhotos,
  onRestorePhoto,
  onError,
}: BrochureImageSlotManagerProps) {
  const secondSlotId = `${slotId}_2`;
  const hasCustom1 = Boolean(customPhotos[slotId]);
  const hasCustom2 = Boolean(customPhotos[secondSlotId]);

  const inputRef1 = useRef<HTMLInputElement | null>(null);
  const inputRef2 = useRef<HTMLInputElement | null>(null);

  const [isDragOver, setIsDragOver] = useState<boolean>(false);
  const [busyMessage, setBusyMessage] = useState<string | null>(null);
  const [cropTarget, setCropTarget] = useState<CropTargetState | null>(null);

  const openCropperFromUrl = async (
    targetSlotId: string,
    sourceUrl: string,
    fileName: string,
    isDualSlot: boolean
  ) => {
    try {
      setBusyMessage('Cargando lienzo de recorte...');
      const dims = await loadImageDimensions(sourceUrl);
      setCropTarget({
        targetSlotId,
        isDualSlot,
        fileName,
        sourceUrl,
        naturalWidth: dims.width,
        naturalHeight: dims.height,
      });
    } catch (err) {
      onError?.(
        err instanceof Error
          ? err.message
          : 'No se pudo abrir la imagen para recorte.'
      );
    } finally {
      setBusyMessage(null);
    }
  };

  const handleFileInputSelected = async (
    targetSlotId: string,
    e: ChangeEvent<HTMLInputElement>
  ) => {
    const files = Array.from(e.target.files ?? []).filter((f) =>
      f.type.startsWith('image/')
    );
    e.target.value = '';
    if (files.length === 0) return;

    if (targetSlotId === slotId && files.length >= 2) {
      setBusyMessage('Ajustando resolución de 2 imágenes...');
      try {
        await onBatchAutoFitTwoPhotos(files[0], files[1], slotId);
      } catch (err) {
        onError?.(
          err instanceof Error
            ? err.message
            : 'No se pudieron procesar ambas imágenes.'
        );
      } finally {
        setBusyMessage(null);
      }
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(files[0]);
      const isDual = targetSlotId === secondSlotId || hasCustom2;
      await openCropperFromUrl(targetSlotId, dataUrl, files[0].name, isDual);
    } catch (err) {
      onError?.(
        err instanceof Error ? err.message : 'Error leyendo la imagen.'
      );
    }
  };

  const handleDragOver = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragOver) setIsDragOver(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setIsDragOver(false);
  };

  const handleDropOnSlot = async (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);

    const droppedFiles = Array.from(e.dataTransfer.files ?? []).filter((f) =>
      f.type.startsWith('image/')
    );
    if (droppedFiles.length === 0) {
      onError?.('Suelta archivos de imagen válidos (JPG, PNG o WEBP).');
      return;
    }

    if (droppedFiles.length >= 2) {
      setBusyMessage('Ajustando automáticamente 2 imágenes para márgenes...');
      try {
        await onBatchAutoFitTwoPhotos(droppedFiles[0], droppedFiles[1], slotId);
      } catch (err) {
        onError?.(
          err instanceof Error
            ? err.message
            : 'Error ajustando las dos imágenes arrastradas.'
        );
      } finally {
        setBusyMessage(null);
      }
      return;
    }

    // Single image dropped: if Foto 1 already has a custom photo and Foto 2 is empty,
    // offer/open for Foto 2 if user holds Alt or if Foto 1 is custom? Better: assign to Foto 2 if Foto 1 is custom and Foto 2 is empty, otherwise Foto 1.
    const targetSlotId = hasCustom1 && !hasCustom2 ? secondSlotId : slotId;
    try {
      const dataUrl = await readFileAsDataUrl(droppedFiles[0]);
      await openCropperFromUrl(
        targetSlotId,
        dataUrl,
        droppedFiles[0].name,
        targetSlotId === secondSlotId || hasCustom2
      );
    } catch (err) {
      onError?.(
        err instanceof Error ? err.message : 'Error cargando imagen arrastrada.'
      );
    }
  };

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={(e) => void handleDropOnSlot(e)}
      className={`brochure-image-slot group relative min-w-0 max-w-full overflow-hidden rounded-lg border transition-colors ${
        isDragOver
          ? 'border-sky-600 bg-sky-50/80 ring-2 ring-sky-500/30'
          : 'border-slate-200 bg-slate-50/70'
      } ${compact ? 'p-2' : 'p-2.5'}`}
    >
      <input
        ref={inputRef1}
        type="file"
        accept="image/*"
        multiple
        onChange={(e) => void handleFileInputSelected(slotId, e)}
        className="hidden"
        aria-label={`Subir hasta 2 fotos para ${alt}`}
      />
      <input
        ref={inputRef2}
        type="file"
        accept="image/*"
        onChange={(e) => void handleFileInputSelected(secondSlotId, e)}
        className="hidden"
        aria-label={`Subir segunda foto opcional para ${alt}`}
      />

      {/* Image Frame Bounded Strictly Within Document Margins */}
      <div className="relative w-full max-w-full overflow-hidden rounded-md bg-white">
        {secondaryUrl ? (
          <div className="grid grid-cols-2 gap-2">
            <div className="min-w-0 overflow-hidden rounded-md border border-slate-200 bg-slate-100">
              <img
                src={primaryUrl}
                alt={`${alt} (Foto 1)`}
                className={`${dualHeightClass} w-full max-w-full object-cover`}
              />
            </div>
            <div className="min-w-0 overflow-hidden rounded-md border border-slate-200 bg-slate-100">
              <img
                src={secondaryUrl}
                alt={`${alt} (Foto 2)`}
                className={`${dualHeightClass} w-full max-w-full object-cover`}
              />
            </div>
          </div>
        ) : (
          <div className="min-w-0 overflow-hidden rounded-md border border-slate-200 bg-slate-100">
            <img
              src={primaryUrl}
              alt={alt}
              className={`${singleHeightClass} w-full max-w-full object-cover`}
            />
          </div>
        )}

        {isDragOver && (
          <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-1.5 rounded-md border-2 border-dashed border-sky-600 bg-sky-900/75 p-4 text-center text-white">
            <Upload className="h-6 w-6" />
            <span className="text-xs font-bold">
              Suelta hasta 2 imágenes aquí
            </span>
            <span className="text-[11px] text-sky-100">
              Se abrirá recorte y ajuste automático a márgenes
            </span>
          </div>
        )}

        {busyMessage && (
          <div className="absolute inset-0 z-10 flex items-center justify-center gap-2 rounded-md bg-slate-900/70 text-xs font-semibold text-white">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>{busyMessage}</span>
          </div>
        )}
      </div>

      {/* Caption + Drag & Drop / Crop Toolbar */}
      <div className="mt-2 flex flex-col gap-2 px-0.5">
        {caption && (
          <div className="text-xs italic text-slate-600">{caption}</div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <span className="text-[11px] text-slate-500">
            Arrastra 1 o 2 fotos aquí · Auto-ajuste de resolución ({secondaryUrl ? '2/2' : '1/2'})
          </span>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => inputRef1.current?.click()}
              className="inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 transition-colors hover:border-sky-600 hover:bg-sky-50 hover:text-sky-900"
            >
              <Upload className="h-3 w-3" />
              <span>{hasCustom1 ? 'Cambiar Foto 1' : 'Subir Foto'}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                void openCropperFromUrl(
                  slotId,
                  primaryUrl,
                  customPhotos[slotId]?.fileName ?? `${slotId}.jpg`,
                  Boolean(secondaryUrl)
                )
              }
              title="Recortar y ajustar resolución de Foto 1"
              className="inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:border-sky-600 hover:text-sky-900"
            >
              <Crop className="h-3 w-3" />
              <span>{secondaryUrl ? 'Recortar 1' : 'Recortar'}</span>
            </button>

            {hasCustom1 && (
              <button
                type="button"
                onClick={() => void onRestorePhoto(slotId)}
                title="Restaurar fotografía original"
                className="inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:border-rose-400 hover:text-rose-700"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Base</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => inputRef2.current?.click()}
              title="Agregar o cambiar 2ª fotografía paralela"
              className="inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-md border border-dashed border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:border-sky-600 hover:bg-sky-50 hover:text-sky-900"
            >
              <ImagePlus className="h-3 w-3" />
              <span>{secondaryUrl ? 'Cambiar 2ª' : '+ 2ª Foto'}</span>
            </button>

            {secondaryUrl && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    void openCropperFromUrl(
                      secondSlotId,
                      secondaryUrl,
                      customPhotos[secondSlotId]?.fileName ?? `${secondSlotId}.jpg`,
                      true
                    )
                  }
                  title="Recortar y ajustar resolución de Foto 2"
                  className="inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:border-sky-600 hover:text-sky-900"
                >
                  <Crop className="h-3 w-3" />
                  <span>Recortar 2</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void onRestorePhoto(
                      secondSlotId,
                      'Segunda fotografía eliminada del bloque.'
                    )
                  }
                  title="Quitar segunda fotografía"
                  className="inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-md border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                >
                  <X className="h-3 w-3" />
                  <span>Quitar 2ª</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Interactive Canvas Crop & Auto-Resolution Modal */}
      {cropTarget && (
        <BrochureImageCropModal
          target={cropTarget}
          defaultAspect={slotId === 'cover_hero' && !cropTarget.isDualSlot ? '16_9' : '4_3'}
          onCancel={() => setCropTarget(null)}
          onConfirm={async (croppedDataUrl) => {
            await onSaveCroppedPhoto(
              cropTarget.targetSlotId,
              croppedDataUrl,
              cropTarget.fileName
            );
            setCropTarget(null);
          }}
        />
      )}
    </div>
  );
}

function BrochureImageCropModal({
  target,
  defaultAspect,
  onCancel,
  onConfirm,
}: {
  target: CropTargetState;
  defaultAspect: CropAspectPresetId;
  onCancel: () => void;
  onConfirm: (croppedDataUrl: string) => Promise<void>;
}) {
  const [aspectId, setAspectId] = useState<CropAspectPresetId>(defaultAspect);
  const [resolutionTier, setResolutionTier] =
    useState<BrochureResolutionTier>('print_high');
  const [zoom, setZoom] = useState<number>(1);
  const [panX, setPanX] = useState<number>(0); // -1 .. 1
  const [panY, setPanY] = useState<number>(0); // -1 .. 1
  const [saving, setSaving] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
  }>({ active: false, startX: 0, startY: 0, origPanX: 0, origPanY: 0 });

  const activePreset =
    ASPECT_PRESETS.find((p) => p.id === aspectId) ?? ASPECT_PRESETS[0];

  const cropNorm = useMemo(
    () =>
      computeNormalizedCropBox({
        natW: target.naturalWidth,
        natH: target.naturalHeight,
        targetRatio: activePreset.ratio,
        zoom,
        panX,
        panY,
      }),
    [target.naturalWidth, target.naturalHeight, activePreset.ratio, zoom, panX, panY]
  );

  // Compute exact auto-adjusted output resolution inside document margins
  const outputDimensions = useMemo(() => {
    const sw = Math.max(10, Math.round(cropNorm.width * target.naturalWidth));
    const sh = Math.max(10, Math.round(cropNorm.height * target.naturalHeight));
    const maxW = target.isDualSlot
      ? resolutionTier === 'print_high'
        ? 960
        : 760
      : resolutionTier === 'print_high'
        ? 1400
        : 1100;
    const maxH = target.isDualSlot
      ? resolutionTier === 'print_high'
        ? 720
        : 570
      : resolutionTier === 'print_high'
        ? 1050
        : 825;
    const minW = target.isDualSlot ? 520 : 720;
    let scale = Math.min(1, maxW / sw, maxH / sh);
    if (sw < minW) scale = Math.min(1.5, minW / sw, maxH / sh);
    const outW = Math.max(10, Math.round(sw * scale));
    const outH = Math.max(10, Math.round(sh * scale));
    const printQualityOk = sw >= minW;
    return {
      width: outW,
      height: outH,
      maxW,
      maxH,
      printQualityOk,
      aspectText: activePreset.ratio
        ? activePreset.label.split(' ')[0]
        : `${(outW / Math.max(1, outH)).toFixed(2)}:1`,
    };
  }, [
    cropNorm,
    target.naturalWidth,
    target.naturalHeight,
    target.isDualSlot,
    resolutionTier,
    activePreset,
  ]);

  useEffect(() => {
    let active = true;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!active) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const cw = canvas.width;
      const ch = canvas.height;
      ctx.clearRect(0, 0, cw, ch);
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(0, 0, cw, ch);

      const sx = cropNorm.x * target.naturalWidth;
      const sy = cropNorm.y * target.naturalHeight;
      const sw = cropNorm.width * target.naturalWidth;
      const sh = cropNorm.height * target.naturalHeight;

      const boxRatio = cw / ch;
      const cropRatio = sw / Math.max(1, sh);
      let drawW = cw;
      let drawH = ch;
      if (cropRatio > boxRatio) {
        drawW = cw - 24;
        drawH = drawW / cropRatio;
      } else {
        drawH = ch - 24;
        drawW = drawH * cropRatio;
      }
      const dx = (cw - drawW) / 2;
      const dy = (ch - drawH) / 2;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, sx, sy, sw, sh, dx, dy, drawW, drawH);

      // Subtle rule-of-thirds & margin-safe crop border
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.strokeRect(dx, dy, drawW, drawH);

      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1;
      for (let i = 1; i <= 2; i += 1) {
        const gx = dx + (drawW * i) / 3;
        const gy = dy + (drawH * i) / 3;
        ctx.beginPath();
        ctx.moveTo(gx, dy);
        ctx.lineTo(gx, dy + drawH);
        ctx.moveTo(dx, gy);
        ctx.lineTo(dx + drawW, gy);
        ctx.stroke();
      }
    };
    img.src = target.sourceUrl;
    return () => {
      active = false;
    };
  }, [target.sourceUrl, target.naturalWidth, target.naturalHeight, cropNorm]);

  const handlePointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origPanX: panX,
      origPanY: panY,
    };
  };

  const handlePointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!dragStateRef.current.active) return;
    const dx = e.clientX - dragStateRef.current.startX;
    const dy = e.clientY - dragStateRef.current.startY;
    const sensitivity = 0.01;
    setPanX(
      Math.max(-1, Math.min(1, dragStateRef.current.origPanX - dx * sensitivity))
    );
    setPanY(
      Math.max(-1, Math.min(1, dragStateRef.current.origPanY - dy * sensitivity))
    );
  };

  const handlePointerUp = () => {
    dragStateRef.current.active = false;
  };

  const handleApplyCrop = async () => {
    setSaving(true);
    try {
      const fitted = await cropAndFitBrochureImageDataUrl({
        sourceUrl: target.sourceUrl,
        crop: cropNorm,
        isDualSlot: target.isDualSlot,
        resolutionTier,
      });
      await onConfirm(fitted.dataUrl);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Recorte y ajuste automático de imagen"
      className="sgm-modal-backdrop"
    >
      <div className="sgm-modal-panel max-w-2xl">
        <div className="sgm-modal-header-light">
          <div>
            <h3 className="text-sm font-bold text-slate-900 sm:text-base">
              Recorte y Ajuste Automático de Resolución
            </h3>
            <p className="mt-0.5 text-xs text-slate-600">
              Arrastra la imagen para reencuadrar. El motor ajusta automáticamente la resolución dentro de los márgenes del brochure.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="sgm-close-btn"
            aria-label="Cerrar editor de recorte"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="sgm-modal-body">
          <div className="overflow-hidden rounded-lg border border-slate-300 bg-slate-900">
            <canvas
              ref={canvasRef}
              width={640}
              height={380}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="h-64 w-full cursor-grab touch-none object-contain active:cursor-grabbing sm:h-72"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <Maximize2 className="h-3.5 w-3.5 text-sky-700" />
                <span>Proporción de Margen</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {ASPECT_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setAspectId(preset.id);
                      setPanX(0);
                      setPanY(0);
                    }}
                    className={`rounded-md border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                      aspectId === preset.id
                        ? 'border-sky-700 bg-sky-700 text-white'
                        : 'border-slate-300 bg-white text-slate-700 hover:border-sky-600'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-800">
                <span className="inline-flex items-center gap-1.5">
                  <ZoomIn className="h-3.5 w-3.5 text-sky-700" />
                  Zoom de Encuadre
                </span>
                <span className="font-mono tabular-nums text-sky-800">
                  {zoom.toFixed(2)}×
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={3}
                step={0.05}
                value={zoom}
                onChange={(e) => setZoom(parseFloat(e.target.value))}
                className="w-full accent-sky-700"
                aria-label="Zoom de recorte"
              />
              <div className="mt-1 flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setZoom(1);
                    setPanX(0);
                    setPanY(0);
                  }}
                  className="text-[11px] font-semibold text-slate-600 hover:text-slate-900"
                >
                  Restablecer encuadre
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                <Sparkles className="h-3.5 w-3.5 text-sky-700" />
                Optimización de Resolución para Impresión sin Exceder Márgenes
              </span>
              <div className="inline-flex rounded-md border border-slate-300 bg-white p-0.5">
                <button
                  type="button"
                  onClick={() => setResolutionTier('print_high')}
                  className={`rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
                    resolutionTier === 'print_high'
                      ? 'bg-sky-700 text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  Alta Impresión (300 DPI)
                </button>
                <button
                  type="button"
                  onClick={() => setResolutionTier('carta_balanced')}
                  className={`rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
                    resolutionTier === 'carta_balanced'
                      ? 'bg-sky-700 text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  Carta Ligera
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2 text-[11px]">
              <span className={outputDimensions.printQualityOk ? 'font-medium text-emerald-800' : 'font-medium text-amber-800'}>
                {outputDimensions.printQualityOk
                  ? `Calidad óptima de impresión · Proporción bloqueada (${outputDimensions.aspectText})`
                  : `Resolución original reducida · Escalado seguro ≤ 1.5× (${outputDimensions.aspectText})`}
              </span>
              <span className="font-mono font-bold tabular-nums text-slate-900">
                Salida: {outputDimensions.width} × {outputDimensions.height} px (máx. {outputDimensions.maxW}×{outputDimensions.maxH})
              </span>
            </div>
          </div>
        </div>

        <div className="sgm-modal-footer">
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className="sgm-btn-secondary"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => void handleApplyCrop()}
            disabled={saving}
            className="sgm-btn-primary"
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Check className="h-3.5 w-3.5" />
            )}
            Aplicar Recorte y Guardar
          </button>
        </div>
      </div>
    </div>
  );
}
