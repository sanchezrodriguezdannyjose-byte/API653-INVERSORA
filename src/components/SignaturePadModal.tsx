import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent, PointerEvent as ReactPointerEvent } from 'react';
import {
  Check,
  Eraser,
  ImagePlus,
  Loader2,
  PenTool,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { DigitalSignatureRecord, formatSignatureTimestamp } from '../data/cierreT2307Data';
import { processSignatureImageFile } from '../utils/signatureImageImport';

export interface SignatureModalTarget {
  kind: 'attendee' | 'approval';
  id: string;
  label: string;
  name: string;
  role: string;
  organization: string;
  contextTitle: string;
  existing?: DigitalSignatureRecord;
  matchingCount: number;
}

interface SignaturePadModalProps {
  target: SignatureModalTarget | null;
  onClose: () => void;
  onSave: (record: DigitalSignatureRecord, syncMatchingName: boolean) => void;
  onClear?: (syncMatchingName: boolean) => void;
}

interface StrokePoint {
  x: number;
  y: number;
  t: number;
  pressure: number;
}

interface Stroke {
  color: string;
  baseWidth: number;
  points: StrokePoint[];
}

const INK_COLORS = [
  { id: 'navy', label: 'Azul bolígrafo', hex: '#1E3A8A' },
  { id: 'black', label: 'Negro ejecutivo', hex: '#0F172A' },
  { id: 'steel', label: 'Azul marino', hex: '#0F4C81' },
];

const PEN_WIDTHS = [
  { id: 'thin', label: 'Fino', value: 1.9 },
  { id: 'medium', label: 'Medio', value: 2.8 },
  { id: 'bold', label: 'Grueso', value: 3.9 },
];

function drawSmoothStroke(ctx: CanvasRenderingContext2D, stroke: Stroke): void {
  const pts = stroke.points;
  if (pts.length === 0) return;

  ctx.save();
  ctx.strokeStyle = stroke.color;
  ctx.fillStyle = stroke.color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (pts.length === 1) {
    const r = Math.max(0.9, stroke.baseWidth * 0.55);
    ctx.beginPath();
    ctx.arc(pts[0].x, pts[0].y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  let prevWidth = stroke.baseWidth;
  for (let i = 1; i < pts.length; i += 1) {
    const p0 = pts[i - 1];
    const p1 = pts[i];
    const dt = Math.max(1, p1.t - p0.t);
    const dist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
    const velocity = dist / dt; // px/ms

    // Real pen feel: faster strokes taper subtly; stylus pressure boosts weight smoothly
    const pressureFactor = p1.pressure > 0 && p1.pressure !== 0.5 ? 0.55 + p1.pressure * 0.9 : 1;
    const velocityFactor = Math.max(0.62, Math.min(1.22, 1.16 - velocity * 0.32));
    const targetWidth = stroke.baseWidth * pressureFactor * velocityFactor;
    const width = prevWidth * 0.65 + targetWidth * 0.35;
    prevWidth = width;

    const midPrevX = i > 1 ? (pts[i - 2].x + p0.x) / 2 : p0.x;
    const midPrevY = i > 1 ? (pts[i - 2].y + p0.y) / 2 : p0.y;
    const midCurrX = (p0.x + p1.x) / 2;
    const midCurrY = (p0.y + p1.y) / 2;

    ctx.beginPath();
    ctx.lineWidth = width;
    ctx.moveTo(midPrevX, midPrevY);
    ctx.quadraticCurveTo(p0.x, p0.y, midCurrX, midCurrY);
    ctx.stroke();
  }

  const last = pts[pts.length - 1];
  const prev = pts[pts.length - 2];
  ctx.beginPath();
  ctx.lineWidth = prevWidth;
  ctx.moveTo((prev.x + last.x) / 2, (prev.y + last.y) / 2);
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
  ctx.restore();
}

function exportTrimmedSignaturePng(strokes: Stroke[], inkColor: string): DigitalSignatureRecord | null {
  if (strokes.length === 0) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxBrush = 4;

  for (const s of strokes) {
    maxBrush = Math.max(maxBrush, s.baseWidth * 1.35);
    for (const p of s.points) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
  }

  if (!Number.isFinite(minX) || !Number.isFinite(minY)) return null;

  const pad = Math.ceil(maxBrush + 12);
  const srcX = minX - pad;
  const srcY = minY - pad;
  const rawW = Math.max(48, maxX - minX + pad * 2);
  const rawH = Math.max(28, maxY - minY + pad * 2);

  // Render crisp 2x transparent PNG capped at 680px wide for compact localStorage & sharp print/PDF
  const maxOutW = 680;
  const scale = Math.min(2, maxOutW / rawW);
  const outW = Math.max(48, Math.round(rawW * scale));
  const outH = Math.max(28, Math.round(rawH * scale));

  const offscreen = document.createElement('canvas');
  offscreen.width = outW;
  offscreen.height = outH;
  const ctx = offscreen.getContext('2d');
  if (!ctx) return null;

  ctx.scale(scale, scale);
  ctx.translate(-srcX, -srcY);
  for (const stroke of strokes) {
    drawSmoothStroke(ctx, stroke);
  }

  return {
    dataUrl: offscreen.toDataURL('image/png'),
    width: outW,
    height: outH,
    signedAt: new Date().toISOString(),
    inkColor,
  };
}

export function SignaturePadModal({
  target,
  onClose,
  onSave,
  onClear,
}: SignaturePadModalProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeStrokeRef = useRef<Stroke | null>(null);
  const strokesRef = useRef<Stroke[]>([]);
  const canvasSizeRef = useRef({ width: 640, height: 220 });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadedFileRef = useRef<File | null>(null);

  const [inkColor, setInkColor] = useState<string>(INK_COLORS[0].hex);
  const [penWidth, setPenWidth] = useState<number>(PEN_WIDTHS[1].value);
  const [strokeCount, setStrokeCount] = useState(0);
  const [isDrawing, setIsDrawing] = useState(false);
  const [syncMatching, setSyncMatching] = useState(true);
  const [editingExisting, setEditingExisting] = useState(false);
  const [mode, setMode] = useState<'draw' | 'image'>('draw');
  const [removeWhiteBg, setRemoveWhiteBg] = useState(true);
  const [uploadedRecord, setUploadedRecord] = useState<DigitalSignatureRecord | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const redrawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const { width, height } = canvasSizeRef.current;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    for (const s of strokesRef.current) {
      drawSmoothStroke(ctx, s);
    }
    if (activeStrokeRef.current) {
      drawSmoothStroke(ctx, activeStrokeRef.current);
    }
  }, []);

  // Reset state whenever a new signer target opens
  useEffect(() => {
    if (!target) return;
    strokesRef.current = [];
    activeStrokeRef.current = null;
    uploadedFileRef.current = null;
    setStrokeCount(0);
    setIsDrawing(false);
    setInkColor(target.existing?.inkColor || INK_COLORS[0].hex);
    setSyncMatching(target.matchingCount > 0);
    setEditingExisting(!target.existing);
    setMode('draw');
    setRemoveWhiteBg(true);
    setUploadedRecord(null);
    setUploadedFileName('');
    setUploadBusy(false);
    setUploadError(null);
    setIsDraggingFile(false);
  }, [target]);

  // Keep canvas HiDPI & responsive to modal width changes
  useEffect(() => {
    if (!target || !editingExisting || mode !== 'draw') return;
    const el = containerRef.current;
    const canvas = canvasRef.current;
    if (!el || !canvas) return;

    const resize = () => {
      const rect = el.getBoundingClientRect();
      const width = Math.max(260, Math.round(rect.width));
      const height = Math.max(190, Math.min(250, Math.round(rect.height || 220)));
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      const prev = canvasSizeRef.current;

      // Rescale existing strokes proportionally if window rotates/resizes
      if (prev.width > 0 && prev.height > 0 && strokesRef.current.length > 0 && prev.width !== width) {
        const sx = width / prev.width;
        const sy = height / prev.height;
        strokesRef.current = strokesRef.current.map((s) => ({
          ...s,
          points: s.points.map((p) => ({ ...p, x: p.x * sx, y: p.y * sy })),
        }));
      }

      canvasSizeRef.current = { width, height };
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      redrawCanvas();
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [target, editingExisting, mode, redrawCanvas]);

  // Close with Escape
  useEffect(() => {
    if (!target) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [target, onClose]);

  const getPointerPoint = (e: ReactPointerEvent<HTMLCanvasElement>): StrokePoint => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      t: performance.now(),
      pressure: typeof e.pressure === 'number' ? e.pressure : 0.5,
    };
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic or unsupported pointer capture environments
    }
    const point = getPointerPoint(e);
    activeStrokeRef.current = {
      color: inkColor,
      baseWidth: penWidth,
      points: [point],
    };
    setIsDrawing(true);
    redrawCanvas();
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!activeStrokeRef.current) return;
    e.preventDefault();
    const native = e.nativeEvent;
    const coalesced =
      typeof native.getCoalescedEvents === 'function' ? native.getCoalescedEvents() : null;
    if (coalesced && coalesced.length > 0) {
      const rect = e.currentTarget.getBoundingClientRect();
      for (const ce of coalesced) {
        const last = activeStrokeRef.current.points[activeStrokeRef.current.points.length - 1];
        const x = ce.clientX - rect.left;
        const y = ce.clientY - rect.top;
        if (!last || Math.hypot(x - last.x, y - last.y) >= 0.7) {
          activeStrokeRef.current.points.push({
            x,
            y,
            t: performance.now(),
            pressure: typeof ce.pressure === 'number' ? ce.pressure : 0.5,
          });
        }
      }
    } else {
      const pt = getPointerPoint(e);
      const last = activeStrokeRef.current.points[activeStrokeRef.current.points.length - 1];
      if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 0.7) {
        activeStrokeRef.current.points.push(pt);
      }
    }
    redrawCanvas();
  };

  const finalizeStroke = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!activeStrokeRef.current) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if capture already released
    }
    strokesRef.current = [...strokesRef.current, activeStrokeRef.current];
    activeStrokeRef.current = null;
    setIsDrawing(false);
    setStrokeCount(strokesRef.current.length);
    redrawCanvas();
  };

  const handleUndo = () => {
    if (strokesRef.current.length === 0) return;
    strokesRef.current = strokesRef.current.slice(0, -1);
    setStrokeCount(strokesRef.current.length);
    redrawCanvas();
  };

  const handleClearCanvas = () => {
    strokesRef.current = [];
    activeStrokeRef.current = null;
    setStrokeCount(0);
    setIsDrawing(false);
    redrawCanvas();
  };

  const processUploadedFile = useCallback(
    async (file: File, stripWhite: boolean) => {
      setUploadBusy(true);
      setUploadError(null);
      try {
        const result = await processSignatureImageFile(file, {
          removeWhiteBackground: stripWhite,
          inkColorLabel: inkColor,
        });
        uploadedFileRef.current = file;
        setUploadedRecord(result.record);
        setUploadedFileName(result.fileName);
      } catch (err) {
        setUploadedRecord(null);
        setUploadError(
          err instanceof Error
            ? err.message
            : 'No se pudo cargar la imagen de firma.'
        );
      } finally {
        setUploadBusy(false);
      }
    },
    [inkColor]
  );

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    void processUploadedFile(file, removeWhiteBg);
  };

  const handleDropFile = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    void processUploadedFile(file, removeWhiteBg);
  };

  const handleToggleWhiteBg = (checked: boolean) => {
    setRemoveWhiteBg(checked);
    if (uploadedFileRef.current) {
      void processUploadedFile(uploadedFileRef.current, checked);
    }
  };

  const handleClearUploaded = () => {
    uploadedFileRef.current = null;
    setUploadedRecord(null);
    setUploadedFileName('');
    setUploadError(null);
  };

  const handleConfirm = () => {
    if (mode === 'image') {
      if (!uploadedRecord) return;
      onSave({ ...uploadedRecord, signedAt: new Date().toISOString() }, syncMatching);
      return;
    }
    if (strokesRef.current.length === 0) return;
    const record = exportTrimmedSignaturePng(strokesRef.current, inkColor);
    if (!record) return;
    onSave(record, syncMatching);
  };

  if (!target) return null;

  const hasNewInk = strokeCount > 0;
  const canConfirm = mode === 'image' ? Boolean(uploadedRecord) && !uploadBusy : hasNewInk;
  const showingExistingPreview = Boolean(target.existing) && !editingExisting;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-[2px] sm:p-5 print:hidden"
      role="dialog"
      aria-modal="true"
      aria-label={`Firma digital — ${target.name || target.label}`}
      onClick={onClose}
    >
      <div
        className="flex max-h-[94vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 bg-[#0F375F] px-5 py-3.5 text-white">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-sky-200">
              <PenTool className="h-3.5 w-3.5" />
              <span>{target.contextTitle}</span>
            </div>
            <h3 className="mt-0.5 truncate text-base font-bold leading-snug">
              {target.name || 'Representante sin nombre'}
            </h3>
            <p className="truncate text-xs text-sky-100/90">
              {[target.label, target.role, target.organization].filter(Boolean).join(' · ')}
            </p>
          </div>
          <button
            type="button"
            aria-label="Cerrar panel de firma"
            onClick={onClose}
            className="shrink-0 cursor-pointer rounded-lg p-1.5 text-white/90 transition-colors hover:bg-white/15"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          {showingExistingPreview && target.existing ? (
            <div className="space-y-3">
              <div className="flex flex-col items-center justify-center rounded-lg border border-slate-300 bg-[#FAFBFD] px-6 py-8">
                <div className="flex h-36 w-full max-w-md items-center justify-center">
                  <img
                    src={target.existing.dataUrl}
                    alt={`Firma registrada de ${target.name || target.label}`}
                    className="max-h-32 max-w-full object-contain mix-blend-multiply"
                  />
                </div>
                <div className="mt-2 w-full max-w-sm border-t border-slate-400 pt-2 text-center">
                  <p className="text-xs font-bold text-slate-900">{target.name || target.label}</p>
                  <p className="text-[11px] text-slate-500">
                    Firma registrada el {formatSignatureTimestamp(target.existing.signedAt)}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('draw');
                      setEditingExisting(true);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#0F375F] bg-white px-3.5 py-2 font-semibold text-[#0F375F] hover:bg-sky-50"
                  >
                    <PenTool className="h-3.5 w-3.5" />
                    Volver a firmar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('image');
                      setEditingExisting(true);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    Reemplazar con imagen
                  </button>
                </div>
                {onClear && (
                  <button
                    type="button"
                    onClick={() => onClear(syncMatching)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 font-semibold text-red-700 hover:bg-red-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Borrar firma
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* Mode switcher: Draw or Upload Image */}
              <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-slate-200 bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setMode('draw')}
                  className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-bold transition-colors ${
                    mode === 'draw'
                      ? 'bg-white text-[#0F375F] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <PenTool className="h-3.5 w-3.5" />
                  Dibujar firma
                </button>
                <button
                  type="button"
                  onClick={() => setMode('image')}
                  className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-bold transition-colors ${
                    mode === 'image'
                      ? 'bg-white text-[#0F375F] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ImagePlus className="h-3.5 w-3.5" />
                  Subir imagen
                </button>
              </div>

              {mode === 'draw' ? (
                <>
                  {/* Pen toolbar */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-slate-600">Tinta:</span>
                    {INK_COLORS.map((c) => {
                      const active = inkColor === c.hex;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          title={c.label}
                          aria-label={c.label}
                          onClick={() => setInkColor(c.hex)}
                          className={`h-6 w-6 cursor-pointer rounded-full border-2 transition-transform ${
                            active
                              ? 'scale-110 border-sky-500 ring-2 ring-sky-200'
                              : 'border-white shadow-sm hover:scale-105'
                          }`}
                          style={{ backgroundColor: c.hex }}
                        />
                      );
                    })}
                  </div>

                  <div className="h-4 w-px bg-slate-300" />

                  <div className="flex items-center gap-1">
                    <span className="mr-0.5 text-[11px] font-semibold text-slate-600">Trazo:</span>
                    {PEN_WIDTHS.map((w) => {
                      const active = penWidth === w.value;
                      return (
                        <button
                          key={w.id}
                          type="button"
                          onClick={() => setPenWidth(w.value)}
                          className={`cursor-pointer rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
                            active
                              ? 'bg-[#0F375F] text-white'
                              : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {w.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!hasNewInk}
                    onClick={handleUndo}
                    className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Deshacer
                  </button>
                  <button
                    type="button"
                    disabled={!hasNewInk}
                    onClick={handleClearCanvas}
                    className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-red-50 hover:border-red-200 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Eraser className="h-3.5 w-3.5" />
                    Limpiar
                  </button>
                </div>
              </div>

              {/* Touch signature canvas */}
              <div className="space-y-1.5">
                <div
                  ref={containerRef}
                  className={`relative h-[220px] w-full overflow-hidden rounded-xl border-2 bg-[#FCFDFE] transition-colors ${
                    isDrawing
                      ? 'border-[#0F375F] ring-2 ring-sky-200'
                      : 'border-dashed border-slate-300'
                  }`}
                >
                  {/* Subtle ruled drafting background */}
                  <div
                    className="pointer-events-none absolute inset-0 opacity-50"
                    style={{
                      backgroundImage:
                        'radial-gradient(circle at 1px 1px, #CBD5E1 0.8px, transparent 0)',
                      backgroundSize: '18px 18px',
                    }}
                  />

                  {/* Baseline & sign mark */}
                  <div className="pointer-events-none absolute bottom-10 left-6 right-6 flex items-end gap-2 border-b-2 border-slate-300 pb-0.5">
                    <span className="text-lg font-light leading-none text-slate-400">×</span>
                  </div>
                  <div className="pointer-events-none absolute bottom-3 left-6 right-6 flex items-center justify-between text-[10.5px] text-slate-500">
                    <span className="truncate font-semibold text-slate-600">
                      {target.name || target.label}
                    </span>
                    <span className="shrink-0 pl-2 font-mono text-[10px]">
                      {hasNewInk ? `${strokeCount} trazo(s)` : 'Área de firma'}
                    </span>
                  </div>

                  {/* Empty prompt */}
                  {!hasNewInk && !isDrawing && (
                    <div className="pointer-events-none absolute inset-x-0 top-12 flex flex-col items-center gap-1 text-center text-slate-400">
                      <PenTool className="h-5 w-5 opacity-70" />
                      <span className="text-xs font-medium">
                        Firme aquí con el dedo, lápiz óptico o ratón
                      </span>
                    </div>
                  )}

                  <canvas
                    ref={canvasRef}
                    aria-label="Lienzo táctil de firma manuscrita"
                    className="relative z-10 h-full w-full cursor-crosshair touch-none select-none"
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={finalizeStroke}
                    onPointerCancel={finalizeStroke}
                  />
                </div>
                <p className="text-[11px] text-slate-500">
                  La firma se guarda como imagen PNG transparente y se integra automáticamente en pantalla, impresión, PDF y Word. Cuando estás conectado con Google, también se sincroniza en tiempo real con todos los firmantes en cualquier dispositivo.
                </p>
              </div>
                </>
              ) : (
                <div className="space-y-3">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />

                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDraggingFile(true);
                    }}
                    onDragLeave={() => setIsDraggingFile(false)}
                    onDrop={handleDropFile}
                    className={`relative flex min-h-[220px] flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors ${
                      isDraggingFile
                        ? 'border-[#0F375F] bg-sky-50'
                        : uploadedRecord
                          ? 'border-emerald-300 bg-[#FCFDFE]'
                          : 'border-slate-300 bg-[#FCFDFE]'
                    }`}
                  >
                    {uploadBusy ? (
                      <div className="flex flex-col items-center gap-2 text-slate-600">
                        <Loader2 className="h-7 w-7 animate-spin text-[#0F375F]" />
                        <span className="text-xs font-semibold">Procesando imagen de firma...</span>
                      </div>
                    ) : uploadedRecord ? (
                      <div className="flex w-full flex-col items-center gap-3">
                        <div
                          className="flex h-32 w-full max-w-md items-center justify-center rounded-lg border border-slate-200 px-4 py-2"
                          style={{
                            backgroundImage:
                              'linear-gradient(45deg, #f1f5f9 25%, transparent 25%), linear-gradient(-45deg, #f1f5f9 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #f1f5f9 75%), linear-gradient(-45deg, transparent 75%, #f1f5f9 75%)',
                            backgroundSize: '14px 14px',
                            backgroundPosition: '0 0, 0 7px, 7px -7px, -7px 0px',
                          }}
                        >
                          <img
                            src={uploadedRecord.dataUrl}
                            alt={`Vista previa de firma de ${target.name || target.label}`}
                            className="max-h-28 max-w-full object-contain mix-blend-multiply"
                          />
                        </div>
                        <div className="flex flex-wrap items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            <Upload className="h-3.5 w-3.5" />
                            Cambiar imagen
                          </button>
                          <button
                            type="button"
                            onClick={handleClearUploaded}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Quitar
                          </button>
                        </div>
                        {uploadedFileName && (
                          <p className="max-w-full truncate text-[11px] text-slate-500">
                            Archivo: <span className="font-medium text-slate-700">{uploadedFileName}</span>
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-2.5">
                        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-sky-50 text-[#0F375F]">
                          <ImagePlus className="h-6 w-6" />
                        </div>
                        <div className="space-y-1">
                          <p className="text-sm font-bold text-slate-800">
                            Inserta tu firma desde una imagen
                          </p>
                          <p className="text-xs text-slate-500">
                            Acepta PNG, JPG o WebP (arrastra el archivo aquí o selecciónalo).
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#0F375F] px-4 py-2 text-xs font-bold text-white hover:bg-[#0B2947]"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          Seleccionar imagen
                        </button>
                      </div>
                    )}
                  </div>

                  <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={removeWhiteBg}
                      onChange={(e) => handleToggleWhiteBg(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 accent-[#0F375F]"
                    />
                    <span>
                      <strong className="font-semibold text-slate-900">Quitar fondo blanco automáticamente</strong>{' '}
                      <span className="text-slate-500">(recomendado para fotos en papel o JPG).</span>
                    </span>
                  </label>

                  {uploadError && (
                    <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
                      {uploadError}
                    </div>
                  )}

                  <p className="text-[11px] text-slate-500">
                    La imagen se recorta y optimiza automáticamente para verse nítida en pantalla, impresión, PDF y Word.
                  </p>
                </div>
              )}
            </>
          )}

          {/* Sync option across matching attendee / approval cards */}
          {target.matchingCount > 0 && (
            <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-sky-200 bg-sky-50/70 px-3 py-2 text-xs text-slate-800">
              <input
                type="checkbox"
                checked={syncMatching}
                onChange={(e) => setSyncMatching(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-[#0F375F]"
              />
              <span>
                <strong className="font-semibold text-slate-900">
                  Aplicar también donde coincida «{target.name}»
                </strong>{' '}
                <span className="text-slate-600">
                  ({target.matchingCount} espacio{target.matchingCount === 1 ? '' : 's'} adicional
                  {target.matchingCount === 1 ? '' : 'es'} en la lista de participantes y/o bloque de aprobación).
                </span>
              </span>
            </label>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            Cancelar
          </button>
          {showingExistingPreview ? (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#0F375F] px-4 py-2 text-xs font-bold text-white hover:bg-[#0B2947]"
            >
              <Check className="h-3.5 w-3.5" />
              Conservar firma
            </button>
          ) : (
            <button
              type="button"
              disabled={!canConfirm}
              onClick={handleConfirm}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#0F375F] px-4 py-2 text-xs font-bold text-white hover:bg-[#0B2947] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Check className="h-3.5 w-3.5" />
              Registrar firma
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
