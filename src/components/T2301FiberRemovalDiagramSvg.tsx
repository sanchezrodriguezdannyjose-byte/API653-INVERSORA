import { forwardRef, useId } from 'react';
import { INSTITUTIONAL_META } from '../data/activitiesData';
import { OFFICIAL_LOGO_DATA_URL } from '../utils/officialLogoBase64';
import {
  FiberLaneMetric,
  FiberRemovalMetrics,
  FiberRemovalState,
  formatBandWidthEs,
  formatFiberEsNumber,
  formatYmdToEsDate,
} from '../utils/fiberRemovalProgress';

export const FIBER_DIAGRAM_WIDTH = 1080;
export const FIBER_DIAGRAM_HEIGHT = 1350;

interface T2301FiberRemovalDiagramSvgProps {
  state: FiberRemovalState;
  metrics: FiberRemovalMetrics;
  className?: string;
  onSelectLane?: (laneIndex: number) => void;
}

const SANS_FONT =
  "'Plus Jakarta Sans', 'Segoe UI', system-ui, -apple-system, Helvetica, Arial, sans-serif";
const MONO_FONT = "'IBM Plex Mono', 'SFMono-Regular', Consolas, ui-monospace, monospace";

interface BigBagIconProps {
  x: number;
  y: number;
  w: number;
  index: number;
  uid: string;
}

/**
 * Realistic isometric-styled white woven polypropylene FIBC Big-Bag
 * with four orange lifting loops (matching actual Guatire plant bags)
 * and a bulging tied top containing removed fiberglass debris.
 */
function BigBagIcon({ x, y, w, index, uid }: BigBagIconProps) {
  const s = w / 42;
  return (
    <g transform={`translate(${x.toFixed(1)}, ${y.toFixed(1)}) scale(${s.toFixed(4)})`}>
      {/* Soft floor contact shadow */}
      <ellipse cx="21" cy="40.5" rx="16.5" ry="3.2" fill="#0F172A" opacity="0.16" />

      {/* Back two orange lifting loops */}
      <path
        d="M11.5 11.5 C10 4.5, 14.2 3.2, 16.5 9.5"
        fill="none"
        stroke="#C2410C"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <path
        d="M30.5 11.5 C32 4.5, 27.8 3.2, 25.5 9.5"
        fill="none"
        stroke="#C2410C"
        strokeWidth="2.1"
        strokeLinecap="round"
      />

      {/* Bulging white woven bag body */}
      <path
        d="M7.5 13 C6 20, 6 31.5, 8.2 37.5 C9.2 39.6, 32.8 39.6, 33.8 37.5 C36 31.5, 36 20, 34.5 13 C33.5 10.6, 8.5 10.6, 7.5 13 Z"
        fill={`url(#${uid}-bag-body)`}
        stroke="#475569"
        strokeWidth="1.05"
      />

      {/* Subtle vertical corner fold creases for 3D cylindrical/cubic bulk */}
      <path
        d="M12.2 13.8 C11 22, 11.1 30.8, 12.6 38"
        fill="none"
        stroke="#94A3B8"
        strokeWidth="0.65"
        opacity="0.55"
      />
      <path
        d="M29.8 13.8 C31 22, 30.9 30.8, 29.4 38"
        fill="none"
        stroke="#64748B"
        strokeWidth="0.65"
        opacity="0.45"
      />

      {/* Horizontal woven polypropylene highlight band */}
      <path
        d="M7.3 24.5 Q21 26.8 34.7 24.5"
        fill="none"
        stroke="#CBD5E1"
        strokeWidth="0.7"
        opacity="0.75"
      />

      {/* Top filled opening rim & tied fiberglass mound */}
      <ellipse
        cx="21"
        cy="12.2"
        rx="12.8"
        ry="3.8"
        fill="#E2E8F0"
        stroke="#475569"
        strokeWidth="0.95"
      />
      <ellipse
        cx="21"
        cy="12"
        rx="8.6"
        ry="2.5"
        fill={`url(#${uid}-bag-fill)`}
        stroke="#64748B"
        strokeWidth="0.65"
        opacity="0.92"
      />
      {/* Tied neck cinch */}
      <path
        d="M17.5 9.6 Q21 6.8 24.5 9.6 Q22.5 11.4 21 11.4 Q19.5 11.4 17.5 9.6 Z"
        fill="#F8FAFC"
        stroke="#475569"
        strokeWidth="0.75"
      />
      <line x1="18.2" y1="10.1" x2="23.8" y2="10.1" stroke="#EA580C" strokeWidth="1.2" />

      {/* Front two bright orange lifting loops */}
      <path
        d="M7.8 14 C4.6 5.2, 9.8 2.8, 13.4 10.6"
        fill="none"
        stroke="#EA580C"
        strokeWidth="2.3"
        strokeLinecap="round"
      />
      <path
        d="M34.2 14 C37.4 5.2, 32.2 2.8, 28.6 10.6"
        fill="none"
        stroke="#EA580C"
        strokeWidth="2.3"
        strokeLinecap="round"
      />

      {/* Printed stencil index */}
      <text
        x="21"
        y="30.8"
        textAnchor="middle"
        fontFamily={MONO_FONT}
        fontSize="10.5"
        fontWeight="700"
        fill="#0F3D56"
      >
        {index}
      </text>
      <title>{`Big-Bag N.° ${index}`}</title>
    </g>
  );
}

/**
 * Generates an SVG arrow polygon pointing along the vector (dx, dy) with tip at (tx, ty).
 */
function arrowHeadPoints(tx: number, ty: number, dx: number, dy: number, len = 9, halfW = 3.5): string {
  const mag = Math.hypot(dx, dy) || 1;
  const ux = dx / mag;
  const uy = dy / mag;
  const px = -uy;
  const py = ux;
  const bx = tx - ux * len;
  const by = ty - uy * len;
  return `${tx.toFixed(2)},${ty.toFixed(2)} ${(bx + px * halfW).toFixed(2)},${(by + py * halfW).toFixed(2)} ${(bx - px * halfW).toFixed(2)},${(by - py * halfW).toFixed(2)}`;
}

/**
 * Finds the widest contiguous run of active lanes with closely matched percentages
 * so we can render a crisp shared callout plaque (e.g., Franjas 3 y 4 · ~60%).
 */
function findMergedActiveCluster(lanes: FiberLaneMetric[]): FiberLaneMetric[] | null {
  let best: FiberLaneMetric[] = [];
  let current: FiberLaneMetric[] = [];
  for (const lane of lanes) {
    if (lane.pct >= 18) {
      if (current.length === 0 || Math.abs(lane.pct - current[0].pct) <= 4) {
        current.push(lane);
      } else {
        if (current.length > best.length) best = current;
        current = [lane];
      }
    } else {
      if (current.length > best.length) best = current;
      current = [];
    }
  }
  if (current.length > best.length) best = current;
  return best.length >= 2 ? best : null;
}

export const T2301FiberRemovalDiagramSvg = forwardRef<SVGSVGElement, T2301FiberRemovalDiagramSvgProps>(
  function T2301FiberRemovalDiagramSvg({ state, metrics, className, onSelectLane }, ref) {
    const rawId = useId();
    const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, '');

    const isPaper = state.visualTheme === 'plano';
    const isSouthToNorth = state.direction === 'south_to_north';

    // Core canvas geometry (1080 x 1350)
    const cx = 524;
    const cy = 574;
    const rPx = 262;
    const rShellOuter = 276;
    const rFoundOuter = 290;
    const scale = rPx / metrics.radiusM;

    const toSvgX = (xm: number) => cx + xm * scale;
    const toSvgY = (ym: number) => cy - ym * scale;

    const bandLeftX = toSvgX(-metrics.halfBandM);
    const bandRightX = toSvgX(metrics.halfBandM);
    const bandWpx = bandRightX - bandLeftX;
    const laneWpx = bandWpx / metrics.laneCount;
    const isCompactBand = laneWpx < 34;
    const isUltraCompactBand = laneWpx < 17;
    const dateEs = formatYmdToEsDate(state.reportDate);

    // Top-of-circle extension y & dimension levels
    const dimOuterY = 220;
    const dimBandY = 248;
    const laneTagY = 271;
    const dimBottomSubY = 888;
    const dimBottomMainY = bandWpx < 196 ? 913 : 918;

    // Wing label positions
    const leftWingCenterX = 0.5 * (cx - rPx + bandLeftX);
    const rightWingCenterX = 0.5 * (bandRightX + cx + rPx);

    // Shared active cluster plaque (e.g. F3 + F4)
    const mergedCluster = findMergedActiveCluster(metrics.lanes);
    const mergedIndices = new Set(mergedCluster ? mergedCluster.map((l) => l.index) : []);

    // Right-side reference callout anchor (rightmost active lane in cluster or overall)
    const refLane =
      mergedCluster && mergedCluster.length > 0
        ? mergedCluster[mergedCluster.length - 1]
        : metrics.activeLanes.length > 0
          ? metrics.activeLanes[metrics.activeLanes.length - 1]
          : null;

    const frontYM =
      mergedCluster && mergedCluster.length > 0
        ? mergedCluster.reduce((acc, l) => acc + l.yCutM, 0) / mergedCluster.length
        : metrics.primaryFrontYM;
    const frontY = frontYM !== null ? toSvgY(frontYM) : null;
    const frontPastMidM =
      frontYM !== null ? (isSouthToNorth ? frontYM : -frontYM) : null;
    const frontReachM =
      mergedCluster && mergedCluster.length > 0
        ? mergedCluster.reduce((acc, l) => acc + l.reachFromStartMidM, 0) / mergedCluster.length
        : metrics.primaryReachFromStartM;

    // Consolidated horizontal progress bar math (bottom executive summary)
    const barX = 72;
    const barY = 1009;
    const barW = 708;
    const barH = 14;
    const barDoneW = (metrics.totalProgressPct / 100) * barW;
    const barWingsMarkerX = barX + (metrics.wingsDoneSharePct / 100) * barW;
    const barGrayW = Math.max(0, barW - barDoneW);

    // Active cluster bottom bracket
    const clusterStartLane = mergedCluster ? mergedCluster[0] : metrics.activeLanes[0] ?? null;
    const clusterEndLane = mergedCluster
      ? mergedCluster[mergedCluster.length - 1]
      : metrics.activeLanes[metrics.activeLanes.length - 1] ?? null;
    const showBottomClusterBracket =
      clusterStartLane !== null &&
      clusterEndLane !== null &&
      metrics.activeLanes.length < metrics.laneCount &&
      (mergedCluster !== null || metrics.activeLanes.length === 1);

    // Big-bag icon layout (clean 5 + 4 centered rows for 9 bags; up to 12 icons)
    const wholeBags = Math.floor(metrics.bigBagsFilled);
    const hasFractionBag = metrics.bigBagsFilled - wholeBags >= 0.1;
    const displayBagCount = Math.min(wholeBags, 12);
    const overflowBags = Math.max(0, wholeBags - displayBagCount);
    const topRowCount = displayBagCount <= 6 ? displayBagCount : Math.ceil(displayBagCount / 2);
    const botRowCount = displayBagCount > 6 ? displayBagCount - topRowCount : 0;
    const bagW = displayBagCount <= 6 ? 40 : 37;
    const bagGapX = displayBagCount <= 6 ? 6 : 8;
    const bagAreaCenterX = 876;

    const bagCountText = Number.isInteger(metrics.bigBagsFilled)
      ? String(metrics.bigBagsFilled)
      : formatFiberEsNumber(metrics.bigBagsFilled, 2);

    // Helper for wing fill rect bounds
    const wingFillRect = (pct: number, yCutM: number) => {
      if (pct <= 0) return null;
      if (pct >= 100) return { y: cy - rPx - 2, h: 2 * rPx + 4 };
      const yCut = toSvgY(yCutM);
      return isSouthToNorth
        ? { y: yCut, h: cy + rPx + 2 - yCut }
        : { y: cy - rPx - 2, h: yCut - (cy - rPx - 2) };
    };

    const leftFill = wingFillRect(metrics.leftWingPct, metrics.leftWingYCutM);
    const rightFill = wingFillRect(metrics.rightWingPct, metrics.rightWingYCutM);

    // Radial ringwall expansion joints every 22.5 deg
    const ringwallTicks = Array.from({ length: 16 }, (_, idx) => {
      const a = (idx * 2 * Math.PI) / 16;
      return {
        x1: cx + rShellOuter * Math.cos(a),
        y1: cy + rShellOuter * Math.sin(a),
        x2: cx + rFoundOuter * Math.cos(a),
        y2: cy + rFoundOuter * Math.sin(a),
      };
    });

    // Dynamic consolidated-sum legend subline
    const greenBreakdownTitle =
      metrics.activeLanes.length === 0
        ? 'Suma: solo laterales'
        : `Suma: lat. + ${metrics.activeLanesLabel.toLowerCase()}`;

    // Right callout vertical offset so label never collides with midline text
    const frontLabelY =
      frontY !== null
        ? Math.abs(frontY - cy) < 28
          ? isSouthToNorth
            ? cy - 36
            : cy + 44
          : frontY + (isSouthToNorth ? -4 : 12)
        : cy - 36;

    return (
      <svg
        ref={ref}
        viewBox={`0 0 ${FIBER_DIAGRAM_WIDTH} ${FIBER_DIAGRAM_HEIGHT}`}
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label={`Diagrama de avance de remoción de fibra de vidrio del Tanque ${state.tankCode}, avance aproximado ${formatFiberEsNumber(metrics.totalProgressPct, 1)} por ciento y ${bagCountText} ${metrics.bigBagsFilled === 1 ? 'Big-Bag lleno' : 'Big-Bags llenos'}`}
        className={className}
      >
        <defs>
          {/* Sheet backdrop */}
          <radialGradient id={`${uid}-sheet-bg`} cx="50%" cy="38%" r="68%">
            <stop offset="0%" stopColor={isPaper ? '#FFFFFF' : '#F8FAFC'} />
            <stop offset="68%" stopColor={isPaper ? '#FFFFFF' : '#EEF2F6'} />
            <stop offset="100%" stopColor={isPaper ? '#F8FAFC' : '#E2E8F0'} />
          </radialGradient>

          {/* Engineering drafting grid */}
          <pattern id={`${uid}-draft-grid`} width="110" height="110" patternUnits="userSpaceOnUse">
            <path
              d="M 22 0 L 22 110 M 44 0 L 44 110 M 66 0 L 66 110 M 88 0 L 88 110 M 0 22 L 110 22 M 0 44 L 110 44 M 0 66 L 110 66 M 0 88 L 110 88"
              fill="none"
              stroke="#94A3B8"
              strokeWidth="0.5"
              opacity={isPaper ? '0.14' : '0.24'}
            />
            <path
              d="M 110 0 L 0 0 0 110"
              fill="none"
              stroke="#64748B"
              strokeWidth="0.75"
              opacity={isPaper ? '0.22' : '0.32'}
            />
          </pattern>

          {/* Subtle tank exterior drop shadow */}
          <filter id={`${uid}-tank-shadow`} x="-14%" y="-14%" width="128%" height="128%">
            <feDropShadow dx="4" dy="11" stdDeviation="13" floodColor="#0F172A" floodOpacity={isPaper ? '0.12' : '0.22'} />
          </filter>

          {/* Subtle plaque shadow */}
          <filter id={`${uid}-soft-shadow`} x="-15%" y="-15%" width="130%" height="130%">
            <feDropShadow dx="0" dy="2" stdDeviation="2.5" floodColor="#052E16" floodOpacity="0.18" />
          </filter>

          {/* Concrete ringwall bevel gradient */}
          <linearGradient id={`${uid}-concrete`} x1="15%" y1="10%" x2="85%" y2="90%">
            <stop offset="0%" stopColor="#E2E8F0" />
            <stop offset="35%" stopColor="#CBD5E1" />
            <stop offset="70%" stopColor="#B6C2D0" />
            <stop offset="100%" stopColor="#94A3B8" />
          </linearGradient>

          {/* Brushed steel shell metallic bevel */}
          <linearGradient id={`${uid}-steel-shell`} x1="12%" y1="8%" x2="88%" y2="92%">
            <stop offset="0%" stopColor="#334155" />
            <stop offset="22%" stopColor="#CBD5E1" />
            <stop offset="38%" stopColor="#64748B" />
            <stop offset="56%" stopColor="#E2E8F0" />
            <stop offset="74%" stopColor="#475569" />
            <stop offset="100%" stopColor="#1E293B" />
          </linearGradient>

          {/* Inner tank floor clip */}
          <clipPath id={`${uid}-floor-clip`}>
            <circle cx={cx} cy={cy} r={rPx} />
          </clipPath>

          {/* Realistic emerald-sage cleaned steel floor fill */}
          <linearGradient id={`${uid}-green-floor`} x1="12%" y1="8%" x2="88%" y2="92%">
            <stop offset="0%" stopColor="#8FD4A7" />
            <stop offset="48%" stopColor="#65B885" />
            <stop offset="100%" stopColor="#4B9C6B" />
          </linearGradient>

          {/* Staggered API 650 lap-welded steel bottom plates (subtle realism) */}
          <pattern id={`${uid}-steel-plates`} width="56" height="96" patternUnits="userSpaceOnUse">
            <rect width="56" height="96" fill="none" />
            <path
              d="M 0 0 H 56 M 0 48 H 56 M 0 0 V 48 M 28 48 V 96"
              fill="none"
              stroke="#14532D"
              strokeWidth="0.9"
              opacity="0.18"
            />
            <path
              d="M 1 1 H 55 M 1 49 H 55 M 1 1 V 47 M 29 49 V 95"
              fill="none"
              stroke="#ECFDF5"
              strokeWidth="0.7"
              opacity="0.22"
            />
          </pattern>

          {/* Realistic unremoved fiberglass gray base */}
          <linearGradient id={`${uid}-gray-fiber`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#E1E6ED" />
            <stop offset="50%" stopColor="#CFD7E1" />
            <stop offset="100%" stopColor="#BCC7D4" />
          </linearGradient>

          {/* Scored fiberglass laminate grid + fine weave texture */}
          <pattern id={`${uid}-fiber-grid`} width="22.05" height="22.05" patternUnits="userSpaceOnUse">
            <path
              d="M 0 22.05 L 22.05 0 M -5 5 L 5 -5 M 17 27 L 27 17"
              fill="none"
              stroke="#64748B"
              strokeWidth="0.45"
              opacity="0.11"
            />
            <path
              d="M 0 0 L 22.05 22.05 M 17 -5 L 27 5 M -5 17 L 5 27"
              fill="none"
              stroke="#64748B"
              strokeWidth="0.45"
              opacity="0.09"
            />
            <path
              d="M 22.05 0 L 0 0 0 22.05"
              fill="none"
              stroke="#475569"
              strokeWidth="0.75"
              opacity="0.30"
            />
            <path
              d="M 21.3 0.8 L 0.8 0.8 0.8 21.3"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="0.55"
              opacity="0.32"
            />
          </pattern>

          {/* Subtle diagonal weave overlay for progressed central lanes so total stays unified green while 5-lane zones stay legible */}
          <pattern id={`${uid}-green-hatch`} width="12" height="12" patternUnits="userSpaceOnUse">
            <path
              d="M -2 10 L 10 -2 M 2 14 L 14 2"
              fill="none"
              stroke="#064E3B"
              strokeWidth="0.9"
              opacity="0.11"
            />
          </pattern>

          {/* Recessed edge cast shadow at green/gray cut frontier */}
          <clipPath id={`${uid}-bar-clip`}>
            <rect x={barX} y={barY} width={barW} height={barH} rx="3" />
          </clipPath>
          <linearGradient id={`${uid}-cut-shadow-up`} x1="0%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stopColor="#0F172A" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#0F172A" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`${uid}-cut-shadow-down`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#0F172A" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#0F172A" stopOpacity="0" />
          </linearGradient>

          {/* Interior recessed tank wall ambient occlusion */}
          <radialGradient id={`${uid}-inner-ao`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#0F172A" stopOpacity="0" />
            <stop offset="81%" stopColor="#0F172A" stopOpacity="0" />
            <stop offset="93%" stopColor="#0F172A" stopOpacity="0.13" />
            <stop offset="100%" stopColor="#0F172A" stopOpacity="0.40" />
          </radialGradient>

          {/* Subtle top-left daylight depth sheen across floor */}
          <linearGradient id={`${uid}-daylight`} x1="14%" y1="8%" x2="84%" y2="90%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.18" />
            <stop offset="44%" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="100%" stopColor="#0F172A" stopOpacity="0.09" />
          </linearGradient>

          {/* Big-Bag 3D white woven polypropylene shading */}
          <linearGradient id={`${uid}-bag-body`} x1="0%" y1="0%" x2="100%" y2="12%">
            <stop offset="0%" stopColor="#E2E8F0" />
            <stop offset="30%" stopColor="#FFFFFF" />
            <stop offset="68%" stopColor="#F1F5F9" />
            <stop offset="100%" stopColor="#CBD5E1" />
          </linearGradient>

          {/* Realistic fiberglass debris inside Big-Bag top */}
          <linearGradient id={`${uid}-bag-fill`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#94A3B8" />
            <stop offset="50%" stopColor="#CBD5E1" />
            <stop offset="100%" stopColor="#64748B" />
          </linearGradient>
        </defs>

        {/* 1. Sheet Background & Architectural Grid */}
        <rect x="0" y="0" width={FIBER_DIAGRAM_WIDTH} height={FIBER_DIAGRAM_HEIGHT} fill={`url(#${uid}-sheet-bg)`} />
        <rect x="36" y="36" width="1008" height="1278" fill={`url(#${uid}-draft-grid)`} />

        {/* Outer & inner double architectural frame */}
        <rect x="26" y="26" width="1028" height="1298" fill="none" stroke="#0F293A" strokeWidth="2.4" />
        <rect x="34" y="34" width="1012" height="1282" fill="none" stroke="#64748B" strokeWidth="0.7" opacity="0.65" />

        {/* 2. Institutional Executive Header Block */}
        <g>
          <rect
            x="46"
            y="44"
            width="988"
            height="140"
            fill="#FFFFFF"
            fillOpacity={isPaper ? '1' : '0.95'}
            stroke="#CBD5E1"
            strokeWidth="1"
          />
          <line x1="46" y1="184" x2="1034" y2="184" stroke="#0F3D56" strokeWidth="2.4" />
          <line x1="46" y1="187.5" x2="1034" y2="187.5" stroke="#94A3B8" strokeWidth="0.6" />

          {/* Official Company Logo (exact 677:462 aspect ratio) */}
          <image
            href={OFFICIAL_LOGO_DATA_URL}
            x="64"
            y="56"
            width="168"
            height="114.6"
            preserveAspectRatio="xMidYMid meet"
          />
          <line x1="250" y1="58" x2="250" y2="170" stroke="#E2E8F0" strokeWidth="1" />

          {/* Center Title Lockup */}
          <text
            x="552"
            y="76"
            textAnchor="middle"
            fontFamily={SANS_FONT}
            fontSize="10.2"
            fontWeight="700"
            letterSpacing="1.8"
            fill="#0F3D56"
          >
            PLANTA DE DISTRIBUCIÓN Y LLENADO GUATIRE · CONTROL DE OBRA
          </text>
          <text
            x="552"
            y="110"
            textAnchor="middle"
            fontFamily={SANS_FONT}
            fontSize="26"
            fontWeight="800"
            letterSpacing="0.3"
            fill="#0B1F2E"
          >
            AVANCE DE REMOCIÓN DE FIBRA
          </text>
          <text
            x="552"
            y="138"
            textAnchor="middle"
            fontFamily={SANS_FONT}
            fontSize="16.5"
            fontWeight="700"
            fill="#0F3D56"
          >
            Tanque {state.tankCode}  ·  Fondo Circular  ·  Ø = {formatFiberEsNumber(metrics.diameterM, 3)} m
          </text>
          <text
            x="552"
            y="163"
            textAnchor="middle"
            fontFamily={SANS_FONT}
            fontSize="11.2"
            fontWeight="500"
            fill="#475569"
          >
            Revestimiento de fibra de vidrio  ·  Corte: {dateEs}  ·  Medidas aproximadas de referencia
          </text>

          <line x1="856" y1="58" x2="856" y2="170" stroke="#E2E8F0" strokeWidth="1" />

          {/* Precision 8-Point Beveled Compass Rose */}
          <g transform="translate(945, 118)">
            <circle cx="0" cy="0" r="39" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1" />
            <circle cx="0" cy="0" r="34" fill="none" stroke="#94A3B8" strokeWidth="0.6" strokeDasharray="2.5 3" />
            {/* Intercardinal points */}
            <polygon points="0,-24 4.5,-4.5 0,0" transform="rotate(45)" fill="#64748B" />
            <polygon points="0,-24 -4.5,-4.5 0,0" transform="rotate(45)" fill="#CBD5E1" />
            <polygon points="0,-24 4.5,-4.5 0,0" transform="rotate(135)" fill="#64748B" />
            <polygon points="0,-24 -4.5,-4.5 0,0" transform="rotate(135)" fill="#CBD5E1" />
            <polygon points="0,-24 4.5,-4.5 0,0" transform="rotate(225)" fill="#64748B" />
            <polygon points="0,-24 -4.5,-4.5 0,0" transform="rotate(225)" fill="#CBD5E1" />
            <polygon points="0,-24 4.5,-4.5 0,0" transform="rotate(315)" fill="#64748B" />
            <polygon points="0,-24 -4.5,-4.5 0,0" transform="rotate(315)" fill="#CBD5E1" />
            {/* Cardinal points (North highlighted) */}
            <polygon points="0,-36 7.5,-7.5 0,0" fill="#0F293A" />
            <polygon points="0,-36 -7.5,-7.5 0,0" fill="#E2E8F0" stroke="#0F293A" strokeWidth="0.6" />
            <polygon points="0,36 7.5,7.5 0,0" fill="#334155" />
            <polygon points="0,36 -7.5,7.5 0,0" fill="#E2E8F0" stroke="#334155" strokeWidth="0.6" />
            <polygon points="36,0 7.5,-7.5 0,0" fill="#334155" />
            <polygon points="36,0 7.5,7.5 0,0" fill="#E2E8F0" stroke="#334155" strokeWidth="0.6" />
            <polygon points="-36,0 -7.5,-7.5 0,0" fill="#E2E8F0" stroke="#334155" strokeWidth="0.6" />
            <polygon points="-36,0 -7.5,7.5 0,0" fill="#334155" />
            {/* Center steel pin */}
            <circle cx="0" cy="0" r="3.4" fill="#94A3B8" stroke="#0F293A" strokeWidth="0.9" />
            <text
              x="0"
              y="-44"
              textAnchor="middle"
              fontFamily={SANS_FONT}
              fontSize="13.5"
              fontWeight="800"
              fill="#0F293A"
            >
              N
            </text>
            <text x="0" y="51" textAnchor="middle" fontFamily={SANS_FONT} fontSize="8.8" fontWeight="700" fill="#64748B">
              S
            </text>
            <text x="48" y="3" textAnchor="middle" fontFamily={SANS_FONT} fontSize="8.8" fontWeight="700" fill="#64748B">
              E
            </text>
            <text x="-48" y="3" textAnchor="middle" fontFamily={SANS_FONT} fontSize="8.8" fontWeight="700" fill="#64748B">
              O
            </text>
          </g>
        </g>

        {/* 3. Top & Bottom CAD Dimension Lines (Extension Lines) */}
        <g stroke="#334155" strokeWidth="0.95" opacity="0.85">
          {/* Outer diameter extension lines */}
          <line x1={cx - rShellOuter} y1={dimOuterY - 7} x2={cx - rShellOuter} y2={cy - 10} />
          <line x1={cx + rShellOuter} y1={dimOuterY - 7} x2={cx + rShellOuter} y2={cy - 10} />
          {/* 14 m central band top extension lines */}
          <line x1={bandLeftX} y1={dimBandY - 7} x2={bandLeftX} y2={cy - rPx - 2} />
          <line x1={bandRightX} y1={dimBandY - 7} x2={bandRightX} y2={cy - rPx - 2} />
          {/* 14 m central band bottom extension lines */}
          <line x1={bandLeftX} y1={cy + rPx + 2} x2={bandLeftX} y2={dimBottomMainY + 7} />
          <line x1={bandRightX} y1={cy + rPx + 2} x2={bandRightX} y2={dimBottomMainY + 7} />
        </g>

        {/* Outer Diameter Dimension Bar */}
        <g>
          <line
            x1={cx - rShellOuter + 6}
            y1={dimOuterY}
            x2={cx + rShellOuter - 6}
            y2={dimOuterY}
            stroke="#0F293A"
            strokeWidth="1.35"
          />
          <polygon points={arrowHeadPoints(cx - rShellOuter, dimOuterY, -1, 0, 10, 3.8)} fill="#0F293A" />
          <polygon points={arrowHeadPoints(cx + rShellOuter, dimOuterY, 1, 0, 10, 3.8)} fill="#0F293A" />
          <rect x={cx - 94} y={dimOuterY - 12} width="188" height="22" rx="3" fill={isPaper ? '#FFFFFF' : '#F4F6F9'} />
          <text
            x={cx}
            y={dimOuterY + 4}
            textAnchor="middle"
            fontFamily={MONO_FONT}
            fontSize="14.5"
            fontWeight="700"
            fill="#0F293A"
          >
            Ø = {formatFiberEsNumber(metrics.diameterM, 3)} m
          </text>
        </g>

        {/* Central Band Width Dimension Bar */}
        <g>
          <line
            x1={bandLeftX + 6}
            y1={dimBandY}
            x2={bandRightX - 6}
            y2={dimBandY}
            stroke="#0F3D56"
            strokeWidth="1.25"
          />
          <polygon points={arrowHeadPoints(bandLeftX, dimBandY, -1, 0, Math.min(8.5, Math.max(5, bandWpx * 0.14)), 3.2)} fill="#0F3D56" />
          <polygon points={arrowHeadPoints(bandRightX, dimBandY, 1, 0, Math.min(8.5, Math.max(5, bandWpx * 0.14)), 3.2)} fill="#0F3D56" />
          {bandWpx >= 82 ? (
            <>
              <rect
                x={cx - (isCompactBand ? 32 : 46)}
                y={dimBandY - 9}
                width={isCompactBand ? 64 : 92}
                height="17"
                rx="2"
                fill={isPaper ? '#FFFFFF' : '#F4F6F9'}
              />
              <text
                x={cx}
                y={dimBandY + 3.8}
                textAnchor="middle"
                fontFamily={MONO_FONT}
                fontSize={isCompactBand ? '11.2' : '12.2'}
                fontWeight="700"
                fill="#0F3D56"
              >
                {formatFiberEsNumber(metrics.centerBandWidthM, 2)} m
              </text>
            </>
          ) : (
            <text
              x={bandRightX + 8}
              y={dimBandY + 3.8}
              fontFamily={MONO_FONT}
              fontSize="10.8"
              fontWeight="700"
              fill="#0F3D56"
            >
              {formatFiberEsNumber(metrics.centerBandWidthM, 2)} m
            </text>
          )}
        </g>

        {/* 5 Equal Lane Top Index Markers (1..5) + Sub-Width Ticks */}
        <g>
          {isCompactBand && (
            <text
              x={cx}
              y={laneTagY - 3.5}
              textAnchor="middle"
              fontFamily={MONO_FONT}
              fontSize="8.3"
              fontWeight="600"
              fill="#475569"
            >
              {metrics.laneCount} × {formatFiberEsNumber(metrics.laneWidthM, 2)} m c/u
            </text>
          )}
          {metrics.lanes.map((lane) => {
            const x1 = toSvgX(lane.x1M);
            const x2 = toSvgX(lane.x2M);
            const xm = 0.5 * (x1 + x2);
            const isActive = lane.pct > 0;
            const badgeW = isCompactBand ? Math.min(16, Math.max(11.5, laneWpx - 5)) : 19;
            return (
              <g key={`top-lane-${lane.index}`}>
                {/* Tiny divider tick down toward ringwall */}
                <line
                  x1={x1}
                  y1={laneTagY - (isCompactBand ? 1 : 12)}
                  x2={x1}
                  y2={laneTagY + 12}
                  stroke="#64748B"
                  strokeWidth="0.7"
                  opacity="0.7"
                />
                {lane.index === metrics.laneCount && (
                  <line
                    x1={x2}
                    y1={laneTagY - (isCompactBand ? 1 : 12)}
                    x2={x2}
                    y2={laneTagY + 12}
                    stroke="#64748B"
                    strokeWidth="0.7"
                    opacity="0.7"
                  />
                )}
                {/* Sub-width label per lane when wide enough */}
                {!isCompactBand && (
                  <text
                    x={xm}
                    y={laneTagY - 3}
                    textAnchor="middle"
                    fontFamily={MONO_FONT}
                    fontSize="8.1"
                    fontWeight="600"
                    fill={isActive ? '#065F46' : '#475569'}
                  >
                    {formatFiberEsNumber(lane.widthM, 2)} m
                  </text>
                )}
                {/* Numbered square index marker */}
                <rect
                  x={xm - badgeW / 2}
                  y={laneTagY + 1}
                  width={badgeW}
                  height="16.5"
                  rx="2.8"
                  fill={isActive ? '#65B885' : '#FFFFFF'}
                  stroke={isActive ? '#064E3B' : '#64748B'}
                  strokeWidth={isActive ? '1.3' : '0.9'}
                />
                <text
                  x={xm}
                  y={laneTagY + 12.6}
                  textAnchor="middle"
                  fontFamily={MONO_FONT}
                  fontSize={isCompactBand ? (isUltraCompactBand ? '8.4' : '9.6') : '10.5'}
                  fontWeight="700"
                  fill={isActive ? '#052E16' : '#1E293B'}
                >
                  {lane.index}
                </text>
              </g>
            );
          })}
        </g>

        {/* 4. Hero Top-Down Cylindrical Tank Plan */}
        <g filter={`url(#${uid}-tank-shadow)`}>
          {/* Exterior concrete foundation ringwall */}
          <circle
            cx={cx}
            cy={cy}
            r={rFoundOuter}
            fill={`url(#${uid}-concrete)`}
            stroke="#64748B"
            strokeWidth="1.2"
          />
          {ringwallTicks.map((tk, i) => (
            <line
              key={`rw-${i}`}
              x1={tk.x1}
              y1={tk.y1}
              x2={tk.x2}
              y2={tk.y2}
              stroke="#475569"
              strokeWidth="0.7"
              opacity="0.4"
            />
          ))}

          {/* Metallic brushed steel shell cylinder wall */}
          <circle
            cx={cx}
            cy={cy}
            r={rShellOuter}
            fill={`url(#${uid}-steel-shell)`}
            stroke="#0F172A"
            strokeWidth="1.9"
          />
          {/* Top-angle / wind-girder specular highlight ring */}
          <circle
            cx={cx}
            cy={cy}
            r={rPx + 7}
            fill="none"
            stroke="#F8FAFC"
            strokeWidth="1"
            opacity="0.52"
          />
        </g>

        {/* Interior Tank Floor Clipped to Exact Inner Radius */}
        <g clipPath={`url(#${uid}-floor-clip)`}>
          {/* Base gray fiberglass covering entire interior circle */}
          <rect x={cx - rPx} y={cy - rPx} width={2 * rPx} height={2 * rPx} fill={`url(#${uid}-gray-fiber)`} />
          <rect x={cx - rPx} y={cy - rPx} width={2 * rPx} height={2 * rPx} fill={`url(#${uid}-fiber-grid)`} />

          {/* Left Green Wing (West — Listo / Completado) */}
          {leftFill && (
            <g>
              <rect
                x={cx - rPx - 2}
                y={leftFill.y}
                width={bandLeftX - (cx - rPx - 2)}
                height={leftFill.h}
                fill={`url(#${uid}-green-floor)`}
              />
              <rect
                x={cx - rPx - 2}
                y={leftFill.y}
                width={bandLeftX - (cx - rPx - 2)}
                height={leftFill.h}
                fill={`url(#${uid}-steel-plates)`}
              />
            </g>
          )}

          {/* Right Green Wing (East — Listo / Completado) */}
          {rightFill && (
            <g>
              <rect
                x={bandRightX}
                y={rightFill.y}
                width={cx + rPx + 2 - bandRightX}
                height={rightFill.h}
                fill={`url(#${uid}-green-floor)`}
              />
              <rect
                x={bandRightX}
                y={rightFill.y}
                width={cx + rPx + 2 - bandRightX}
                height={rightFill.h}
                fill={`url(#${uid}-steel-plates)`}
              />
            </g>
          )}

          {/* Soft vertical bevel contrast along the central strip edges */}
          <rect
            x={bandLeftX}
            y={cy - rPx}
            width={isCompactBand ? '2.5' : '4.5'}
            height={2 * rPx}
            fill="#0F172A"
            opacity="0.09"
          />
          <rect
            x={bandRightX - (isCompactBand ? 2.5 : 4.5)}
            y={cy - rPx}
            width={isCompactBand ? '2.5' : '4.5'}
            height={2 * rPx}
            fill="#0F172A"
            opacity="0.09"
          />

          {/* 5 Equal Central Lanes — Unified Green Progress Fill & Interactive Hit Areas */}
          {metrics.lanes.map((lane) => {
            const x1 = toSvgX(lane.x1M);
            const x2 = toSvgX(lane.x2M);
            const w = x2 - x1;
            const yCut = toSvgY(lane.yCutM);
            const fillTop = isSouthToNorth ? yCut : cy - rPx - 2;
            const fillH = isSouthToNorth
              ? cy + rPx + 2 - yCut
              : yCut - (cy - rPx - 2);

            return (
              <g
                key={`lane-body-${lane.index}`}
                className={onSelectLane ? 'cursor-pointer' : undefined}
                onClick={onSelectLane ? () => onSelectLane(lane.index - 1) : undefined}
              >
                {lane.pct > 0 && (
                  <>
                    <rect
                      x={x1}
                      y={fillTop}
                      width={w}
                      height={Math.max(0, fillH)}
                      fill={`url(#${uid}-green-floor)`}
                    />
                    <rect
                      x={x1}
                      y={fillTop}
                      width={w}
                      height={Math.max(0, fillH)}
                      fill={`url(#${uid}-steel-plates)`}
                    />
                    <rect
                      x={x1}
                      y={fillTop}
                      width={w}
                      height={Math.max(0, fillH)}
                      fill={`url(#${uid}-green-hatch)`}
                    />
                  </>
                )}

                {/* Cut-front recessed thickness shadow + crisp bevel line */}
                {lane.pct > 0 && lane.pct < 100 && (
                  <>
                    {isSouthToNorth ? (
                      <rect
                        x={x1}
                        y={yCut - 9}
                        width={w}
                        height="9"
                        fill={`url(#${uid}-cut-shadow-up)`}
                      />
                    ) : (
                      <rect
                        x={x1}
                        y={yCut}
                        width={w}
                        height="9"
                        fill={`url(#${uid}-cut-shadow-down)`}
                      />
                    )}
                    <line
                      x1={x1}
                      y1={yCut}
                      x2={x2}
                      y2={yCut}
                      stroke="#064E3B"
                      strokeWidth="2.4"
                    />
                    <line
                      x1={x1}
                      y1={yCut + (isSouthToNorth ? 1.8 : -1.8)}
                      x2={x2}
                      y2={yCut + (isSouthToNorth ? 1.8 : -1.8)}
                      stroke="#D1FAE5"
                      strokeWidth="1"
                      opacity="0.88"
                    />
                  </>
                )}

                {/* Transparent hover/click target for the full lane */}
                {onSelectLane && (
                  <rect x={x1} y={cy - rPx} width={w} height={2 * rPx} fill="transparent">
                    <title>{`Parte ${lane.index} (${formatFiberEsNumber(lane.widthM, 2)} m) · ${formatFiberEsNumber(lane.pct, 0)}% · ${formatFiberEsNumber(lane.doneAreaM2, 2)} m²`}</title>
                  </rect>
                )}
              </g>
            );
          })}

          {/* Optional 22 Internal Roof Support Columns (API 650 1 + 7 + 14) */}
          {state.showColumns && (
            <g>
              {metrics.columnsM.map((col, idx) => {
                const px = toSvgX(col.x);
                const py = toSvgY(col.y);
                return (
                  <g key={`col-${idx}`}>
                    <circle cx={px + 1} cy={py + 1.4} r="5.2" fill="#0F172A" opacity="0.22" />
                    <circle cx={px} cy={py} r="4.8" fill="#E2E8F0" stroke="#0F293A" strokeWidth="1.2" />
                    <circle cx={px} cy={py} r="1.8" fill="#334155" />
                  </g>
                );
              })}
            </g>
          )}

          {/* Crisp vertical division lines inside the 14 m central strip */}
          {metrics.lanes.slice(1).map((lane) => {
            const x = toSvgX(lane.x1M);
            return (
              <line
                key={`div-${lane.index}`}
                x1={x}
                y1={cy - rPx}
                x2={x}
                y2={cy + rPx}
                stroke="#1E293B"
                strokeWidth="1.15"
                opacity="0.78"
              />
            );
          })}

          {/* Major vertical boundary borders of the 14 m strip */}
          <line x1={bandLeftX} y1={cy - rPx} x2={bandLeftX} y2={cy + rPx} stroke="#0F293A" strokeWidth="2.3" />
          <line x1={bandRightX} y1={cy - rPx} x2={bandRightX} y2={cy + rPx} stroke="#0F293A" strokeWidth="2.3" />

          {/* Horizontal Midline Axis (Mitad del círculo — 50%) */}
          <line
            x1={cx - rPx}
            y1={cy}
            x2={cx + rPx}
            y2={cy}
            stroke="#0F293A"
            strokeWidth="1.15"
            strokeDasharray="6 4.5"
            opacity="0.72"
          />

          {/* Subtle Interior Wall Ambient Occlusion & Directional Daylight Realism */}
          <circle cx={cx} cy={cy} r={rPx} fill={`url(#${uid}-daylight)`} pointerEvents="none" />
          <circle cx={cx} cy={cy} r={rPx} fill={`url(#${uid}-inner-ao)`} pointerEvents="none" />

          {/* Center Crosshair Reticle (+) at (0, 0) */}
          <g pointerEvents="none">
            <circle cx={cx} cy={cy} r="5.5" fill="none" stroke="#FFFFFF" strokeWidth="2.4" opacity="0.65" />
            <line x1={cx - 12} y1={cy} x2={cx + 12} y2={cy} stroke="#FFFFFF" strokeWidth="3.2" opacity="0.65" />
            <line x1={cx} y1={cy - 12} x2={cx} y2={cy + 12} stroke="#FFFFFF" strokeWidth="3.2" opacity="0.65" />
            <circle cx={cx} cy={cy} r="5.5" fill="none" stroke="#0F293A" strokeWidth="1.25" />
            <line x1={cx - 12} y1={cy} x2={cx + 12} y2={cy} stroke="#0F293A" strokeWidth="1.75" />
            <line x1={cx} y1={cy - 12} x2={cx} y2={cy + 12} stroke="#0F293A" strokeWidth="1.75" />
          </g>

          {/* Left & Right Wing Typography */}
          {[
            { x: leftWingCenterX, pct: metrics.leftWingPct, area: metrics.leftWingDoneM2, share: metrics.leftWingSharePct },
            { x: rightWingCenterX, pct: metrics.rightWingPct, area: metrics.rightWingDoneM2, share: metrics.rightWingSharePct },
          ].map((wing, idx) => (
            <g key={`wing-txt-${idx}`} pointerEvents="none">
              <text
                x={wing.x}
                y={cy - 30}
                textAnchor="middle"
                fontFamily={SANS_FONT}
                fontSize="20"
                fontWeight="800"
                letterSpacing="0.8"
                fill={wing.pct >= 50 ? '#052E16' : '#1E293B'}
              >
                {wing.pct >= 99.5 ? 'LISTO' : `${formatFiberEsNumber(wing.pct, 0)}%`}
              </text>
              <text
                x={wing.x}
                y={cy - 11}
                textAnchor="middle"
                fontFamily={SANS_FONT}
                fontSize="11.8"
                fontWeight="700"
                letterSpacing="0.4"
                fill={wing.pct >= 50 ? '#064E3B' : '#334155'}
              >
                {wing.pct >= 99.5 ? '(COMPLETADO)' : '(EN AVANCE)'}
              </text>
              <text
                x={wing.x}
                y={cy + 21}
                textAnchor="middle"
                fontFamily={MONO_FONT}
                fontSize="11"
                fontWeight="700"
                fill={wing.pct >= 50 ? '#064E3B' : '#334155'}
              >
                {formatFiberEsNumber(wing.area, 1)} m²
              </text>
              <text
                x={wing.x}
                y={cy + 36}
                textAnchor="middle"
                fontFamily={MONO_FONT}
                fontSize="9.8"
                fontWeight="600"
                fill={wing.pct >= 50 ? '#14532D' : '#475569'}
                opacity="0.9"
              >
                {formatFiberEsNumber(wing.share, 1)}% del fondo
              </text>
            </g>
          ))}

          {/* Per-Lane Clean Interior Labels */}
          {metrics.lanes.map((lane) => {
            const xm = toSvgX(lane.xMidM);
            const hMidPx = (lane.chordMidM / 2) * scale;
            const yTop = cy - hMidPx;
            const yBot = cy + hMidPx;
            const yCut = toSvgY(lane.yCutM);
            const inMerged = mergedIndices.has(lane.index);

            const doneTop = isSouthToNorth ? yCut : yTop;
            const doneBot = isSouthToNorth ? yBot : yCut;
            const doneH = Math.max(0, doneBot - doneTop);

            const grayTop = isSouthToNorth ? yTop : yCut;
            const grayBot = isSouthToNorth ? yCut : yBot;
            const grayH = Math.max(0, grayBot - grayTop);

            // Top-of-lane subtle index tag
            const tagY = Math.max(yTop + 26, 344);
            const tagIsOnGreen = !isSouthToNorth && lane.pct > 15;

            // Percentage badge right inside active front (avoids center crosshair)
            const frontBadgeY = isSouthToNorth
              ? Math.min(doneTop + 26, doneBot - 14)
              : Math.max(doneBot - 18, doneTop + 22);
            const avoidCrosshair =
              lane.index === 3 && Math.abs(frontBadgeY - cy) < 18;
            const safeFrontBadgeY = avoidCrosshair
              ? isSouthToNorth
                ? cy + 28
                : cy - 22
              : frontBadgeY;

            return (
              <g key={`lane-labels-${lane.index}`} pointerEvents="none">
                {/* Upper lane code */}
                {!isUltraCompactBand && (
                  <text
                    x={xm}
                    y={tagY}
                    textAnchor="middle"
                    fontFamily={MONO_FONT}
                    fontSize={isCompactBand ? '8.6' : '10.5'}
                    fontWeight="700"
                    fill={tagIsOnGreen ? '#052E16' : '#334155'}
                    opacity="0.9"
                  >
                    F{lane.index}
                  </text>
                )}

                {/* Pending gray lane readout */}
                {lane.pct <= 0.1 && !isUltraCompactBand && (
                  <>
                    <text
                      x={xm}
                      y={cy + 98}
                      textAnchor="middle"
                      fontFamily={isCompactBand ? MONO_FONT : SANS_FONT}
                      fontSize={isCompactBand ? '7.8' : '9.2'}
                      fontWeight="600"
                      fill="#475569"
                    >
                      {isCompactBand ? '0%' : 'Pend.'}
                    </text>
                    <text
                      x={xm}
                      y={cy + (isCompactBand ? 110 : 112)}
                      textAnchor="middle"
                      fontFamily={MONO_FONT}
                      fontSize={isCompactBand ? '7.1' : '8.6'}
                      fontWeight="600"
                      fill="#334155"
                    >
                      {formatFiberEsNumber(lane.fullAreaM2, 1)}
                    </text>
                    <text
                      x={xm}
                      y={cy + (isCompactBand ? 119 : 123)}
                      textAnchor="middle"
                      fontFamily={MONO_FONT}
                      fontSize={isCompactBand ? '6.5' : '7.6'}
                      fill="#64748B"
                    >
                      m²
                    </text>
                  </>
                )}

                {/* Partially pending gray portion readout */}
                {lane.pct > 0.1 && lane.pct < 99.5 && !isUltraCompactBand && grayH >= 78 && (
                  <>
                    <text
                      x={xm}
                      y={0.5 * (Math.max(grayTop, isSouthToNorth ? tagY + 14 : grayTop) + grayBot) - 4}
                      textAnchor="middle"
                      fontFamily={MONO_FONT}
                      fontSize={isCompactBand ? '7.9' : '9.8'}
                      fontWeight="700"
                      fill="#334155"
                    >
                      {formatFiberEsNumber(100 - lane.pct, 0)}%
                    </text>
                    {!isCompactBand && (
                      <text
                        x={xm}
                        y={0.5 * (Math.max(grayTop, isSouthToNorth ? tagY + 14 : grayTop) + grayBot) + 8}
                        textAnchor="middle"
                        fontFamily={SANS_FONT}
                        fontSize="8.2"
                        fontWeight="500"
                        fill="#475569"
                      >
                        pend.
                      </text>
                    )}
                    <text
                      x={xm}
                      y={0.5 * (Math.max(grayTop, isSouthToNorth ? tagY + 14 : grayTop) + grayBot) + (isCompactBand ? 7 : 20)}
                      textAnchor="middle"
                      fontFamily={MONO_FONT}
                      fontSize={isCompactBand ? '6.9' : '7.9'}
                      fill="#475569"
                    >
                      {formatFiberEsNumber(lane.pendingAreaM2, 1)}
                      {isCompactBand ? '' : ' m²'}
                    </text>
                    {isCompactBand && (
                      <text
                        x={xm}
                        y={0.5 * (Math.max(grayTop, isSouthToNorth ? tagY + 14 : grayTop) + grayBot) + 15.5}
                        textAnchor="middle"
                        fontFamily={MONO_FONT}
                        fontSize="6.3"
                        fill="#64748B"
                      >
                        m²
                      </text>
                    )}
                  </>
                )}

                {/* Active green readout near frontier */}
                {lane.pct > 0.1 && !isUltraCompactBand && doneH >= 38 && (
                  <text
                    x={xm}
                    y={safeFrontBadgeY}
                    textAnchor="middle"
                    fontFamily={MONO_FONT}
                    fontSize={isCompactBand ? (lane.pct >= 100 ? '7.3' : '8.4') : '12.2'}
                    fontWeight="800"
                    fill="#052E16"
                  >
                    {formatFiberEsNumber(lane.pct, 0)}%
                  </text>
                )}

                {/* Bottom/far-end area readout on completed green lane */}
                {lane.pct > 0.1 && !isUltraCompactBand && doneH >= 90 && (
                  <>
                    <text
                      x={xm}
                      y={isSouthToNorth ? yBot - (isCompactBand ? 27 : 22) : yTop + (isCompactBand ? 41 : 44)}
                      textAnchor="middle"
                      fontFamily={MONO_FONT}
                      fontSize={isCompactBand ? '6.9' : '8.3'}
                      fontWeight="700"
                      fill="#064E3B"
                    >
                      {formatFiberEsNumber(lane.doneAreaM2, 1)}
                      {isCompactBand ? '' : ' m²'}
                    </text>
                    {isCompactBand && (
                      <text
                        x={xm}
                        y={isSouthToNorth ? yBot - 18.5 : yTop + 49.5}
                        textAnchor="middle"
                        fontFamily={MONO_FONT}
                        fontSize="6.2"
                        fontWeight="600"
                        fill="#065F46"
                      >
                        m²
                      </text>
                    )}
                  </>
                )}

                {/* Individual mid-lane area when NOT in a merged plaque */}
                {lane.pct > 0.1 && !inMerged && !isCompactBand && doneH >= 150 && (
                  <text
                    x={xm}
                    y={0.5 * (doneTop + doneBot) + (lane.index === 3 ? 34 : 4)}
                    textAnchor="middle"
                    fontFamily={SANS_FONT}
                    fontSize="8.4"
                    fontWeight="700"
                    fill="#064E3B"
                  >
                    Avance
                  </text>
                )}
              </g>
            );
          })}

          {/* Crisp Merged Callout Plaque Spanning Contiguous Active Lanes (e.g., F3 y F4) */}
          {mergedCluster && (() => {
            const first = mergedCluster[0];
            const last = mergedCluster[mergedCluster.length - 1];
            const leftX = toSvgX(first.x1M);
            const rightX = toSvgX(last.x2M);
            const midX = 0.5 * (leftX + rightX);
            const spanW = rightX - leftX;
            if (spanW < 38) return null;

            const isCompactPlaque = spanW < 74;
            const avgYCut =
              mergedCluster.reduce((acc, l) => acc + l.yCutM, 0) / mergedCluster.length;
            const yCut = toSvgY(avgYCut);
            const plaqueW = isCompactPlaque ? spanW - 4 : Math.min(spanW - 8, 128);
            const plaqueH = isCompactPlaque ? 54 : 78;
            // Position cleanly below crosshair for south_to_north, above for north_to_south
            const plaqueY = isSouthToNorth
              ? Math.max(cy + 82, Math.min(cy + rPx - plaqueH - 42, 0.5 * (Math.max(yCut, cy + 18) + cy + rPx - 28) - plaqueH / 2))
              : Math.min(cy - 82 - plaqueH, Math.max(cy - rPx + 50, 0.5 * (Math.min(yCut, cy - 18) + cy - rPx + 28) - plaqueH / 2));

            // Ensure plaque actually fits inside the progressed green section
            const fitsInDone = isSouthToNorth
              ? plaqueY > yCut + 34 && plaqueY + plaqueH < cy + rPx - 28
              : plaqueY + plaqueH < yCut - 28 && plaqueY > cy - rPx + 42;

            if (!fitsInDone) return null;

            const combinedArea = mergedCluster.reduce((acc, l) => acc + l.doneAreaM2, 0);
            const combinedFull = mergedCluster.reduce((acc, l) => acc + l.fullAreaM2, 0);
            const combinedPct = combinedFull > 0 ? (combinedArea / combinedFull) * 100 : 0;
            const titleText =
              isCompactPlaque
                ? `F${first.index}–F${last.index}`
                : mergedCluster.length === 2
                  ? `F${first.index} Y F${last.index}`
                  : `F${first.index}–F${last.index}`;

            return (
              <g filter={`url(#${uid}-soft-shadow)`} pointerEvents="none">
                <rect
                  x={midX - plaqueW / 2}
                  y={plaqueY}
                  width={plaqueW}
                  height={plaqueH}
                  rx={isCompactPlaque ? '4.5' : '6'}
                  fill="#ECFDF5"
                  fillOpacity="0.95"
                  stroke="#047857"
                  strokeWidth={isCompactPlaque ? '1.05' : '1.25'}
                />
                <text
                  x={midX}
                  y={plaqueY + (isCompactPlaque ? 14 : 18)}
                  textAnchor="middle"
                  fontFamily={SANS_FONT}
                  fontSize={isCompactPlaque ? '7.5' : '9.2'}
                  fontWeight="800"
                  letterSpacing={isCompactPlaque ? '0.4' : '0.8'}
                  fill="#065F46"
                >
                  {titleText}
                </text>
                <text
                  x={midX}
                  y={plaqueY + (isCompactPlaque ? 30.5 : 42)}
                  textAnchor="middle"
                  fontFamily={MONO_FONT}
                  fontSize={isCompactPlaque ? (combinedPct >= 99.5 ? '9.8' : '11.4') : '19.5'}
                  fontWeight="800"
                  fill="#052E16"
                >
                  ~{formatFiberEsNumber(combinedPct, 0)}%
                </text>
                <text
                  x={midX}
                  y={plaqueY + (isCompactPlaque ? 43.5 : 57)}
                  textAnchor="middle"
                  fontFamily={MONO_FONT}
                  fontSize={isCompactPlaque ? '7.0' : '10'}
                  fontWeight="700"
                  fill="#064E3B"
                >
                  {formatFiberEsNumber(combinedArea, 1)} m²
                </text>
                {!isCompactPlaque && (
                  <text
                    x={midX}
                    y={plaqueY + 69}
                    textAnchor="middle"
                    fontFamily={MONO_FONT}
                    fontSize="8"
                    fill="#065F46"
                  >
                    de {formatFiberEsNumber(combinedFull, 1)} m²
                  </text>
                )}
              </g>
            );
          })()}
        </g>

        {/* Crisp inner steel shell edge over floor AO */}
        <circle cx={cx} cy={cy} r={rPx} fill="none" stroke="#0F172A" strokeWidth="1.9" />

        {/* 5. Left & Right External Axis & Cut-Front Reach Callouts */}
        {/* Left subtle horizontal midline tick */}
        <g opacity="0.8">
          <line
            x1={cx - rFoundOuter - 38}
            y1={cy}
            x2={cx - rFoundOuter - 4}
            y2={cy}
            stroke="#334155"
            strokeWidth="1"
            strokeDasharray="4 3"
          />
          <text
            x={cx - rFoundOuter - 46}
            y={cy - 3}
            textAnchor="end"
            fontFamily={SANS_FONT}
            fontSize="10.2"
            fontWeight="700"
            fill="#334155"
          >
            Mitad (50%)
          </text>
          <text
            x={cx - rFoundOuter - 46}
            y={cy + 11}
            textAnchor="end"
            fontFamily={MONO_FONT}
            fontSize="9"
            fill="#64748B"
          >
            R = {formatFiberEsNumber(metrics.radiusM, 2)} m
          </text>
        </g>

        {/* Right-side horizontal midline & green frontier vertical reach indicator */}
        {state.showMidlineCallout && (
          <g>
            <line
              x1={cx + rFoundOuter + 4}
              y1={cy}
              x2="862"
              y2={cy}
              stroke="#334155"
              strokeWidth="1"
              strokeDasharray="4 3"
            />
            <text
              x="868"
              y={frontY !== null && !isSouthToNorth && Math.abs(frontY - cy) < 28 ? cy - 6 : cy + 3.5}
              fontFamily={SANS_FONT}
              fontSize="10.2"
              fontWeight="700"
              fill="#334155"
            >
              Mitad (50%)
            </text>
            <text
              x="868"
              y={frontY !== null && !isSouthToNorth && Math.abs(frontY - cy) < 28 ? cy + 7 : cy + 16.5}
              fontFamily={SANS_FONT}
              fontSize="8.8"
              fill="#64748B"
            >
              Eje horizontal E–O
            </text>

            {refLane && frontY !== null && frontPastMidM !== null && frontReachM !== null && refLane.pct > 0 && refLane.pct < 100 && (
              <g>
                {/* Guide line from top edge of rightmost active lane out to vertical span */}
                <line
                  x1={toSvgX(refLane.x2M)}
                  y1={frontY}
                  x2="862"
                  y2={frontY}
                  stroke="#047857"
                  strokeWidth="1.2"
                  strokeDasharray="4.5 3"
                  opacity="0.9"
                />
                <circle
                  cx={toSvgX(refLane.x2M)}
                  cy={frontY}
                  r="3.2"
                  fill="#65B885"
                  stroke="#064E3B"
                  strokeWidth="1.2"
                />

                {/* Vertical span arrow between midline and green front */}
                {Math.abs(frontY - cy) >= 14 && (
                  <>
                    <line
                      x1="848"
                      y1={Math.min(frontY, cy) + 4}
                      x2="848"
                      y2={Math.max(frontY, cy) - 4}
                      stroke="#065F46"
                      strokeWidth="1.35"
                    />
                    <polygon
                      points={arrowHeadPoints(848, Math.min(frontY, cy), 0, -1, 6.5, 2.7)}
                      fill="#065F46"
                    />
                    <polygon
                      points={arrowHeadPoints(848, Math.max(frontY, cy), 0, 1, 6.5, 2.7)}
                      fill="#065F46"
                    />
                  </>
                )}

                {/* Callout text */}
                <text
                  x="868"
                  y={frontLabelY}
                  fontFamily={SANS_FONT}
                  fontSize="10.8"
                  fontWeight="800"
                  fill="#052E16"
                >
                  Frente {mergedCluster ? `F${mergedCluster[0].index}–F${mergedCluster[mergedCluster.length - 1].index}` : `F${refLane.index}`} (~{formatFiberEsNumber(mergedCluster ? mergedCluster.reduce((a, l) => a + l.doneAreaM2, 0) / mergedCluster.reduce((a, l) => a + l.fullAreaM2, 0) * 100 : refLane.pct, 0)}%)
                </text>
                <text
                  x="868"
                  y={frontLabelY + 14}
                  fontFamily={MONO_FONT}
                  fontSize="9.8"
                  fontWeight="700"
                  fill="#065F46"
                >
                  {frontPastMidM >= 0
                    ? `+${formatFiberEsNumber(frontPastMidM, 1)} m ${isSouthToNorth ? 'sobre' : 'bajo'} la mitad`
                    : `${formatFiberEsNumber(frontPastMidM, 1)} m de la mitad`}
                </text>
                <text
                  x="868"
                  y={frontLabelY + 26.5}
                  fontFamily={MONO_FONT}
                  fontSize="8.8"
                  fill="#475569"
                >
                  ~{formatFiberEsNumber(frontReachM, 1)} m desde {isSouthToNorth ? 'base sur' : 'tope norte'}
                </text>
              </g>
            )}
          </g>
        )}

        {/* 6. Bottom Dimension Bars (Active Cluster Width + Total Central Strip) */}
        {showBottomClusterBracket && clusterStartLane && clusterEndLane && (() => {
          const cStartX = toSvgX(clusterStartLane.x1M);
          const cEndX = toSvgX(clusterEndLane.x2M);
          const cSpanPx = cEndX - cStartX;
          const cArrowLen = Math.min(7, Math.max(4, cSpanPx * 0.2));
          const labelX = Math.max(cEndX + 8, bandRightX + 10);
          return (
            <g>
              <line
                x1={cStartX}
                y1={dimBottomSubY - 6}
                x2={cStartX}
                y2={dimBottomSubY + 5}
                stroke="#065F46"
                strokeWidth="1.15"
              />
              <line
                x1={cEndX}
                y1={dimBottomSubY - 6}
                x2={cEndX}
                y2={dimBottomSubY + 5}
                stroke="#065F46"
                strokeWidth="1.15"
              />
              <line
                x1={cStartX + Math.min(5, cSpanPx * 0.25)}
                y1={dimBottomSubY}
                x2={cEndX - Math.min(5, cSpanPx * 0.25)}
                y2={dimBottomSubY}
                stroke="#065F46"
                strokeWidth="1.25"
              />
              <polygon points={arrowHeadPoints(cStartX, dimBottomSubY, -1, 0, cArrowLen, 2.6)} fill="#065F46" />
              <polygon points={arrowHeadPoints(cEndX, dimBottomSubY, 1, 0, cArrowLen, 2.6)} fill="#065F46" />
              {labelX > cEndX + 9 && (
                <line
                  x1={cEndX + 2}
                  y1={dimBottomSubY}
                  x2={labelX - 4}
                  y2={dimBottomSubY}
                  stroke="#065F46"
                  strokeWidth="0.9"
                  strokeDasharray="2.5 2"
                  opacity="0.78"
                />
              )}
              <text
                x={labelX}
                y={dimBottomSubY + 3.5}
                fontFamily={MONO_FONT}
                fontSize="10"
                fontWeight="700"
                fill="#064E3B"
              >
                {formatFiberEsNumber(
                  (clusterEndLane.index - clusterStartLane.index + 1) * metrics.laneWidthM,
                  2
                )}{' '}
                m ({clusterStartLane.index === clusterEndLane.index ? `F${clusterStartLane.index}` : `F${clusterStartLane.index} + F${clusterEndLane.index}`})
              </text>
            </g>
          );
        })()}

        <g>
          <line
            x1={bandLeftX + 6}
            y1={dimBottomMainY}
            x2={bandRightX - 6}
            y2={dimBottomMainY}
            stroke="#0F3D56"
            strokeWidth="1.3"
          />
          <polygon points={arrowHeadPoints(bandLeftX, dimBottomMainY, -1, 0, Math.min(8.5, Math.max(5, bandWpx * 0.14)), 3.2)} fill="#0F3D56" />
          <polygon points={arrowHeadPoints(bandRightX, dimBottomMainY, 1, 0, Math.min(8.5, Math.max(5, bandWpx * 0.14)), 3.2)} fill="#0F3D56" />
          {bandWpx >= 196 ? (
            <>
              <rect x={cx - 88} y={dimBottomMainY - 9} width="176" height="17" rx="2" fill={isPaper ? '#FFFFFF' : '#F4F6F9'} />
              <text
                x={cx}
                y={dimBottomMainY + 3.8}
                textAnchor="middle"
                fontFamily={MONO_FONT}
                fontSize="11.2"
                fontWeight="700"
                fill="#0F3D56"
              >
                {formatBandWidthEs(metrics.centerBandWidthM)} m ({metrics.laneCount} × {formatFiberEsNumber(metrics.laneWidthM, 2)} m)
              </text>
            </>
          ) : (
            <>
              {bandWpx >= 74 && (
                <>
                  <rect x={cx - 29} y={dimBottomMainY - 8.5} width="58" height="16" rx="2" fill={isPaper ? '#FFFFFF' : '#F4F6F9'} />
                  <text
                    x={cx}
                    y={dimBottomMainY + 3.6}
                    textAnchor="middle"
                    fontFamily={MONO_FONT}
                    fontSize="10.8"
                    fontWeight="700"
                    fill="#0F3D56"
                  >
                    {formatFiberEsNumber(metrics.centerBandWidthM, 2)} m
                  </text>
                </>
              )}
              <text
                x={cx}
                y={dimBottomMainY + 15.5}
                textAnchor="middle"
                fontFamily={MONO_FONT}
                fontSize="9.8"
                fontWeight="700"
                fill="#0F3D56"
              >
                {bandWpx >= 74
                  ? `(${metrics.laneCount} × ${formatFiberEsNumber(metrics.laneWidthM, 2)} m)`
                  : `${formatBandWidthEs(metrics.centerBandWidthM)} m (${metrics.laneCount} × ${formatFiberEsNumber(metrics.laneWidthM, 2)} m)`}
              </text>
            </>
          )}
        </g>

        {/* 7. Bottom Executive Summary, Legend, 5-Lane Table & 9 Big-Bags Panel */}
        <g>
          <rect
            x="46"
            y="948"
            width="988"
            height="318"
            fill="#FFFFFF"
            fillOpacity={isPaper ? '1' : '0.96'}
            stroke="#CBD5E1"
            strokeWidth="1"
          />
          <line x1="46" y1="948" x2="1034" y2="948" stroke="#0F3D56" strokeWidth="2.4" />

          {/* Top Progress Bar Strip */}
          <line x1="46" y1="1040" x2="1034" y2="1040" stroke="#E2E8F0" strokeWidth="1" />

          <text
            x={barX}
            y="974"
            fontFamily={SANS_FONT}
            fontSize="11"
            fontWeight="800"
            letterSpacing="1.2"
            fill="#0F3D56"
          >
            AVANCE APROXIMADO DE REMOCIÓN DE FIBRA DE VIDRIO
          </text>
          <text
            x={barX}
            y="996"
            fontFamily={SANS_FONT}
            fontSize="11"
            fontWeight="500"
            fill="#334155"
          >
            Total verde: {formatFiberEsNumber(metrics.wingsDoneM2, 2)} m² (lat.) + {formatFiberEsNumber(metrics.centerDoneM2, 2)} m² ({metrics.activeLanes.length > 0 ? metrics.activeLanesLabel.toLowerCase() : 'franja central'}) = {formatFiberEsNumber(metrics.totalDoneM2, 2)} m²  ·  Pendiente: {formatFiberEsNumber(metrics.totalPendingM2, 2)} m²
          </text>

          {/* Unified Consolidated Green Horizontal Progress Bar */}
          <g clipPath={`url(#${uid}-bar-clip)`}>
            <rect x={barX} y={barY} width={barW} height={barH} fill="#E2E8F0" />
            {barDoneW > 0.5 && (
              <rect x={barX} y={barY} width={barDoneW} height={barH} fill="#4FA673" />
            )}
            {barGrayW > 0.5 && (
              <rect x={barX + barDoneW} y={barY} width={barGrayW} height={barH} fill="#CBD5E1" />
            )}
            {metrics.wingsDoneM2 > 0 && metrics.centerDoneM2 > 0 && (
              <line
                x1={barWingsMarkerX}
                y1={barY}
                x2={barWingsMarkerX}
                y2={barY + barH}
                stroke="#ECFDF5"
                strokeWidth="1.15"
                opacity="0.78"
              />
            )}
          </g>
          {/* Bar crisp hairline border + 50% midpoint reference tick */}
          <rect x={barX} y={barY} width={barW} height={barH} rx="3" fill="none" stroke="#64748B" strokeWidth="0.7" />
          <line x1={barX + barW / 2} y1={barY - 3} x2={barX + barW / 2} y2={barY + barH + 3} stroke="#0F293A" strokeWidth="1" />

          {/* Giant Tabular Percentage Readout */}
          <line x1="802" y1="960" x2="802" y2="1028" stroke="#E2E8F0" strokeWidth="1" />
          <text
            x="1010"
            y="998"
            textAnchor="end"
            fontFamily={MONO_FONT}
            fontSize="36"
            fontWeight="800"
            fill="#065F46"
          >
            ~{formatFiberEsNumber(metrics.totalProgressPct, 1)}%
          </text>
          <text
            x="1010"
            y="1021"
            textAnchor="end"
            fontFamily={MONO_FONT}
            fontSize="11.2"
            fontWeight="600"
            fill="#475569"
          >
            {formatFiberEsNumber(metrics.totalDoneM2, 2)} / {formatFiberEsNumber(metrics.totalAreaM2, 2)} m²
          </text>

          {/* Column Dividers */}
          <line x1="378" y1="1040" x2="378" y2="1266" stroke="#E2E8F0" strokeWidth="1" />
          <line x1="718" y1="1040" x2="718" y2="1266" stroke="#E2E8F0" strokeWidth="1" />

          {/* Column 1: Leyenda */}
          <g>
            <text
              x="72"
              y="1067"
              fontFamily={SANS_FONT}
              fontSize="10.8"
              fontWeight="800"
              letterSpacing="1.2"
              fill="#0F3D56"
            >
              LEYENDA
            </text>

            {/* Row 1: Consolidated Green */}
            <rect x="72" y="1084" width="28" height="20" rx="2.5" fill={`url(#${uid}-green-floor)`} stroke="#14532D" strokeWidth="1" />
            <rect x="72" y="1084" width="28" height="20" rx="2.5" fill={`url(#${uid}-steel-plates)`} />
            <text x="110" y="1093.5" fontFamily={SANS_FONT} fontSize="11.4" fontWeight="700" fill="#0F172A">
              Listo / Removido (total verde)
            </text>
            <text x="110" y="1106.5" fontFamily={MONO_FONT} fontSize="9.8" fill="#475569">
              {formatFiberEsNumber(metrics.totalDoneM2, 2)} m² · ~{formatFiberEsNumber(metrics.totalProgressPct, 1)}% del fondo
            </text>

            {/* Row 2: Consolidated Green Breakdown */}
            <rect x="72" y="1126" width="28" height="20" rx="2.5" fill={`url(#${uid}-green-floor)`} stroke="#065F46" strokeWidth="1" />
            <rect x="72" y="1126" width="28" height="20" rx="2.5" fill={`url(#${uid}-green-hatch)`} />
            <text x="110" y="1135.5" fontFamily={SANS_FONT} fontSize="11.2" fontWeight="700" fill="#0F172A">
              {greenBreakdownTitle}
            </text>
            <text x="110" y="1148.5" fontFamily={MONO_FONT} fontSize="9.5" fill="#475569">
              {formatFiberEsNumber(metrics.wingsDoneM2, 2)} + {formatFiberEsNumber(metrics.centerDoneM2, 2)} = {formatFiberEsNumber(metrics.totalDoneM2, 2)} m²
            </text>

            {/* Row 3: Gray */}
            <rect x="72" y="1168" width="28" height="20" rx="2.5" fill={`url(#${uid}-gray-fiber)`} stroke="#475569" strokeWidth="1" />
            <rect x="72" y="1168" width="28" height="20" rx="2.5" fill={`url(#${uid}-fiber-grid)`} />
            <text x="110" y="1177.5" fontFamily={SANS_FONT} fontSize="11.6" fontWeight="700" fill="#0F172A">
              Fibra pendiente (zona central)
            </text>
            <text x="110" y="1190.5" fontFamily={MONO_FONT} fontSize="9.8" fill="#475569">
              {formatFiberEsNumber(metrics.totalPendingM2, 2)} m² · {formatFiberEsNumber(metrics.totalPendingPct, 1)}% restante
            </text>

            {/* Row 4: Shell & Midline */}
            <line x1="72" y1="1214" x2="100" y2="1214" stroke="#0F293A" strokeWidth="2.8" />
            <line x1="72" y1="1223" x2="100" y2="1223" stroke="#0F293A" strokeWidth="1.2" strokeDasharray="4 3" />
            <text x="110" y="1218.5" fontFamily={SANS_FONT} fontSize="11.2" fontWeight="700" fill="#0F172A">
              Envolvente y eje mitad (50%)
            </text>
            <text x="110" y="1231.5" fontFamily={MONO_FONT} fontSize="9.6" fill="#475569">
              Ø {formatFiberEsNumber(metrics.diameterM, 3)} m · Franja {formatBandWidthEs(metrics.centerBandWidthM)} m
            </text>
          </g>

          {/* Column 2: Desglose de las 5 franjas */}
          <g>
            <text
              x="402"
              y="1067"
              fontFamily={SANS_FONT}
              fontSize="10.8"
              fontWeight="800"
              letterSpacing="1.0"
              fill="#0F3D56"
            >
              FRANJA CENTRAL ({metrics.laneCount} × {formatFiberEsNumber(metrics.laneWidthM, 2)} m)
            </text>

            {/* Table header */}
            <rect x="400" y="1079" width="296" height="20" fill="#F1F5F9" />
            <text x="408" y="1092.5" fontFamily={SANS_FONT} fontSize="9.4" fontWeight="700" fill="#334155">
              Parte
            </text>
            <text x="518" y="1092.5" textAnchor="end" fontFamily={SANS_FONT} fontSize="9.4" fontWeight="700" fill="#334155">
              Total
            </text>
            <text x="588" y="1092.5" textAnchor="end" fontFamily={SANS_FONT} fontSize="9.4" fontWeight="700" fill="#334155">
              Avance
            </text>
            <text x="688" y="1092.5" textAnchor="end" fontFamily={SANS_FONT} fontSize="9.4" fontWeight="700" fill="#334155">
              Removido
            </text>

            {metrics.lanes.map((lane, idx) => {
              const rowY = 1099 + idx * 26;
              const isActive = lane.pct > 0;
              return (
                <g key={`tbl-${lane.index}`}>
                  {isActive && (
                    <rect x="400" y={rowY} width="296" height="25" fill="#DCFCE7" fillOpacity="0.78" />
                  )}
                  <line x1="400" y1={rowY + 25} x2="696" y2={rowY + 25} stroke="#E2E8F0" strokeWidth="0.8" />
                  <rect
                    x="408"
                    y={rowY + 8}
                    width="9"
                    height="9"
                    rx="1.5"
                    fill={isActive ? '#4FA673' : '#CBD5E1'}
                    stroke={isActive ? '#064E3B' : '#64748B'}
                    strokeWidth="0.8"
                  />
                  <text
                    x="423"
                    y={rowY + 16}
                    fontFamily={SANS_FONT}
                    fontSize="10.4"
                    fontWeight={isActive ? '700' : '500'}
                    fill={isActive ? '#052E16' : '#1E293B'}
                  >
                    Parte {lane.index}
                  </text>
                  <text
                    x="518"
                    y={rowY + 16}
                    textAnchor="end"
                    fontFamily={MONO_FONT}
                    fontSize="9.8"
                    fill="#334155"
                  >
                    {formatFiberEsNumber(lane.fullAreaM2, 1)} m²
                  </text>
                  <text
                    x="588"
                    y={rowY + 16}
                    textAnchor="end"
                    fontFamily={MONO_FONT}
                    fontSize="9.8"
                    fontWeight={isActive ? '700' : '500'}
                    fill={isActive ? '#065F46' : '#64748B'}
                  >
                    {formatFiberEsNumber(lane.pct, 0)}%
                  </text>
                  <text
                    x="688"
                    y={rowY + 16}
                    textAnchor="end"
                    fontFamily={MONO_FONT}
                    fontSize="9.8"
                    fontWeight={isActive ? '700' : '500'}
                    fill={isActive ? '#052E16' : '#64748B'}
                  >
                    {isActive ? `${formatFiberEsNumber(lane.doneAreaM2, 1)} m²` : '—'}
                  </text>
                </g>
              );
            })}

            {/* Subtotal row */}
            <rect x="400" y="1230" width="296" height="22" fill="#F8FAFC" />
            <line x1="400" y1="1230" x2="696" y2="1230" stroke="#94A3B8" strokeWidth="1" />
            <text x="408" y="1244.5" fontFamily={SANS_FONT} fontSize="10" fontWeight="700" fill="#0F3D56">
              Total franja
            </text>
            <text x="518" y="1244.5" textAnchor="end" fontFamily={MONO_FONT} fontSize="9.6" fontWeight="700" fill="#0F3D56">
              {formatFiberEsNumber(metrics.centerFullM2, 1)} m²
            </text>
            <text x="588" y="1244.5" textAnchor="end" fontFamily={MONO_FONT} fontSize="9.6" fontWeight="700" fill="#0F3D56">
              {formatFiberEsNumber(metrics.centerProgressPct, 1)}%
            </text>
            <text x="688" y="1244.5" textAnchor="end" fontFamily={MONO_FONT} fontSize="9.6" fontWeight="700" fill="#0F3D56">
              {formatFiberEsNumber(metrics.centerDoneM2, 1)} m²
            </text>
          </g>

          {/* Column 3: Acopio de Fibra — 9 Big-Bags Llenos */}
          <g>
            <text
              x="742"
              y="1067"
              fontFamily={SANS_FONT}
              fontSize="10.8"
              fontWeight="800"
              letterSpacing="1.0"
              fill="#0F3D56"
            >
              ACOPIO DE FIBRA REMOVIDA
            </text>

            {/* Count headline */}
            <text
              x="742"
              y="1114"
              fontFamily={MONO_FONT}
              fontSize={bagCountText.length >= 4 ? '30' : bagCountText.length === 3 ? '36' : '44'}
              fontWeight="800"
              fill="#0F3D56"
            >
              {bagCountText}
            </text>
            <text
              x={bagCountText.length >= 4 ? '826' : bagCountText.length >= 2 ? '810' : '780'}
              y="1099"
              fontFamily={SANS_FONT}
              fontSize="16"
              fontWeight="800"
              fill="#0F172A"
            >
              {metrics.bigBagsFilled === 1 ? 'Big-Bag lleno' : 'Big-Bags llenos'}
            </text>
            <text
              x={bagCountText.length >= 4 ? '826' : bagCountText.length >= 2 ? '810' : '780'}
              y="1115"
              fontFamily={SANS_FONT}
              fontSize="10.6"
              fontWeight="500"
              fill="#475569"
            >
              de fibra de vidrio removida
            </text>

            {/* Subtle soft staging tray for realistic Big-Bag icons */}
            <rect
              x="740"
              y="1129"
              width="272"
              height="96"
              rx="5"
              fill="#F8FAFC"
              stroke="#E2E8F0"
              strokeWidth="0.9"
            />
            {displayBagCount === 0 ? (
              <text
                x={bagAreaCenterX}
                y="1181"
                textAnchor="middle"
                fontFamily={SANS_FONT}
                fontSize="11"
                fill="#64748B"
              >
                Sin Big-Bags registrados
              </text>
            ) : (
              <g>
                {/* Top row */}
                {Array.from({ length: topRowCount }, (_, i) => {
                  const rowW = topRowCount * bagW + (topRowCount - 1) * bagGapX;
                  const bx = bagAreaCenterX - rowW / 2 + i * (bagW + bagGapX);
                  const by = botRowCount > 0 ? 1136 : 1156;
                  return (
                    <BigBagIcon
                      key={`bag-t-${i}`}
                      x={bx}
                      y={by}
                      w={bagW}
                      index={i + 1}
                      uid={uid}
                    />
                  );
                })}
                {/* Bottom row */}
                {Array.from({ length: botRowCount }, (_, i) => {
                  const rowW = botRowCount * bagW + (botRowCount - 1) * bagGapX;
                  const bx = bagAreaCenterX - rowW / 2 + i * (bagW + bagGapX);
                  const by = 1179;
                  return (
                    <BigBagIcon
                      key={`bag-b-${i}`}
                      x={bx}
                      y={by}
                      w={bagW}
                      index={topRowCount + i + 1}
                      uid={uid}
                    />
                  );
                })}
                {(overflowBags > 0 || hasFractionBag) && (
                  <text
                    x="1002"
                    y="1219"
                    textAnchor="end"
                    fontFamily={MONO_FONT}
                    fontSize="9.5"
                    fontWeight="700"
                    fill="#EA580C"
                  >
                    {overflowBags > 0 ? `+${overflowBags} más` : '+fracción'}
                  </text>
                )}
              </g>
            )}

            {/* Quiet yield telemetry */}
            <text
              x="742"
              y="1246"
              fontFamily={MONO_FONT}
              fontSize="9.5"
              fill="#475569"
            >
              {metrics.m2PerBigBag && metrics.estimatedRemainingBigBags !== null
                ? `Rend. ~${formatFiberEsNumber(metrics.m2PerBigBag, 1)} m²/saca · ~${Math.round(metrics.estimatedRemainingBigBags)} est. rest.`
                : 'Registro en sitio · Súper-sacos FIBC'}
            </text>
          </g>
        </g>

        {/* 8. Quiet Institutional Footer Bar */}
        <g fontFamily={SANS_FONT} fontSize="10" fill="#475569">
          <text x="48" y="1296" fontWeight="600">
            {INSTITUTIONAL_META.empresa} · {INSTITUTIONAL_META.rif} · SGM API 653
          </text>
          <text x="540" y="1296" textAnchor="middle" fontFamily={MONO_FONT} fontSize="9.6">
            Piso nominal Ø {formatFiberEsNumber(metrics.diameterM, 3)} m = {formatFiberEsNumber(metrics.totalAreaM2, 2)} m²
          </text>
          <text x="1032" y="1296" textAnchor="end">
            Corte {dateEs} · Avance aproximado
          </text>
        </g>
      </svg>
    );
  }
);
