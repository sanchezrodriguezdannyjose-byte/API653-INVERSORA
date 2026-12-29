import { useEffect, useMemo, useRef, useState } from 'react';
import { OfficialLogo } from './OfficialLogo';
import { INSTITUTIONAL_META } from '../data/activitiesData';

interface TechTankIntroSplashProps {
  /** Exact showcase duration in milliseconds (default: 10000 ms = 10 s). */
  durationMs?: number;
  /** Optional callback fired once the splash completely fades out and unmounts. */
  onComplete?: () => void;
}

const INTRO_STAGES: Array<{ until: number; label: string }> = [
  { until: 18, label: 'Inicializando núcleo SGM API 653 / 651' },
  { until: 36, label: 'Calibrando geometría de tanques T-23-01 a T-23-08' },
  { until: 55, label: 'Verificando criterios catódicos API 651 (CSE −850 mV)' },
  { until: 73, label: 'Activando protecciones Franklin, ESE y Anexo C.2' },
  { until: 88, label: 'Sincronizando cómputos métricos y partidas EETT' },
  { until: 99, label: 'Desplegando Centro Tecnológico API 651 / 653' },
  { until: 100, label: 'Sistema verificado — Iniciando panel principal' },
];

/** Subtle easing that feels alive yet reaches 100% accurately at durationMs. */
function easeTankLoad(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  // Smooth blend between linear and mild ease-in-out so the countdown stays steady
  const smooth = c * c * (3 - 2 * c);
  return 0.65 * c + 0.35 * smooth;
}

export function TechTankIntroSplash({
  durationMs = 10000,
  onComplete,
}: TechTankIntroSplashProps) {
  const [progress, setProgress] = useState(0);
  const [exiting, setExiting] = useState(false);
  const [done, setDone] = useState(false);
  const finishedRef = useRef(false);

  const finishIntro = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setProgress(100);
    setExiting(true);
    window.setTimeout(() => {
      setDone(true);
      onComplete?.();
    }, 550);
  };

  useEffect(() => {
    const startTime = performance.now();
    let rafId = 0;
    let holdTimer = 0;

    const tick = (now: number) => {
      if (finishedRef.current) return;
      const elapsed = now - startTime;
      const rawT = Math.min(1, elapsed / durationMs);
      const eased = easeTankLoad(rawT);
      const pct = rawT >= 1 ? 100 : Math.min(99.9, eased * 100);
      setProgress(pct);

      if (rawT < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        // Brief pause at 100% so the user clearly reads completion
        holdTimer = window.setTimeout(finishIntro, 380);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(holdTimer);
    };
  }, [durationMs]);

  const pctInt = Math.min(100, Math.floor(progress + 0.001));
  const secondsLeft = Math.max(0, Math.ceil(((100 - progress) / 100) * (durationMs / 1000)));

  const stageLabel = useMemo(() => {
    return INTRO_STAGES.find((s) => pctInt <= s.until)?.label ?? INTRO_STAGES[INTRO_STAGES.length - 1].label;
  }, [pctInt]);

  if (done) return null;

  // Outer SVG progress ring math
  const ringR = 148;
  const ringCircumference = 2 * Math.PI * ringR;
  const ringOffset = ringCircumference * (1 - progress / 100);

  // Tank interior fill math (y from 238 down at 0% up to 96 at 100%)
  const tankTopY = 96;
  const tankBottomY = 238;
  const tankFillH = ((tankBottomY - tankTopY) * progress) / 100;
  const fluidY = tankBottomY - tankFillH;

  // 5 shell weld courses lighting up sequentially
  const courses = [
    { y: 210, threshold: 20 },
    { y: 182, threshold: 40 },
    { y: 154, threshold: 60 },
    { y: 126, threshold: 80 },
    { y: 98, threshold: 96 },
  ];

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`Cargando sistema SGM API 653: ${pctInt}%`}
      className={`no-print fixed inset-0 z-[9999] flex flex-col items-center justify-center overflow-hidden bg-slate-950 px-5 text-white transition-all duration-500 ease-out ${
        exiting ? 'pointer-events-none scale-[1.03] opacity-0' : 'opacity-100'
      }`}
    >
      {/* Layered deep industrial blueprint background */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            'radial-gradient(circle at 50% 42%, rgba(14, 165, 233, 0.22), rgba(2, 6, 23, 0.94) 58%, #020617 100%), linear-gradient(rgba(56, 189, 248, 0.055) 1px, transparent 1px), linear-gradient(90deg, rgba(56, 189, 248, 0.055) 1px, transparent 1px)',
          backgroundSize: '100% 100%, 40px 40px, 40px 40px',
        }}
      />

      {/* Subtle corner brackets for instrument-HUD precision */}
      <div aria-hidden="true" className="pointer-events-none absolute left-5 top-5 h-7 w-7 border-l-2 border-t-2 border-sky-400/50" />
      <div aria-hidden="true" className="pointer-events-none absolute right-5 top-5 h-7 w-7 border-r-2 border-t-2 border-sky-400/50" />
      <div aria-hidden="true" className="pointer-events-none absolute bottom-5 left-5 h-7 w-7 border-b-2 border-l-2 border-teal-400/50" />
      <div aria-hidden="true" className="pointer-events-none absolute bottom-5 right-5 h-7 w-7 border-b-2 border-r-2 border-teal-400/50" />

      {/* Skip control (subtle & unobtrusive) */}
      <button
        type="button"
        onClick={finishIntro}
        className="absolute right-6 top-6 z-10 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-[11px] font-semibold tracking-wide text-slate-300 backdrop-blur-md transition hover:border-sky-400/50 hover:bg-white/10 hover:text-white"
      >
        Omitir
      </button>

      {/* Main Centered Showcase */}
      <div className="relative z-10 flex w-full max-w-lg flex-col items-center text-center">
        {/* Brand line */}
        <div className="mb-3 flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2 backdrop-blur-md">
          <OfficialLogo className="h-7 w-auto sm:h-8" frameClassName="px-1 py-0.5 bg-white/95" />
          <div className="text-left">
            <div className="text-[11px] font-bold tracking-wider text-white sm:text-xs">
              {INSTITUTIONAL_META.empresa}
            </div>
            <div className="font-mono text-[10px] tracking-[0.14em] text-sky-300/90">
              SGM API 653 · API 651 · {INSTITUTIONAL_META.rif}
            </div>
          </div>
        </div>

        {/* Holographic API 653 Storage Tank Core Visual */}
        <div className="relative h-[290px] w-[290px] sm:h-[330px] sm:w-[330px]">
          <svg
            viewBox="0 0 340 340"
            className="h-full w-full drop-shadow-[0_0_28px_rgba(14,165,233,0.28)]"
            role="img"
            aria-label="Tanque cilíndrico API 653 holográfico cargando"
          >
            <defs>
              <linearGradient id="intro-fluid-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.92" />
                <stop offset="48%" stopColor="#0284c7" stopOpacity="0.72" />
                <stop offset="100%" stopColor="#0f766e" stopOpacity="0.88" />
              </linearGradient>
              <linearGradient id="intro-ring-grad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#38bdf8" />
                <stop offset="50%" stopColor="#2dd4bf" />
                <stop offset="100%" stopColor="#818cf8" />
              </linearGradient>
              <linearGradient id="intro-laser-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#38bdf8" stopOpacity="0" />
                <stop offset="50%" stopColor="#7dd3fc" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#2dd4bf" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="intro-shell-glass" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.22" />
                <stop offset="22%" stopColor="#e0f2fe" stopOpacity="0.06" />
                <stop offset="78%" stopColor="#0284c7" stopOpacity="0.05" />
                <stop offset="100%" stopColor="#2dd4bf" stopOpacity="0.20" />
              </linearGradient>
              <clipPath id="intro-tank-clip">
                <rect x="86" y="96" width="168" height="142" rx="2" />
              </clipPath>
            </defs>

            {/* Outer dashed counter-rotating telemetry rings */}
            <circle
              cx="170"
              cy="170"
              r="160"
              fill="none"
              stroke="rgba(56, 189, 248, 0.22)"
              strokeWidth="1"
              strokeDasharray="6 10"
              className="animate-intro-orbit-cw"
            />
            <circle
              cx="170"
              cy="170"
              r="134"
              fill="none"
              stroke="rgba(45, 212, 191, 0.20)"
              strokeWidth="1.2"
              strokeDasharray="18 14 4 14"
              className="animate-intro-orbit-ccw"
            />

            {/* Main Circular Progress Track & Active Arc */}
            <circle
              cx="170"
              cy="170"
              r={ringR}
              fill="none"
              stroke="rgba(148, 163, 184, 0.16)"
              strokeWidth="3.5"
            />
            <circle
              cx="170"
              cy="170"
              r={ringR}
              fill="none"
              stroke="url(#intro-ring-grad)"
              strokeWidth="4.2"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringOffset}
              transform="rotate(-90 170 170)"
            />

            {/* Subtle compass degree ticks */}
            {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => {
              const rad = (deg * Math.PI) / 180;
              const x1 = 170 + Math.cos(rad) * 124;
              const y1 = 170 + Math.sin(rad) * 124;
              const x2 = 170 + Math.cos(rad) * 130;
              const y2 = 170 + Math.sin(rad) * 130;
              return (
                <line
                  key={deg}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={deg % 90 === 0 ? 'rgba(56,189,248,0.75)' : 'rgba(148,163,184,0.35)'}
                  strokeWidth={deg % 90 === 0 ? 1.8 : 1}
                />
              );
            })}

            {/* Tank Base Foundation (concrete ringwall) */}
            <ellipse cx="170" cy="244" rx="102" ry="12" fill="rgba(15, 23, 42, 0.9)" stroke="rgba(45, 212, 191, 0.45)" strokeWidth="1.2" />
            <rect x="74" y="238" width="192" height="7" rx="2" fill="rgba(30, 41, 59, 0.95)" stroke="rgba(56, 189, 248, 0.45)" strokeWidth="1" />

            {/* 4 Perimeter Cathodic Protection (CSE) Nodes */}
            {[86, 142, 198, 254].map((x, idx) => (
              <g key={x} style={{ transformOrigin: `${x}px 258px` }} className="animate-intro-node">
                <line x1={x} y1="245" x2={x} y2="256" stroke="rgba(45, 212, 191, 0.6)" strokeWidth="1" />
                <circle
                  cx={x}
                  cy="258"
                  r={idx === 1 || idx === 2 ? 3.5 : 3}
                  fill="#2dd4bf"
                  style={{ animationDelay: `${idx * 0.35}s` }}
                />
              </g>
            ))}

            {/* Tank Interior Holographic Glass + Rising Liquid Fill */}
            <rect x="86" y="96" width="168" height="142" fill="url(#intro-shell-glass)" />
            <g clipPath="url(#intro-tank-clip)">
              {/* Dynamic liquid fill synced 0–100% */}
              <rect x="86" y={fluidY} width="168" height={tankFillH + 6} fill="url(#intro-fluid-grad)" />
              {/* Luminous meniscus crest */}
              {progress > 0.5 && (
                <path
                  d={`M 86 ${fluidY} Q 128 ${fluidY - 4} 170 ${fluidY} T 254 ${fluidY}`}
                  fill="none"
                  stroke="#bae6fd"
                  strokeWidth="2.2"
                  opacity="0.92"
                />
              )}
              {/* Sweeping Ultrasonic / MFL Scan Beam */}
              <rect
                x="84"
                y="90"
                width="172"
                height="16"
                fill="url(#intro-laser-grad)"
                className="animate-intro-laser"
              />
            </g>

            {/* Shell Course Weld Rings (light up as tank fills) */}
            {courses.map((c, idx) => {
              const active = progress >= c.threshold;
              return (
                <g key={c.y}>
                  <line
                    x1="86"
                    y1={c.y}
                    x2="254"
                    y2={c.y}
                    stroke={active ? 'rgba(186, 230, 253, 0.72)' : 'rgba(56, 189, 248, 0.25)'}
                    strokeWidth={active ? 1.3 : 0.9}
                    strokeDasharray={active ? 'none' : '4 4'}
                  />
                  <text
                    x="79"
                    y={c.y + 3}
                    textAnchor="end"
                    fontSize="7"
                    fontFamily="IBM Plex Mono, monospace"
                    fill={active ? '#7dd3fc' : 'rgba(148,163,184,0.45)'}
                  >
                    A{idx + 1}
                  </text>
                </g>
              );
            })}

            {/* Tank Side Shell Walls + Vertical Highlight */}
            <rect
              x="86"
              y="96"
              width="168"
              height="142"
              fill="none"
              stroke="rgba(125, 211, 252, 0.85)"
              strokeWidth="2"
            />
            <line x1="100" y1="98" x2="100" y2="236" stroke="rgba(255,255,255,0.22)" strokeWidth="2.5" />

            {/* Exterior Spiral Stairway Silhouette */}
            <path
              d="M 254 228 L 266 220 L 254 202 L 266 194 L 254 176 L 266 168 L 254 150 L 266 142 L 254 124 L 266 116 L 254 98"
              fill="none"
              stroke="rgba(125, 211, 252, 0.45)"
              strokeWidth="1.2"
            />

            {/* Nozzles */}
            <rect x="68" y="216" width="18" height="10" rx="1" fill="rgba(15,23,42,0.9)" stroke="#38bdf8" strokeWidth="1.2" />
            <rect x="254" y="210" width="14" height="8" rx="1" fill="rgba(15,23,42,0.9)" stroke="#2dd4bf" strokeWidth="1.2" />

            {/* Conical API 650/653 Roof + Top Handrail */}
            <path
              d="M 80 96 L 170 68 L 260 96 Z"
              fill="rgba(14, 165, 233, 0.14)"
              stroke="rgba(125, 211, 252, 0.9)"
              strokeWidth="1.8"
            />
            <line x1="170" y1="68" x2="170" y2="96" stroke="rgba(56,189,248,0.28)" strokeWidth="1" strokeDasharray="3 3" />
            <line x1="125" y1="82" x2="125" y2="96" stroke="rgba(56,189,248,0.18)" strokeWidth="1" />
            <line x1="215" y1="82" x2="215" y2="96" stroke="rgba(56,189,248,0.18)" strokeWidth="1" />

            {/* Top Franklin Lightning Mast / ESE Rod */}
            <line x1="170" y1="44" x2="170" y2="68" stroke="#fbbf24" strokeWidth="2" />
            <polygon points="166,52 170,40 174,52" fill="#fbbf24" />
            <circle cx="170" cy="42" r="8" fill="none" stroke="rgba(251,191,36,0.5)" strokeWidth="1.2" className="animate-intro-node" />

            {/* Live Center Percentage Readout Inside Tank */}
            <text
              x="170"
              y="168"
              textAnchor="middle"
              fontSize="44"
              fontWeight="800"
              fontFamily="IBM Plex Mono, monospace"
              fill="#ffffff"
              style={{ paintOrder: 'stroke', stroke: 'rgba(2, 6, 23, 0.72)', strokeWidth: 5 }}
            >
              {pctInt}%
            </text>
            <text
              x="170"
              y="190"
              textAnchor="middle"
              fontSize="9.5"
              fontWeight="600"
              letterSpacing="2.2"
              fontFamily="IBM Plex Mono, monospace"
              fill="#bae6fd"
            >
              {pctInt >= 100 ? 'SISTEMA LISTO' : `INICIANDO · ${secondsLeft}S`}
            </text>
          </svg>
        </div>

        {/* Title & Live Stage Description */}
        <h1 className="mt-1 text-lg font-extrabold tracking-tight text-white sm:text-2xl">
          Panel Macro de Integridad de Tanques
        </h1>
        <p className="mt-1.5 h-5 font-mono text-[11px] text-sky-300/95 sm:text-xs">
          {stageLabel}
        </p>

        {/* Linear Progress Bar */}
        <div className="mt-4 w-full max-w-sm">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800/90 ring-1 ring-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-sky-400 via-teal-300 to-indigo-400 shadow-[0_0_12px_rgba(56,189,248,0.8)] transition-[width] duration-75"
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between font-mono text-[10px] tracking-wider text-slate-400">
            <span>API 653 · API 651 · C.2</span>
            <span className="font-bold text-white">{pctInt} / 100%</span>
          </div>
        </div>
      </div>
    </div>
  );
}
