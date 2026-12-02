import { ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import {
  Camera,
  CheckCircle2,
  Clock,
  Download,
  ImagePlus,
  QrCode,
  RefreshCw,
  ShieldAlert,
  X,
} from 'lucide-react';
import { INSTITUTIONAL_META, TankId, WorkOrder } from '../../data/activitiesData';
import { PersonnelMember } from '../../types/personnel';
import {
  AttendanceScanMethod,
  PersonnelAttendanceRecord,
  buildMemberQrPayload,
  buildMemberQrToken,
  parseMemberQrPayload,
  resolveMemberDefaultTank,
} from '../../utils/qrAttendance';
import { DesignerCredit } from '../DesignerCredit';
import { OfficialLogo } from '../OfficialLogo';
import { getOfficialLogoDataUrl } from '../../utils/officialLogoAsset';

interface MemberQrBadgeModalProps {
  member: PersonnelMember;
  activeRecord?: PersonnelAttendanceRecord;
  onClose: () => void;
}

export function MemberQrBadgeModal({
  member,
  activeRecord,
  onClose,
}: MemberQrBadgeModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrError, setQrError] = useState<string | null>(null);

  const payload = useMemo(() => buildMemberQrPayload(member), [member]);
  const token = useMemo(() => buildMemberQrToken(member), [member]);

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(payload, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 320,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (!cancelled) {
          setQrDataUrl(url);
          setQrError(null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setQrError('No se pudo generar la imagen QR en este navegador.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [payload]);

  const handleDownloadBadgePng = async () => {
    if (!qrDataUrl) return;
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 840;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // White card background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Header band
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, canvas.width, 132);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 18px monospace';
    ctx.fillText('INVERSORA LA EXPERTA B.G., C.A.', 36, 46);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('CARNET QR CONTROL DE JORNADA HH', 36, 86);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '15px monospace';
    ctx.fillText(`SGM API 653 · ${member.id} · ${token}`, 36, 114);

    // Draw official logo badge on top-right of header band
    const logoImg = new Image();
    logoImg.src = getOfficialLogoDataUrl();
    await new Promise<void>((resolve) => {
      if (logoImg.complete && logoImg.naturalWidth > 0) {
        resolve();
        return;
      }
      logoImg.onload = () => resolve();
      logoImg.onerror = () => resolve();
    });
    if (logoImg.complete && logoImg.naturalWidth > 0) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(canvas.width - 134, 18, 108, 74);
      ctx.drawImage(logoImg, canvas.width - 131, 20, 102, 70);
    }

    // QR Code centered
    const img = new Image();
    img.src = qrDataUrl;
    await new Promise<void>((resolve) => {
      img.onload = () => resolve();
      img.onerror = () => resolve();
    });
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.strokeRect(150, 162, 340, 340);
    ctx.drawImage(img, 160, 172, 320, 320);

    // Worker details
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(member.fullName.slice(0, 36), 36, 560);

    ctx.fillStyle = '#0369a1';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(member.cargoEspecifico.slice(0, 48), 36, 594);

    ctx.fillStyle = '#334155';
    ctx.font = '17px monospace';
    ctx.fillText(`Cédula / ID: ${member.nationalId}`, 36, 640);
    ctx.fillText(`Frente / Tanque: ${member.assignedTank}`, 36, 672);
    ctx.fillText(`Especialidad: ${member.especialidad.slice(0, 42)}`, 36, 704);
    ctx.fillText(`Aptitud SIAHO: ${member.aptitude}`, 36, 736);

    ctx.fillStyle = '#64748b';
    ctx.font = '14px sans-serif';
    ctx.fillText(
      'Escanear en móvil al iniciar y finalizar jornada para registrar HH.',
      36,
      798
    );

    const pngUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = pngUrl;
    link.download = `QR-${member.id}-${member.fullName.replace(/\s+/g, '_')}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <div
      className="sgm-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Código QR de asistencia para ${member.fullName}`}
      onClick={onClose}
    >
      <div
        className="sgm-modal-panel max-w-md"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sgm-modal-header items-start">
          <div className="min-w-0">
            <div className="font-mono text-[11px] font-semibold text-sky-400">
              {member.id} · {token}
            </div>
            <h3 className="mt-0.5 truncate text-sm font-bold">{member.fullName}</h3>
            <p className="truncate text-[11px] text-slate-300">{member.cargoEspecifico}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar código QR"
            className="sgm-close-btn-dark"
          >
            <X className="h-5 w-5 sm:h-4 sm:w-4" />
          </button>
        </div>

        <div className="sgm-modal-body text-xs">
          <div className="flex flex-col items-center rounded-md border border-slate-200 bg-slate-50 p-4">
            <OfficialLogo className="h-11 w-auto" frameClassName="mb-2 px-2 py-1" />
            <div className="text-[11px] font-bold tracking-wide text-slate-700">
              INVERSORA LA EXPERTA B.G., C.A.
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500">
              Carnet Único de Control de Jornada (HH)
            </div>

            <div className="mt-3 flex h-56 w-56 items-center justify-center rounded-md border border-slate-300 bg-white p-2">
              {qrError ? (
                <span className="text-center text-xs text-rose-700">{qrError}</span>
              ) : qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`Código QR único de ${member.fullName}`}
                  className="h-full w-full object-contain"
                />
              ) : (
                <span className="text-slate-400">Generando QR...</span>
              )}
            </div>

            <div className="mt-3 w-full space-y-1 border-t border-slate-200 pt-2.5 text-[11px] text-slate-700">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Cédula / ID:</span>
                <span className="font-mono font-bold text-slate-900">{member.nationalId}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Especialidad:</span>
                <span className="truncate font-semibold text-slate-900">{member.especialidad}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Frente / Turno:</span>
                <span className="font-mono font-semibold text-sky-800">
                  {member.assignedTank} · {member.turno}
                </span>
              </div>
              {activeRecord && (
                <div className="flex justify-between gap-2 pt-1 font-mono text-emerald-800">
                  <span>Estado Hoy ({activeRecord.dateYmd}):</span>
                  <span className="font-bold">
                    {activeRecord.status === 'En Jornada'
                      ? `En Jornada desde ${activeRecord.checkInTime}`
                      : `Cerrada (${activeRecord.workedHh} HH)`}
                  </span>
                </div>
              )}
            </div>
          </div>

          <p className="text-[11px] leading-relaxed text-slate-600">
            Al escanear este código con la cámara desde <strong>Escanear QR Jornada</strong>, el
            sistema alterna automáticamente entre <strong>Inicio de Jornada</strong> y{' '}
            <strong>Fin de Jornada</strong>, acumulando las HH trabajadas en la base de datos de HH.
          </p>
        </div>

        <div className="sgm-modal-footer">
          <button
            type="button"
            onClick={handleDownloadBadgePng}
            disabled={!qrDataUrl}
            className="sgm-btn-primary font-bold"
          >
            <Download className="h-3.5 w-3.5" />
            Descargar Carnet QR (PNG)
          </button>
        </div>
        <DesignerCredit />
      </div>
    </div>
  );
}

export interface ScanFeedbackState {
  kind: 'check_in' | 'check_out' | 'error';
  title: string;
  detail: string;
  timestamp: string;
}

interface QrCameraScannerModalProps {
  roster: PersonnelMember[];
  workOrders?: WorkOrder[];
  onScanDetected: (
    member: PersonnelMember,
    options: { tank: TankId; otCode?: string; method: AttendanceScanMethod }
  ) => { action: 'check_in' | 'check_out'; record: PersonnelAttendanceRecord };
  onClose: () => void;
}

function playConfirmationTone(isCheckOut: boolean) {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = isCheckOut ? 880 : 660;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.14);
    setTimeout(() => {
      void ctx.close();
    }, 300);
  } catch {
    // Ignore audio context restriction errors
  }
}

export function QrCameraScannerModal({
  roster,
  workOrders = [],
  onScanDetected,
  onClose,
}: QrCameraScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastScanRef = useRef<{ raw: string; atMs: number }>({ raw: '', atMs: 0 });

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [retryTick, setRetryTick] = useState<number>(0);
  const [cameraState, setCameraState] = useState<'starting' | 'active' | 'error'>('starting');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [selectedTank, setSelectedTank] = useState<'Auto' | TankId>('Auto');
  const [selectedOtCode, setSelectedOtCode] = useState<string>('');
  const [manualMemberId, setManualMemberId] = useState<string>(roster[0]?.id ?? '');
  const [feedback, setFeedback] = useState<ScanFeedbackState | null>(null);

  const tankFilteredOrders = useMemo(() => {
    if (selectedTank === 'Auto') return workOrders;
    return workOrders.filter((w) => w.tank === selectedTank);
  }, [workOrders, selectedTank]);

  const processDecodedText = useCallback(
    (rawText: string, method: AttendanceScanMethod, bypassDebounce = false) => {
      const nowMs = Date.now();
      // Prevent multiple rapid triggers on the same QR code within 3 seconds
      if (
        !bypassDebounce &&
        rawText === lastScanRef.current.raw &&
        nowMs - lastScanRef.current.atMs < 3000
      ) {
        return;
      }
      lastScanRef.current = { raw: rawText, atMs: nowMs };

      const parsed = parseMemberQrPayload(rawText, roster);
      if (!parsed.member) {
        setFeedback({
          kind: 'error',
          title: 'Código QR no reconocido',
          detail: parsed.reason ?? 'No coincide con ningún trabajador registrado en Nómina.',
          timestamp: new Date().toLocaleTimeString(),
        });
        return;
      }

      const targetTank: TankId =
        selectedTank === 'Auto' ? resolveMemberDefaultTank(parsed.member) : selectedTank;

      const result = onScanDetected(parsed.member, {
        tank: targetTank,
        otCode: selectedOtCode || undefined,
        method,
      });

      playConfirmationTone(result.action === 'check_out');

      if (result.action === 'check_in') {
        setFeedback({
          kind: 'check_in',
          title: `Inicio de Jornada Registrado · ${parsed.member.fullName}`,
          detail: `Entrada: ${result.record.checkInTime} · Tanque ${result.record.tank} · ${parsed.member.especialidad}`,
          timestamp: result.record.checkInTime,
        });
      } else {
        setFeedback({
          kind: 'check_out',
          title: `Fin de Jornada Registrado · ${parsed.member.fullName}`,
          detail: `Entrada ${result.record.checkInTime} → Salida ${result.record.checkOutTime} · +${result.record.workedHh.toFixed(
            2
          )} HH sumadas a la base de datos HH`,
          timestamp: result.record.checkOutTime ?? '',
        });
      }
    },
    [roster, selectedTank, selectedOtCode, onScanDetected]
  );

  // Start / restart mobile camera stream via MediaDevices getUserMedia API with progressive fallbacks
  useEffect(() => {
    let cancelled = false;
    let rafId = 0;
    let lastCheckMs = 0;
    let isDetecting = false;

    const stopCurrentStream = () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };

    const requestStreamWithFallbacks = async (): Promise<MediaStream> => {
      const candidates: MediaStreamConstraints[] = [
        {
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        },
        {
          video: { facingMode },
          audio: false,
        },
        {
          video: true,
          audio: false,
        },
      ];

      let lastErr: unknown = null;
      for (const constraints of candidates) {
        try {
          return await navigator.mediaDevices.getUserMedia(constraints);
        } catch (err) {
          lastErr = err;
          const name = err instanceof Error ? err.name : '';
          if (name === 'NotAllowedError' || name === 'SecurityError') {
            throw err;
          }
        }
      }
      throw lastErr;
    };

    const startCamera = async () => {
      stopCurrentStream();
      setCameraState('starting');
      setCameraError(null);

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setCameraState('error');
        setCameraError(
          'Este entorno no soporta cámara en vivo. Use "Tomar Foto / Subir QR" o seleccione el trabajador abajo.'
        );
        return;
      }

      try {
        const stream = await requestStreamWithFallbacks();

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => undefined);
        }
        setCameraState('active');

        type BarcodeDetectorCtor = new (opts: { formats: string[] }) => {
          detect: (src: HTMLVideoElement | HTMLCanvasElement) => Promise<{ rawValue?: string }[]>;
        };
        const NativeDetector = (
          window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }
        ).BarcodeDetector;
        const nativeDetector = NativeDetector
          ? (() => {
              try {
                return new NativeDetector({ formats: ['qr_code'] });
              } catch {
                return null;
              }
            })()
          : null;

        let scanTickCount = 0;
        const scanLoop = (ts: number) => {
          if (cancelled) return;
          if (!isDetecting && ts - lastCheckMs >= 240) {
            lastCheckMs = ts;
            scanTickCount += 1;
            const v = videoRef.current;
            const c = canvasRef.current;
            if (v && c && v.readyState >= 2 && v.videoWidth > 0 && v.videoHeight > 0) {
              isDetecting = true;
              const runDetect = async () => {
                try {
                  if (nativeDetector) {
                    const barcodes = await nativeDetector.detect(v);
                    const hit = barcodes.find((b) => b.rawValue)?.rawValue;
                    if (hit) {
                      processDecodedText(hit, 'QR Cámara');
                      return;
                    }
                  }
                  const scale = Math.min(1, 480 / v.videoWidth);
                  const w = Math.max(1, Math.floor(v.videoWidth * scale));
                  const h = Math.max(1, Math.floor(v.videoHeight * scale));
                  if (c.width !== w || c.height !== h) {
                    c.width = w;
                    c.height = h;
                  }
                  const ctx = c.getContext('2d', { willReadFrequently: true });
                  if (ctx) {
                    ctx.drawImage(v, 0, 0, w, h);
                    const imgData = ctx.getImageData(0, 0, w, h);
                    const decoded = jsQR(imgData.data, w, h, {
                      inversionAttempts: scanTickCount % 4 === 0 ? 'attemptBoth' : 'dontInvert',
                    });
                    if (decoded && decoded.data) {
                      processDecodedText(decoded.data, 'QR Cámara');
                    }
                  }
                } catch {
                  // Ignore single-frame decode errors
                } finally {
                  isDetecting = false;
                }
              };
              void runDetect();
            }
          }
          rafId = window.requestAnimationFrame(scanLoop);
        };

        rafId = window.requestAnimationFrame(scanLoop);
      } catch (err) {
        if (cancelled) return;
        const msg =
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'El navegador o vista móvil bloqueó el stream en vivo. Puede reintentar, abrir la cámara nativa con el botón de abajo o registrar al trabajador directamente.'
            : 'No se pudo iniciar el video en vivo en este dispositivo. Use la cámara fotográfica nativa o el registro directo.';
        setCameraState('error');
        setCameraError(msg);
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      stopCurrentStream();
    };
  }, [facingMode, retryTick, processDecodedText]);

  const handleImageFileScan = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onerror = () => {
      setFeedback({
        kind: 'error',
        title: 'Error leyendo el archivo seleccionado',
        detail: 'Seleccione otra imagen de cámara o galería.',
        timestamp: new Date().toLocaleTimeString(),
      });
    };
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => {
        setFeedback({
          kind: 'error',
          title: 'Archivo de imagen inválido',
          detail: 'La imagen seleccionada no pudo decodificarse.',
          timestamp: new Date().toLocaleTimeString(),
        });
      };
      img.onload = () => {
        try {
          const c = document.createElement('canvas');
          const maxSide = 960;
          const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
          c.width = Math.max(1, Math.floor(img.width * scale));
          c.height = Math.max(1, Math.floor(img.height * scale));
          const ctx = c.getContext('2d');
          if (!ctx) return;
          ctx.drawImage(img, 0, 0, c.width, c.height);
          const imgData = ctx.getImageData(0, 0, c.width, c.height);
          const decoded = jsQR(imgData.data, c.width, c.height, {
            inversionAttempts: 'attemptBoth',
          });
          if (decoded && decoded.data) {
            processDecodedText(decoded.data, 'QR Imagen', true);
          } else {
            setFeedback({
              kind: 'error',
              title: 'No se detectó código QR en la imagen',
              detail: 'Intente acercar el código QR con mejor iluminación y enfoque.',
              timestamp: new Date().toLocaleTimeString(),
            });
          }
        } catch {
          setFeedback({
            kind: 'error',
            title: 'Error procesando la captura QR',
            detail: 'Intente tomar una nueva foto con mejor iluminación.',
            timestamp: new Date().toLocaleTimeString(),
          });
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div
      className="sgm-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Escáner QR de Jornada Laboral por Cámara"
      onClick={onClose}
    >
      <div
        className="sgm-modal-panel max-w-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sgm-modal-header">
          <div className="flex items-center gap-2.5">
            <QrCode className="h-5 w-5 text-sky-400" />
            <div>
              <h3 className="text-sm font-bold">
                Escáner QR de Asistencia y Control de Jornada HH
              </h3>
              <p className="text-[11px] text-slate-300">
                1.er escaneo registra Hora de Inicio · 2.º escaneo registra Hora de Fin y suma HH
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar escáner QR"
            className="sgm-close-btn-dark"
          >
            <X className="h-5 w-5 sm:h-4 sm:w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="sgm-modal-body space-y-3.5">
          {/* Frente / OT Context Selector */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <label className="block text-xs">
              <span className="text-[11px] font-bold text-slate-700">
                Tanque / Frente de Imputación HH
              </span>
              <select
                value={selectedTank}
                onChange={(e) => {
                  setSelectedTank(e.target.value as 'Auto' | TankId);
                  setSelectedOtCode('');
                }}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-900"
              >
                <option value="Auto">Automático (según ficha del trabajador)</option>
                {INSTITUTIONAL_META.tanques.map((t) => (
                  <option key={t} value={t}>
                    Tanque {t}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs">
              <span className="text-[11px] font-bold text-slate-700">
                Orden de Trabajo Asociada (Opcional)
              </span>
              <select
                value={selectedOtCode}
                onChange={(e) => setSelectedOtCode(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
              >
                <option value="">Sin OT específica (Jornada General)</option>
                {tankFilteredOrders.map((wo) => (
                  <option key={wo.otCode} value={wo.otCode}>
                    {wo.otCode} · {wo.name.slice(0, 36)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Live Camera Viewport */}
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg border border-slate-300 bg-slate-950">
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className="h-full w-full object-cover"
            />
            <canvas ref={canvasRef} className="hidden" />

            {/* Target Reticle Overlay */}
            {cameraState === 'active' && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="h-48 w-48 rounded-lg border-2 border-sky-400/90 shadow-[0_0_0_9999px_rgba(2,6,23,0.38)]" />
              </div>
            )}

            {cameraState === 'starting' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/80 text-xs text-slate-200">
                <Camera className="h-6 w-6 text-sky-400" />
                <span>Iniciando cámara del dispositivo...</span>
              </div>
            )}

            {cameraState === 'error' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-slate-950/90 px-5 text-center text-xs text-slate-200">
                <ShieldAlert className="h-7 w-7 text-amber-400" />
                <div className="font-semibold text-white">Cámara en vivo no disponible</div>
                <p className="max-w-sm text-[11px] leading-relaxed text-slate-300">
                  {cameraError}
                </p>
                <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setRetryTick((t) => t + 1)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-sky-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-sky-500"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Reintentar Cámara
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-500 bg-slate-800 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-slate-700"
                  >
                    <ImagePlus className="h-3.5 w-3.5 text-sky-400" />
                    Cámara Foto Nativa
                  </button>
                </div>
              </div>
            )}

            {/* Controls over camera */}
            <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))
                }
                className="inline-flex items-center gap-1 rounded bg-slate-900/85 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Cambiar Cámara
              </button>
            </div>
          </div>

          {/* Native mobile camera / image fallback */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs">
            <span className="text-[11px] text-slate-600">
              Escanear con foto directa de cámara móvil o imagen de carnet QR:
            </span>
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleImageFileScan}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-sky-600 hover:text-sky-700"
              >
                <ImagePlus className="h-3.5 w-3.5 text-sky-700" />
                Tomar Foto / Subir QR
              </button>
            </div>
          </div>

          {/* Direct Roster Clock-In / Clock-Out Fallback for restricted WebViews */}
          {roster.length > 0 && (
            <div className="flex flex-col gap-2 rounded-md border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 flex-1">
                <span className="block text-[11px] font-bold text-slate-700">
                  Registro Rápido por Nómina (si su dispositivo bloquea cámara en WebView)
                </span>
                <select
                  value={manualMemberId}
                  onChange={(e) => setManualMemberId(e.target.value)}
                  aria-label="Seleccionar trabajador para registrar inicio o fin de jornada"
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                >
                  {roster.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.id} · {m.fullName} ({m.nationalId})
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                disabled={!manualMemberId}
                onClick={() => processDecodedText(manualMemberId, 'Manual', true)}
                className="mt-1 inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800 sm:mt-4"
              >
                <Clock className="h-3.5 w-3.5" />
                Marcar Entrada / Salida
              </button>
            </div>
          )}

          {/* Feedback Banner */}
          {feedback && (
            <div
              className={`rounded-md border px-3.5 py-2.5 text-xs ${
                feedback.kind === 'check_in'
                  ? 'border-sky-300 bg-sky-50 text-sky-950'
                  : feedback.kind === 'check_out'
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                    : 'border-rose-300 bg-rose-50 text-rose-950'
              }`}
            >
              <div className="flex items-start gap-2">
                {feedback.kind === 'error' ? (
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
                ) : feedback.kind === 'check_out' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                ) : (
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" />
                )}
                <div className="min-w-0">
                  <div className="font-bold">{feedback.title}</div>
                  <div className="mt-0.5 font-mono text-[11px] tabular-nums">{feedback.detail}</div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="sgm-modal-footer">
          <button
            type="button"
            onClick={onClose}
            className="sgm-btn-dark"
          >
            Finalizar Escaneo
          </button>
        </div>
        <DesignerCredit />
      </div>
    </div>
  );
}
