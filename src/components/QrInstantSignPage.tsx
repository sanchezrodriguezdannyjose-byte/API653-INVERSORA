import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent, PointerEvent as ReactPointerEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Eraser,
  ImagePlus,
  Loader2,
  PenTool,
  RotateCcw,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  DigitalSignatureRecord,
  formatSignatureTimestamp,
} from '../data/cierreT2307Data';
import {
  SignatureInviteDocRecord,
  getSignatureInviteByToken,
  isInviteExpired,
  submitSignatureForInvite,
} from '../utils/remoteSignatureSync';
import { processSignatureImageFile } from '../utils/signatureImageImport';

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
    const velocity = dist / dt;

    const pressureFactor =
      p1.pressure > 0 && p1.pressure !== 0.5 ? 0.55 + p1.pressure * 0.9 : 1;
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

function exportTrimmedSignaturePng(
  strokes: Stroke[],
  inkColor: string
): DigitalSignatureRecord | null {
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

interface QrInstantSignPageProps {
  token: string;
}

export function QrInstantSignPage({ token }: QrInstantSignPageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeStrokeRef = useRef<Stroke | null>(null);
  const strokesRef = useRef<Stroke[]>([]);
  const canvasSizeRef = useRef({ width: 320, height: 220 });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadedFileRef = useRef<File | null>(null);

  const [loading, setLoading] = useState(true);
  const [invite, setInvite] = useState<SignatureInviteDocRecord | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [signerName, setSignerName] = useState('');
  const [inkColor, setInkColor] = useState<string>(INK_COLORS[0].hex);
  const [strokeCount, setStrokeCount] = useState(0);
  const [isDrawing, setIsDrawing] = useState(false);
  const [mode, setMode] = useState<'draw' | 'image'>('draw');
  const [removeWhiteBg, setRemoveWhiteBg] = useState(true);
  const [uploadedRecord, setUploadedRecord] = useState<DigitalSignatureRecord | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [uploadBusy, setUploadBusy] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedRecord, setSubmittedRecord] = useState<DigitalSignatureRecord | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    void getSignatureInviteByToken(token)
      .then((docData) => {
        if (cancelled) return;
        setInvite(docData);
        setSignerName(docData?.signerName || '');
        if (!docData) {
          setLoadError(
            'Este código QR no existe o fue eliminado. Solicita un nuevo código QR.'
          );
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoadError(
            'No se pudo cargar la solicitud de firma. Revisa tu conexión a internet e intenta nuevamente.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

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

  const canSign =
    invite !== null &&
    invite.status === 'pending' &&
    !isInviteExpired(invite) &&
    !submittedRecord;

  useEffect(() => {
    if (!canSign || mode !== 'draw') return;
    const el = containerRef.current;
    const canvas = canvasRef.current;
    if (!el || !canvas) return;

    const resize = () => {
      const rect = el.getBoundingClientRect();
      const width = Math.max(240, Math.round(rect.width));
      const height = Math.max(200, Math.min(270, Math.round(rect.height || 230)));
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      const prev = canvasSizeRef.current;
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
  }, [canSign, mode, redrawCanvas]);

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
      // ignore unsupported pointer capture
    }
    activeStrokeRef.current = {
      color: inkColor,
      baseWidth: 2.9,
      points: [getPointerPoint(e)],
    };
    setIsDrawing(true);
    setSubmitError(null);
    redrawCanvas();
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!activeStrokeRef.current) return;
    e.preventDefault();
    const pt = getPointerPoint(e);
    const last = activeStrokeRef.current.points[activeStrokeRef.current.points.length - 1];
    if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 0.7) {
      activeStrokeRef.current.points.push(pt);
    }
    redrawCanvas();
  };

  const finalizeStroke = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!activeStrokeRef.current) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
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

  const handleClear = () => {
    strokesRef.current = [];
    activeStrokeRef.current = null;
    setStrokeCount(0);
    setIsDrawing(false);
    setSubmitError(null);
    redrawCanvas();
  };

  const processUploadedFile = useCallback(
    async (file: File, stripWhite: boolean) => {
      setUploadBusy(true);
      setSubmitError(null);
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
        setSubmitError(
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
    setSubmitError(null);
  };

  const canSubmitSignature =
    mode === 'image' ? Boolean(uploadedRecord) && !uploadBusy : strokeCount > 0;

  const handleSubmit = async () => {
    if (!invite) return;
    const cleanName = signerName.trim();
    if (!cleanName) {
      setSubmitError('Escribe tu nombre antes de enviar la firma.');
      return;
    }

    const record =
      mode === 'image'
        ? uploadedRecord
          ? { ...uploadedRecord, signedAt: new Date().toISOString() }
          : null
        : exportTrimmedSignaturePng(strokesRef.current, inkColor);
    if (!record) return;

    setSubmitting(true);
    setSubmitError(null);
    try {
      await submitSignatureForInvite(token, record, cleanName);
      setSubmittedRecord(record);
      setInvite((prev) =>
        prev
          ? {
              ...prev,
              status: 'signed',
              signerName: cleanName,
              dataUrl: record.dataUrl,
              width: record.width,
              height: record.height,
              inkColor: record.inkColor,
              signedAtIso: record.signedAt,
            }
          : prev
      );
    } catch {
      setSubmitError(
        'No se pudo enviar tu firma. Es posible que el código QR ya haya sido usado o expirado.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 px-3 py-5 sm:py-10">
      <div className="mx-auto w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
        {/* Header */}
        <header className="bg-[#0F375F] px-5 py-4 text-white">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-sky-200">
            <ShieldCheck className="h-4 w-4" />
            Firma Digital Instantánea · QR Directo
          </div>
          <h1 className="mt-1 text-lg font-bold leading-snug">
            {invite?.docTitle || 'Registro de Firma Digital'}
          </h1>
          {invite?.slotLabel && (
            <p className="mt-0.5 text-xs text-sky-100/90">
              {[invite.slotLabel, invite.signerRole, invite.signerOrg]
                .filter(Boolean)
                .join(' · ')}
            </p>
          )}
        </header>

        <main className="p-5">
          {loading ? (
            <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-[#0F375F]" />
              <p className="text-sm font-medium text-slate-600">
                Cargando documento para firmar...
              </p>
            </div>
          ) : loadError || !invite ? (
            <div className="space-y-3 rounded-xl border border-rose-200 bg-rose-50 p-5 text-center">
              <AlertCircle className="mx-auto h-10 w-10 text-rose-600" />
              <h2 className="text-base font-bold text-rose-900">Enlace no disponible</h2>
              <p className="text-xs leading-relaxed text-rose-800">{loadError}</p>
            </div>
          ) : submittedRecord || invite.status === 'signed' ? (
            <div className="space-y-4 text-center">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5">
                <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
                <h2 className="mt-2 text-lg font-bold text-emerald-950">
                  ¡Firma enviada y guardada!
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-emerald-800">
                  Tu firma ya llegó de inmediato al documento y quedó guardada para que los usuarios de la aplicación puedan verla.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 px-5 py-6">
                <div className="flex h-32 items-center justify-center">
                  <img
                    src={submittedRecord?.dataUrl || invite.dataUrl}
                    alt={`Firma de ${signerName || invite.signerName}`}
                    className="max-h-28 max-w-full object-contain mix-blend-multiply"
                  />
                </div>
                <div className="mx-auto mt-2 max-w-xs border-t border-slate-400 pt-2">
                  <p className="text-sm font-bold text-slate-900">
                    {signerName || invite.signerName || invite.slotLabel}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Registrada el{' '}
                    {formatSignatureTimestamp(
                      submittedRecord?.signedAt || invite.signedAtIso
                    )}
                  </p>
                </div>
              </div>

              <p className="text-[11px] text-slate-500">
                Ya puedes cerrar esta ventana.
              </p>
            </div>
          ) : invite.status === 'revoked' ? (
            <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-5 text-center">
              <AlertCircle className="mx-auto h-10 w-10 text-amber-600" />
              <h2 className="text-base font-bold text-amber-900">
                Código QR cancelado
              </h2>
              <p className="text-xs leading-relaxed text-amber-800">
                Este código QR fue anulado por el remitente. Solicita un nuevo código QR.
              </p>
            </div>
          ) : isInviteExpired(invite) ? (
            <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-5 text-center">
              <Clock className="mx-auto h-10 w-10 text-amber-600" />
              <h2 className="text-base font-bold text-amber-900">
                Código QR vencido
              </h2>
              <p className="text-xs leading-relaxed text-amber-800">
                Este código QR ya expiró. Solicita que te muestren un nuevo código QR.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/80 px-3 py-2 text-xs text-emerald-900">
                <strong>Sin iniciar sesión:</strong> firma con tu dedo o sube tu firma en imagen y presiona{' '}
                <strong>Enviar Firma Ahora</strong>. Llegará al instante al documento.
              </div>

              {/* Signer name input */}
              <div className="space-y-1">
                <label
                  htmlFor="qr-signer-name"
                  className="block text-[11px] font-bold uppercase tracking-wide text-slate-600"
                >
                  Nombre del firmante
                </label>
                <input
                  id="qr-signer-name"
                  type="text"
                  maxLength={120}
                  value={signerName}
                  onChange={(e) => setSignerName(e.target.value)}
                  placeholder="Ej: Ing. Nombre y Apellido"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-900 focus:border-[#0F375F] focus:outline-none focus:ring-2 focus:ring-sky-200"
                />
              </div>

              {/* Mode switcher: Draw or Upload Image */}
              <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-slate-200 bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode('draw');
                    setSubmitError(null);
                  }}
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
                  onClick={() => {
                    setMode('image');
                    setSubmitError(null);
                  }}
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
                  {/* Ink & controls */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-semibold text-slate-600">Tinta:</span>
                      {INK_COLORS.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          aria-label={c.label}
                          onClick={() => setInkColor(c.hex)}
                          className={`h-6 w-6 cursor-pointer rounded-full border-2 ${
                            inkColor === c.hex
                              ? 'scale-110 border-sky-500 ring-2 ring-sky-200'
                              : 'border-white shadow-sm'
                          }`}
                          style={{ backgroundColor: c.hex }}
                        />
                      ))}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={strokeCount === 0}
                        onClick={handleUndo}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 disabled:opacity-40"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Deshacer
                      </button>
                      <button
                        type="button"
                        disabled={strokeCount === 0}
                        onClick={handleClear}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 disabled:opacity-40"
                      >
                        <Eraser className="h-3.5 w-3.5" />
                        Limpiar
                      </button>
                    </div>
                  </div>

                  {/* Signature canvas */}
                  <div
                    ref={containerRef}
                    className={`relative h-[230px] w-full overflow-hidden rounded-xl border-2 bg-[#FCFDFE] ${
                      isDrawing
                        ? 'border-[#0F375F] ring-2 ring-sky-200'
                        : 'border-dashed border-slate-300'
                    }`}
                  >
                    <div className="pointer-events-none absolute bottom-10 left-5 right-5 flex items-end border-b-2 border-slate-300 pb-0.5">
                      <span className="text-lg font-light leading-none text-slate-400">×</span>
                    </div>
                    <div className="pointer-events-none absolute bottom-3 left-5 right-5 flex items-center justify-between text-[11px] text-slate-500">
                      <span className="truncate font-semibold text-slate-600">
                        {signerName || invite.slotLabel}
                      </span>
                      <span className="shrink-0 pl-2 font-mono text-[10px]">
                        {strokeCount > 0 ? `${strokeCount} trazo(s)` : 'Área de firma'}
                      </span>
                    </div>
                    {strokeCount === 0 && !isDrawing && (
                      <div className="pointer-events-none absolute inset-x-0 top-14 flex flex-col items-center gap-1 text-slate-400">
                        <PenTool className="h-5 w-5 opacity-70" />
                        <span className="text-xs font-medium">
                          Firme aquí con su dedo o lápiz óptico
                        </span>
                      </div>
                    )}
                    <canvas
                      ref={canvasRef}
                      aria-label="Lienzo táctil para firma instantánea"
                      className="relative z-10 h-full w-full cursor-crosshair touch-none select-none"
                      onPointerDown={handlePointerDown}
                      onPointerMove={handlePointerMove}
                      onPointerUp={finalizeStroke}
                      onPointerCancel={finalizeStroke}
                    />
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
                    className={`relative flex min-h-[230px] flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 text-center ${
                      uploadedRecord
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
                          className="flex h-32 w-full items-center justify-center rounded-lg border border-slate-200 px-3 py-2"
                          style={{
                            backgroundImage:
                              'linear-gradient(45deg, #f1f5f9 25%, transparent 25%), linear-gradient(-45deg, #f1f5f9 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #f1f5f9 75%), linear-gradient(-45deg, transparent 75%, #f1f5f9 75%)',
                            backgroundSize: '14px 14px',
                            backgroundPosition: '0 0, 0 7px, 7px -7px, -7px 0px',
                          }}
                        >
                          <img
                            src={uploadedRecord.dataUrl}
                            alt={`Vista previa de firma de ${signerName || invite.slotLabel}`}
                            className="max-h-28 max-w-full object-contain mix-blend-multiply"
                          />
                        </div>
                        <div className="flex flex-wrap items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
                          >
                            <Upload className="h-3.5 w-3.5" />
                            Cambiar
                          </button>
                          <button
                            type="button"
                            onClick={handleClearUploaded}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Quitar
                          </button>
                        </div>
                        {uploadedFileName && (
                          <p className="max-w-full truncate text-[11px] text-slate-500">
                            {uploadedFileName}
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
                            Inserta tu firma en imagen
                          </p>
                          <p className="text-xs text-slate-500">
                            PNG, JPG o foto de tu firma en papel.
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
                      <strong className="font-semibold text-slate-900">Quitar fondo blanco</strong>{' '}
                      <span className="text-slate-500">(ideal para fotos en papel).</span>
                    </span>
                  </label>
                </div>
              )}

              {submitError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
                  {submitError}
                </div>
              )}

              <button
                type="button"
                disabled={submitting || !canSubmitSignature}
                onClick={() => void handleSubmit()}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#0F375F] px-5 py-3.5 text-sm font-bold text-white shadow-md transition-colors hover:bg-[#0B2947] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Enviando firma al documento...
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" />
                    Enviar Firma Ahora
                  </>
                )}
              </button>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
