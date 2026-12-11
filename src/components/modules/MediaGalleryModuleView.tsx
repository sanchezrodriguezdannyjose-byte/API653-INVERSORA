import { ChangeEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Download,
  ExternalLink,
  Film,
  FolderOpen,
  Image as ImageIcon,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import {
  ActivityArchetype,
  INSTITUTIONAL_META,
  Modality,
  TankId,
  WorkOrder,
} from '../../data/activitiesData';
import {
  EvidenceRecord,
  deleteEvidence,
  formatBytes,
  listAllEvidences,
  optimizeCapturedImage,
  saveEvidence,
} from '../../utils/evidenceStorage';
import { DesignerCredit } from '../DesignerCredit';
import preventivePrepImg from '../../assets/images/preventive_tank_prep_1794942388358.jpg';
import preventiveSealsImg from '../../assets/images/preventive_seals_coating_1794942389022.jpg';
import predictiveNdtImg from '../../assets/images/predictive_ndt_ut_mfl_1794942389698.jpg';
import predictiveThermoImg from '../../assets/images/predictive_thermography_vac_1794942390099.jpg';
import correctiveWeldImg from '../../assets/images/corrective_shell_welding_1794942391161.jpg';
import correctiveHydroImg from '../../assets/images/corrective_hydrotest_survey_1794942391042.jpg';

type MediaKind = 'image' | 'video';

export interface TankMediaItem {
  id: string;
  kind: MediaKind;
  modality: Modality;
  phaseLabel: string;
  tanks: TankId[];
  relatedOtCode: string;
  title: string;
  description: string;
  norma: string;
  imageSrc: string;
  durationSec?: number;
  videoCues?: { timeLabel: string; caption: string }[];
  telemetryOverlay?: string[];
}

export const MEDIA_ITEMS: TankMediaItem[] = [
  // PREVENTIVO
  {
    id: 'prev-img-1',
    kind: 'image',
    modality: 'Preventivo',
    phaseLabel: 'Fase I · Preparación y Saneamiento',
    tanks: [...INSTITUTIONAL_META.tanques],
    relatedOtCode: 'OT-23-01-P01',
    title: 'Aislamiento LOTO, Bridas Ciegas y Monitoreo Atmosférico LEL/O₂',
    description:
      'Ejecución de bloqueo mecánico LOTO en válvulas de succión/descarga, apertura de manholes de fondo y ventilación forzada continua previo al ingreso a espacio confinado.',
    norma: 'OSHA 1910.147 / API 2015 / API 2016',
    imageSrc: preventivePrepImg,
  },
  {
    id: 'prev-vid-1',
    kind: 'video',
    modality: 'Preventivo',
    phaseLabel: 'Fase I · Secuencia de Saneamiento',
    tanks: [...INSTITUTIONAL_META.tanques],
    relatedOtCode: 'OT-23-01-P03',
    title: 'Vídeo Técnico: Desgasificación, Ventilación Forzada y Control Atmosférico',
    description:
      'Recorrido operativo de la secuencia preventiva inicial: aislamiento positivo, extracción mecánica de vapores, medición continua O₂ (19.5–23.5%) / LEL (0%) y lavado hidrodinámico.',
    norma: 'API 2015 / API 2016',
    imageSrc: preventivePrepImg,
    durationSec: 15,
    telemetryOverlay: ['O₂: 20.9% VOL', 'LEL: 0.0%', 'H₂S: 0 PPM', 'VENT: 12 REN/H'],
    videoCues: [
      { timeLabel: '00:00 – 00:05', caption: 'Bloqueo LOTO y colocación de bridas ciegas en boquillas.' },
      { timeLabel: '00:05 – 00:10', caption: 'Inyección de aire forzado por manhole y purga de gases.' },
      { timeLabel: '00:10 – 00:15', caption: 'Liberación SIAHO de espacio confinado e inicio de limpieza.' },
    ],
  },
  {
    id: 'prev-img-2',
    kind: 'image',
    modality: 'Preventivo',
    phaseLabel: 'Fase IV · Sellos y Recubrimiento Epóxico',
    tanks: [...INSTITUTIONAL_META.tanques],
    relatedOtCode: 'OT-23-03-P15',
    title: 'Sustitución de Sellos de Techo Flotante y Granallado Interior SSPC-SP10',
    description:
      'Montaje certificado de sellos primarios/secundarios en perímetro de techo flotante y preparación abrasiva a metal casi blanco para esquema epóxico interior.',
    norma: 'API 650 Anexo H / SSPC-SP10 / API 652',
    imageSrc: preventiveSealsImg,
  },
  {
    id: 'prev-vid-2',
    kind: 'video',
    modality: 'Preventivo',
    phaseLabel: 'Fase IV · Secuencia de Protección Anticorrosiva',
    tanks: [...INSTITUTIONAL_META.tanques],
    relatedOtCode: 'OT-23-03-P19',
    title: 'Vídeo Técnico: Instalación de Sellos Perimetrales y Pintura Epóxica',
    description:
      'Secuencia preventiva de rehabilitación superficial: verificación de perfil de anclaje (50–75 µm), aplicación airless de recubrimiento epóxico y control de espesor seco (DFT) + Holiday Test.',
    norma: 'SSPC-PA 2 / NACE SP0188 / API 652',
    imageSrc: preventiveSealsImg,
    durationSec: 16,
    telemetryOverlay: ['PERFIL: 62 µm', 'DFT BASE: 320 µm', 'HOLIDAY: 0 FALLAS', 'HR: 58%'],
    videoCues: [
      { timeLabel: '00:00 – 00:05', caption: 'Desmontaje y calibración de sellos primario y secundario.' },
      { timeLabel: '00:05 – 00:11', caption: 'Preparación abrasiva SSPC-SP10 y control ambiental de rocío.' },
      { timeLabel: '00:11 – 00:16', caption: 'Aplicación epóxica bicomponente y prueba de continuidad.' },
    ],
  },

  // PREDICTIVO
  {
    id: 'pred-img-1',
    kind: 'image',
    modality: 'Predictivo',
    phaseLabel: 'Fase II · Inspección NDT API 653',
    tanks: [...INSTITUTIONAL_META.tanques],
    relatedOtCode: 'OT-23-02-P06',
    title: 'Barrido Magnético MFL y Ultrasonido Phased Array (UT) en Fondo',
    description:
      'Inspección predictiva integral al 100% de las planchas del fondo mediante carro MFL con trazado de cuadrícula y verificación puntual con ultrasonido UT Nivel II.',
    norma: 'API 653 Sec. 4 & 6 / ASNT SNT-TC-1A',
    imageSrc: predictiveNdtImg,
  },
  {
    id: 'pred-vid-1',
    kind: 'video',
    modality: 'Predictivo',
    phaseLabel: 'Fase II · Secuencia NDT MFL + UT',
    tanks: [...INSTITUTIONAL_META.tanques],
    relatedOtCode: 'OT-23-02-P05',
    title: 'Vídeo Técnico: Mapeo de Corrosión MFL y Medición de Espesores UT',
    description:
      'Demostración técnica del escaneo predictivo de integridad mecánica: calibración sobre patrón ASME, barrido de carriles en fondo y cálculo de vida remanente según API 653.',
    norma: 'API 653 Sec. 4 / ASME Sec. V',
    imageSrc: predictiveNdtImg,
    durationSec: 15,
    telemetryOverlay: ['ESP. NOM: 6.35 mm', 'MÍN. HALLADO: 5.42 mm', 'CORR. RATE: 0.08 mm/a', 'API 653: OK'],
    videoCues: [
      { timeLabel: '00:00 – 00:05', caption: 'Calibración del equipo MFL y trazado de grilla 1A–2B.' },
      { timeLabel: '00:05 – 00:10', caption: 'Detección de picaduras lado suelo y confirmación UT A-Scan.' },
      { timeLabel: '00:10 – 00:15', caption: 'Generación de mapa de espesores y vida remanente API 653.' },
    ],
  },
  {
    id: 'pred-img-2',
    kind: 'image',
    modality: 'Predictivo',
    phaseLabel: 'Rutinas CBM · Inspección Termográfica y Vacío',
    tanks: [...INSTITUTIONAL_META.tanques],
    relatedOtCode: 'OT-23-04-P26',
    title: 'Termografía Infrarroja de Nivel/Sedimentos y Caja de Vacío en Costuras',
    description:
      'Monitoreo predictivo por termografía infrarroja en cuerpo/boquillas y ensayo de estanqueidad con cámara de vacío (-3 a -5 psi) en soldaduras fondo-cuerpo.',
    norma: 'API 653 Sec. 6.3 / ASME Sec. V Art. 10',
    imageSrc: predictiveThermoImg,
  },
  {
    id: 'pred-vid-2',
    kind: 'video',
    modality: 'Predictivo',
    phaseLabel: 'Rutinas CBM · Secuencia Termográfica y Vacío',
    tanks: [...INSTITUTIONAL_META.tanques],
    relatedOtCode: 'OT-23-04-P27',
    title: 'Vídeo Técnico: Diagnóstico Térmico en Servicio y Prueba de Burbuja',
    description:
      'Captura secuencial de gradientes térmicos para detección de lodos/puntos calientes junto con prueba de hermeticidad por vacío en filetes internos y boquillas.',
    norma: 'API 653 / ASTM E1934 / ASME Sec. V',
    imageSrc: predictiveThermoImg,
    durationSec: 14,
    telemetryOverlay: ['ΔT SHELL: +1.4 °C', 'VACÍO: -4.2 PSI', 'BURBUJAS: 0', 'CBM: NORMAL'],
    videoCues: [
      { timeLabel: '00:00 – 00:05', caption: 'Escaneo IR en anillos inferiores y zona de boquillas.' },
      { timeLabel: '00:05 – 00:10', caption: 'Aplicación de solución jabonosa y succión con caja de vacío.' },
      { timeLabel: '00:10 – 00:14', caption: 'Registro digital en bitácora predictiva CBM.' },
    ],
  },

  // PREVENTIVO — LIMPIEZA E INSPECCIÓN / PRUEBAS API 653
  {
    id: 'corr-img-1',
    kind: 'image',
    modality: 'Preventivo',
    phaseLabel: 'Fase III · Mantenimiento Preventivo de Cuerpo y Fondo',
    tanks: [...INSTITUTIONAL_META.tanques],
    relatedOtCode: 'OT-23-05-P11',
    title: 'Soldadura Estructural SMAW de Parches Rasantes y Virola Inferior',
    description:
      'Ejecución de actividades preventivas programadas con soldadores calificados bajo ASME Sec. IX: ajuste de biseles, pase de raíz/relleno con electrodos E7018 y control de distorsión.',
    norma: 'API 653 Sec. 9 / ASME Sec. IX / AWS D1.1',
    imageSrc: correctiveWeldImg,
  },
  {
    id: 'corr-vid-1',
    kind: 'video',
    modality: 'Preventivo',
    phaseLabel: 'Fase III · Secuencia Preventiva de Cuerpo y Boquillas',
    tanks: [...INSTITUTIONAL_META.tanques],
    relatedOtCode: 'OT-23-05-P10',
    title: 'Vídeo Técnico: Mantenimiento de Cuerpo, Anillo Anular y Boquillas API 653',
    description:
      'Secuencia técnica preventiva: permiso en caliente SIAHO, precalentamiento controlado, soldadura SMAW multipase y calificación final con Líquidos Penetrantes (PT) y Radiografía (RT).',
    norma: 'API 653 Sec. 9 & 12 / ASME Sec. IX',
    imageSrc: correctiveWeldImg,
    durationSec: 16,
    telemetryOverlay: ['WPS: API-653-04', 'E7018 · 115A', 'INTERPASE: 145 °C', 'PT/RT: APROBADO'],
    videoCues: [
      { timeLabel: '00:00 – 00:05', caption: 'Validación de permiso en caliente y preparación de bisel.' },
      { timeLabel: '00:05 – 00:11', caption: 'Depósito de cordones SMAW E7018 y limpieza entre pases.' },
      { timeLabel: '00:11 – 00:16', caption: 'Liberación NDT (PT / RT) según API 653 Sección 12.' },
    ],
  },
  {
    id: 'corr-img-2',
    kind: 'image',
    modality: 'Preventivo',
    phaseLabel: 'Fase V · Prueba Hidrostática y Asentamiento',
    tanks: [...INSTITUTIONAL_META.tanques],
    relatedOtCode: 'OT-23-06-P21',
    title: 'Prueba Hidrostática Final y Levantamiento Topográfico de Asentamiento',
    description:
      'Control dimensional con nivel óptico en puntos perimetrales durante el llenado hidrostático a altura máxima de diseño, verificando verticalidad y estabilidad de fundación.',
    norma: 'API 653 Sec. 12.3 & Anexo B',
    imageSrc: correctiveHydroImg,
  },
  {
    id: 'corr-vid-2',
    kind: 'video',
    modality: 'Preventivo',
    phaseLabel: 'Fase V · Secuencia Hidrostática y Cierre',
    tanks: [...INSTITUTIONAL_META.tanques],
    relatedOtCode: 'OT-23-07-P23',
    title: 'Vídeo Técnico: Llenado Hidrostático por Etapas y Entrega QA/QC',
    description:
      'Monitoreo continuo de presiones, estanqueidad e integridad estructural y lecturas topográficas a 25%, 50%, 75% y 100% de nivel previo al cierre del dossier API 653.',
    norma: 'API 653 Sec. 12 / API 650',
    imageSrc: correctiveHydroImg,
    durationSec: 15,
    telemetryOverlay: ['NIVEL: 100% H_MAX', 'ASENT. MÁX: 4.1 mm', 'FUGAS: 0', 'QA/QC: LIBERADO'],
    videoCues: [
      { timeLabel: '00:00 – 00:05', caption: 'Lectura base de cotas perimetrales (tanque vacío).' },
      { timeLabel: '00:05 – 00:10', caption: 'Llenado escalonado 50%–100% y revisión visual de soldaduras.' },
      { timeLabel: '00:10 – 00:15', caption: 'Verificación de asentamiento Anexo B y liberación final.' },
    ],
  },
];

interface TechnicalVideoPlayerProps {
  item: TankMediaItem;
}

function TechnicalVideoPlayer({ item }: TechnicalVideoPlayerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [speed, setSpeed] = useState<1 | 1.5>(1);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [exportingWebm, setExportingWebm] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const duration = item.durationSec ?? 15;

  const elapsedRef = useRef(0);
  const lastFrameTimeRef = useRef<number | null>(null);
  const lastUiBucketRef = useRef<number>(-1);
  const activeRecorderRef = useRef<MediaRecorder | null>(null);
  const exportStopTimerRef = useRef<number | null>(null);

  useEffect(() => {
    elapsedRef.current = 0;
    lastUiBucketRef.current = -1;
    setElapsedSec(0);
    setIsPlaying(true);
    setExportError(null);

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = item.imageSrc;
    imageRef.current = img;

    return () => {
      if (exportStopTimerRef.current !== null) {
        window.clearTimeout(exportStopTimerRef.current);
        exportStopTimerRef.current = null;
      }
      if (activeRecorderRef.current && activeRecorderRef.current.state === 'recording') {
        try {
          activeRecorderRef.current.stop();
        } catch {
          // Ignore recorder stop errors on unmount
        }
      }
    };
  }, [item.id, item.imageSrc]);

  useEffect(() => {
    let rafId = 0;

    const drawFrame = (now: number) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        rafId = window.requestAnimationFrame(drawFrame);
        return;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      if (isPlaying) {
        if (lastFrameTimeRef.current !== null) {
          const dt = ((now - lastFrameTimeRef.current) / 1000) * speed;
          const next = elapsedRef.current + dt;
          elapsedRef.current = next >= duration ? 0 : next;
          const bucket = Math.floor(elapsedRef.current * 4);
          if (bucket !== lastUiBucketRef.current) {
            lastUiBucketRef.current = bucket;
            setElapsedSec(elapsedRef.current);
          }
        }
        lastFrameTimeRef.current = now;
      } else {
        lastFrameTimeRef.current = null;
      }

      const w = canvas.width;
      const h = canvas.height;
      const progress = Math.min(Math.max(elapsedRef.current / duration, 0), 1);

      ctx.clearRect(0, 0, w, h);

      // Background image with smooth Ken Burns camera pan/zoom
      const img = imageRef.current;
      if (img && img.complete && img.naturalWidth > 0) {
        const zoom = 1.0 + Math.sin(progress * Math.PI) * 0.08;
        const panX = (progress - 0.5) * w * 0.05;
        const panY = Math.sin(progress * Math.PI * 2) * h * 0.015;
        const drawW = w * zoom;
        const drawH = h * zoom;
        const dx = (w - drawW) / 2 - panX;
        const dy = (h - drawH) / 2 - panY;
        ctx.drawImage(img, dx, dy, drawW, drawH);
      } else {
        const grad = ctx.createLinearGradient(0, 0, w, h);
        grad.addColorStop(0, '#0f172a');
        grad.addColorStop(1, '#1e293b');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }

      // Contrast scrim for crisp readability
      const topScrim = ctx.createLinearGradient(0, 0, 0, h * 0.32);
      topScrim.addColorStop(0, 'rgba(15, 23, 42, 0.82)');
      topScrim.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = topScrim;
      ctx.fillRect(0, 0, w, h * 0.32);

      const botScrim = ctx.createLinearGradient(0, h * 0.65, 0, h);
      botScrim.addColorStop(0, 'rgba(15, 23, 42, 0)');
      botScrim.addColorStop(1, 'rgba(15, 23, 42, 0.88)');
      ctx.fillStyle = botScrim;
      ctx.fillRect(0, h * 0.65, w, h * 0.35);

      // Modality-specific technical inspection sweep overlay
      const scanX = w * progress;
      if (item.modality === 'Predictivo') {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(scanX, h * 0.16);
        ctx.lineTo(scanX, h * 0.78);
        ctx.stroke();

        // Subtle UT/MFL waveform box
        ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
        ctx.fillRect(w - 230, 56, 210, 54);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
        ctx.strokeRect(w - 230, 56, 210, 54);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let px = 0; px < 190; px += 4) {
          const wy =
            83 +
            Math.sin(px * 0.16 + progress * 18) * 10 * Math.exp(-Math.pow((px - 95) / 55, 2));
          if (px === 0) ctx.moveTo(w - 220 + px, wy);
          else ctx.lineTo(w - 220 + px, wy);
        }
        ctx.stroke();
      } else if (item.modality === 'Preventivo') {
        // Inspection grid reticle
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.55)';
        ctx.lineWidth = 1.5;
        const cx = w * (0.28 + progress * 0.44);
        const cy = h * 0.48;
        ctx.strokeRect(cx - 42, cy - 28, 84, 56);
      } else {
        // Corrective progress verification bar
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.75)';
        ctx.lineWidth = 2;
        const rx = w * (0.25 + progress * 0.5);
        ctx.beginPath();
        ctx.arc(rx, h * 0.5, 22, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Top HUD metadata
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 13px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(
        `SGM API 653 · ${item.modality.toUpperCase()} · ${item.relatedOtCode}`,
        20,
        28
      );

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 16px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(item.phaseLabel, 20, 48);

      // Telemetry readout chips in top-left/bottom
      const chips = item.telemetryOverlay ?? [];
      chips.forEach((chip, idx) => {
        const bx = 20 + idx * 145;
        if (bx + 135 < w - 20) {
          ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
          ctx.fillRect(bx, h - 86, 136, 22);
          ctx.fillStyle = '#e2e8f0';
          ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
          ctx.fillText(chip, bx + 8, h - 71);
        }
      });

      // Active subtitle cue
      const cues = item.videoCues ?? [];
      const cueIndex =
        cues.length > 0
          ? Math.min(cues.length - 1, Math.floor(progress * cues.length))
          : -1;
      if (cueIndex >= 0) {
        const cue = cues[cueIndex];
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 15px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillText(`${cue.timeLabel} · ${cue.caption}`, 20, h - 38);
      }

      // Bottom timecode
      const fmtTime = (s: number) => `00:${String(Math.floor(s)).padStart(2, '0')}`;
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 12px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(`${fmtTime(elapsedRef.current)} / ${fmtTime(duration)}`, 20, h - 16);

      rafId = window.requestAnimationFrame(drawFrame);
    };

    rafId = window.requestAnimationFrame(drawFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [duration, isPlaying, item, speed]);

  const handleExportWebm = () => {
    setExportError(null);
    const canvas = canvasRef.current;
    if (!canvas || typeof canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
      setExportError(
        'Este visor embebido no soporta grabación MediaRecorder directa (.webm). Reproduzca la secuencia interactiva aquí mismo.'
      );
      return;
    }

    try {
      setExportingWebm(true);
      elapsedRef.current = 0;
      setElapsedSec(0);
      setIsPlaying(true);

      const stream = canvas.captureStream(24);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : MediaRecorder.isTypeSupported('video/webm')
          ? 'video/webm'
          : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      activeRecorderRef.current = recorder;
      const chunks: BlobPart[] = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      recorder.onstop = () => {
        if (exportStopTimerRef.current !== null) {
          window.clearTimeout(exportStopTimerRef.current);
          exportStopTimerRef.current = null;
        }
        activeRecorderRef.current = null;
        const blob = new Blob(chunks, { type: mimeType || 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${item.id}_${item.modality.toLowerCase()}.webm`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.setTimeout(() => URL.revokeObjectURL(url), 10000);
        setExportingWebm(false);
      };

      recorder.onerror = () => {
        activeRecorderRef.current = null;
        setExportingWebm(false);
        setExportError('La grabación de vídeo fue interrumpida por el navegador.');
      };

      recorder.start();
      exportStopTimerRef.current = window.setTimeout(() => {
        if (recorder.state === 'recording') {
          recorder.stop();
        }
      }, Math.min(duration * 1000, 6000));
    } catch {
      activeRecorderRef.current = null;
      setExportingWebm(false);
      setExportError(
        'No se pudo inicializar la exportación de vídeo en este navegador embebido.'
      );
    }
  };

  const formatSeconds = (sec: number) =>
    `00:${String(Math.min(Math.floor(sec), duration)).padStart(2, '0')}`;

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-lg border border-slate-700 bg-slate-950">
        <canvas
          ref={canvasRef}
          width={960}
          height={540}
          className="block aspect-video w-full bg-slate-950"
        />

        {/* Video Transport Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-slate-900 px-3 py-2.5 text-white">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-sky-600 px-3 text-xs font-bold text-white transition-colors hover:bg-sky-500"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {isPlaying ? 'Pausar' : 'Reproducir'}
            </button>

            <button
              type="button"
              onClick={() => {
                elapsedRef.current = 0;
                setElapsedSec(0);
                setIsPlaying(true);
              }}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700"
              aria-label="Reiniciar vídeo"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setSpeed((s) => (s === 1 ? 1.5 : 1))}
              className="inline-flex h-8 items-center rounded-md border border-slate-700 bg-slate-800 px-2.5 font-mono text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
            >
              {speed}x
            </button>
          </div>

          <div className="flex min-w-[160px] flex-1 items-center gap-2.5 px-1">
            <input
              type="range"
              min={0}
              max={duration}
              step={0.1}
              value={elapsedSec}
              onChange={(e) => {
                const v = Number(e.target.value);
                elapsedRef.current = v;
                setElapsedSec(v);
              }}
              aria-label="Progreso del vídeo"
              className="h-1.5 w-full cursor-pointer accent-sky-500"
            />
            <span className="shrink-0 font-mono text-[11px] text-slate-300 tabular-nums">
              {formatSeconds(elapsedSec)} / {formatSeconds(duration)}
            </span>
          </div>

          <button
            type="button"
            onClick={handleExportWebm}
            disabled={exportingWebm}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-2.5 text-[11px] font-semibold text-slate-200 hover:border-sky-500 hover:text-white disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            {exportingWebm ? 'Grabando...' : 'Descargar Clip'}
          </button>
        </div>
      </div>

      {exportError && (
        <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
          {exportError}
        </div>
      )}

      {item.videoCues && item.videoCues.length > 0 && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {item.videoCues.map((cue, idx) => (
            <button
              key={cue.timeLabel}
              type="button"
              onClick={() => {
                const target = (idx / item.videoCues!.length) * duration + 0.1;
                elapsedRef.current = target;
                setElapsedSec(target);
                setIsPlaying(true);
              }}
              className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-left transition-colors hover:border-sky-600 hover:bg-sky-50/40"
            >
              <div className="font-mono text-[10px] font-bold text-sky-700 tabular-nums">
                {cue.timeLabel}
              </div>
              <div className="mt-0.5 text-xs font-medium leading-snug text-slate-800">
                {cue.caption}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

interface MediaGalleryModuleViewProps {
  workOrders: WorkOrder[];
  archetypes: ActivityArchetype[];
  programEpoch?: number;
  onSelectWorkOrder: (wo: WorkOrder) => void;
  onPhotoWitnessChanged?: (otCode: string, photoCount: number) => void;
}

export function MediaGalleryModuleView({
  workOrders,
  programEpoch = 0,
  onSelectWorkOrder,
  onPhotoWitnessChanged,
}: MediaGalleryModuleViewProps) {
  const [sectionTab, setSectionTab] = useState<'testigos' | 'archivo'>('testigos');
  const [modalityFilter, setModalityFilter] = useState<'Todas' | Modality>('Todas');
  const [kindFilter, setKindFilter] = useState<'Todos' | MediaKind>('Todos');
  const [tankFilter, setTankFilter] = useState<'Todos' | TankId>('Todos');
  const [activeItem, setActiveItem] = useState<TankMediaItem | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  // Mobile Camera OT Witness Capture & IndexedDB Persistence
  const [evidences, setEvidences] = useState<EvidenceRecord[]>([]);
  const [evidenceUrls, setEvidenceUrls] = useState<Record<string, string>>({});
  const [loadingEvidences, setLoadingEvidences] = useState<boolean>(true);
  const [savingCapture, setSavingCapture] = useState<boolean>(false);
  const [captureError, setCaptureError] = useState<string | null>(null);
  const [captureSuccess, setCaptureSuccess] = useState<string | null>(null);

  const [selectedTankForCapture, setSelectedTankForCapture] = useState<TankId>(
    INSTITUTIONAL_META.tanques[0]
  );
  const [selectedOtCode, setSelectedOtCode] = useState<string>(
    () => workOrders[0]?.otCode ?? 'OT-23-01-P01'
  );
  const [captureTitle, setCaptureTitle] = useState<string>('');
  const [captureNotes, setCaptureNotes] = useState<string>('');
  const [witnessOtFilter, setWitnessOtFilter] = useState<string>('Todas');
  const [activeWitness, setActiveWitness] = useState<EvidenceRecord | null>(null);

  const photoCameraInputRef = useRef<HTMLInputElement>(null);
  const videoCameraInputRef = useRef<HTMLInputElement>(null);
  const galleryFileInputRef = useRef<HTMLInputElement>(null);

  const ordersForCaptureTank = useMemo(
    () => workOrders.filter((w) => w.tank === selectedTankForCapture),
    [workOrders, selectedTankForCapture]
  );

  useEffect(() => {
    if (
      ordersForCaptureTank.length > 0 &&
      !ordersForCaptureTank.some((w) => w.otCode === selectedOtCode)
    ) {
      setSelectedOtCode(ordersForCaptureTank[0].otCode);
    }
  }, [ordersForCaptureTank, selectedOtCode]);

  useEffect(() => {
    let active = true;
    async function hydrate() {
      setLoadingEvidences(true);
      const records = await listAllEvidences();
      if (!active) return;
      setEvidences(records);
      if (programEpoch > 0) {
        setActiveWitness(null);
        setCaptureSuccess(null);
      }
      setLoadingEvidences(false);
    }
    void hydrate();
    return () => {
      active = false;
    };
  }, [programEpoch]);

  // Maintain Blob URLs safely for stored IndexedDB photos and videos
  useEffect(() => {
    const nextUrls: Record<string, string> = {};
    evidences.forEach((rec) => {
      nextUrls[rec.id] = URL.createObjectURL(rec.blob);
    });
    setEvidenceUrls(nextUrls);
    return () => {
      Object.values(nextUrls).forEach((u) => URL.revokeObjectURL(u));
    };
  }, [evidences]);

  const handleFilesCaptured = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;

    const targetOt =
      workOrders.find((w) => w.otCode === selectedOtCode) ?? ordersForCaptureTank[0] ?? workOrders[0];
    if (!targetOt) return;

    setSavingCapture(true);
    setCaptureError(null);
    setCaptureSuccess(null);

    try {
      const savedRecords: EvidenceRecord[] = [];
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        const isVideo = file.type.startsWith('video/');
        const kind: 'image' | 'video' = isVideo ? 'video' : 'image';

        const processed = isVideo
          ? { blob: file, mimeType: file.type || 'video/mp4' }
          : await optimizeCapturedImage(file);

        const record: EvidenceRecord = {
          id: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          otCode: targetOt.otCode,
          tank: targetOt.tank,
          modality: targetOt.modality,
          kind,
          title:
            captureTitle.trim() ||
            `${kind === 'video' ? 'Vídeo testigo' : 'Testigo fotográfico'} · ${targetOt.otCode}`,
          notes: captureNotes.trim(),
          mimeType: processed.mimeType,
          sizeBytes: processed.blob.size,
          createdAt: new Date().toISOString(),
          blob: processed.blob,
        };

        await saveEvidence(record);
        savedRecords.push(record);
      }

      setEvidences((prev) => {
        const next = [...savedRecords, ...prev];
        if (savedRecords.some((r) => r.kind === 'image')) {
          const imgCount = next.filter(
            (ev) => ev.otCode === targetOt.otCode && ev.kind === 'image'
          ).length;
          onPhotoWitnessChanged?.(targetOt.otCode, imgCount);
        }
        return next;
      });
      setCaptureTitle('');
      setCaptureNotes('');
      setSectionTab('testigos');
      setCaptureSuccess(
        `${savedRecords.length} ${
          savedRecords.length === 1 ? 'testigo almacenado' : 'testigos almacenados'
        } y vinculados a ${targetOt.otCode}.`
      );
    } catch {
      setCaptureError(
        'No se pudo almacenar la captura en el dispositivo. Verifique el espacio disponible del navegador.'
      );
    } finally {
      setSavingCapture(false);
      event.target.value = '';
    }
  };

  const handleDeleteWitness = async (id: string) => {
    try {
      const target = evidences.find((item) => item.id === id);
      await deleteEvidence(id);
      setEvidences((prev) => {
        const next = prev.filter((item) => item.id !== id);
        if (target && target.kind === 'image') {
          const imgCount = next.filter(
            (ev) => ev.otCode === target.otCode && ev.kind === 'image'
          ).length;
          onPhotoWitnessChanged?.(target.otCode, imgCount);
        }
        return next;
      });
      if (activeWitness?.id === id) {
        setActiveWitness(null);
      }
    } catch {
      setCaptureError('No se pudo eliminar el testigo seleccionado.');
    }
  };

  const filteredWitnesses = useMemo(() => {
    return evidences.filter((ev) => {
      if (modalityFilter !== 'Todas' && ev.modality !== modalityFilter) return false;
      if (kindFilter !== 'Todos' && ev.kind !== kindFilter) return false;
      if (tankFilter !== 'Todos' && ev.tank !== tankFilter) return false;
      if (witnessOtFilter !== 'Todas' && ev.otCode !== witnessOtFilter) return false;
      return true;
    });
  }, [evidences, modalityFilter, kindFilter, tankFilter, witnessOtFilter]);

  const witnessOtCodes = useMemo(() => {
    const set = new Set<string>();
    evidences.forEach((e) => set.add(e.otCode));
    return Array.from(set).sort();
  }, [evidences]);

  const filteredItems = useMemo(() => {
    return MEDIA_ITEMS.filter((item) => {
      if (modalityFilter !== 'Todas' && item.modality !== modalityFilter) return false;
      if (kindFilter !== 'Todos' && item.kind !== kindFilter) return false;
      if (tankFilter !== 'Todos' && !item.tanks.includes(tankFilter)) return false;
      return true;
    });
  }, [modalityFilter, kindFilter, tankFilter]);

  const counts = useMemo(() => {
    return {
      total: MEDIA_ITEMS.length,
      images: MEDIA_ITEMS.filter((i) => i.kind === 'image').length,
      videos: MEDIA_ITEMS.filter((i) => i.kind === 'video').length,
      preventivo: MEDIA_ITEMS.filter((i) => i.modality === 'Preventivo').length,
      predictivo: MEDIA_ITEMS.filter((i) => i.modality === 'Predictivo').length,
    };
  }, []);

  const activeIndex = activeItem
    ? filteredItems.findIndex((item) => item.id === activeItem.id)
    : -1;

  const handleOpenRelatedOt = (otCode: string) => {
    const match = workOrders.find((wo) => wo.otCode === otCode);
    if (match) {
      setActiveItem(null);
      setActiveWitness(null);
      onSelectWorkOrder(match);
    }
  };

  return (
    <div className="min-w-0 space-y-4">
      {/* Mobile Camera Witness Capture Panel (Photos & Videos linked to OT) */}
      <section className="min-w-0 rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Camera className="h-4 w-4 shrink-0 text-sky-700" />
              <h3 className="text-sm font-bold text-slate-900">
                Captura Móvil de Testigos Fotográficos y Vídeos por OT
              </h3>
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              Use la cámara del celular o seleccione archivos para anexar evidencias vinculadas a cada
              Orden de Trabajo (almacenamiento persistente en el dispositivo).
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setSectionTab('testigos')}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                sectionTab === 'testigos'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Testigos por OT ({evidences.length})
            </button>
            <button
              type="button"
              onClick={() => setSectionTab('archivo')}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                sectionTab === 'archivo'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Galería de Fases ({counts.total})
            </button>
          </div>
        </div>

        {/* Capture Target Form */}
        <div className="mt-3.5 grid grid-cols-1 gap-2.5 border-t border-slate-200 pt-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="min-w-0">
            <label
              htmlFor="capture-tank"
              className="block text-[11px] font-bold uppercase tracking-wider text-slate-500"
            >
              1. Tanque / Frente
            </label>
            <select
              id="capture-tank"
              value={selectedTankForCapture}
              onChange={(e) => setSelectedTankForCapture(e.target.value as TankId)}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900 focus:border-sky-600 focus:outline-none"
            >
              {INSTITUTIONAL_META.tanques.map((t) => (
                <option key={t} value={t}>
                  Tanque {t}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0 lg:col-span-2">
            <label
              htmlFor="capture-ot"
              className="block text-[11px] font-bold uppercase tracking-wider text-slate-500"
            >
              2. Orden de Trabajo (OT) Identificada
            </label>
            <select
              id="capture-ot"
              value={selectedOtCode}
              onChange={(e) => setSelectedOtCode(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900 focus:border-sky-600 focus:outline-none"
            >
              {ordersForCaptureTank.map((wo) => (
                <option key={wo.otCode} value={wo.otCode}>
                  {wo.otCode} · EDT {wo.edt} — {wo.name}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <label
              htmlFor="capture-title"
              className="block text-[11px] font-bold uppercase tracking-wider text-slate-500"
            >
              3. Descripción Breve (Opcional)
            </label>
            <input
              id="capture-title"
              type="text"
              value={captureTitle}
              onChange={(e) => setCaptureTitle(e.target.value)}
              placeholder="Ej. Sello primario post-ajuste"
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-2.5 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <input
            type="text"
            value={captureNotes}
            onChange={(e) => setCaptureNotes(e.target.value)}
            placeholder="Nota técnica o hallazgo para el testigo (se guardará junto a la foto o vídeo)..."
            aria-label="Nota técnica del testigo"
            className="min-w-0 flex-1 rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:bg-white focus:outline-none"
          />

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={photoCameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFilesCaptured}
              className="hidden"
            />
            <input
              ref={videoCameraInputRef}
              type="file"
              accept="video/*"
              capture="environment"
              onChange={handleFilesCaptured}
              className="hidden"
            />
            <input
              ref={galleryFileInputRef}
              type="file"
              accept="image/*,video/*"
              multiple
              onChange={handleFilesCaptured}
              className="hidden"
            />

            <button
              type="button"
              disabled={savingCapture}
              onClick={() => photoCameraInputRef.current?.click()}
              className="inline-flex min-h-[42px] items-center gap-1.5 whitespace-nowrap rounded-md bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-800 disabled:opacity-60"
            >
              <Camera className="h-4 w-4" />
              Tomar Foto
            </button>

            <button
              type="button"
              disabled={savingCapture}
              onClick={() => videoCameraInputRef.current?.click()}
              className="inline-flex min-h-[42px] items-center gap-1.5 whitespace-nowrap rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
            >
              <Video className="h-4 w-4" />
              Grabar Vídeo
            </button>

            <button
              type="button"
              disabled={savingCapture}
              onClick={() => galleryFileInputRef.current?.click()}
              className="inline-flex min-h-[42px] items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-sky-600 hover:text-sky-700 disabled:opacity-60"
            >
              <FolderOpen className="h-4 w-4" />
              Galería
            </button>
          </div>
        </div>

        {savingCapture && (
          <div className="mt-2.5 rounded-md border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-900">
            Procesando y almacenando testigo en el dispositivo...
          </div>
        )}
        {captureError && (
          <div className="mt-2.5 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-900">
            {captureError}
          </div>
        )}
        {captureSuccess && (
          <div className="mt-2.5 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900">
            {captureSuccess}
          </div>
        )}
      </section>

      {/* Shared Filters Bar */}
      <section className="min-w-0 rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Clapperboard className="h-4 w-4 shrink-0 text-sky-700" />
              <h3 className="text-sm font-bold text-slate-900">
                {sectionTab === 'testigos'
                  ? 'Testigos Fotográficos y Vídeos Almacenados por OT'
                  : 'Archivo Multimedia: Fases Preventivas (Limpieza e Inspección) y Predictivas'}
              </h3>
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              {sectionTab === 'testigos'
                ? 'Evidencias capturadas desde móvil o escritorio vinculadas a cada Orden de Trabajo.'
                : `Registro fotográfico y secuencias de vídeo técnico para Planta Guatire (T-23-01 a T-23-08 · ${counts.images} imágenes y ${counts.videos} vídeos).`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 tabular-nums">
            <span>
              <strong className="font-mono text-slate-900">
                {sectionTab === 'testigos' ? filteredWitnesses.length : filteredItems.length}
              </strong>{' '}
              de{' '}
              <strong className="font-mono text-slate-900">
                {sectionTab === 'testigos' ? evidences.length : counts.total}
              </strong>{' '}
              recursos
            </span>
          </div>
        </div>

        {/* Segmented Filters */}
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3">
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(['Todas', 'Preventivo', 'Predictivo'] as const).map((mod) => (
              <button
                key={mod}
                type="button"
                onClick={() => setModalityFilter(mod)}
                className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                  modalityFilter === mod
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {mod === 'Todas' ? 'Todas' : mod}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setKindFilter('Todos')}
              className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                kindFilter === 'Todos'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Imágenes y Vídeos
            </button>
            <button
              type="button"
              onClick={() => setKindFilter('image')}
              className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                kindFilter === 'image'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ImageIcon className="h-3.5 w-3.5" />
              Fotos
            </button>
            <button
              type="button"
              onClick={() => setKindFilter('video')}
              className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                kindFilter === 'video'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Film className="h-3.5 w-3.5" />
              Vídeos
            </button>
          </div>

          <select
            value={tankFilter}
            onChange={(e) => setTankFilter(e.target.value as 'Todos' | TankId)}
            aria-label="Filtrar galería por tanque"
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 sm:w-auto"
          >
            <option value="Todos">Todo el Sistema (8 Tanques · Planta Guatire)</option>
            {INSTITUTIONAL_META.tanques.map((t) => (
              <option key={t} value={t}>
                Tanque {t}
              </option>
            ))}
          </select>

          {sectionTab === 'testigos' && witnessOtCodes.length > 0 && (
            <select
              value={witnessOtFilter}
              onChange={(e) => setWitnessOtFilter(e.target.value)}
              aria-label="Filtrar testigos por OT"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 sm:w-auto"
            >
              <option value="Todas">Todas las OT ({witnessOtCodes.length})</option>
              {witnessOtCodes.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          )}
        </div>
      </section>

      {/* Section 1: Stored Mobile Witnesses per OT */}
      {sectionTab === 'testigos' && (
        <>
          {loadingEvidences ? (
            <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-xs text-slate-600">
              Cargando testigos almacenados en el dispositivo...
            </div>
          ) : filteredWitnesses.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center">
              <Camera className="mx-auto h-8 w-8 text-slate-400" />
              <h4 className="mt-2 text-sm font-bold text-slate-900">
                {evidences.length === 0
                  ? 'Aún no hay testigos capturados'
                  : 'No hay testigos que coincidan con el filtro actual'}
              </h4>
              <p className="mx-auto mt-1 max-w-md text-xs text-slate-600">
                Seleccione el tanque y la Orden de Trabajo arriba y pulse{' '}
                <strong>Tomar Foto</strong> o <strong>Grabar Vídeo</strong> con su celular para
                anexar y guardar el testigo fotográfico.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredWitnesses.map((ev) => {
                const url = evidenceUrls[ev.id];
                const dateFmt = new Date(ev.createdAt).toLocaleString('es-VE', {
                  dateStyle: 'short',
                  timeStyle: 'short',
                });

                return (
                  <article
                    key={ev.id}
                    className="flex min-w-0 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white"
                  >
                    <div className="relative aspect-video w-full overflow-hidden bg-slate-950">
                      {url && ev.kind === 'image' && (
                        <button
                          type="button"
                          onClick={() => setActiveWitness(ev)}
                          className="h-full w-full"
                        >
                          <img
                            src={url}
                            alt={ev.title}
                            className="h-full w-full object-cover"
                          />
                        </button>
                      )}
                      {url && ev.kind === 'video' && (
                        <video
                          src={url}
                          controls
                          playsInline
                          preload="metadata"
                          className="h-full w-full object-contain"
                        />
                      )}
                    </div>

                    <div className="flex flex-1 flex-col justify-between p-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                          <span className="font-mono font-bold text-sky-700">{ev.otCode}</span>
                          <span className="text-slate-300">·</span>
                          <span className="font-mono text-slate-700">{ev.tank}</span>
                          <span className="text-slate-300">·</span>
                          <span className="text-slate-600">{ev.modality}</span>
                        </div>
                        <h4 className="mt-1 text-sm font-bold leading-snug text-slate-900">
                          {ev.title}
                        </h4>
                        {ev.notes && (
                          <p className="mt-1 text-xs leading-relaxed text-slate-600">{ev.notes}</p>
                        )}
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500 tabular-nums">
                        <span>
                          {dateFmt} · {formatBytes(ev.sizeBytes)}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleOpenRelatedOt(ev.otCode)}
                            className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:text-sky-700"
                          >
                            <ExternalLink className="h-3 w-3" />
                            OT
                          </button>
                          {url && (
                            <a
                              href={url}
                              download={`${ev.otCode}_${ev.id}.${ev.kind === 'video' ? 'mp4' : 'jpg'}`}
                              className="inline-flex items-center gap-1 font-semibold text-sky-700 hover:text-sky-900"
                            >
                              <Download className="h-3 w-3" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleDeleteWitness(ev.id)}
                            aria-label={`Eliminar testigo ${ev.title}`}
                            className="inline-flex items-center gap-1 font-semibold text-red-700 hover:text-red-900"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Section 2: Reference Technical Media Grid */}
      {sectionTab === 'archivo' && (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {filteredItems.map((item) => {
          const isImgBroken = Boolean(failedImages[item.id]);
          const modalityColor =
            item.modality === 'Preventivo'
              ? 'text-emerald-700'
              : item.modality === 'Predictivo'
                ? 'text-sky-700'
                : 'text-amber-700';

          return (
            <article
              key={item.id}
              className="flex min-w-0 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white transition-colors hover:border-sky-600"
            >
              <button
                type="button"
                onClick={() => setActiveItem(item)}
                className="group relative aspect-video w-full overflow-hidden bg-slate-900 text-left"
              >
                {!isImgBroken ? (
                  <img
                    src={item.imageSrc}
                    alt={item.title}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setFailedImages((prev) => ({ ...prev, [item.id]: true }))
                    }
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-slate-800 to-slate-900 p-4 text-center text-slate-200">
                    {item.kind === 'video' ? (
                      <Film className="h-8 w-8 text-sky-400" />
                    ) : (
                      <ImageIcon className="h-8 w-8 text-sky-400" />
                    )}
                    <span className="mt-2 text-xs font-semibold">{item.phaseLabel}</span>
                  </div>
                )}

                {/* Scrim + Action Overlay */}
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />

                {item.kind === 'video' && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-sky-600/95 text-white shadow-lg transition-transform group-hover:scale-110">
                      <Play className="ml-0.5 h-5 w-5 fill-current" />
                    </span>
                  </div>
                )}

                <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between gap-2 text-[11px] font-semibold text-white">
                  <span className="inline-flex items-center gap-1.5">
                    {item.kind === 'video' ? (
                      <Film className="h-3.5 w-3.5 text-sky-300" />
                    ) : (
                      <ImageIcon className="h-3.5 w-3.5 text-emerald-300" />
                    )}
                    <span>{item.kind === 'video' ? `Vídeo · ${item.durationSec}s` : 'Fotografía HD'}</span>
                  </span>
                  <span className="font-mono text-slate-200">{item.relatedOtCode}</span>
                </div>
              </button>

              <div className="flex flex-1 flex-col justify-between p-4">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                    <span className={modalityColor}>{item.modality}</span>
                    <span className="text-slate-300">·</span>
                    <span className="text-slate-600">{item.phaseLabel}</span>
                  </div>
                  <h4 className="mt-1 text-sm font-bold leading-snug text-slate-900">
                    {item.title}
                  </h4>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    {item.description}
                  </p>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px]">
                  <span className="font-mono text-slate-500">{item.norma}</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenRelatedOt(item.relatedOtCode)}
                      className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:text-sky-700"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Ver OT
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveItem(item)}
                      className="font-bold text-sky-700 hover:text-sky-900"
                    >
                      {item.kind === 'video' ? 'Reproducir' : 'Ampliar'}
                    </button>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
      )}

      {/* Lightbox / Video Player Modal */}
      {activeItem && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/75 p-2 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label={activeItem.title}
          onClick={() => setActiveItem(null)}
        >
          <div
            className="flex max-h-[94vh] w-full max-w-4xl min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3 sm:px-5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                  <span className="font-bold text-sky-700">{activeItem.modality}</span>
                  <span>·</span>
                  <span>{activeItem.phaseLabel}</span>
                  <span>·</span>
                  <span className="font-mono">{activeItem.norma}</span>
                </div>
                <h3 className="mt-0.5 text-sm font-bold text-slate-900 sm:text-base">
                  {activeItem.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveItem(null)}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                aria-label="Cerrar visor multimedia"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="min-w-0 flex-1 space-y-4 overflow-y-auto overflow-x-hidden p-4 sm:p-5">
              {activeItem.kind === 'video' ? (
                <TechnicalVideoPlayer item={activeItem} />
              ) : (
                <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-900">
                  <img
                    src={activeItem.imageSrc}
                    alt={activeItem.title}
                    referrerPolicy="no-referrer"
                    className="max-h-[60vh] w-full object-contain"
                  />
                </div>
              )}

              <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-xs leading-relaxed text-slate-700">
                    {activeItem.description}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
                      Tanques Aplicables: {activeItem.tanks.join(', ')}
                    </span>
                    <span>·</span>
                    <span className="font-mono font-semibold text-sky-700">
                      Referencia: {activeItem.relatedOtCode}
                    </span>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenRelatedOt(activeItem.relatedOtCode)}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-800"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Abrir Ficha {activeItem.relatedOtCode}
                  </button>
                </div>
              </div>
            </div>

            {/* Footer Prev/Next Navigation */}
            <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-2.5 sm:px-5">
              <button
                type="button"
                disabled={activeIndex <= 0}
                onClick={() => {
                  if (activeIndex > 0) setActiveItem(filteredItems[activeIndex - 1]);
                }}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Anterior
              </button>

              <span className="font-mono text-xs text-slate-600 tabular-nums">
                {activeIndex + 1} / {filteredItems.length}
              </span>

              <button
                type="button"
                disabled={activeIndex < 0 || activeIndex >= filteredItems.length - 1}
                onClick={() => {
                  if (activeIndex >= 0 && activeIndex < filteredItems.length - 1) {
                    setActiveItem(filteredItems[activeIndex + 1]);
                  }
                }}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
              >
                Siguiente
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <DesignerCredit />
          </div>
        </div>
      )}

      {/* Stored Witness Lightbox */}
      {activeWitness && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/75 p-2 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label={activeWitness.title}
          onClick={() => setActiveWitness(null)}
        >
          <div
            className="flex max-h-[94vh] w-full max-w-3xl min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3 sm:px-5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                  <span className="font-mono font-bold text-sky-700">{activeWitness.otCode}</span>
                  <span>·</span>
                  <span>{activeWitness.tank}</span>
                  <span>·</span>
                  <span>{activeWitness.modality}</span>
                </div>
                <h3 className="mt-0.5 text-sm font-bold text-slate-900">{activeWitness.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveWitness(null)}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-600 hover:bg-slate-100"
                aria-label="Cerrar testigo"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="min-w-0 flex-1 space-y-3 overflow-y-auto p-4 sm:p-5">
              {evidenceUrls[activeWitness.id] && (
                <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-950">
                  {activeWitness.kind === 'image' ? (
                    <img
                      src={evidenceUrls[activeWitness.id]}
                      alt={activeWitness.title}
                      className="max-h-[62vh] w-full object-contain"
                    />
                  ) : (
                    <video
                      src={evidenceUrls[activeWitness.id]}
                      controls
                      playsInline
                      className="max-h-[62vh] w-full object-contain"
                    />
                  )}
                </div>
              )}

              {activeWitness.notes && (
                <p className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                  {activeWitness.notes}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void handleDeleteWitness(activeWitness.id)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Eliminar Testigo
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenRelatedOt(activeWitness.otCode)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-800"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Abrir Ficha {activeWitness.otCode}
                </button>
              </div>
            </div>
            <DesignerCredit />
          </div>
        </div>
      )}
    </div>
  );
}
