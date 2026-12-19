import { useId, useMemo, useRef, useState } from 'react';
import { Download, Maximize2, Minimize2, Moon, Sun } from 'lucide-react';
import { FracTankTechMetadata } from '../data/fracTankData';
import { useFullscreenState } from '../hooks/useFullscreenState';
import {
  OFFICIAL_LOGO_ASPECT_RATIO,
  OFFICIAL_LOGO_DATA_URL,
} from '../utils/officialLogoBase64';

interface FracTankTwoDBlueprintProps {
  fracTank: FracTankTechMetadata;
  fillPct?: number;
  onChangeFillPct?: (pct: number) => void;
  className?: string;
}

export function FracTankTwoDBlueprint({
  fracTank,
  fillPct: externalFillPct,
  onChangeFillPct,
  className = '',
}: FracTankTwoDBlueprintProps) {
  const [internalFillPct, setInternalFillPct] = useState<number>(68);
  const [theme, setTheme] = useState<'blueprint' | 'paper'>('blueprint');
  const rootRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const uid = useId().replace(/:/g, '');
  const { isFullscreen, toggleFullscreen } = useFullscreenState(rootRef);

  const fillPct = externalFillPct ?? internalFillPct;
  const setFillPct = (val: number) => {
    if (onChangeFillPct) onChangeFillPct(val);
    else setInternalFillPct(val);
  };

  const isBlueprint = theme === 'blueprint';

  const palette = isBlueprint
    ? {
        bg: '#071324',
        cardBg: '#0b1b33',
        gridMinor: '#102847',
        gridMajor: '#183b66',
        strokeMain: '#e2e8f0',
        strokeSecondary: '#94a3b8',
        centerLine: '#38bdf8',
        dimLen: '#38bdf8',
        dimHeight: '#34d399',
        dimWidth: '#fbbf24',
        ground: '#334155',
        groundStroke: '#64748b',
        oxideFill: '#4a2520',
        oxideRoof: '#5d2f28',
        oxideAccent: '#b95848',
        pipeGray: '#cbd5e1',
        safety: '#facc15',
        valveRed: '#f87171',
        fluidFill: 'rgba(245, 158, 11, 0.28)',
        fluidStroke: '#fbbf24',
        textPrimary: '#f8fafc',
        textMuted: '#94a3b8',
      }
    : {
        bg: '#f8fafc',
        cardBg: '#ffffff',
        gridMinor: '#e2e8f0',
        gridMajor: '#cbd5e1',
        strokeMain: '#0f172a',
        strokeSecondary: '#475569',
        centerLine: '#0284c7',
        dimLen: '#0369a1',
        dimHeight: '#047857',
        dimWidth: '#b45309',
        ground: '#cbd5e1',
        groundStroke: '#475569',
        oxideFill: '#e7d5d1',
        oxideRoof: '#dcc1bc',
        oxideAccent: '#993d30',
        pipeGray: '#64748b',
        safety: '#ca8a04',
        valveRed: '#dc2626',
        fluidFill: 'rgba(217, 119, 6, 0.22)',
        fluidStroke: '#b45309',
        textPrimary: '#0f172a',
        textMuted: '#475569',
      };

  const geom = useMemo(() => {
    const L = fracTank.lengthM;
    const W = fracTank.widthM;
    const H = fracTank.heightM;

    // Unified engineering scale: 1m = 39px in Side/Plan so L=11.50m + A=2.40m fit cleanly left of x=650 divider
    const sidePxPerM = 39;
    const sideW = L * sidePxPerM; // 448.5
    const sideH = H * sidePxPerM; // 93.6
    const skidExtPx = fracTank.skidExtensionM * sidePxPerM; // 15.6
    const sideLeft = 70;
    const sideRight = sideLeft + sideW;
    const sideBottomY = 212;
    const sideTopY = sideBottomY - sideH;
    const skidRailH = 8;

    const fluidRatio = Math.max(0.05, Math.min(0.98, fillPct / 100));
    const fluidH = (sideH - skidRailH) * fluidRatio;
    const fluidTopY = sideBottomY - skidRailH - fluidH;

    // Live volumetric figures at selected fillPct
    const liveFraction = Math.max(0, Math.min(1, fillPct / 100));
    const liquidHeightM = fracTank.heightM * liveFraction;
    const freeboardM = Math.max(0, fracTank.heightM - liquidHeightM);
    const liveM3 = fracTank.volumeM3 * liveFraction;
    const liveLiters = fracTank.volumeLiters * liveFraction;
    const liveBarrels = fracTank.volumeBarrels * liveFraction;

    // Plan View aligned directly below Side Elevation!
    const planTopY = 316;
    const planH = W * sidePxPerM; // 93.6
    const planBottomY = planTopY + planH;
    const planMidY = (planTopY + planBottomY) / 2;

    // Right Column: End Elevations A & B (1m = 52px for clear detail at A=2.40m x H=2.40m)
    const endPxPerM = 52;
    const endBoxW = W * endPxPerM; // 124.8
    const endBoxH = H * endPxPerM; // 124.8
    const endABottomY = 236;
    const endATopY = endABottomY - endBoxH;
    const endALeft = 700;

    const endBBottomY = 428;
    const endBTopY = endBBottomY - endBoxH;
    const endBLeft = 700;

    const footprintAreaM2 = L * W;

    return {
      sidePxPerM,
      sideW,
      sideH,
      skidExtPx,
      sideLeft,
      sideRight,
      sideBottomY,
      sideTopY,
      skidRailH,
      fluidH,
      fluidTopY,
      liquidHeightM,
      freeboardM,
      liveM3,
      liveLiters,
      liveBarrels,
      planTopY,
      planH,
      planBottomY,
      planMidY,
      endPxPerM,
      endBoxW,
      endBoxH,
      endABottomY,
      endATopY,
      endALeft,
      endBBottomY,
      endBTopY,
      endBLeft,
      footprintAreaM2,
    };
  }, [fracTank, fillPct]);

  const handleDownloadSvg = () => {
    if (!svgRef.current) return;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svgRef.current);
    const blob = new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n${source}`], {
      type: 'image/svg+xml;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Plano_2D_FracTank_${fracTank.linkedTankId}_Planta_Guatire.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const bayCount = fracTank.baysCount;

  return (
    <div
      ref={rootRef}
      className={`flex flex-col overflow-hidden ${
        isFullscreen
          ? 'fixed inset-0 z-[80] h-[100dvh] w-screen rounded-none border-0'
          : `rounded-xl border ${className}`
      } ${isBlueprint ? 'border-slate-800 bg-[#071324]' : 'border-slate-300 bg-white'}`}
    >
      {/* Blueprint Toolbar */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-b px-3.5 py-2.5 text-xs ${
          isBlueprint
            ? 'border-slate-800 bg-slate-950/90 text-slate-100'
            : 'border-slate-200 bg-slate-50 text-slate-900'
        }`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono font-extrabold text-amber-400">PLANO 2D CAD</span>
          <span className={isBlueprint ? 'text-slate-600' : 'text-slate-300'}>·</span>
          <span className="font-semibold">
            {fracTank.displayCode} — Alzado Lateral, Planta y Cabezales A/B
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label
            className={`flex items-center gap-2 rounded-md px-2.5 py-1 text-[11px] font-semibold ${
              isBlueprint ? 'bg-slate-900 text-slate-200' : 'border border-slate-200 bg-white text-slate-700'
            }`}
          >
            <span>Nivel Llenado: {fillPct}%</span>
            <input
              type="range"
              min={5}
              max={100}
              value={fillPct}
              onChange={(e) => setFillPct(Number(e.target.value))}
              className="h-1.5 w-20 cursor-pointer accent-amber-500"
            />
          </label>

          <button
            type="button"
            onClick={() => setTheme((t) => (t === 'blueprint' ? 'paper' : 'blueprint'))}
            className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              isBlueprint
                ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
            }`}
          >
            {isBlueprint ? (
              <Sun className="h-3.5 w-3.5 text-amber-300" />
            ) : (
              <Moon className="h-3.5 w-3.5 text-sky-700" />
            )}
            <span>{isBlueprint ? 'Lámina Clara' : 'Plano Azul'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadSvg}
            className="inline-flex min-h-[32px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-sky-600 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-sky-700"
          >
            <Download className="h-3.5 w-3.5" />
            <span>SVG 2D</span>
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Salir de pantalla completa Plano 2D' : 'Ver Plano 2D del Frac Tank en pantalla completa'}
            className={`inline-flex min-h-[32px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              isFullscreen
                ? 'bg-rose-600 text-white hover:bg-rose-700'
                : isBlueprint
                  ? 'border border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700'
                  : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
            }`}
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="h-3.5 w-3.5" />
                <span>Salir</span>
              </>
            ) : (
              <>
                <Maximize2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Pantalla completa</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Responsive Engineering SVG Canvas */}
      <div
        className={
          isFullscreen
            ? 'flex min-h-0 w-full flex-1 items-center justify-center overflow-auto p-2 sm:p-4'
            : 'w-full overflow-x-auto'
        }
      >
        <svg
          ref={svgRef}
          viewBox="0 0 1120 610"
          role="img"
          aria-label={`Plano 2D de ingeniería del ${fracTank.displayCode}: alzado lateral, vista en planta y vistas de cabezales`}
          className={
            isFullscreen
              ? 'h-full max-h-full w-full select-none'
              : 'h-auto w-full min-w-[640px] select-none'
          }
        >
          <defs>
            <pattern id={`grid-${uid}`} width="20" height="20" patternUnits="userSpaceOnUse">
              <path
                d="M 20 0 L 0 0 0 20"
                fill="none"
                stroke={palette.gridMinor}
                strokeWidth="0.6"
              />
            </pattern>
            <pattern id={`gridMajor-${uid}`} width="100" height="100" patternUnits="userSpaceOnUse">
              <rect width="100" height="100" fill={`url(#grid-${uid})`} />
              <path
                d="M 100 0 L 0 0 0 100"
                fill="none"
                stroke={palette.gridMajor}
                strokeWidth="1"
              />
            </pattern>

            <marker
              id={`arrow-len-${uid}`}
              viewBox="0 0 10 10"
              refX="5"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill={palette.dimLen} />
            </marker>
            <marker
              id={`arrow-h-${uid}`}
              viewBox="0 0 10 10"
              refX="5"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill={palette.dimHeight} />
            </marker>
            <marker
              id={`arrow-w-${uid}`}
              viewBox="0 0 10 10"
              refX="5"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill={palette.dimWidth} />
            </marker>

            <filter id={`frac-white-logo-${uid}`} colorInterpolationFilters="sRGB">
              <feColorMatrix
                type="matrix"
                values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  -0.5 -1.35 -1.35 3.05 0"
              />
            </filter>
            <filter id={`frac-paper-logo-${uid}`} colorInterpolationFilters="sRGB">
              <feColorMatrix
                type="matrix"
                values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  -0.5 -1.35 -1.35 3.05 0"
              />
            </filter>

            {/* Industrial Oxide Primer & Fluid Gradients */}
            <linearGradient id={`oxideWallGrad-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={isBlueprint ? '#743b31' : '#efdfdb'} />
              <stop offset="48%" stopColor={isBlueprint ? '#582c25' : '#e4cbc5'} />
              <stop offset="100%" stopColor={isBlueprint ? '#3a1c17' : '#d6b4ac'} />
            </linearGradient>

            <linearGradient id={`oxideRoofGrad-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={isBlueprint ? '#854438' : '#f2e4e0'} />
              <stop offset="50%" stopColor={isBlueprint ? '#63322a' : '#e1c7c1'} />
              <stop offset="100%" stopColor={isBlueprint ? '#4a241e' : '#d7b5ad'} />
            </linearGradient>

            <linearGradient id={`oxideEndGrad-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={isBlueprint ? '#6e372e' : '#eeddd9'} />
              <stop offset="100%" stopColor={isBlueprint ? '#3e1e19' : '#d7b5ad'} />
            </linearGradient>

            <linearGradient id={`fracFluidGrad-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#fbbf24" stopOpacity={isBlueprint ? 0.52 : 0.34} />
              <stop offset="100%" stopColor="#92400e" stopOpacity={isBlueprint ? 0.65 : 0.44} />
            </linearGradient>
          </defs>

          {/* Outer Sheet Frame */}
          <rect width="1120" height="610" fill={palette.bg} />
          <rect
            x="14"
            y="14"
            width="1092"
            height="582"
            fill={`url(#gridMajor-${uid})`}
            stroke={palette.strokeSecondary}
            strokeWidth="1.5"
          />
          <rect
            x="20"
            y="20"
            width="1080"
            height="570"
            fill="none"
            stroke={palette.strokeMain}
            strokeWidth="0.9"
            strokeOpacity="0.6"
          />

          {/* Vertical Divider between Left (Side + Plan) & Right (End Views A & B) */}
          <line
            x1="650"
            y1="20"
            x2="650"
            y2="482"
            stroke={palette.strokeSecondary}
            strokeWidth="1"
            strokeDasharray="6 4"
          />

          {/* ================================================================
           * TOP-LEFT: ALZADO LATERAL LONGITUDINAL (SIDE ELEVATION)
           * ================================================================ */}
          <text
            x="38"
            y="44"
            fill={palette.textPrimary}
            fontSize="12.5"
            fontWeight="700"
            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          >
            1. VISTA EN ALZADO LATERAL · PROPORCIÓN {fracTank.lengthM.toFixed(2).replace('.', ',')} m × {fracTank.heightM.toFixed(2).replace('.', ',')} m
          </text>
          <text x="38" y="60" fill={palette.textMuted} fontSize="10.5" fontFamily="system-ui, sans-serif">
            Estructura rectangular sobre patín corrido ({bayCount} paños), tubería cuello de ganso y escalera de acceso
          </text>

          {/* Ground Line */}
          <line
            x1={geom.sideLeft - 38}
            y1={geom.sideBottomY}
            x2={geom.sideRight + 45}
            y2={geom.sideBottomY}
            stroke={palette.groundStroke}
            strokeWidth="1.5"
          />

          {/* Left & Right Skid Tow Bumper Extensions */}
          <g>
            {/* Left Bumper (End A) */}
            <polygon
              points={`${geom.sideLeft},${geom.sideBottomY - 16} ${geom.sideLeft - geom.skidExtPx},${geom.sideBottomY - 6} ${geom.sideLeft - geom.skidExtPx},${geom.sideBottomY} ${geom.sideLeft},${geom.sideBottomY}`}
              fill={palette.oxideRoof}
              stroke={palette.strokeMain}
              strokeWidth="1.2"
            />
            <circle
              cx={geom.sideLeft - geom.skidExtPx + 3}
              cy={geom.sideBottomY - 4}
              r={4.5}
              fill={palette.oxideAccent}
              stroke={palette.strokeMain}
              strokeWidth="1.2"
            />
            {/* Right Bumper (End B) */}
            <polygon
              points={`${geom.sideRight},${geom.sideBottomY - 16} ${geom.sideRight + geom.skidExtPx},${geom.sideBottomY - 6} ${geom.sideRight + geom.skidExtPx},${geom.sideBottomY} ${geom.sideRight},${geom.sideBottomY}`}
              fill={palette.oxideRoof}
              stroke={palette.strokeMain}
              strokeWidth="1.2"
            />
            <circle
              cx={geom.sideRight + geom.skidExtPx - 3}
              cy={geom.sideBottomY - 4}
              r={4.5}
              fill={palette.oxideAccent}
              stroke={palette.strokeMain}
              strokeWidth="1.2"
            />
          </g>

          {/* Main Rectangular Shell Body with Oxide Gradient */}
          <rect
            x={geom.sideLeft}
            y={geom.sideTopY}
            width={geom.sideW}
            height={geom.sideH - geom.skidRailH}
            fill={`url(#oxideWallGrad-${uid})`}
            stroke={palette.strokeMain}
            strokeWidth="2.1"
          />

          {/* Subtle Alternating Welded Bay Relief */}
          {Array.from({ length: bayCount }, (_, i) => {
            const bw = geom.sideW / bayCount;
            const bx = geom.sideLeft + i * bw;
            if (i % 2 === 0) return null;
            return (
              <rect
                key={`side-shade-${i}`}
                x={bx}
                y={geom.sideTopY + 1}
                width={bw}
                height={geom.sideH - geom.skidRailH - 2}
                fill={isBlueprint ? 'rgba(255, 220, 210, 0.05)' : 'rgba(120, 50, 40, 0.05)'}
              />
            );
          })}

          {/* Bottom Skid Runner Rail */}
          <rect
            x={geom.sideLeft - 2}
            y={geom.sideBottomY - geom.skidRailH}
            width={geom.sideW + 4}
            height={geom.skidRailH}
            fill={palette.ground}
            stroke={palette.strokeMain}
            strokeWidth="1.5"
          />

          {/* Internal Liquid Level Column with Depth Gradient */}
          <rect
            x={geom.sideLeft + 2}
            y={geom.fluidTopY}
            width={geom.sideW - 4}
            height={Math.max(1, geom.fluidH)}
            fill={`url(#fracFluidGrad-${uid})`}
          />
          <path
            d={`M ${geom.sideLeft + 2} ${geom.fluidTopY} Q ${geom.sideLeft + geom.sideW * 0.25} ${geom.fluidTopY - 2.4} ${geom.sideLeft + geom.sideW * 0.5} ${geom.fluidTopY} T ${geom.sideRight - 2} ${geom.fluidTopY}`}
            fill="none"
            stroke={palette.fluidStroke}
            strokeWidth="2"
          />
          <rect
            x={geom.sideLeft + 10}
            y={geom.fluidTopY - 16}
            width={205}
            height={13}
            rx="2.5"
            fill={palette.cardBg}
            fillOpacity="0.92"
            stroke={palette.fluidStroke}
            strokeWidth="0.7"
          />
          <text
            x={geom.sideLeft + 15}
            y={geom.fluidTopY - 6.5}
            fill={palette.fluidStroke}
            fontSize="8.9"
            fontWeight="700"
            fontFamily="ui-monospace, monospace"
          >
            {fillPct}% · {geom.liquidHeightM.toFixed(2)}m · {geom.liveM3.toFixed(1)}m³ ({Math.round(geom.liveBarrels)} Bbl)
          </text>
          {fillPct < 94 && geom.fluidTopY - geom.sideTopY > 18 && (
            <text
              x={geom.sideRight - 10}
              y={geom.sideTopY + 11}
              textAnchor="end"
              fill={palette.centerLine}
              fontSize="8.5"
              fontWeight="700"
              fontFamily="ui-monospace, monospace"
            >
              Libre: {geom.freeboardM.toFixed(2)} m
            </text>
          )}

          {/* 9 Welded Vertical Steel Plate Bays */}
          {Array.from({ length: bayCount - 1 }, (_, i) => {
            const bx = geom.sideLeft + ((i + 1) * geom.sideW) / bayCount;
            return (
              <line
                key={`side-bay-${i}`}
                x1={bx}
                y1={geom.sideTopY}
                x2={bx}
                y2={geom.sideBottomY - geom.skidRailH}
                stroke={palette.strokeSecondary}
                strokeWidth="0.9"
                strokeDasharray="4 2"
              />
            );
          })}

          {/* Center Official Corporate Logo Stencil (Exact Artwork, Transparent Bg) */}
          {(() => {
            const logoW = 86;
            const logoH = logoW / OFFICIAL_LOGO_ASPECT_RATIO;
            const logoX = geom.sideLeft + geom.sideW * 0.5 - logoW / 2;
            const logoY = geom.sideTopY + (geom.sideH - geom.skidRailH - logoH) * 0.42;
            return (
              <image
                href={OFFICIAL_LOGO_DATA_URL}
                x={logoX}
                y={logoY}
                width={logoW}
                height={logoH}
                preserveAspectRatio="xMidYMid meet"
                filter={`url(#${isBlueprint ? `frac-white-logo-${uid}` : `frac-paper-logo-${uid}`})`}
              />
            );
          })()}

          {/* Left End Gooseneck Pipe Profile (Side View) */}
          <path
            d={`M ${geom.sideLeft} ${geom.sideTopY + 14} L ${geom.sideLeft - 14} ${geom.sideTopY + 14} Q ${geom.sideLeft - 20} ${geom.sideTopY + 14} ${geom.sideLeft - 20} ${geom.sideTopY + 22} L ${geom.sideLeft - 20} ${geom.sideBottomY - 26} L ${geom.sideLeft - 28} ${geom.sideBottomY - 26}`}
            fill="none"
            stroke={palette.pipeGray}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <line
            x1={geom.sideLeft - 29}
            y1={geom.sideBottomY - 33}
            x2={geom.sideLeft - 29}
            y2={geom.sideBottomY - 19}
            stroke={palette.strokeMain}
            strokeWidth="2.4"
          />

          {/* Roof Raised Inspection Hatches (Side View) */}
          <rect
            x={geom.sideLeft + 26}
            y={geom.sideTopY - 6}
            width={28}
            height={6}
            fill={palette.oxideRoof}
            stroke={palette.strokeMain}
            strokeWidth="1.2"
          />
          <rect
            x={geom.sideRight - 54}
            y={geom.sideTopY - 6}
            width={28}
            height={6}
            fill={palette.oxideRoof}
            stroke={palette.strokeMain}
            strokeWidth="1.2"
          />

          {/* Right End Yellow Ladder + Loop Grab-Rails (Side View) */}
          <path
            d={`M ${geom.sideRight - 14} ${geom.sideTopY} L ${geom.sideRight - 14} ${geom.sideTopY - 14} Q ${geom.sideRight + 8} ${geom.sideTopY - 16} ${geom.sideRight + 8} ${geom.sideTopY} L ${geom.sideRight + 8} ${geom.sideBottomY - 16}`}
            fill="none"
            stroke={palette.safety}
            strokeWidth="2.6"
          />
          {/* Right End Discharge Valve (Side View) */}
          <rect
            x={geom.sideRight}
            y={geom.sideBottomY - 24}
            width={15}
            height={8}
            fill={palette.valveRed}
            stroke={palette.strokeMain}
            strokeWidth="1"
          />

          {/* Dimension: Length L */}
          <g>
            <line
              x1={geom.sideLeft}
              y1={geom.sideTopY - 8}
              x2={geom.sideLeft}
              y2={geom.sideTopY - 32}
              stroke={palette.dimLen}
              strokeWidth="1"
              strokeOpacity="0.7"
            />
            <line
              x1={geom.sideRight}
              y1={geom.sideTopY - 8}
              x2={geom.sideRight}
              y2={geom.sideTopY - 32}
              stroke={palette.dimLen}
              strokeWidth="1"
              strokeOpacity="0.7"
            />
            <line
              x1={geom.sideLeft + 4}
              y1={geom.sideTopY - 24}
              x2={geom.sideRight - 4}
              y2={geom.sideTopY - 24}
              stroke={palette.dimLen}
              strokeWidth="1.8"
              markerStart={`url(#arrow-len-${uid})`}
              markerEnd={`url(#arrow-len-${uid})`}
            />
            <rect
              x={geom.sideLeft + geom.sideW * 0.5 - 64}
              y={geom.sideTopY - 35}
              width={128}
              height={18}
              rx="3"
              fill={palette.cardBg}
              stroke={palette.dimLen}
              strokeWidth="1"
            />
            <text
              x={geom.sideLeft + geom.sideW * 0.5}
              y={geom.sideTopY - 23}
              textAnchor="middle"
              fill={palette.dimLen}
              fontSize="10.5"
              fontWeight="700"
              fontFamily="ui-monospace, monospace"
            >
              L = {fracTank.lengthM.toFixed(2)} m
            </text>
          </g>

          {/* Dimension: Height H */}
          <g>
            <line
              x1={geom.sideRight + 22}
              y1={geom.sideTopY}
              x2={geom.sideRight + 50}
              y2={geom.sideTopY}
              stroke={palette.dimHeight}
              strokeWidth="1"
              strokeOpacity="0.7"
            />
            <line
              x1={geom.sideRight + 22}
              y1={geom.sideBottomY}
              x2={geom.sideRight + 50}
              y2={geom.sideBottomY}
              stroke={palette.dimHeight}
              strokeWidth="1"
              strokeOpacity="0.7"
            />
            <line
              x1={geom.sideRight + 42}
              y1={geom.sideTopY + 4}
              x2={geom.sideRight + 42}
              y2={geom.sideBottomY - 4}
              stroke={palette.dimHeight}
              strokeWidth="1.8"
              markerStart={`url(#arrow-h-${uid})`}
              markerEnd={`url(#arrow-h-${uid})`}
            />
            <rect
              x={geom.sideRight + 50}
              y={(geom.sideTopY + geom.sideBottomY) / 2 - 10}
              width={72}
              height={20}
              rx="3"
              fill={palette.cardBg}
              stroke={palette.dimHeight}
              strokeWidth="1"
            />
            <text
              x={geom.sideRight + 86}
              y={(geom.sideTopY + geom.sideBottomY) / 2 + 4}
              textAnchor="middle"
              fill={palette.dimHeight}
              fontSize="10"
              fontWeight="700"
              fontFamily="ui-monospace, monospace"
            >
              H={fracTank.heightM.toFixed(2)}m
            </text>
          </g>

          {/* ================================================================
           * BOTTOM-LEFT: VISTA EN PLANTA SUPERIOR (TOP PLAN L × A)
           * ================================================================ */}
          <line
            x1="20"
            y1="256"
            x2="650"
            y2="256"
            stroke={palette.strokeSecondary}
            strokeWidth="1"
            strokeDasharray="6 4"
          />
          <text
            x="38"
            y="278"
            fill={palette.textPrimary}
            fontSize="12.5"
            fontWeight="700"
            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          >
            2. VISTA EN PLANTA SUPERIOR (TECHO Y ACCESORIOS)
          </text>
          <text x="38" y="294" fill={palette.textMuted} fontSize="10.5" fontFamily="system-ui, sans-serif">
            Área en Planta: {geom.footprintAreaM2.toFixed(2)} m² · {bayCount} paños superiores y 2 escotillas de inspección
          </text>

          {/* Skid Bumper Frames in Plan */}
          <rect
            x={geom.sideLeft - geom.skidExtPx}
            y={geom.planTopY + 12}
            width={geom.skidExtPx}
            height={geom.planH - 24}
            fill="none"
            stroke={palette.oxideAccent}
            strokeWidth="2"
          />
          <rect
            x={geom.sideRight}
            y={geom.planTopY + 12}
            width={geom.skidExtPx}
            height={geom.planH - 24}
            fill="none"
            stroke={palette.oxideAccent}
            strokeWidth="2"
          />

          {/* Roof Plan Rectangle with Subtle Gradient */}
          <rect
            x={geom.sideLeft}
            y={geom.planTopY}
            width={geom.sideW}
            height={geom.planH}
            fill={`url(#oxideRoofGrad-${uid})`}
            stroke={palette.strokeMain}
            strokeWidth="2.1"
          />

          {/* Longitudinal Center Weld Seam & Centerline */}
          <line
            x1={geom.sideLeft - 24}
            y1={geom.planMidY}
            x2={geom.sideRight + 24}
            y2={geom.planMidY}
            stroke={palette.centerLine}
            strokeWidth="1"
            strokeDasharray="10 4 2 4"
          />

          {/* 5 Transverse Roof Plate Seams */}
          {Array.from({ length: bayCount - 1 }, (_, i) => {
            const bx = geom.sideLeft + ((i + 1) * geom.sideW) / bayCount;
            return (
              <line
                key={`plan-bay-${i}`}
                x1={bx}
                y1={geom.planTopY}
                x2={bx}
                y2={geom.planBottomY}
                stroke={palette.strokeSecondary}
                strokeWidth="0.9"
                strokeDasharray="4 2"
              />
            );
          })}

          {/* 2 Roof Inspection Hatches (End A back-left & End B back-right matching photos) */}
          <rect
            x={geom.sideLeft + 26}
            y={geom.planTopY + 16}
            width={28}
            height={26}
            fill={palette.oxideFill}
            stroke={palette.strokeMain}
            strokeWidth="1.5"
          />
          <rect
            x={geom.sideRight - 54}
            y={geom.planTopY + 16}
            width={28}
            height={26}
            fill={palette.oxideFill}
            stroke={palette.strokeMain}
            strokeWidth="1.5"
          />
          {/* Circular Roof Patch near Ladder */}
          <circle
            cx={geom.sideRight - 22}
            cy={geom.planBottomY - 26}
            r={9}
            fill="none"
            stroke={palette.strokeSecondary}
            strokeWidth="1.3"
            strokeDasharray="3 2"
          />

          {/* Plan View Gooseneck Pipe & Yellow Ladder Top Rails */}
          <rect
            x={geom.sideLeft - 24}
            y={geom.planMidY + 8}
            width={24}
            height={7}
            fill={palette.pipeGray}
            stroke={palette.strokeMain}
            strokeWidth="1"
          />
          <rect
            x={geom.sideRight - 14}
            y={geom.planMidY + 6}
            width={22}
            height={22}
            fill="none"
            stroke={palette.safety}
            strokeWidth="2.4"
          />

          {/* Width Dimension on Plan View Right */}
          <g>
            <line
              x1={geom.sideRight + 22}
              y1={geom.planTopY}
              x2={geom.sideRight + 50}
              y2={geom.planTopY}
              stroke={palette.dimWidth}
              strokeWidth="1"
              strokeOpacity="0.7"
            />
            <line
              x1={geom.sideRight + 22}
              y1={geom.planBottomY}
              x2={geom.sideRight + 50}
              y2={geom.planBottomY}
              stroke={palette.dimWidth}
              strokeWidth="1"
              strokeOpacity="0.7"
            />
            <line
              x1={geom.sideRight + 42}
              y1={geom.planTopY + 4}
              x2={geom.sideRight + 42}
              y2={geom.planBottomY - 4}
              stroke={palette.dimWidth}
              strokeWidth="1.8"
              markerStart={`url(#arrow-w-${uid})`}
              markerEnd={`url(#arrow-w-${uid})`}
            />
            <rect
              x={geom.sideRight + 50}
              y={geom.planMidY - 10}
              width={72}
              height={20}
              rx="3"
              fill={palette.cardBg}
              stroke={palette.dimWidth}
              strokeWidth="1"
            />
            <text
              x={geom.sideRight + 86}
              y={geom.planMidY + 4}
              textAnchor="middle"
              fill={palette.dimWidth}
              fontSize="10"
              fontWeight="700"
              fontFamily="ui-monospace, monospace"
            >
              A={fracTank.widthM.toFixed(2)}m
            </text>
          </g>

          {/* ================================================================
           * RIGHT PANEL: CABEZAL A (PIPING) & CABEZAL B (LADDER / VALVE)
           * ================================================================ */}
          <text
            x="668"
            y="44"
            fill={palette.textPrimary}
            fontSize="12.5"
            fontWeight="700"
            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          >
            3. VISTAS DE CABEZALES ({fracTank.widthM.toFixed(2).replace('.', ',')} m × {fracTank.heightM.toFixed(2).replace('.', ',')} m)
          </text>
          <text x="668" y="60" fill={palette.textMuted} fontSize="10.5" fontFamily="system-ui, sans-serif">
            Digitalización unificada de los extremos opuestos
          </text>

          {/* --- CABEZAL A (Top-Right) --- */}
          <text
            x={geom.endALeft + geom.endBoxW / 2}
            y="84"
            textAnchor="middle"
            fill={palette.dimLen}
            fontSize="10.5"
            fontWeight="700"
            fontFamily="ui-monospace, monospace"
          >
            CABEZAL A: CUELLO DE GANSO Y MANWAY
          </text>

          <rect
            x={geom.endALeft}
            y={geom.endATopY}
            width={geom.endBoxW}
            height={geom.endBoxH - 8}
            fill={`url(#oxideEndGrad-${uid})`}
            stroke={palette.strokeMain}
            strokeWidth="2"
          />
          {/* Skid bar under End A */}
          <rect
            x={geom.endALeft - 10}
            y={geom.endABottomY - 8}
            width={geom.endBoxW + 20}
            height={8}
            fill={palette.oxideAccent}
            stroke={palette.strokeMain}
            strokeWidth="1.4"
          />
          {/* Bolted Square Cleanout Manway (bottom-left of End A) */}
          <rect
            x={geom.endALeft + 14}
            y={geom.endABottomY - 42}
            width={30}
            height={30}
            fill={palette.oxideRoof}
            stroke={palette.strokeMain}
            strokeWidth="1.6"
          />
          <rect
            x={geom.endALeft + 18}
            y={geom.endABottomY - 38}
            width={22}
            height={22}
            fill="none"
            stroke={palette.strokeSecondary}
            strokeWidth="1"
            strokeDasharray="2 2"
          />
          {/* Gray Gooseneck Overflow/Fill Pipe + Circular Flange */}
          <path
            d={`M ${geom.endALeft + geom.endBoxW * 0.6} ${geom.endATopY + 14} L ${geom.endALeft + geom.endBoxW * 0.6} ${geom.endABottomY - 26}`}
            fill="none"
            stroke={palette.pipeGray}
            strokeWidth="9"
            strokeLinecap="round"
          />
          <circle
            cx={geom.endALeft + geom.endBoxW * 0.6}
            cy={geom.endATopY + 14}
            r={5.5}
            fill={palette.pipeGray}
            stroke={palette.strokeMain}
            strokeWidth="1.2"
          />
          <circle
            cx={geom.endALeft + geom.endBoxW * 0.6}
            cy={geom.endABottomY - 24}
            r={8}
            fill={palette.cardBg}
            stroke={palette.pipeGray}
            strokeWidth="2.5"
          />
          {/* Stencil Logo End A (Official Artwork) */}
          {(() => {
            const wA = 46;
            const hA = wA / OFFICIAL_LOGO_ASPECT_RATIO;
            return (
              <image
                href={OFFICIAL_LOGO_DATA_URL}
                x={geom.endALeft + 12}
                y={geom.endATopY + 26}
                width={wA}
                height={hA}
                preserveAspectRatio="xMidYMid meet"
                filter={`url(#${isBlueprint ? `frac-white-logo-${uid}` : `frac-paper-logo-${uid}`})`}
              />
            );
          })()}

          {/* Annotations on Cabezal A */}
          <text x={geom.endALeft + geom.endBoxW + 14} y={geom.endATopY + 26} fill={palette.textPrimary} fontSize="9.5" fontWeight="600">
            · Cuello de ganso gris
          </text>
          <text x={geom.endALeft + geom.endBoxW + 14} y={geom.endATopY + 40} fill={palette.textMuted} fontSize="9">
            &nbsp;&nbsp;con brida circular inf.
          </text>
          <text x={geom.endALeft + geom.endBoxW + 14} y={geom.endABottomY - 28} fill={palette.textPrimary} fontSize="9.5" fontWeight="600">
            · Registro empernado
          </text>
          <text x={geom.endALeft + geom.endBoxW + 14} y={geom.endABottomY - 14} fill={palette.textMuted} fontSize="9">
            · Barra patín / arrastre
          </text>

          {/* --- CABEZAL B (Bottom-Right) --- */}
          <text
            x={geom.endBLeft + geom.endBoxW / 2}
            y="274"
            textAnchor="middle"
            fill={palette.safety}
            fontSize="10.5"
            fontWeight="700"
            fontFamily="ui-monospace, monospace"
          >
            CABEZAL B: ESCALERA AMARILLA Y VÁLVULA
          </text>

          <rect
            x={geom.endBLeft}
            y={geom.endBTopY}
            width={geom.endBoxW}
            height={geom.endBoxH - 8}
            fill={`url(#oxideEndGrad-${uid})`}
            stroke={palette.strokeMain}
            strokeWidth="2"
          />
          <rect
            x={geom.endBLeft - 10}
            y={geom.endBBottomY - 8}
            width={geom.endBoxW + 20}
            height={8}
            fill={palette.oxideAccent}
            stroke={palette.strokeMain}
            strokeWidth="1.4"
          />

          {/* Safety-Yellow Vertical Access Ladder + Top Grab Loops */}
          <g stroke={palette.safety} strokeWidth="2.5" fill="none">
            <path
              d={`M ${geom.endBLeft + 34} ${geom.endBBottomY - 16} L ${geom.endBLeft + 34} ${geom.endBTopY - 14} Q ${geom.endBLeft + 34} ${geom.endBTopY - 18} ${geom.endBLeft + 39} ${geom.endBTopY - 18}`}
            />
            <path
              d={`M ${geom.endBLeft + 58} ${geom.endBBottomY - 16} L ${geom.endBLeft + 58} ${geom.endBTopY - 14} Q ${geom.endBLeft + 58} ${geom.endBTopY - 18} ${geom.endBLeft + 53} ${geom.endBTopY - 18}`}
            />
            <line
              x1={geom.endBLeft + 39}
              y1={geom.endBTopY - 18}
              x2={geom.endBLeft + 53}
              y2={geom.endBTopY - 18}
            />
            {Array.from({ length: 7 }, (_, r) => {
              const ry = geom.endBTopY + 8 + r * 16;
              return (
                <line
                  key={`rung-${r}`}
                  x1={geom.endBLeft + 34}
                  y1={ry}
                  x2={geom.endBLeft + 58}
                  y2={ry}
                  strokeWidth="2"
                />
              );
            })}
          </g>

          {/* Stencil Logo End B (Official Artwork) */}
          {(() => {
            const wB = 46;
            const hB = wB / OFFICIAL_LOGO_ASPECT_RATIO;
            return (
              <image
                href={OFFICIAL_LOGO_DATA_URL}
                x={geom.endBLeft + geom.endBoxW - wB - 10}
                y={geom.endBTopY + 12}
                width={wB}
                height={hB}
                preserveAspectRatio="xMidYMid meet"
                filter={`url(#${isBlueprint ? `frac-white-logo-${uid}` : `frac-paper-logo-${uid}`})`}
              />
            );
          })()}

          {/* Bottom-Right Discharge Valve + Coupler */}
          <circle
            cx={geom.endBLeft + geom.endBoxW - 24}
            cy={geom.endBBottomY - 22}
            r={8}
            fill={palette.valveRed}
            stroke={palette.strokeMain}
            strokeWidth="1.5"
          />
          <line
            x1={geom.endBLeft + geom.endBoxW - 24}
            y1={geom.endBBottomY - 30}
            x2={geom.endBLeft + geom.endBoxW - 14}
            y2={geom.endBBottomY - 34}
            stroke={palette.safety}
            strokeWidth="2"
          />

          {/* Width Dimension below Cabezal B */}
          <g>
            <line
              x1={geom.endBLeft + 4}
              y1={geom.endBBottomY + 18}
              x2={geom.endBLeft + geom.endBoxW - 4}
              y2={geom.endBBottomY + 18}
              stroke={palette.dimWidth}
              strokeWidth="1.8"
              markerStart={`url(#arrow-w-${uid})`}
              markerEnd={`url(#arrow-w-${uid})`}
            />
            <rect
              x={geom.endBLeft + geom.endBoxW / 2 - 48}
              y={geom.endBBottomY + 23}
              width={96}
              height={18}
              rx="3"
              fill={palette.cardBg}
              stroke={palette.dimWidth}
              strokeWidth="1"
            />
            <text
              x={geom.endBLeft + geom.endBoxW / 2}
              y={geom.endBBottomY + 36}
              textAnchor="middle"
              fill={palette.dimWidth}
              fontSize="10"
              fontWeight="700"
              fontFamily="ui-monospace, monospace"
            >
              A = {fracTank.widthM.toFixed(2)} m
            </text>
          </g>

          <text x={geom.endBLeft + geom.endBoxW + 14} y={geom.endBTopY + 24} fill={palette.textPrimary} fontSize="9.5" fontWeight="600">
            · Escalera fija amarilla
          </text>
          <text x={geom.endBLeft + geom.endBoxW + 14} y={geom.endBTopY + 38} fill={palette.textMuted} fontSize="9">
            &nbsp;&nbsp;con pasamanos en techo
          </text>
          <text x={geom.endBLeft + geom.endBoxW + 14} y={geom.endBBottomY - 26} fill={palette.textPrimary} fontSize="9.5" fontWeight="600">
            · Válvula de descarga
          </text>
          <text x={geom.endBLeft + geom.endBoxW + 14} y={geom.endBBottomY - 12} fill={palette.textMuted} fontSize="9">
            · Barra patín / arrastre
          </text>

          {/* ================================================================
           * BOTTOM CAJETÍN TÉCNICO (ENGINEERING TITLE & CAPACITY BLOCK)
           * ================================================================ */}
          <rect
            x="20"
            y="482"
            width="1080"
            height="108"
            fill={palette.cardBg}
            stroke={palette.strokeMain}
            strokeWidth="1.4"
          />
          <line x1="20" y1="516" x2="1100" y2="516" stroke={palette.strokeSecondary} strokeWidth="1" />
          {[245, 415, 585, 745, 925].map((vx) => (
            <line
              key={`vsep-${vx}`}
              x1={vx}
              y1="516"
              x2={vx}
              y2="590"
              stroke={palette.strokeSecondary}
              strokeWidth="0.9"
            />
          ))}

          <text
            x="34"
            y="504"
            fill={palette.textPrimary}
            fontSize="12"
            fontWeight="700"
            fontFamily="ui-monospace, monospace"
          >
            FRAC TANK T 23-03 · AUXILIAR DE SANEAMIENTO · INVERSORA LA EXPERTA B.G., C.A. (RIF J-410856882)
          </text>
          <text
            x="1084"
            y="504"
            textAnchor="end"
            fill={palette.dimLen}
            fontSize="11"
            fontWeight="700"
            fontFamily="ui-monospace, monospace"
          >
            LEVANTAMIENTO FOTOGRÁFICO 4 ÁNGULOS UNIFICADOS
          </text>

          {/* Cell 1 */}
          <text x="34" y="538" fill={palette.textMuted} fontSize="10" fontWeight="700">
            TIPO / ASOCIADO A
          </text>
          <text x="34" y="559" fill={palette.textPrimary} fontSize="13" fontWeight="700">
            FRAC TANK · T 23-03
          </text>
          <text x="34" y="578" fill={palette.textMuted} fontSize="10">
            Área en Planta: {geom.footprintAreaM2.toFixed(2)} m²
          </text>

          {/* Cell 2: Largo */}
          <text x="259" y="538" fill={palette.textMuted} fontSize="10" fontWeight="700">
            LARGO (L)
          </text>
          <text x="259" y="563" fill={palette.dimLen} fontSize="16" fontWeight="700" fontFamily="ui-monospace, monospace">
            {fracTank.lengthM.toFixed(2)} m
          </text>
          <text x="259" y="580" fill={palette.textMuted} fontSize="10">
            {(fracTank.lengthM * 3.28084).toFixed(2)} ft (+0,80 m patín)
          </text>

          {/* Cell 3: Ancho */}
          <text x="429" y="538" fill={palette.textMuted} fontSize="10" fontWeight="700">
            ANCHO (A)
          </text>
          <text x="429" y="563" fill={palette.dimWidth} fontSize="16" fontWeight="700" fontFamily="ui-monospace, monospace">
            {fracTank.widthM.toFixed(2)} m
          </text>
          <text x="429" y="580" fill={palette.textMuted} fontSize="10">
            {(fracTank.widthM * 3.28084).toFixed(2)} ft
          </text>

          {/* Cell 4: Alto */}
          <text x="599" y="538" fill={palette.textMuted} fontSize="10" fontWeight="700">
            ALTURA (H)
          </text>
          <text x="599" y="563" fill={palette.dimHeight} fontSize="16" fontWeight="700" fontFamily="ui-monospace, monospace">
            {fracTank.heightM.toFixed(2)} m
          </text>
          <text x="599" y="580" fill={palette.textMuted} fontSize="10">
            {(fracTank.heightM * 3.28084).toFixed(2)} ft
          </text>

          {/* Cell 5: Volumen Nominal y Act. */}
          <text x="759" y="538" fill={palette.textMuted} fontSize="10" fontWeight="700">
            VOL. NOMINAL / AL {fillPct}%
          </text>
          <text x="759" y="559" fill={palette.textPrimary} fontSize="13.5" fontWeight="700" fontFamily="ui-monospace, monospace">
            {fracTank.volumeM3.toLocaleString('es-VE', { maximumFractionDigits: 3 })} m³
          </text>
          <text x="759" y="579" fill={palette.fluidStroke} fontSize="10.5" fontWeight="700" fontFamily="ui-monospace, monospace">
            Act: {geom.liveM3.toLocaleString('es-VE', { maximumFractionDigits: 2 })} m³ · {Math.round(geom.liveLiters).toLocaleString('es-VE')} L
          </text>

          {/* Cell 6: Barriles */}
          <text x="939" y="538" fill={palette.textMuted} fontSize="10" fontWeight="700">
            CAPACIDAD (BARRILES)
          </text>
          <text x="939" y="560" fill={palette.dimHeight} fontSize="15" fontWeight="700" fontFamily="ui-monospace, monospace">
            {fracTank.volumeBarrels.toLocaleString('es-VE', { maximumFractionDigits: 2 })} Bbl
          </text>
          <text x="939" y="579" fill={palette.fluidStroke} fontSize="10.5" fontWeight="700" fontFamily="ui-monospace, monospace">
            Al {fillPct}%: {geom.liveBarrels.toLocaleString('es-VE', { maximumFractionDigits: 1 })} Bbl
          </text>
        </svg>
      </div>
    </div>
  );
}
