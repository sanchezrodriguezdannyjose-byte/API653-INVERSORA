import { ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  ClipboardList,
  ClipboardPaste,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileText,
  ImagePlus,
  Loader2,
  Pause,
  Play,
  QrCode,
  RefreshCw,
  Search,
  Share2,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  ActivityArchetype,
  INSTITUTIONAL_META,
  PhaseId,
  TankId,
  WorkOrder,
} from '../data/activitiesData';
import { ProgramStartState } from './ProgramStartModal';
import { FieldStateMap, getOrderStatus } from '../types/fieldState';
import { TankApi653EvaluationsMap } from '../utils/api653SystemIntegration';
import {
  DEFAULT_QR_DOC_OPTIONS,
  QrDocSelectionOptions,
  buildExternalQrDispatchPackage,
} from '../utils/qrExternalDispatch';
import {
  QrSyncPacketSet,
  SystemSyncSnapshot,
  buildQrSyncPackets,
  decodeQrSyncToken,
  decodeTagAndData,
  fetchTransferPackageFromSession,
} from '../utils/qrSystemSync';
import { DesignerCredit } from './DesignerCredit';

export interface QrApplyResult {
  updatedOrdersCount: number;
  evidencesAdded: number;
  evidencesSkipped: number;
}

interface QrSystemSyncModalProps {
  isOpen: boolean;
  initialTab?: 'generar' | 'escanear';
  snapshot: SystemSyncSnapshot;
  workOrders: WorkOrder[];
  archetypes: ActivityArchetype[];
  fieldStateMap: FieldStateMap;
  programStartState: ProgramStartState;
  tankApi653Evaluations: TankApi653EvaluationsMap;
  activeUserName: string;
  pendingIncomingSnapshot?: SystemSyncSnapshot | null;
  pendingIncomingError?: string | null;
  onApplySnapshot: (
    incoming: SystemSyncSnapshot,
    mode: 'merge' | 'replace'
  ) => Promise<QrApplyResult>;
  onClearPendingIncoming?: () => void;
  onClose: () => void;
}

const PHASE_FILTER_OPTIONS: { id: 'TODAS' | PhaseId; label: string }[] = [
  { id: 'TODAS', label: 'Todas las Fases' },
  { id: 'FASE_I', label: 'Fase I (Preliminares)' },
  { id: 'FASE_II', label: 'Fase II (Limpieza/NDT)' },
  { id: 'FASE_III', label: 'Fase III (Reparaciones)' },
  { id: 'FASE_IV', label: 'Fase IV (Recubrimiento)' },
  { id: 'FASE_V', label: 'Fase V (Pruebas/Cierre)' },
  { id: 'FASE_VI', label: 'Fase VI (Comisionado)' },
  { id: 'RUTINAS', label: 'Rutinas y CBM' },
];

const DOC_OPTION_ITEMS: {
  key: keyof QrDocSelectionOptions;
  label: string;
  hint: string;
}[] = [
  {
    key: 'includeHeaderCampaign',
    label: 'Encabezado Institucional y Campaña',
    hint: 'Empresa, emisor, fecha y resumen de campaña',
  },
  {
    key: 'includeScheduleCrew',
    label: 'Programación, Turno, HH y Cuadrilla',
    hint: 'Fechas inicio/fin, horas hombre, responsable y estado',
  },
  {
    key: 'includeSiahoEpp',
    label: 'Permiso SIAHO, Límites y EPP',
    hint: 'Código PT, límites operativos y EPP especializado',
  },
  {
    key: 'includeProcedureSteps',
    label: 'Procedimiento Técnico Paso a Paso',
    hint: 'Checklist Nivel IV con pasos completados y pendientes',
  },
  {
    key: 'includeResources',
    label: 'Equipos, Herramientas e Instrumentos',
    hint: 'Maquinaria, herramientas, metrología y materiales',
  },
  {
    key: 'includeQaNorms',
    label: 'Normativa, Formato y Criterio QA/QC',
    hint: 'Cláusula aplicable, formato normativo y aceptación',
  },
  {
    key: 'includeApi653Summary',
    label: 'Dictamen Calculadora API 653',
    hint: 'Factor UT, H_max, MRT, t_min e intervalos Sec. 6',
  },
  {
    key: 'includeMasterDocLinks',
    label: 'Enlaces a Manuales y Documentos PDF',
    hint: 'Manual Maestro, Cronograma EDT y Órdenes PDF',
  },
];

function formatBytesHuman(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function QrSystemSyncModal({
  isOpen,
  initialTab = 'generar',
  snapshot,
  workOrders,
  archetypes,
  fieldStateMap,
  programStartState,
  tankApi653Evaluations,
  activeUserName,
  pendingIncomingSnapshot = null,
  pendingIncomingError = null,
  onApplySnapshot,
  onClearPendingIncoming,
  onClose,
}: QrSystemSyncModalProps) {
  const [activeTab, setActiveTab] = useState<'generar' | 'escanear'>(initialTab);

  // --- Interactive External QR Dispatch State (Primary Tab) ---
  const [tankFilter, setTankFilter] = useState<'TODOS' | TankId>('TODOS');
  const [phaseFilter, setPhaseFilter] = useState<'TODAS' | PhaseId>('TODAS');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedOtCodes, setSelectedOtCodes] = useState<string[]>([]);
  const [docOptions, setDocOptions] = useState<QrDocSelectionOptions>(DEFAULT_QR_DOC_OPTIONS);
  const [customDirectiveNote, setCustomDirectiveNote] = useState<string>('');
  const [qrDensityMode, setQrDensityMode] = useState<'standard' | 'compact'>('standard');
  const [showPlainTextPreview, setShowPlainTextPreview] = useState<boolean>(false);

  const [extQrImages, setExtQrImages] = useState<string[]>([]);
  const [extActiveFrameIdx, setExtActiveFrameIdx] = useState<number>(0);
  const [extAutoPlay, setExtAutoPlay] = useState<boolean>(false);
  const [extQrError, setExtQrError] = useState<string | null>(null);
  const [copiedDispatchText, setCopiedDispatchText] = useState<boolean>(false);
  const hasAutoSeededRef = useRef<boolean>(false);

  // --- Optional SGM-to-SGM JSON Full Sync (Triggered ONLY manually) ---
  const [showFullSgmExport, setShowFullSgmExport] = useState<boolean>(false);
  const [preferSessionCloud, setPreferSessionCloud] = useState<boolean>(true);
  const [isGeneratingSgm, setIsGeneratingSgm] = useState<boolean>(false);
  const [packetSet, setPacketSet] = useState<QrSyncPacketSet | null>(null);
  const [sgmQrImages, setSgmQrImages] = useState<string[]>([]);
  const [sgmFrameIdx, setSgmFrameIdx] = useState<number>(0);
  const [sgmGenError, setSgmGenError] = useState<string | null>(null);
  const [copiedSgmCode, setCopiedSgmCode] = useState<boolean>(false);

  // --- Scanner & Import State ---
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastScanRef = useRef<{ raw: string; atMs: number }>({ raw: '', atMs: 0 });

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [retryTick, setRetryTick] = useState<number>(0);
  const [cameraState, setCameraState] = useState<'idle' | 'starting' | 'active' | 'error'>('idle');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualPasteText, setManualPasteText] = useState<string>('');
  const [scanError, setScanError] = useState<string | null>(null);
  const [scannedPlainTextReadout, setScannedPlainTextReadout] = useState<string | null>(null);
  const [isDownloadingSession, setIsDownloadingSession] = useState<boolean>(false);
  const [isApplying, setIsApplying] = useState<boolean>(false);
  const [decodedPreview, setDecodedPreview] = useState<SystemSyncSnapshot | null>(
    pendingIncomingSnapshot
  );
  const [appliedBanner, setAppliedBanner] = useState<string | null>(null);
  const [chunkAssembly, setChunkAssembly] = useState<{
    batchId: string;
    total: number;
    parts: Record<number, string>;
  } | null>(null);

  const archetypeMap = useMemo(() => {
    const map = new Map<string, ActivityArchetype>();
    archetypes.forEach((a) => map.set(a.code, a));
    return map;
  }, [archetypes]);

  const filteredWorkOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return workOrders.filter((wo) => {
      if (tankFilter !== 'TODOS' && wo.tank !== tankFilter) return false;
      if (phaseFilter !== 'TODAS' && wo.phaseId !== phaseFilter) return false;
      if (!q) return true;
      return (
        wo.otCode.toLowerCase().includes(q) ||
        wo.name.toLowerCase().includes(q) ||
        wo.edt.toLowerCase().includes(q) ||
        wo.permisoSiaho.toLowerCase().includes(q) ||
        wo.formatoNormativo.toLowerCase().includes(q) ||
        wo.cuadrilla.toLowerCase().includes(q)
      );
    });
  }, [workOrders, tankFilter, phaseFilter, searchQuery]);

  const selectedOrders = useMemo(() => {
    const set = new Set(selectedOtCodes);
    return workOrders.filter((wo) => set.has(wo.otCode));
  }, [workOrders, selectedOtCodes]);

  const appOrigin =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname.replace(/\/$/, '')}`
      : undefined;

  const dispatchPkg = useMemo(
    () =>
      buildExternalQrDispatchPackage({
        selectedOrders,
        archetypeMap,
        fieldStateMap,
        programStartState,
        tankEvaluations: tankApi653Evaluations,
        senderName: activeUserName,
        docOptions,
        customDirectiveNote,
        maxCharsPerQr: qrDensityMode === 'compact' ? 1850 : 1350,
        appOrigin,
      }),
    [
      selectedOrders,
      archetypeMap,
      fieldStateMap,
      programStartState,
      tankApi653Evaluations,
      activeUserName,
      docOptions,
      customDirectiveNote,
      qrDensityMode,
      appOrigin,
    ]
  );

  // Seed a sensible initial OT selection on first open so a working QR appears immediately
  useEffect(() => {
    if (!isOpen) {
      hasAutoSeededRef.current = false;
      return;
    }
    if (pendingIncomingSnapshot) {
      setActiveTab('escanear');
      setDecodedPreview(pendingIncomingSnapshot);
      setScanError(null);
    } else if (pendingIncomingError) {
      setActiveTab('escanear');
      setDecodedPreview(null);
      setScanError(pendingIncomingError);
    } else {
      setActiveTab(initialTab);
      setDecodedPreview(null);
      setScanError(null);
    }
    setScannedPlainTextReadout(null);
    setAppliedBanner(null);
    setChunkAssembly(null);
    setIsDownloadingSession(false);
    setIsApplying(false);

    if (!hasAutoSeededRef.current && selectedOtCodes.length === 0 && workOrders.length > 0) {
      hasAutoSeededRef.current = true;
      const planned = workOrders.filter((wo) => Boolean(fieldStateMap[wo.otCode]?.dailyPlanDate));
      const pending = workOrders.filter((wo) => getOrderStatus(fieldStateMap[wo.otCode]) !== 'Completada');
      const seedList = (planned.length > 0 ? planned : pending.length > 0 ? pending : workOrders)
        .slice(0, 2)
        .map((wo) => wo.otCode);
      setSelectedOtCodes(seedList);
    }
  }, [
    isOpen,
    initialTab,
    pendingIncomingSnapshot,
    pendingIncomingError,
    workOrders,
    fieldStateMap,
    selectedOtCodes.length,
  ]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  // Instantaneous local QR encoding (pure UTF-8 plain text, zero network calls)
  useEffect(() => {
    if (!isOpen || activeTab !== 'generar') return;
    if (dispatchPkg.qrFrames.length === 0) {
      setExtQrImages([]);
      setExtActiveFrameIdx(0);
      setExtQrError(null);
      return;
    }

    let cancelled = false;
    setExtQrError(null);

    Promise.all(
      dispatchPkg.qrFrames.map((frame) =>
        QRCode.toDataURL(frame, {
          errorCorrectionLevel: frame.length > 1100 ? 'L' : 'M',
          margin: 2,
          width: 360,
          color: { dark: '#0f172a', light: '#ffffff' },
        })
      )
    )
      .then((urls) => {
        if (cancelled) return;
        setExtQrImages(urls);
        setExtActiveFrameIdx((prev) => (prev >= urls.length ? 0 : prev));
      })
      .catch((err) => {
        if (!cancelled) {
          setExtQrError(
            err instanceof Error
              ? err.message
              : 'No se pudo generar la imagen del código QR.'
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, activeTab, dispatchPkg.qrFrames]);

  // Optional auto-play for multi-frame external QR
  useEffect(() => {
    if (
      !isOpen ||
      activeTab !== 'generar' ||
      !extAutoPlay ||
      dispatchPkg.qrFrames.length <= 1
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setExtActiveFrameIdx((prev) => (prev + 1) % dispatchPkg.qrFrames.length);
    }, 2200);
    return () => window.clearInterval(timer);
  }, [isOpen, activeTab, extAutoPlay, dispatchPkg.qrFrames.length]);

  // Manual trigger for SGM-to-SGM full JSON + evidence transfer (never auto-runs on mount)
  const handleGenerateFullSgmSync = useCallback(async () => {
    setIsGeneratingSgm(true);
    setSgmGenError(null);
    try {
      const appBaseUrl =
        typeof window !== 'undefined'
          ? `${window.location.origin}${window.location.pathname}`
          : undefined;
      const packets = await buildQrSyncPackets(snapshot, appBaseUrl, preferSessionCloud);
      const urls = await Promise.all(
        packets.qrFrames.map((frame) =>
          QRCode.toDataURL(frame, {
            errorCorrectionLevel: frame.length > 1100 ? 'L' : 'M',
            margin: 2,
            width: 320,
            color: { dark: '#0f172a', light: '#ffffff' },
          })
        )
      );
      setPacketSet(packets);
      setSgmQrImages(urls);
      setSgmFrameIdx(0);
    } catch (err) {
      setSgmGenError(
        err instanceof Error
          ? err.message
          : 'No se pudo generar el paquete JSON de sincronización SGM.'
      );
    } finally {
      setIsGeneratingSgm(false);
    }
  }, [snapshot, preferSessionCloud]);

  // Process scanned QR text (supports both SGM sync tokens AND external plain-text OT QR!)
  const processIncomingQrText = useCallback(
    async (rawText: string, bypassDebounce = false) => {
      const nowMs = Date.now();
      if (
        !bypassDebounce &&
        rawText === lastScanRef.current.raw &&
        nowMs - lastScanRef.current.atMs < 1600
      ) {
        return;
      }
      lastScanRef.current = { raw: rawText, atMs: nowMs };

      const trimmed = rawText.trim();
      const result = await decodeQrSyncToken(trimmed);

      if (result.kind === 'invalid') {
        // If it looks like a human-readable dispatch QR or plain text, show it cleanly
        if (
          trimmed.includes('OT-') ||
          trimmed.includes('SGM API 653') ||
          trimmed.includes('PAQUETE QR') ||
          trimmed.length > 20
        ) {
          setScanError(null);
          setScannedPlainTextReadout(trimmed);
          return;
        }
        setScanError(result.error);
        return;
      }

      setScannedPlainTextReadout(null);

      if (result.kind === 'session') {
        setScanError(null);
        setChunkAssembly(null);
        setIsDownloadingSession(true);
        const downloaded = await fetchTransferPackageFromSession(
          result.sessionId,
          result.accessToken
        );
        setIsDownloadingSession(false);
        if (downloaded.ok === false) {
          setScanError(downloaded.error);
          return;
        }
        setDecodedPreview(downloaded.snapshot);
        setAppliedBanner(null);
        return;
      }

      if (result.kind === 'complete') {
        setScanError(null);
        setChunkAssembly(null);
        setDecodedPreview(result.snapshot);
        setAppliedBanner(null);
        return;
      }

      // Multi-QR SGM chunk assembly
      setScanError(null);
      setChunkAssembly((prev) => {
        const base =
          prev && prev.batchId === result.batchId && prev.total === result.total
            ? prev
            : { batchId: result.batchId, total: result.total, parts: {} as Record<number, string> };

        const nextParts = { ...base.parts, [result.index]: result.chunk };
        const receivedCount = Object.keys(nextParts).length;
        if (receivedCount === result.total) {
          const ordered = Array.from(
            { length: result.total },
            (_, i) => nextParts[i + 1] ?? ''
          ).join('');
          void decodeTagAndData(ordered).then((assembled) => {
            if (assembled.kind === 'complete') {
              setDecodedPreview(assembled.snapshot);
              setChunkAssembly(null);
              setScanError(null);
            } else if (assembled.kind === 'invalid') {
              setScanError(assembled.error);
            }
          });
        }
        return {
          batchId: result.batchId,
          total: result.total,
          parts: nextParts,
        };
      });
    },
    []
  );

  // Camera scanner stream for 'escanear' tab
  useEffect(() => {
    if (
      !isOpen ||
      activeTab !== 'escanear' ||
      decodedPreview ||
      scannedPlainTextReadout ||
      isDownloadingSession
    ) {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      setCameraState('idle');
      return;
    }

    let cancelled = false;
    let rafId = 0;
    let lastCheckMs = 0;
    let isDetecting = false;

    const stopStream = () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };

    const startCamera = async () => {
      stopStream();
      setCameraState('starting');
      setCameraError(null);

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setCameraState('error');
        setCameraError(
          'Este navegador no expone cámara en vivo. Use "Tomar Foto / Subir QR" o pegue el texto.'
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices
          .getUserMedia({
            video: { facingMode: { ideal: facingMode }, width: { ideal: 1280 }, height: { ideal: 720 } },
            audio: false,
          })
          .catch(() => navigator.mediaDevices.getUserMedia({ video: true, audio: false }));

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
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
        const loop = (ts: number) => {
          if (cancelled) return;
          if (!isDetecting && ts - lastCheckMs >= 240) {
            lastCheckMs = ts;
            scanTickCount += 1;
            const v = videoRef.current;
            const c = canvasRef.current;
            if (v && c && v.readyState >= 2 && v.videoWidth > 0 && v.videoHeight > 0) {
              isDetecting = true;
              const detect = async () => {
                try {
                  if (nativeDetector) {
                    const barcodes = await nativeDetector.detect(v);
                    const hit = barcodes.find((b) => b.rawValue)?.rawValue;
                    if (hit) {
                      await processIncomingQrText(hit);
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
                    if (decoded?.data) {
                      await processIncomingQrText(decoded.data);
                    }
                  }
                } catch {
                  // Ignore single frame decode failure
                } finally {
                  isDetecting = false;
                }
              };
              void detect();
            }
          }
          rafId = window.requestAnimationFrame(loop);
        };
        rafId = window.requestAnimationFrame(loop);
      } catch {
        if (!cancelled) {
          setCameraState('error');
          setCameraError(
            'Permiso de cámara denegado o no disponible. Use "Tomar Foto / Subir QR" o pegue el texto.'
          );
        }
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      stopStream();
    };
  }, [
    isOpen,
    activeTab,
    decodedPreview,
    scannedPlainTextReadout,
    isDownloadingSession,
    facingMode,
    retryTick,
    processIncomingQrText,
  ]);

  const previewCounts = useMemo(() => {
    if (!decodedPreview) return null;
    const ots = Object.keys(decodedPreview.fieldStateMap).length;
    const siaho =
      decodedPreview.siahoIncidents.length +
      decodedPreview.siahoUnsafeActs.length +
      decodedPreview.siahoEppInspections.length;
    const api653Count = decodedPreview.tankApi653Evaluations
      ? Object.values(decodedPreview.tankApi653Evaluations).filter(
          (rec) => rec && Object.values(rec.evaluatedSteps || {}).some(Boolean)
        ).length
      : 0;
    return {
      ots,
      bitacora: decodedPreview.bitacoraLogs.length,
      siaho,
      attendance: decodedPreview.attendanceRecords.length,
      qaReports: decodedPreview.qaReports.length,
      customActivities: decodedPreview.customActivities.length,
      evidences: decodedPreview.evidences?.length ?? 0,
      procurementCount: Object.keys(decodedPreview.procurementMap ?? {}).length,
      replenishmentCount: decodedPreview.replenishmentOrders?.length ?? 0,
      api653Count,
    };
  }, [decodedPreview]);

  // Early return strictly AFTER all React Hooks
  if (!isOpen) return null;

  const totalFrames = dispatchPkg.qrFrames.length;
  const activeQrImg = extQrImages[extActiveFrameIdx] ?? '';
  const activeFrameText = dispatchPkg.qrFrames[extActiveFrameIdx] ?? '';

  const toggleOtSelection = (otCode: string) => {
    setSelectedOtCodes((prev) =>
      prev.includes(otCode) ? prev.filter((c) => c !== otCode) : [...prev, otCode]
    );
  };

  const toggleDocOption = (key: keyof QrDocSelectionOptions) => {
    setDocOptions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const applyPreset = (preset: 'plan' | 'pending' | 'critical' | 'all_filtered' | 'clear') => {
    if (preset === 'clear') {
      setSelectedOtCodes([]);
      return;
    }
    if (preset === 'all_filtered') {
      setSelectedOtCodes(filteredWorkOrders.map((w) => w.otCode));
      return;
    }
    if (preset === 'plan') {
      const planned = filteredWorkOrders
        .filter((w) => Boolean(fieldStateMap[w.otCode]?.dailyPlanDate))
        .map((w) => w.otCode);
      setSelectedOtCodes(
        planned.length > 0
          ? planned
          : filteredWorkOrders
              .filter((w) => getOrderStatus(fieldStateMap[w.otCode]) !== 'Completada')
              .slice(0, 4)
              .map((w) => w.otCode)
      );
      return;
    }
    if (preset === 'pending') {
      setSelectedOtCodes(
        filteredWorkOrders
          .filter((w) => getOrderStatus(fieldStateMap[w.otCode]) !== 'Completada')
          .map((w) => w.otCode)
      );
      return;
    }
    if (preset === 'critical') {
      setSelectedOtCodes(
        filteredWorkOrders.filter((w) => w.priority === 'Crítica').map((w) => w.otCode)
      );
    }
  };

  const handleCopyDispatchText = async () => {
    if (!dispatchPkg.fullPlainText) return;
    try {
      await navigator.clipboard.writeText(dispatchPkg.fullPlainText);
      setCopiedDispatchText(true);
      window.setTimeout(() => setCopiedDispatchText(false), 2200);
    } catch {
      setShowPlainTextPreview(true);
    }
  };

  const handleDownloadExternalQrPng = async () => {
    if (!activeQrImg || totalFrames === 0) return;
    const canvas = document.createElement('canvas');
    canvas.width = 760;
    canvas.height = 920;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, canvas.width, 138);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 18px monospace';
    ctx.fillText(INSTITUTIONAL_META.empresa, 36, 42);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('DESPACHO DE OT Y DOCUMENTACION POR QR', 36, 82);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '15px monospace';
    ctx.fillText(
      `Lote: ${dispatchPkg.packageCode} · QR ${extActiveFrameIdx + 1}/${totalFrames} · ${
        dispatchPkg.selectedOtCount
      } OT (${dispatchPkg.totalHh} HH)`,
      36,
      114
    );

    const img = new Image();
    img.src = activeQrImg;
    await new Promise<void>((resolve) => {
      img.onload = () => resolve();
      img.onerror = () => resolve();
    });
    ctx.drawImage(img, 160, 168, 440, 440);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 19px sans-serif';
    ctx.fillText(`Emisor: ${activeUserName}`, 36, 650);

    ctx.fillStyle = '#334155';
    ctx.font = '15px monospace';
    const otListText =
      selectedOrders.length > 0
        ? `OT incluidas: ${selectedOrders
            .slice(0, 8)
            .map((o) => o.otCode)
            .join(', ')}${selectedOrders.length > 8 ? ` (+${selectedOrders.length - 8} mas)` : ''}`
        : 'Contenido: Directriz tecnica / Documentacion maestra';
    ctx.fillText(otListText, 36, 686);

    ctx.fillText(
      `Tanques: ${
        dispatchPkg.tanksIncluded.length > 0 ? dispatchPkg.tanksIncluded.join(', ') : 'General'
      } · Campana: ${programStartState.startDate}`,
      36,
      718
    );

    ctx.fillStyle = '#0369a1';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText(
      'Escanear con la camara del telefono, Google Lens o cualquier lector QR externo.',
      36,
      775
    );
    ctx.fillStyle = '#64748b';
    ctx.font = '14px sans-serif';
    ctx.fillText(
      'Lectura directa en texto plano sin necesidad de internet ni app propietaria.',
      36,
      804
    );

    const link = document.createElement('a');
    link.href = canvas.toDataURL('image/png');
    link.download = `SGM-DespachoQR-${dispatchPkg.packageCode}-P${extActiveFrameIdx + 1}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleCopySgmCode = async () => {
    if (!packetSet) return;
    const textToCopy =
      packetSet.mode === 'session' || packetSet.mode === 'single'
        ? packetSet.qrFrames[0]
        : packetSet.rawEncoded;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopiedSgmCode(true);
      window.setTimeout(() => setCopiedSgmCode(false), 2200);
    } catch {
      setManualPasteText(textToCopy);
    }
  };

  const handleImageFileScan = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onerror = () => {
      setScanError('No se pudo leer el archivo de imagen seleccionado.');
    };
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => {
        setScanError('El archivo seleccionado no corresponde a una imagen válida.');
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
          if (decoded?.data) {
            void processIncomingQrText(decoded.data, true);
          } else {
            setScanError(
              'No se detectó un código QR legible en la imagen. Acerque el código o mejore la iluminación.'
            );
          }
        } catch {
          setScanError('No se pudo procesar la imagen seleccionada para lectura QR.');
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleApply = async (mode: 'merge' | 'replace') => {
    if (!decodedPreview || isApplying) return;
    setIsApplying(true);
    setScanError(null);
    try {
      const res = await onApplySnapshot(decodedPreview, mode);
      onClearPendingIncoming?.();
      const mediaNote =
        res.evidencesAdded > 0 || res.evidencesSkipped > 0
          ? ` · Evidencias foto/video: +${res.evidencesAdded} nuevas (${res.evidencesSkipped} duplicadas omitidas)`
          : '';
      setAppliedBanner(
        mode === 'merge'
          ? `Importación confirmada sin duplicados: ${res.updatedOrdersCount} órdenes y módulos fusionados${mediaNote}.`
          : `Clonación completa confirmada desde ${decodedPreview.senderName} (${res.updatedOrdersCount} órdenes${mediaNote}).`
      );
    } catch (err) {
      setScanError(
        err instanceof Error
          ? `Error guardando los registros importados: ${err.message}`
          : 'Ocurrió un error al guardar los registros recibidos en el dispositivo.'
      );
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <div
      className="sgm-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Comunicación de OT y Documentación por Código QR"
      onClick={onClose}
    >
      <div
        className="sgm-modal-panel max-w-5xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sgm-modal-header items-start">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold text-sky-400">
              <Share2 className="h-3.5 w-3.5" />
              <span>Comunicación Operativa de Campo · Compatible con Cualquier Lector QR</span>
            </div>
            <h2 className="mt-0.5 text-base font-bold">
              Generador Interactivo de QR para OT y Documentación Técnica
            </h2>
            <p className="mt-0.5 text-xs text-slate-300">
              Seleccione las Órdenes de Trabajo programadas y la documentación requerida antes de generar el código QR. Cualquier cámara móvil o lector QR externo leerá las instrucciones directamente sin internet.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar módulo QR"
            className="rounded-md border border-slate-700 bg-slate-800 p-1.5 text-slate-200 hover:bg-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="border-b border-slate-200 bg-slate-50 px-5 py-2.5">
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-200/70 p-1">
            <button
              type="button"
              onClick={() => setActiveTab('generar')}
              className={`inline-flex items-center justify-center gap-2 rounded-md px-3 py-2 text-xs font-bold transition-colors ${
                activeTab === 'generar'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <QrCode className="h-4 w-4 text-sky-700" />
              <span>Seleccionar OT y Generar QR Externo</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('escanear')}
              className={`inline-flex items-center justify-center gap-2 rounded-md px-3 py-2 text-xs font-bold transition-colors ${
                activeTab === 'escanear'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Camera className="h-4 w-4 text-emerald-700" />
              <span>Escanear / Sincronizar SGM</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="sgm-modal-body">
          {activeTab === 'generar' ? (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* LEFT: Interactive Selector of OTs and Documentation */}
              <div className="space-y-4 lg:col-span-7">
                {/* 1. OT Selector */}
                <section className="rounded-xl border border-slate-200 bg-white p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
                    <div className="flex items-center gap-2">
                      <ClipboardList className="h-4 w-4 text-sky-700" />
                      <h3 className="text-xs font-bold text-slate-900">
                        1. Seleccionar Órdenes de Trabajo Programadas
                      </h3>
                    </div>
                    <span className="font-mono text-xs font-bold text-sky-800 tabular-nums">
                      {selectedOtCodes.length} / {workOrders.length} seleccionadas
                    </span>
                  </div>

                  {/* Filter Controls */}
                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <label className="relative block">
                      <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Buscar OT, actividad, SIAHO..."
                        className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-2.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                      />
                    </label>
                    <select
                      aria-label="Filtrar por tanque"
                      value={tankFilter}
                      onChange={(e) => setTankFilter(e.target.value as 'TODOS' | TankId)}
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
                    >
                      <option value="TODOS">Todos los Tanques</option>
                      {INSTITUTIONAL_META.tanques.map((t) => (
                        <option key={t} value={t}>
                          Tanque {t}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Filtrar por fase"
                      value={phaseFilter}
                      onChange={(e) => setPhaseFilter(e.target.value as 'TODAS' | PhaseId)}
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
                    >
                      {PHASE_FILTER_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Quick Presets */}
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => applyPreset('plan')}
                      className="whitespace-nowrap rounded-md border border-sky-300 bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-sky-900 hover:bg-sky-100"
                    >
                      Plan Diario / Prioritarias
                    </button>
                    <button
                      type="button"
                      onClick={() => applyPreset('pending')}
                      className="whitespace-nowrap rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-100"
                    >
                      Pendientes Visibles
                    </button>
                    <button
                      type="button"
                      onClick={() => applyPreset('critical')}
                      className="whitespace-nowrap rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
                    >
                      Críticas
                    </button>
                    <button
                      type="button"
                      onClick={() => applyPreset('all_filtered')}
                      className="whitespace-nowrap rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      Marcar Visibles ({filteredWorkOrders.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => applyPreset('clear')}
                      className="whitespace-nowrap rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      Limpiar
                    </button>
                  </div>

                  {/* Scrollable OT Checklist */}
                  <div className="mt-2.5 max-h-60 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
                    {filteredWorkOrders.length === 0 ? (
                      <div className="p-4 text-center text-xs text-slate-500">
                        No hay órdenes de trabajo que coincidan con el filtro aplicado.
                      </div>
                    ) : (
                      filteredWorkOrders.map((wo) => {
                        const checked = selectedOtCodes.includes(wo.otCode);
                        const st = fieldStateMap[wo.otCode];
                        const status = getOrderStatus(st);
                        const arch = archetypeMap.get(wo.archetypeCode);
                        const totalSteps = arch?.nivel4Steps.length ?? 0;
                        const doneSteps = (arch?.nivel4Steps ?? []).filter((_, idx) =>
                          Boolean(st?.checkedSteps?.[String(idx)])
                        ).length;

                        return (
                          <label
                            key={wo.otCode}
                            className={`flex cursor-pointer items-start gap-2.5 px-3 py-2 text-xs transition-colors ${
                              checked ? 'bg-sky-50/70' : 'hover:bg-slate-50'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleOtSelection(wo.otCode)}
                              className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-sky-700 focus:ring-sky-600"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center justify-between gap-1.5 tabular-nums">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-mono font-bold text-slate-900">
                                    {wo.otCode}
                                  </span>
                                  <span className="font-mono text-[11px] font-semibold text-sky-800">
                                    {wo.tank}
                                  </span>
                                  <span className="text-[11px] text-slate-500">
                                    EDT {wo.edt}
                                  </span>
                                </div>
                                <span
                                  className={`text-[10px] font-bold ${
                                    status === 'Completada'
                                      ? 'text-emerald-700'
                                      : status === 'En Ejecución'
                                        ? 'text-amber-700'
                                        : 'text-slate-600'
                                  }`}
                                >
                                  {status} · {doneSteps}/{totalSteps} pasos
                                </span>
                              </div>
                              <div className="mt-0.5 truncate font-medium text-slate-800">
                                {wo.name}
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[10px] text-slate-500 tabular-nums">
                                <span>
                                  {wo.startDate} → {wo.endDate} ({wo.hh} HH)
                                </span>
                                <span>SIAHO: {wo.permisoSiaho}</span>
                                <span>{wo.cuadrilla}</span>
                              </div>
                            </div>
                          </label>
                        );
                      })
                    )}
                  </div>
                </section>

                {/* 2. Documentation & Content Selection */}
                <section className="rounded-xl border border-slate-200 bg-white p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
                    <div className="flex items-center gap-2">
                      <FileText className="h-4 w-4 text-sky-700" />
                      <h3 className="text-xs font-bold text-slate-900">
                        2. Documentación y Contenido Técnico a Incluir en el QR
                      </h3>
                    </div>
                    <select
                      aria-label="Densidad de lectura QR"
                      value={qrDensityMode}
                      onChange={(e) =>
                        setQrDensityMode(e.target.value as 'standard' | 'compact')
                      }
                      className="rounded border border-slate-300 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-800"
                    >
                      <option value="standard">Estándar (1,350 car./QR · Lectura rápida)</option>
                      <option value="compact">Compacto (1,850 car./QR · Menos partes)</option>
                    </select>
                  </div>

                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {DOC_OPTION_ITEMS.map((item) => {
                      const active = docOptions[item.key];
                      return (
                        <label
                          key={item.key}
                          className={`flex cursor-pointer items-start gap-2 rounded-lg border px-2.5 py-2 text-xs transition-colors ${
                            active
                              ? 'border-sky-300 bg-sky-50/50'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={active}
                            onChange={() => toggleDocOption(item.key)}
                            className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-sky-700"
                          />
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900">{item.label}</div>
                            <div className="text-[10px] leading-snug text-slate-500">
                              {item.hint}
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>

                  {/* Direct Supervisor Note */}
                  <div className="mt-3">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="qr-supervisor-note"
                        className="text-xs font-semibold text-slate-800"
                      >
                        Directriz o Instrucción Especial para el Equipo de Trabajo (opcional):
                      </label>
                      <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                        <input
                          type="checkbox"
                          checked={docOptions.includeCustomNote}
                          onChange={() => toggleDocOption('includeCustomNote')}
                          className="h-3.5 w-3.5 rounded border-slate-300 text-sky-700"
                        />
                        Incluir nota
                      </label>
                    </div>
                    <input
                      id="qr-supervisor-note"
                      type="text"
                      maxLength={240}
                      value={customDirectiveNote}
                      onChange={(e) => setCustomDirectiveNote(e.target.value)}
                      placeholder="Ej: Priorizar franja crítica 3 in y verificar permiso caliente antes de las 09:00."
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                    />
                  </div>
                </section>
              </div>

              {/* RIGHT: Instant External-Reader QR Preview & Actions */}
              <div className="space-y-4 lg:col-span-5">
                <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white p-4">
                  <div className="w-full border-b border-slate-200 pb-2.5 text-center">
                    <div className="text-[11px] font-bold uppercase tracking-wide text-sky-800">
                      {INSTITUTIONAL_META.empresa}
                    </div>
                    <div className="mt-0.5 font-mono text-xs font-bold text-slate-900 tabular-nums">
                      Lote {dispatchPkg.packageCode} · {dispatchPkg.selectedOtCount} OT ·{' '}
                      {dispatchPkg.totalHh} HH
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
                      {totalFrames === 0
                        ? 'Seleccione al menos 1 OT, nota o documento'
                        : totalFrames === 1
                          ? `QR Único (${dispatchPkg.totalChars} caracteres) · Lectura instantánea`
                          : `Paquete de ${totalFrames} QR (${dispatchPkg.totalChars} caracteres totales)`}
                    </div>
                  </div>

                  {/* QR Image Frame */}
                  <div className="mt-3.5 flex h-64 w-64 items-center justify-center rounded-lg border border-slate-300 bg-white p-2.5">
                    {extQrError ? (
                      <span className="text-center text-xs font-medium text-rose-700">
                        {extQrError}
                      </span>
                    ) : totalFrames === 0 ? (
                      <div className="px-4 text-center text-xs text-slate-500">
                        Marque una o más Órdenes de Trabajo en la lista de la izquierda para generar el código QR comunicativo.
                      </div>
                    ) : activeQrImg ? (
                      <img
                        src={activeQrImg}
                        alt={`Código QR de despacho operativo parte ${extActiveFrameIdx + 1}`}
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <span className="text-xs text-slate-400">Generando imagen QR...</span>
                    )}
                  </div>

                  {/* Multi-QR Pager (only when >1 frame) */}
                  {totalFrames > 1 && (
                    <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setExtActiveFrameIdx((prev) => (prev - 1 + totalFrames) % totalFrames)
                        }
                        className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        Anterior
                      </button>
                      <span className="font-mono text-xs font-bold text-sky-800 tabular-nums">
                        QR {extActiveFrameIdx + 1} / {totalFrames}
                      </span>
                      <button
                        type="button"
                        onClick={() => setExtActiveFrameIdx((prev) => (prev + 1) % totalFrames)}
                        className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        Siguiente
                      </button>
                      <button
                        type="button"
                        onClick={() => setExtAutoPlay((prev) => !prev)}
                        className="inline-flex items-center gap-1 rounded-md border border-sky-300 bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-800"
                      >
                        {extAutoPlay ? (
                          <>
                            <Pause className="h-3 w-3" /> Pausar
                          </>
                        ) : (
                          <>
                            <Play className="h-3 w-3" /> Auto
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  <p className="mt-3 text-center text-[11px] leading-relaxed text-slate-600">
                    Apunte con la <strong>cámara del teléfono, Google Lens o cualquier app lectora de QR</strong>. El equipo recibirá la orden de trabajo, pasos, SIAHO, herramientas y criterios directamente en pantalla.
                  </p>

                  {/* Action Buttons */}
                  <div className="mt-3.5 flex w-full flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => void handleDownloadExternalQrPng()}
                      disabled={!activeQrImg || totalFrames === 0}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-sky-700 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-sky-800 disabled:opacity-45"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>
                        Descargar Ficha QR para Equipo (PNG
                        {totalFrames > 1 ? ` · Parte ${extActiveFrameIdx + 1}` : ''})
                      </span>
                    </button>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCopyDispatchText()}
                        disabled={totalFrames === 0}
                        className="inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:border-sky-600 hover:text-sky-700 disabled:opacity-45"
                      >
                        {copiedDispatchText ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-700" />
                            <span>Texto Copiado</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5 text-slate-600" />
                            <span>Copiar Texto</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowPlainTextPreview((prev) => !prev)}
                        disabled={totalFrames === 0}
                        className="inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:border-sky-600 hover:text-sky-700 disabled:opacity-45"
                      >
                        {showPlainTextPreview ? (
                          <>
                            <EyeOff className="h-3.5 w-3.5 text-slate-600" />
                            <span>Ocultar Vista</span>
                          </>
                        ) : (
                          <>
                            <Eye className="h-3.5 w-3.5 text-slate-600" />
                            <span>Ver Texto QR</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Exact External-Reader Text Preview */}
                {showPlainTextPreview && totalFrames > 0 && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold text-slate-800">
                      <span>
                        Contenido exacto del QR {totalFrames > 1 ? `${extActiveFrameIdx + 1}/${totalFrames}` : ''}
                      </span>
                      <span className="font-mono text-slate-500 tabular-nums">
                        {activeFrameText.length} caracteres
                      </span>
                    </div>
                    <pre className="max-h-56 overflow-y-auto whitespace-pre-wrap rounded-md border border-slate-200 bg-white p-2.5 font-mono text-[10px] leading-relaxed text-slate-800">
                      {activeFrameText}
                    </pre>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Applied Confirmation Banner */}
              {appliedBanner && (
                <div className="rounded-lg border border-emerald-400 bg-emerald-50 p-3.5 text-xs text-emerald-950">
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                    <div className="font-bold">{appliedBanner}</div>
                  </div>
                </div>
              )}

              {/* Readout when scanning an External Dispatch Plain-Text QR */}
              {scannedPlainTextReadout && (
                <div className="space-y-3 rounded-xl border border-sky-300 bg-sky-50/50 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-200 pb-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-sky-900">
                      <FileText className="h-4 w-4 text-sky-700" />
                      <span>QR Comunicativo Externo Leído Correctamente</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setScannedPlainTextReadout(null)}
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      Escanear Otro QR
                    </button>
                  </div>
                  <pre className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded-lg border border-slate-200 bg-white p-3 font-mono text-xs leading-relaxed text-slate-900">
                    {scannedPlainTextReadout}
                  </pre>
                </div>
              )}

              {/* Downloading Session State */}
              {isDownloadingSession && (
                <div className="flex flex-col items-center justify-center gap-2.5 rounded-xl border border-sky-200 bg-sky-50/70 p-8 text-center">
                  <Loader2 className="h-7 w-7 animate-spin text-sky-700" />
                  <div className="text-sm font-bold text-slate-900">
                    Descargando paquete SGM desde sesión temporal...
                  </div>
                  <p className="max-w-sm text-xs text-slate-600">
                    Verificando token de seguridad e integridad de los datos antes de confirmar el guardado.
                  </p>
                </div>
              )}

              {/* SGM JSON Validation Preview & Confirmation */}
              {!isDownloadingSession && !scannedPlainTextReadout && decodedPreview && previewCounts ? (
                <div className="space-y-4 rounded-xl border border-sky-300 bg-sky-50/40 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-sky-200/80 pb-3">
                    <div>
                      <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                        <ShieldCheck className="h-4 w-4 text-emerald-700" />
                        <span>Paquete SGM Verificado y Listo para Importar</span>
                        {decodedPreview.packageId && (
                          <span className="rounded border border-sky-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-sky-900">
                            {decodedPreview.packageId}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-700 tabular-nums">
                        Enviado por <strong>{decodedPreview.senderName}</strong> ·{' '}
                        {new Date(decodedPreview.generatedAt).toLocaleString('es-VE')}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isApplying}
                      onClick={() => {
                        setDecodedPreview(null);
                        setAppliedBanner(null);
                        setScanError(null);
                        onClearPendingIncoming?.();
                      }}
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                    >
                      Escanear Otro QR
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-3 tabular-nums">
                    <div className="rounded-md border border-slate-200 bg-white p-2.5">
                      <div className="text-[11px] text-slate-500">OT con Avance/Notas</div>
                      <div className="font-mono text-sm font-bold text-slate-900">
                        {previewCounts.ots} órdenes
                      </div>
                    </div>
                    <div className="rounded-md border border-slate-200 bg-white p-2.5">
                      <div className="text-[11px] text-slate-500">Inicio Campaña</div>
                      <div className="font-mono text-sm font-bold text-sky-800">
                        {decodedPreview.programStartState.startDate}
                      </div>
                    </div>
                    <div className="rounded-md border border-slate-200 bg-white p-2.5">
                      <div className="text-[11px] text-slate-500">Bitácora / SIAHO</div>
                      <div className="font-mono text-sm font-bold text-slate-900">
                        {previewCounts.bitacora} · {previewCounts.siaho}
                      </div>
                    </div>
                    <div className="rounded-md border border-slate-200 bg-white p-2.5">
                      <div className="text-[11px] text-slate-500">Reportes QA/QC</div>
                      <div className="font-mono text-sm font-bold text-emerald-700">
                        {previewCounts.qaReports} PDFs
                      </div>
                    </div>
                    <div className="rounded-md border border-slate-200 bg-white p-2.5">
                      <div className="text-[11px] text-slate-500">Testigos Foto/Video</div>
                      <div className="font-mono text-sm font-bold text-sky-800">
                        {previewCounts.evidences} archivos
                      </div>
                    </div>
                    <div className="rounded-md border border-slate-200 bg-white p-2.5">
                      <div className="text-[11px] text-slate-500">Calculadora API 653</div>
                      <div className="font-mono text-sm font-bold text-emerald-800">
                        {previewCounts.api653Count} tanques eval.
                      </div>
                    </div>
                  </div>

                  {scanError && (
                    <div className="rounded-md border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-900">
                      {scanError}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      disabled={isApplying}
                      onClick={() => void handleApply('merge')}
                      className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-emerald-800 disabled:opacity-60"
                    >
                      {isApplying ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4" />
                      )}
                      <span>Importar y Guardar Sin Duplicar</span>
                    </button>
                    <button
                      type="button"
                      disabled={isApplying}
                      onClick={() => void handleApply('replace')}
                      className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:border-sky-600 hover:text-sky-700 disabled:opacity-60"
                    >
                      Clonar Información Exacta
                    </button>
                  </div>
                </div>
              ) : !isDownloadingSession && !scannedPlainTextReadout ? (
                <>
                  {/* Multi-QR Reception Progress */}
                  {chunkAssembly && (
                    <div className="rounded-lg border border-sky-300 bg-sky-50 p-3 text-xs text-sky-950 tabular-nums">
                      <div className="font-bold">
                        Recibiendo QR multiparte ({Object.keys(chunkAssembly.parts).length}/
                        {chunkAssembly.total} capturados)
                      </div>
                    </div>
                  )}

                  {/* Camera Viewport */}
                  <div className="relative aspect-[4/3] max-h-72 w-full overflow-hidden rounded-lg border border-slate-300 bg-slate-950">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      autoPlay
                      className="h-full w-full object-cover"
                    />
                    <canvas ref={canvasRef} className="hidden" />

                    {cameraState === 'active' && (
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                        <div className="h-48 w-48 rounded-lg border-2 border-emerald-400/90 shadow-[0_0_0_9999px_rgba(2,6,23,0.38)]" />
                      </div>
                    )}

                    {cameraState === 'starting' && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/80 text-xs text-slate-200">
                        <Camera className="h-6 w-6 text-sky-400" />
                        <span>Iniciando cámara para escaneo QR...</span>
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
                            Foto / Subir Imagen QR
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="absolute right-2.5 top-2.5">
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

                  {/* Photo Upload & Paste Fallbacks */}
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs">
                      <span className="text-[11px] text-slate-600">
                        Subir imagen o captura de QR:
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

                    <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs">
                      <ClipboardPaste className="h-3.5 w-3.5 shrink-0 text-sky-700" />
                      <input
                        id="qr-sync-paste-input"
                        type="text"
                        value={manualPasteText}
                        onChange={(e) => setManualPasteText(e.target.value)}
                        placeholder="Pegar enlace ?sgm_session=... o código SGM..."
                        className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={!manualPasteText.trim()}
                        onClick={() => void processIncomingQrText(manualPasteText, true)}
                        className="shrink-0 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-700 disabled:opacity-40"
                      >
                        Leer
                      </button>
                    </div>
                  </div>

                  {scanError && (
                    <div className="flex items-start gap-2 rounded-md border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-900">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
                      <span>{scanError}</span>
                    </div>
                  )}

                  {/* Optional Manual Full-System JSON Backup Trigger */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-slate-900">
                          Clonación Completa SGM-a-SGM (Base de Datos + Evidencias)
                        </div>
                        <div className="text-[11px] text-slate-600">
                          Opcional: empaquete todo el estado interno del sistema para transferir entre dos dispositivos con SGM abierto.
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowFullSgmExport((prev) => !prev)}
                        className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                      >
                        {showFullSgmExport ? 'Ocultar Opción SGM' : 'Abrir Exportación SGM'}
                      </button>
                    </div>

                    {showFullSgmExport && (
                      <div className="mt-3 space-y-3 border-t border-slate-200 pt-3">
                        <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                          <input
                            type="checkbox"
                            checked={preferSessionCloud}
                            onChange={(e) => setPreferSessionCloud(e.target.checked)}
                            className="h-4 w-4 rounded border-slate-300 text-sky-700"
                          />
                          <span>Usar sesión temporal del servidor (incluye fotos/videos pesados)</span>
                        </label>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={isGeneratingSgm}
                            onClick={() => void handleGenerateFullSgmSync()}
                            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-sky-800 disabled:opacity-50"
                          >
                            {isGeneratingSgm ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <QrCode className="h-3.5 w-3.5" />
                            )}
                            <span>
                              {isGeneratingSgm
                                ? 'Empaquetando sistema...'
                                : 'Generar Paquete JSON SGM'}
                            </span>
                          </button>
                          {packetSet && (
                            <button
                              type="button"
                              onClick={() => void handleCopySgmCode()}
                              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800"
                            >
                              {copiedSgmCode ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-emerald-700" />
                                  <span>Enlace Copiado</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5" />
                                  <span>Copiar Enlace SGM</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>

                        {sgmGenError && (
                          <div className="rounded border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                            {sgmGenError}
                          </div>
                        )}

                        {packetSet && sgmQrImages[sgmFrameIdx] && (
                          <div className="flex flex-col items-center gap-2 rounded-lg border border-slate-200 bg-white p-3">
                            <div className="text-[11px] font-semibold text-slate-600 tabular-nums">
                              {packetSet.packageId} · {formatBytesHuman(packetSet.compressedBytes)} ·{' '}
                              {packetSet.qrFrames.length > 1
                                ? `Parte ${sgmFrameIdx + 1}/${packetSet.qrFrames.length}`
                                : 'QR Único SGM'}
                            </div>
                            <img
                              src={sgmQrImages[sgmFrameIdx]}
                              alt="QR interno SGM"
                              className="h-44 w-44 object-contain"
                            />
                            {packetSet.qrFrames.length > 1 && (
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSgmFrameIdx(
                                      (p) =>
                                        (p - 1 + packetSet.qrFrames.length) %
                                        packetSet.qrFrames.length
                                    )
                                  }
                                  className="rounded border border-slate-300 px-2 py-0.5 text-xs"
                                >
                                  Anterior
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSgmFrameIdx((p) => (p + 1) % packetSet.qrFrames.length)
                                  }
                                  className="rounded border border-slate-300 px-2 py-0.5 text-xs"
                                >
                                  Siguiente
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </>
              ) : null}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="sgm-modal-footer">
          <button type="button" onClick={onClose} className="sgm-btn-dark">
            Cerrar
          </button>
        </div>
        <DesignerCredit />
      </div>
    </div>
  );
}
