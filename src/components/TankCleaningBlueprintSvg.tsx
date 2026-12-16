import { type CSSProperties, forwardRef, useId, useMemo } from 'react';
import {
  CleaningPartidaKey,
  TankCleaningInput,
  TankCleaningResult,
  formatEsNumber,
} from '../utils/tankCleaningCalculator';

export type BlueprintViewMode = 'integral' | 'desglose' | 'planta_api';
export type BlueprintTheme = 'blueprint' | 'paper';

export interface BlueprintLayerOptions {
  showCourses: boolean;
  showDimensions: boolean;
  showSludge: boolean;
  showRafters: boolean;
}

interface TankCleaningBlueprintSvgProps {
  input: TankCleaningInput;
  result: TankCleaningResult;
  viewMode: BlueprintViewMode;
  theme: BlueprintTheme;
  layers: BlueprintLayerOptions;
  activePartida: CleaningPartidaKey | null;
  onSelectPartida?: (key: CleaningPartidaKey | null) => void;
  className?: string;
}

export function getBlueprintDimensions(viewMode: BlueprintViewMode): { width: number; height: number } {
  if (viewMode === 'desglose') return { width: 1120, height: 700 };
  if (viewMode === 'planta_api') return { width: 1120, height: 640 };
  return { width: 1120, height: 620 };
}

export function downloadSvgElement(svg: SVGSVGElement, filename: string): void {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
  const serializer = new XMLSerializer();
  const source = serializer.serializeToString(clone);
  const blob = new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n${source}`], {
    type: 'image/svg+xml;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function svgElementToPngDataUrl(
  svg: SVGSVGElement,
  pixelWidth: number,
  pixelHeight: number
): Promise<string | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const clone = svg.cloneNode(true) as SVGSVGElement;
      clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      clone.setAttribute('width', String(pixelWidth));
      clone.setAttribute('height', String(pixelHeight));
      const serializer = new XMLSerializer();
      const source = serializer.serializeToString(clone);
      const blob = new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n${source}`], {
        type: 'image/svg+xml;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = pixelWidth;
          canvas.height = pixelHeight;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            URL.revokeObjectURL(url);
            resolve(null);
            return;
          }
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, pixelWidth, pixelHeight);
          ctx.drawImage(img, 0, 0, pixelWidth, pixelHeight);
          URL.revokeObjectURL(url);
          resolve(canvas.toDataURL('image/png'));
        } catch {
          URL.revokeObjectURL(url);
          resolve(null);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(null);
      };
      img.src = url;
    } catch {
      resolve(null);
    }
  });
}

interface Palette {
  bg: string;
  sheetBg: string;
  cardBg: string;
  headerBand: string;
  headerBandText: string;
  gridMinor: string;
  gridMajor: string;
  strokeMain: string;
  strokeMuted: string;
  strokeHairline: string;
  centerLine: string;
  concrete: string;
  concreteStroke: string;
  shellFill: string;
  roofFill: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  piso: string;
  pisoFill: string;
  paredes: string;
  paredesFill: string;
  parales: string;
  paralesFill: string;
  techo: string;
  techoFill: string;
  sludge: string;
  sludgeStroke: string;
  critical: string;
  criticalFill: string;
  totalFill: string;
  totalStroke: string;
  safety: string;
}

function getPalette(theme: BlueprintTheme): Palette {
  if (theme === 'blueprint') {
    return {
      bg: '#071324',
      sheetBg: '#08182e',
      cardBg: '#0c203b',
      headerBand: '#103254',
      headerBandText: '#f8fafc',
      gridMinor: '#0e2542',
      gridMajor: '#163760',
      strokeMain: '#e2e8f0',
      strokeMuted: '#94a3b8',
      strokeHairline: '#1e3f69',
      centerLine: '#38bdf8',
      concrete: '#1e293b',
      concreteStroke: '#64748b',
      shellFill: '#0e2744',
      roofFill: '#143254',
      textPrimary: '#f8fafc',
      textSecondary: '#cbd5e1',
      textMuted: '#94a3b8',
      piso: '#34d399',
      pisoFill: 'rgba(16, 185, 129, 0.22)',
      paredes: '#38bdf8',
      paredesFill: 'rgba(56, 189, 248, 0.16)',
      parales: '#fbbf24',
      paralesFill: 'rgba(251, 191, 36, 0.22)',
      techo: '#a5b4fc',
      techoFill: 'rgba(129, 140, 248, 0.22)',
      sludge: 'rgba(180, 83, 9, 0.42)',
      sludgeStroke: '#f59e0b',
      critical: '#fb7185',
      criticalFill: 'rgba(244, 63, 94, 0.24)',
      totalFill: '#0f3d56',
      totalStroke: '#38bdf8',
      safety: '#facc15',
    };
  }
  return {
    bg: '#ffffff',
    sheetBg: '#fafcff',
    cardBg: '#ffffff',
    headerBand: '#0f3d56',
    headerBandText: '#ffffff',
    gridMinor: '#edf2f7',
    gridMajor: '#dbe4ee',
    strokeMain: '#0f172a',
    strokeMuted: '#475569',
    strokeHairline: '#cbd5e1',
    centerLine: '#0284c7',
    concrete: '#e2e8f0',
    concreteStroke: '#64748b',
    shellFill: '#f1f6fa',
    roofFill: '#e6eff7',
    textPrimary: '#0f172a',
    textSecondary: '#334155',
    textMuted: '#64748b',
    piso: '#047857',
    pisoFill: 'rgba(5, 150, 105, 0.14)',
    paredes: '#0369a1',
    paredesFill: 'rgba(3, 105, 161, 0.12)',
    parales: '#b45309',
    paralesFill: 'rgba(217, 119, 6, 0.18)',
    techo: '#3730a3',
    techoFill: 'rgba(67, 56, 202, 0.13)',
    sludge: 'rgba(146, 64, 14, 0.25)',
    sludgeStroke: '#b45309',
    critical: '#be123c',
    criticalFill: 'rgba(225, 29, 72, 0.16)',
    totalFill: '#e0f2fe',
    totalStroke: '#0f3d56',
    safety: '#ca8a04',
  };
}

const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const SANS = 'system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif';

function buildSectorPath(
  cx: number,
  cy: number,
  r: number,
  startDeg: number,
  endDeg: number
): string {
  const sRad = ((startDeg - 90) * Math.PI) / 180;
  const eRad = ((endDeg - 90) * Math.PI) / 180;
  const x1 = cx + r * Math.cos(sRad);
  const y1 = cy + r * Math.sin(sRad);
  const x2 = cx + r * Math.cos(eRad);
  const y2 = cy + r * Math.sin(eRad);
  const largeArc = endDeg - startDeg > 180 ? 1 : 0;
  return `M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`;
}

export const TankCleaningBlueprintSvg = forwardRef<SVGSVGElement, TankCleaningBlueprintSvgProps>(
  function TankCleaningBlueprintSvg(
    { input, result, viewMode, theme, layers, activePartida, onSelectPartida, className = '' },
    ref
  ) {
    const uid = useId().replace(/:/g, '');
    const p = useMemo(() => getPalette(theme), [theme]);
    const dims = getBlueprintDimensions(viewMode);
    const isFloating = input.roofType === 'flotante';

    const opacityFor = (key: CleaningPartidaKey): number => {
      if (!result.partidasMap[key].enabled) return 0.28;
      if (!activePartida) return 1;
      return activePartida === key ? 1 : 0.36;
    };

    const togglePartida = (key: CleaningPartidaKey) => {
      if (!onSelectPartida) return;
      onSelectPartida(activePartida === key ? null : key);
    };

    const interactiveProps = (key: CleaningPartidaKey) =>
      onSelectPartida
        ? {
            style: { cursor: 'pointer' } as CSSProperties,
            onClick: () => togglePartida(key),
          }
        : {};

    // =========================================================================
    // INTEGRAL VIEW GEOMETRY (1120 x 620)
    // =========================================================================
    const integral = useMemo(() => {
      const boxW = 368;
      const boxH = 215;
      const D = result.dNomM;
      const H = result.shellHeightM;
      const scale = Math.min(boxW / D, boxH / H);
      const drawW = Math.max(120, Math.min(boxW, D * scale));
      const drawH = Math.max(118, Math.min(boxH, H * scale));

      // Keep conical roof visibly legible even for shallow 1:16 slope
      const trueConePx = (result.coneRiseM / D) * drawW;
      const coneH = isFloating ? 0 : Math.max(26, Math.min(64, trueConePx * 2.4));
      const coneExaggerated = !isFloating && result.coneRiseM > 0.01 && coneH > trueConePx * 1.25;

      const cx = 318;
      const baseY = 398;
      const left = cx - drawW / 2;
      const right = cx + drawW / 2;
      const topY = baseY - drawH;
      const wallPx = 6;
      const ringWallH = 14;

      const washedRatio = result.shellHeightM > 0 ? result.washedHeightM / result.shellHeightM : 1;
      const washedH = drawH * Math.max(0, Math.min(1, washedRatio));

      const sludgeRatio =
        result.shellHeightM > 0 ? Math.min(0.28, (input.sludgeThicknessCm / 100) / result.shellHeightM) : 0;
      const sludgeH = input.sludgeThicknessCm > 0 ? Math.max(5, drawH * sludgeRatio * 2.2) : 0;

      // Plan view circle on right panel (x: 625..1100)
      const planCx = 860;
      const planCy = 266;
      const planR = 138;

      return {
        drawW,
        drawH,
        coneH,
        coneExaggerated,
        cx,
        baseY,
        left,
        right,
        topY,
        wallPx,
        ringWallH,
        washedH,
        sludgeH,
        planCx,
        planCy,
        planR,
      };
    }, [result, isFloating, input.sludgeThicknessCm]);

    // Collect distinct radial projection ratios for Elevation cross-section
    const sectionColumnRadii = useMemo(() => {
      const ratios: { ratio: number; label: string; isCenter: boolean }[] = [];
      for (const ring of result.columnRings) {
        if (ring.radiusRatio <= 0.01) {
          ratios.push({ ratio: 0, label: 'Centro', isCenter: true });
        } else {
          ratios.push({ ratio: -ring.radiusRatio, label: ring.label, isCenter: false });
          ratios.push({ ratio: ring.radiusRatio, label: ring.label, isCenter: false });
        }
      }
      return ratios;
    }, [result.columnRings]);

    const arrowMarker = (id: string, color: string) => (
      <marker
        id={id}
        viewBox="0 0 10 10"
        refX="5"
        refY="5"
        markerWidth="5.5"
        markerHeight="5.5"
        orient="auto-start-reverse"
      >
        <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill={color} />
      </marker>
    );

    const floorStr = `${formatEsNumber(result.partidasMap.piso.areaFullM2, 2)} m²`;
    const wallStr = `${formatEsNumber(result.partidasMap.paredes.areaFullM2, 3)} m²`;
    const colStr = `${formatEsNumber(result.partidasMap.parales.areaFullM2, 2)} m²`;
    const roofStr = `${formatEsNumber(result.partidasMap.techo.areaFullM2, 2)} m²`;
    const totalStr = `${formatEsNumber(result.grandTotalFullM2, 3)} m²`;

    return (
      <svg
        ref={ref}
        xmlns="http://www.w3.org/2000/svg"
        viewBox={`0 0 ${dims.width} ${dims.height}`}
        width={dims.width}
        height={dims.height}
        role="img"
        aria-label={`Plano técnico API 650 y 653 de ${input.tankCode} — vista ${viewMode}`}
        className={`h-auto w-full select-none ${className}`}
      >
        <defs>
          <pattern id={`gmin-${uid}`} width="20" height="20" patternUnits="userSpaceOnUse">
            <path d="M 20 0 L 0 0 0 20" fill="none" stroke={p.gridMinor} strokeWidth="0.6" />
          </pattern>
          <pattern id={`gmaj-${uid}`} width="100" height="100" patternUnits="userSpaceOnUse">
            <rect width="100" height="100" fill={`url(#gmin-${uid})`} />
            <path d="M 100 0 L 0 0 0 100" fill="none" stroke={p.gridMajor} strokeWidth="1" />
          </pattern>
          <pattern
            id={`conc-${uid}`}
            width="8"
            height="8"
            patternTransform="rotate(45 0 0)"
            patternUnits="userSpaceOnUse"
          >
            <line x1="0" y1="0" x2="0" y2="8" stroke={p.concreteStroke} strokeWidth="1.1" />
          </pattern>
          <pattern
            id={`steel-${uid}`}
            width="6"
            height="6"
            patternTransform="rotate(-45 0 0)"
            patternUnits="userSpaceOnUse"
          >
            <line x1="0" y1="0" x2="0" y2="6" stroke={p.paredes} strokeWidth="1.2" strokeOpacity="0.8" />
          </pattern>
          <pattern
            id={`sludge-${uid}`}
            width="10"
            height="6"
            patternUnits="userSpaceOnUse"
          >
            <path d="M 0 3 Q 2.5 1 5 3 T 10 3" fill="none" stroke={p.sludgeStroke} strokeWidth="0.9" strokeOpacity="0.8" />
          </pattern>
          <pattern
            id={`plategrid-${uid}`}
            width="28"
            height="14"
            patternUnits="userSpaceOnUse"
          >
            <rect width="28" height="14" fill="none" stroke={p.piso} strokeWidth="0.45" strokeOpacity="0.28" />
          </pattern>
          <clipPath id={`plan-clip-${uid}`}>
            <circle cx={integral.planCx} cy={integral.planCy} r={integral.planR - 3} />
          </clipPath>
          <clipPath id={`bigplan-clip-${uid}`}>
            <circle cx={345} cy={340} r={200} />
          </clipPath>
          {arrowMarker(`arr-main-${uid}`, p.strokeMain)}
          {arrowMarker(`arr-piso-${uid}`, p.piso)}
          {arrowMarker(`arr-par-${uid}`, p.paredes)}
          {arrowMarker(`arr-col-${uid}`, p.parales)}
          {arrowMarker(`arr-tec-${uid}`, p.techo)}
          {arrowMarker(`arr-crit-${uid}`, p.critical)}
        </defs>

        {/* Outer Sheet Frame */}
        <rect width={dims.width} height={dims.height} fill={p.bg} />
        <rect
          x="12"
          y="12"
          width={dims.width - 24}
          height={dims.height - 24}
          fill={`url(#gmaj-${uid})`}
          stroke={p.strokeMuted}
          strokeWidth="1.4"
        />
        <rect
          x="18"
          y="18"
          width={dims.width - 36}
          height={dims.height - 36}
          fill="none"
          stroke={p.strokeMain}
          strokeWidth="0.8"
          strokeOpacity="0.65"
        />

        {/* ================================================================= */}
        {/* VIEW 1: INTEGRAL (SECCIÓN A-A + PLANTA + CAJETÍN)                 */}
        {/* ================================================================= */}
        {viewMode === 'integral' && (
          <g>
            {/* Vertical Divider */}
            <line
              x1="620"
              y1="18"
              x2="620"
              y2="492"
              stroke={p.strokeHairline}
              strokeWidth="1"
              strokeDasharray="6 4"
            />

            {/* Left Header */}
            <text x="34" y="42" fill={p.textPrimary} fontSize="12.5" fontWeight="700" fontFamily={MONO}>
              CORTE TRANSVERSAL A–A · INTERIOR DEL TANQUE
            </text>
            <text x="34" y="58" fill={p.textMuted} fontSize="10.5" fontFamily={SANS}>
              {isFloating
                ? 'Techo Flotante Externo (API 650 Anexo C) · Haga clic en una zona para resaltar'
                : 'Techo Cónico Fijo (API 650 §5.10.4) · Haga clic en una zona para resaltar'}
            </text>

            {/* Centerline Axis */}
            <line
              x1={integral.cx}
              y1={integral.topY - integral.coneH - 52}
              x2={integral.cx}
              y2={integral.baseY + integral.ringWallH + 46}
              stroke={p.centerLine}
              strokeWidth="0.9"
              strokeDasharray="10 4 2 4"
              strokeOpacity="0.7"
            />

            {/* Concrete Ringwall Foundation (API 650 Annex B) */}
            <rect
              x={integral.left - 16}
              y={integral.baseY}
              width={integral.drawW + 32}
              height={integral.ringWallH}
              fill={p.concrete}
              stroke={p.concreteStroke}
              strokeWidth="1.3"
            />
            <rect
              x={integral.left - 16}
              y={integral.baseY}
              width={integral.drawW + 32}
              height={integral.ringWallH}
              fill={`url(#conc-${uid})`}
            />
            <line
              x1={integral.left - 44}
              y1={integral.baseY + integral.ringWallH}
              x2={integral.right + 44}
              y2={integral.baseY + integral.ringWallH}
              stroke={p.strokeMuted}
              strokeWidth="1.4"
            />

            {/* Interior Background Shell Box */}
            <g opacity={opacityFor('paredes')} {...interactiveProps('paredes')}>
              <rect
                x={integral.left}
                y={integral.topY}
                width={integral.drawW}
                height={integral.drawH}
                fill={p.shellFill}
                stroke={p.paredes}
                strokeWidth="1.6"
              />
              {/* Washed interior fill band */}
              <rect
                x={integral.left + integral.wallPx}
                y={integral.baseY - integral.washedH}
                width={integral.drawW - integral.wallPx * 2}
                height={integral.washedH}
                fill={p.paredesFill}
              />
              {/* Left & Right Shell Wall Thickness Strips (t = 14 mm) */}
              <rect
                x={integral.left}
                y={integral.topY}
                width={integral.wallPx}
                height={integral.drawH}
                fill={`url(#steel-${uid})`}
                stroke={p.paredes}
                strokeWidth="1.4"
              />
              <rect
                x={integral.right - integral.wallPx}
                y={integral.topY}
                width={integral.wallPx}
                height={integral.drawH}
                fill={`url(#steel-${uid})`}
                stroke={p.paredes}
                strokeWidth="1.4"
              />
              {/* Horizontal Shell Courses (Virolas V1..Vn bottom-to-top per API 653) */}
              {layers.showCourses &&
                result.courses.map((course, idx) => {
                  const yTop = integral.baseY - ((idx + 1) / result.courses.length) * integral.drawH;
                  const yBot = integral.baseY - (idx / result.courses.length) * integral.drawH;
                  const yMid = (yTop + yBot) / 2;
                  return (
                    <g key={course.code}>
                      {idx < result.courses.length - 1 && (
                        <line
                          x1={integral.left + integral.wallPx}
                          y1={yTop}
                          x2={integral.right - integral.wallPx}
                          y2={yTop}
                          stroke={p.paredes}
                          strokeWidth="0.7"
                          strokeDasharray="4 3"
                          strokeOpacity="0.6"
                        />
                      )}
                      <text
                        x={integral.left + integral.wallPx + 6}
                        y={yMid + 3}
                        fill={p.paredes}
                        fontSize="8.5"
                        fontWeight="700"
                        fontFamily={MONO}
                      >
                        {course.code}
                      </text>
                      <text
                        x={integral.right - integral.wallPx - 6}
                        y={yMid + 3}
                        textAnchor="end"
                        fill={p.textMuted}
                        fontSize="8"
                        fontFamily={MONO}
                      >
                        {formatEsNumber(course.areaM2, 0)} m²
                      </text>
                    </g>
                  );
                })}
              {/* Partial washed height indicator line */}
              {Math.abs(result.washedHeightM - result.shellHeightM) > 0.01 && (
                <g>
                  <line
                    x1={integral.left + integral.wallPx}
                    y1={integral.baseY - integral.washedH}
                    x2={integral.right - integral.wallPx}
                    y2={integral.baseY - integral.washedH}
                    stroke={p.paredes}
                    strokeWidth="2"
                    strokeDasharray="7 3"
                  />
                  <rect
                    x={integral.cx - 64}
                    y={integral.baseY - integral.washedH - 17}
                    width="128"
                    height="15"
                    rx="2"
                    fill={p.cardBg}
                    stroke={p.paredes}
                    strokeWidth="0.9"
                  />
                  <text
                    x={integral.cx}
                    y={integral.baseY - integral.washedH - 6.5}
                    textAnchor="middle"
                    fill={p.paredes}
                    fontSize="8.5"
                    fontWeight="700"
                    fontFamily={MONO}
                  >
                    H lavada = {formatEsNumber(result.washedHeightM, 2)} m
                  </text>
                </g>
              )}
              {/* Top Curb Angle (API 650 §5.9.6) */}
              <rect
                x={integral.left - 3}
                y={integral.topY - 3}
                width={integral.drawW + 6}
                height="4.5"
                fill={p.strokeMain}
              />
            </g>

            {/* Optional Sludge Layer Overlay */}
            {layers.showSludge && input.enabledActivities.extraccionLodos && integral.sludgeH > 0 && (
              <g pointerEvents="none">
                <rect
                  x={integral.left + integral.wallPx}
                  y={integral.baseY - integral.sludgeH - 5}
                  width={integral.drawW - integral.wallPx * 2}
                  height={integral.sludgeH}
                  fill={p.sludge}
                />
                <rect
                  x={integral.left + integral.wallPx}
                  y={integral.baseY - integral.sludgeH - 5}
                  width={integral.drawW - integral.wallPx * 2}
                  height={integral.sludgeH}
                  fill={`url(#sludge-${uid})`}
                />
                <text
                  x={integral.left + integral.wallPx + 36}
                  y={integral.baseY - integral.sludgeH - 8}
                  fill={p.sludgeStroke}
                  fontSize="8.5"
                  fontWeight="700"
                  fontFamily={MONO}
                >
                  Lodo: {formatEsNumber(input.sludgeThicknessCm, 0)} cm ({formatEsNumber(result.sludgeVolumeM3, 0)} m³)
                </text>
              </g>
            )}

            {/* Internal Floor Plate (PISO) */}
            <g opacity={opacityFor('piso')} {...interactiveProps('piso')}>
              <rect
                x={integral.left - 6}
                y={integral.baseY - 5}
                width={integral.drawW + 12}
                height="6"
                fill={p.piso}
              />
              {/* Annular plate thickened ends (API 650 §5.5) */}
              <rect
                x={integral.left - 6}
                y={integral.baseY - 7}
                width="26"
                height="8"
                fill={p.piso}
                stroke={p.strokeMain}
                strokeWidth="0.8"
              />
              <rect
                x={integral.right - 20}
                y={integral.baseY - 7}
                width="26"
                height="8"
                fill={p.piso}
                stroke={p.strokeMain}
                strokeWidth="0.8"
              />
              {/* Critical Zone 3" highlight ticks */}
              <rect
                x={integral.left + integral.wallPx}
                y={integral.baseY - 9}
                width="6"
                height="9"
                fill={p.critical}
              />
              <rect
                x={integral.right - integral.wallPx - 6}
                y={integral.baseY - 9}
                width="6"
                height="9"
                fill={p.critical}
              />
              {/* Sump pit */}
              <rect
                x={integral.cx + integral.drawW * 0.34}
                y={integral.baseY}
                width="16"
                height="9"
                fill={p.cardBg}
                stroke={p.piso}
                strokeWidth="1.4"
              />
            </g>

            {/* Internal Roof Columns / Parales Projected in Section */}
            <g opacity={opacityFor('parales')} {...interactiveProps('parales')}>
              {sectionColumnRadii.map((col, idx) => {
                const halfInner = integral.drawW / 2 - integral.wallPx - 2;
                const xPos = integral.cx + col.ratio * halfInner;
                const colTopY = isFloating
                  ? integral.baseY - 5 - Math.min(integral.drawH * 0.45, Math.max(18, (input.columnHeightM / result.shellHeightM) * integral.drawH))
                  : integral.topY - integral.coneH * (1 - Math.abs(col.ratio));
                return (
                  <g key={`scol-${idx}`}>
                    <rect
                      x={xPos - 2.6}
                      y={colTopY}
                      width="5.2"
                      height={Math.max(8, integral.baseY - 5 - colTopY)}
                      fill={p.parales}
                      stroke={p.strokeMain}
                      strokeWidth="0.6"
                    />
                    {/* Base bearing / wear plate (API 650 §5.10.4.5) */}
                    <rect
                      x={xPos - 6}
                      y={integral.baseY - 7.5}
                      width="12"
                      height="3"
                      fill={p.parales}
                      stroke={p.strokeMain}
                      strokeWidth="0.5"
                    />
                    {/* Girder cap bracket */}
                    {!isFloating && (
                      <rect
                        x={xPos - 5}
                        y={colTopY - 1}
                        width="10"
                        height="3.5"
                        fill={p.parales}
                      />
                    )}
                  </g>
                );
              })}
            </g>

            {/* Roof Structure (Cone or Floating) */}
            <g opacity={opacityFor('techo')} {...interactiveProps('techo')}>
              {!isFloating ? (
                <g>
                  <polygon
                    points={`${integral.left - 3},${integral.topY} ${integral.cx},${integral.topY - integral.coneH} ${integral.right + 3},${integral.topY}`}
                    fill={p.techoFill}
                    stroke={p.techo}
                    strokeWidth="2.2"
                  />
                  {/* Horizontal eave reference dashed line */}
                  <line
                    x1={integral.left + integral.wallPx}
                    y1={integral.topY}
                    x2={integral.right - integral.wallPx}
                    y2={integral.topY}
                    stroke={p.techo}
                    strokeWidth="0.8"
                    strokeDasharray="4 3"
                  />
                  {/* Center P/V Vent (API 2000) */}
                  <rect
                    x={integral.cx - 4.5}
                    y={integral.topY - integral.coneH - 11}
                    width="9"
                    height="11"
                    fill={p.cardBg}
                    stroke={p.strokeMain}
                    strokeWidth="1"
                  />
                  <polygon
                    points={`${integral.cx - 8},${integral.topY - integral.coneH - 11} ${integral.cx},${integral.topY - integral.coneH - 17} ${integral.cx + 8},${integral.topY - integral.coneH - 11}`}
                    fill={p.techo}
                  />
                  {/* Perimeter safety handrail */}
                  <line
                    x1={integral.left}
                    y1={integral.topY - 9}
                    x2={integral.left + 26}
                    y2={integral.topY - 9}
                    stroke={p.safety}
                    strokeWidth="1.2"
                  />
                  <line
                    x1={integral.right - 26}
                    y1={integral.topY - 9}
                    x2={integral.right}
                    y2={integral.topY - 9}
                    stroke={p.safety}
                    strokeWidth="1.2"
                  />
                  {/* Generatrix & rise callout on roof right slope */}
                  {layers.showDimensions && (
                    <g>
                      <line
                        x1={integral.cx}
                        y1={integral.topY}
                        x2={integral.cx}
                        y2={integral.topY - integral.coneH}
                        stroke={p.techo}
                        strokeWidth="1.2"
                      />
                      <text
                        x={integral.cx + 5}
                        y={integral.topY - integral.coneH / 2 + 3}
                        fill={p.techo}
                        fontSize="8.5"
                        fontWeight="700"
                        fontFamily={MONO}
                      >
                        h={formatEsNumber(result.coneRiseM, 2)} m
                      </text>
                      <text
                        x={integral.cx + integral.drawW * 0.27}
                        y={integral.topY - integral.coneH * 0.56 - 6}
                        textAnchor="middle"
                        fill={p.techo}
                        fontSize="9"
                        fontWeight="700"
                        fontFamily={MONO}
                      >
                        g = {formatEsNumber(result.generatrixUsedM, 3)} m
                      </text>
                    </g>
                  )}
                </g>
              ) : (
                <g>
                  {(() => {
                    const legH = Math.min(
                      integral.drawH * 0.45,
                      Math.max(18, (input.columnHeightM / result.shellHeightM) * integral.drawH)
                    );
                    const deckY = integral.baseY - 5 - legH;
                    const pontW = Math.max(16, (result.pontoonWidthM / result.rIntM) * (integral.drawW / 2));
                    return (
                      <g>
                        <rect
                          x={integral.left + integral.wallPx + 3}
                          y={deckY - 10}
                          width={pontW}
                          height="13"
                          fill={p.techoFill}
                          stroke={p.techo}
                          strokeWidth="1.8"
                        />
                        <rect
                          x={integral.right - integral.wallPx - 3 - pontW}
                          y={deckY - 10}
                          width={pontW}
                          height="13"
                          fill={p.techoFill}
                          stroke={p.techo}
                          strokeWidth="1.8"
                        />
                        <rect
                          x={integral.left + integral.wallPx + 3 + pontW}
                          y={deckY - 3}
                          width={Math.max(12, integral.drawW - integral.wallPx * 2 - 6 - pontW * 2)}
                          height="6"
                          fill={p.techo}
                        />
                        <text
                          x={integral.cx}
                          y={deckY - 14}
                          textAnchor="middle"
                          fill={p.techo}
                          fontSize="9"
                          fontWeight="700"
                          fontFamily={MONO}
                        >
                          TECHO FLOTANTE (POS. MANTTO. {formatEsNumber(input.columnHeightM, 2)} m)
                        </text>
                      </g>
                    );
                  })()}
                </g>
              )}
            </g>

            {/* Spiral Stairway (Left) & 24" Manway + Nozzle (Right) */}
            <g stroke={p.safety} strokeWidth="1.1" fill="none">
              <line x1={integral.left - 10} y1={integral.baseY} x2={integral.left - 10} y2={integral.topY - 10} />
              {Array.from({ length: 10 }, (_, i) => {
                const sy = integral.baseY - ((i + 1) / 11) * integral.drawH;
                return <line key={`st-${i}`} x1={integral.left - 10} y1={sy} x2={integral.left} y2={sy} strokeWidth="0.9" />;
              })}
            </g>
            <g>
              <rect
                x={integral.right}
                y={integral.baseY - 22}
                width="13"
                height="11"
                fill={p.cardBg}
                stroke={p.strokeMain}
                strokeWidth="1.2"
              />
              <line x1={integral.right + 13} y1={integral.baseY - 25} x2={integral.right + 13} y2={integral.baseY - 8} stroke={p.critical} strokeWidth="2.2" />
              <circle cx={integral.left + integral.drawW * 0.16} cy={integral.baseY - 21} r="5.5" fill="none" stroke={p.strokeMain} strokeWidth="1.2" />
            </g>

            {/* Elevation Dimensions */}
            {layers.showDimensions && (
              <g>
                {/* Top Nominal Diameter Ø_nom */}
                {(() => {
                  const dy = integral.topY - integral.coneH - 36;
                  return (
                    <g>
                      <line x1={integral.left} y1={integral.topY - 4} x2={integral.left} y2={dy - 5} stroke={p.strokeMuted} strokeWidth="0.8" />
                      <line x1={integral.right} y1={integral.topY - 4} x2={integral.right} y2={dy - 5} stroke={p.strokeMuted} strokeWidth="0.8" />
                      <line
                        x1={integral.left + 4}
                        y1={dy}
                        x2={integral.right - 4}
                        y2={dy}
                        stroke={p.strokeMain}
                        strokeWidth="1.4"
                        markerStart={`url(#arr-main-${uid})`}
                        markerEnd={`url(#arr-main-${uid})`}
                      />
                      <rect x={integral.cx - 108} y={dy - 19} width="216" height="16" rx="2" fill={p.cardBg} stroke={p.strokeHairline} />
                      <text x={integral.cx} y={dy - 8} textAnchor="middle" fill={p.textPrimary} fontSize="10" fontWeight="700" fontFamily={MONO}>
                        Ø nom = {formatEsNumber(result.dNomM, 3)} m · t = {formatEsNumber(result.tMm, 1, true)} mm
                      </text>
                    </g>
                  );
                })()}

                {/* Bottom Internal Diameter Ø_int */}
                {(() => {
                  const dy = integral.baseY + integral.ringWallH + 20;
                  return (
                    <g>
                      <line x1={integral.left + integral.wallPx} y1={integral.baseY + integral.ringWallH} x2={integral.left + integral.wallPx} y2={dy + 5} stroke={p.piso} strokeWidth="0.8" />
                      <line x1={integral.right - integral.wallPx} y1={integral.baseY + integral.ringWallH} x2={integral.right - integral.wallPx} y2={dy + 5} stroke={p.piso} strokeWidth="0.8" />
                      <line
                        x1={integral.left + integral.wallPx + 4}
                        y1={dy}
                        x2={integral.right - integral.wallPx - 4}
                        y2={dy}
                        stroke={p.piso}
                        strokeWidth="1.4"
                        markerStart={`url(#arr-piso-${uid})`}
                        markerEnd={`url(#arr-piso-${uid})`}
                      />
                      <rect x={integral.cx - 118} y={dy + 5} width="236" height="16" rx="2" fill={p.cardBg} stroke={p.piso} strokeWidth="0.8" />
                      <text x={integral.cx} y={dy + 16} textAnchor="middle" fill={p.piso} fontSize="9.5" fontWeight="700" fontFamily={MONO}>
                        Ø int = {formatEsNumber(result.dIntM, 3)} m · R int = {formatEsNumber(result.rIntM, 3)} m
                      </text>
                    </g>
                  );
                })()}

                {/* Right Shell Height H */}
                {(() => {
                  const dx = integral.right + 28;
                  const midY = (integral.topY + integral.baseY) / 2;
                  return (
                    <g>
                      <line x1={integral.right + 3} y1={integral.topY} x2={dx + 6} y2={integral.topY} stroke={p.paredes} strokeWidth="0.8" />
                      <line x1={integral.right + 3} y1={integral.baseY} x2={dx + 6} y2={integral.baseY} stroke={p.paredes} strokeWidth="0.8" />
                      <line
                        x1={dx}
                        y1={integral.topY + 4}
                        x2={dx}
                        y2={integral.baseY - 4}
                        stroke={p.paredes}
                        strokeWidth="1.4"
                        markerStart={`url(#arr-par-${uid})`}
                        markerEnd={`url(#arr-par-${uid})`}
                      />
                      <text x={dx + 7} y={midY - 3} fill={p.paredes} fontSize="9.5" fontWeight="700" fontFamily={MONO}>
                        H = {formatEsNumber(result.shellHeightM, 3)} m
                      </text>
                      <text x={dx + 7} y={midY + 9} fill={p.textMuted} fontSize="8" fontFamily={MONO}>
                        ({formatEsNumber(result.shellHeightM * 3.28084, 1)} ft · {result.courses.length} vir.)
                      </text>
                    </g>
                  );
                })()}

                {/* Left Area Callout Chips (clean hairline, aligned vertically) */}
                {[
                  { key: 'techo' as const, y: 120, color: p.techo, title: 'TECHO', val: roofStr },
                  { key: 'paredes' as const, y: 205, color: p.paredes, title: 'PAREDES', val: wallStr },
                  { key: 'parales' as const, y: 290, color: p.parales, title: `PARALES (${result.activeColumnCount})`, val: colStr },
                  { key: 'piso' as const, y: 375, color: p.piso, title: 'PISO', val: floorStr },
                ].map((c) => (
                  <g key={c.key} opacity={opacityFor(c.key)} {...interactiveProps(c.key)}>
                    <rect x="26" y={c.y - 18} width="84" height="34" rx="2.5" fill={p.cardBg} stroke={c.color} strokeWidth={activePartida === c.key ? '1.8' : '0.9'} />
                    <text x="32" y={c.y - 5.5} fill={c.color} fontSize="7.2" fontWeight="700" fontFamily={MONO}>
                      {c.title}
                    </text>
                    <text x="32" y={c.y + 8.5} fill={p.textPrimary} fontSize="8.9" fontWeight="700" fontFamily={MONO}>
                      {c.val}
                    </text>
                  </g>
                ))}
              </g>
            )}

            {/* Cone exaggeration subtle note */}
            {integral.coneExaggerated && (
              <text x="34" y="479" fill={p.textMuted} fontSize="8.5" fontFamily={SANS}>
                Nota: flecha vertical del techo cónico ({formatEsNumber(result.coneRiseM, 3)} m, pendiente {result.slopeLabel}) ampliada visualmente para legibilidad.
              </text>
            )}

            {/* RIGHT PANEL: PLAN VIEW (PLANTA + DISTRIBUCIÓN API 650) */}
            <text x="640" y="42" fill={p.textPrimary} fontSize="12.5" fontWeight="700" fontFamily={MONO}>
              VISTA EN PLANTA · DISTRIBUCIÓN API 650
            </text>
            <text x="640" y="58" fill={p.textMuted} fontSize="10.5" fontFamily={SANS}>
              {isFloating
                ? `Pontón anular (${formatEsNumber(result.pontoonWidthM, 2)} m) · P_int = ${formatEsNumber(result.perimeterIntUsedM, 2)} m`
                : `Anillos de parales: ${result.columnRingSummaryLabel} (ref. API 650 §5.10.4)`}
            </text>

            {/* Ringwall outer ring */}
            <circle
              cx={integral.planCx}
              cy={integral.planCy}
              r={integral.planR + 10}
              fill={p.concrete}
              fillOpacity="0.45"
              stroke={p.concreteStroke}
              strokeWidth="1"
              strokeDasharray="4 3"
            />
            {/* Floor circle */}
            <g opacity={opacityFor('piso')} {...interactiveProps('piso')}>
              <circle
                cx={integral.planCx}
                cy={integral.planCy}
                r={integral.planR}
                fill={p.pisoFill}
                stroke={p.paredes}
                strokeWidth="3.5"
              />
              {/* Bottom sketch plate pattern */}
              <circle
                cx={integral.planCx}
                cy={integral.planCy}
                r={integral.planR - 3}
                fill={`url(#plategrid-${uid})`}
              />
              {/* Annular plate ring (API 650 §5.5) */}
              <circle
                cx={integral.planCx}
                cy={integral.planCy}
                r={integral.planR - 11}
                fill="none"
                stroke={p.piso}
                strokeWidth="1"
                strokeDasharray="3 2"
              />
            </g>

            {/* Radial Rafters (API 650 §5.10.4.3) */}
            {layers.showRafters && !isFloating && (
              <g opacity={opacityFor('techo') * 0.45} pointerEvents="none">
                {Array.from({ length: 16 }, (_, i) => {
                  const ang = (i / 16) * Math.PI * 2;
                  return (
                    <line
                      key={`rf-${i}`}
                      x1={integral.planCx}
                      y1={integral.planCy}
                      x2={integral.planCx + Math.cos(ang) * (integral.planR - 3)}
                      y2={integral.planCy + Math.sin(ang) * (integral.planR - 3)}
                      stroke={p.techo}
                      strokeWidth="0.7"
                    />
                  );
                })}
              </g>
            )}

            {/* Floating roof pontoon overlay in plan */}
            {isFloating && (
              <g opacity={opacityFor('techo')} {...interactiveProps('techo')}>
                {(() => {
                  const innerR = Math.max(
                    30,
                    integral.planR * (1 - result.pontoonWidthM / result.rIntM)
                  );
                  return (
                    <>
                      <circle
                        cx={integral.planCx}
                        cy={integral.planCy}
                        r={integral.planR - 4}
                        fill={p.techoFill}
                        stroke={p.techo}
                        strokeWidth="1.6"
                      />
                      <circle
                        cx={integral.planCx}
                        cy={integral.planCy}
                        r={innerR}
                        fill={p.sheetBg}
                        fillOpacity="0.65"
                        stroke={p.techo}
                        strokeWidth="1.4"
                      />
                    </>
                  );
                })()}
              </g>
            )}

            {/* Concentric Girder / Column Rings */}
            <g opacity={opacityFor('parales')} {...interactiveProps('parales')}>
              {result.columnRings.map((ring) => {
                if (ring.radiusRatio <= 0.01) return null;
                const rr = ring.radiusRatio * (integral.planR - 4);
                return (
                  <g key={`pr-${ring.id}`}>
                    <circle
                      cx={integral.planCx}
                      cy={integral.planCy}
                      r={rr}
                      fill="none"
                      stroke={p.parales}
                      strokeWidth="1.1"
                      strokeDasharray="5 3"
                    />
                  </g>
                );
              })}
              {/* All Column Markers */}
              {result.allColumns.map((col) => {
                const px = integral.planCx + (col.xM / result.rIntM) * (integral.planR - 4);
                const py = integral.planCy + (col.yM / result.rIntM) * (integral.planR - 4);
                return (
                  <circle
                    key={col.id}
                    cx={px}
                    cy={py}
                    r={result.activeColumnCount > 30 ? 3.2 : 4.6}
                    fill={p.parales}
                    stroke={p.strokeMain}
                    strokeWidth="0.9"
                  />
                );
              })}
            </g>

            {/* Cardinal Axes & Labels */}
            <line
              x1={integral.planCx - integral.planR - 22}
              y1={integral.planCy}
              x2={integral.planCx + integral.planR + 22}
              y2={integral.planCy}
              stroke={p.centerLine}
              strokeWidth="0.8"
              strokeDasharray="8 4 2 4"
              strokeOpacity="0.7"
            />
            <line
              x1={integral.planCx}
              y1={integral.planCy - integral.planR - 22}
              x2={integral.planCx}
              y2={integral.planCy + integral.planR + 22}
              stroke={p.centerLine}
              strokeWidth="0.8"
              strokeDasharray="8 4 2 4"
              strokeOpacity="0.7"
            />
            <text x={integral.planCx} y={integral.planCy - integral.planR - 27} textAnchor="middle" fill={p.textPrimary} fontSize="10" fontWeight="700" fontFamily={MONO}>
              N 0°
            </text>
            <text x={integral.planCx + integral.planR + 27} y={integral.planCy + 3.5} fill={p.textPrimary} fontSize="10" fontWeight="700" fontFamily={MONO}>
              E 90°
            </text>
            <text x={integral.planCx} y={integral.planCy + integral.planR + 34} textAnchor="middle" fill={p.textPrimary} fontSize="10" fontWeight="700" fontFamily={MONO}>
              S 180°
            </text>
            <text x={integral.planCx - integral.planR - 27} y={integral.planCy + 3.5} textAnchor="end" fill={p.textPrimary} fontSize="10" fontWeight="700" fontFamily={MONO}>
              O 270°
            </text>

            {/* 24" Manways & Stair Arc */}
            <path
              d={`M ${integral.planCx - integral.planR - 6} ${integral.planCy} A ${integral.planR + 6} ${integral.planR + 6} 0 0 1 ${integral.planCx} ${integral.planCy - integral.planR - 6}`}
              fill="none"
              stroke={p.safety}
              strokeWidth="3.5"
              strokeDasharray="3 2.5"
            />
            <rect x={integral.planCx - 4.5} y={integral.planCy + integral.planR} width="9" height="10" fill={p.critical} stroke={p.strokeMain} strokeWidth="0.8" />
            <rect x={integral.planCx - 4.5} y={integral.planCy - integral.planR - 10} width="9" height="10" fill={p.critical} stroke={p.strokeMain} strokeWidth="0.8" />
            <text x={integral.planCx + 10} y={integral.planCy - integral.planR - 5} fill={p.textMuted} fontSize="7.8" fontFamily={MONO}>
              MH {input.manwayDiameterIn}&quot;
            </text>

            {/* Plan Bottom Diameter Dimension */}
            {layers.showDimensions && (
              <g>
                <line
                  x1={integral.planCx - integral.planR + 4}
                  y1={454}
                  x2={integral.planCx + integral.planR - 4}
                  y2={454}
                  stroke={p.paredes}
                  strokeWidth="1.4"
                  markerStart={`url(#arr-par-${uid})`}
                  markerEnd={`url(#arr-par-${uid})`}
                />
                <text x={integral.planCx} y={471} textAnchor="middle" fill={p.paredes} fontSize="9.5" fontWeight="700" fontFamily={MONO}>
                  P int = {formatEsNumber(result.perimeterIntUsedM, 2)} m · Ø int = {formatEsNumber(result.dIntM, 3)} m
                </text>
              </g>
            )}

            {/* Plan Ring Legend Mini List */}
            {!isFloating && result.columnRings.length > 0 && (
              <g>
                <text x="640" y="92" fill={p.parales} fontSize="8.5" fontWeight="700" fontFamily={MONO}>
                  ANILLOS ({result.activeColumnCount} UND):
                </text>
                {result.columnRings.slice(0, 4).map((ring, idx) => (
                  <text key={ring.id} x="640" y={105 + idx * 12} fill={p.textSecondary} fontSize="8" fontFamily={MONO}>
                    • {ring.count}× {ring.radiusM <= 0.01 ? 'r = 0,0 m' : `r = ${formatEsNumber(ring.radiusM, 2)} m`}
                  </text>
                ))}
              </g>
            )}

            {/* BOTTOM TITLE BLOCK (CAJETÍN TÉCNICO) */}
            <rect x="18" y="492" width="1084" height="110" fill={p.cardBg} stroke={p.strokeMain} strokeWidth="1.2" />
            <rect x="18" y="492" width="1084" height="30" fill={p.headerBand} />
            <text x="32" y="511" fill={p.headerBandText} fontSize="11.5" fontWeight="700" fontFamily={MONO}>
              {input.tankCode} · CONSOLIDADO DE SUPERFICIES INTERNAS LIMPIADAS (VALUACIONES)
            </text>
            <text x="1088" y="511" textAnchor="end" fill={p.headerBandText} fontSize="9.5" fontFamily={MONO}>
              API 650 / API 653 / API 2015 · SSPC-SP-1
            </text>

            {[210, 390, 575, 745, 900].map((vx) => (
              <line key={vx} x1={vx} y1="522" x2={vx} y2="602" stroke={p.strokeHairline} strokeWidth="0.9" />
            ))}
            <rect x="900" y="522" width="202" height="80" fill={p.totalFill} />

            {/* Cell 1 */}
            <text x="30" y="542" fill={p.textMuted} fontSize="8.5" fontWeight="700" fontFamily={SANS}>DIÁMETROS / ESPESOR</text>
            <text x="30" y="562" fill={p.textPrimary} fontSize="12" fontWeight="700" fontFamily={MONO}>
              Øn {formatEsNumber(result.dNomM, 3)} m
            </text>
            <text x="30" y="578" fill={p.textSecondary} fontSize="9.5" fontFamily={MONO}>
              Øi {formatEsNumber(result.dIntM, 3)} m · t={formatEsNumber(result.tMm, 1, true)} mm
            </text>
            <text x="30" y="592" fill={p.textMuted} fontSize="8.2" fontFamily={MONO}>
              Ri = {formatEsNumber(result.rIntM, 3)} m
            </text>

            {/* Cell 2 */}
            <text x="222" y="542" fill={p.textMuted} fontSize="8.5" fontWeight="700" fontFamily={SANS}>ALTURA / VIROLAS</text>
            <text x="222" y="562" fill={p.paredes} fontSize="12" fontWeight="700" fontFamily={MONO}>
              H = {formatEsNumber(result.shellHeightM, 3)} m
            </text>
            <text x="222" y="578" fill={p.textSecondary} fontSize="9.5" fontFamily={MONO}>
              {result.courses.length} virolas ({formatEsNumber(result.shellHeightM / result.courses.length, 2)} m c/u)
            </text>
            <text x="222" y="592" fill={p.textMuted} fontSize="8.2" fontFamily={MONO}>
              P int = {formatEsNumber(result.perimeterIntUsedM, 2)} m
            </text>

            {/* Cell 3 */}
            <text x="402" y="542" fill={p.textMuted} fontSize="8.5" fontWeight="700" fontFamily={SANS}>TECHO / GENERATRIZ</text>
            <text x="402" y="562" fill={p.techo} fontSize="12" fontWeight="700" fontFamily={MONO}>
              {isFloating ? 'FLOTANTE' : `g = ${formatEsNumber(result.generatrixUsedM, 3)} m`}
            </text>
            <text x="402" y="578" fill={p.textSecondary} fontSize="9.5" fontFamily={MONO}>
              {isFloating ? `Pontón ${formatEsNumber(result.pontoonWidthM, 2)} m` : `hc = ${formatEsNumber(result.coneRiseM, 3)} m (${formatEsNumber(result.coneAngleDeg, 2)}°)`}
            </text>
            <text x="402" y="592" fill={p.textMuted} fontSize="8.2" fontFamily={MONO}>
              {result.slopeLabel}
            </text>

            {/* Cell 4 */}
            <text x="587" y="542" fill={p.textMuted} fontSize="8.5" fontWeight="700" fontFamily={SANS}>PARALES / SOPORTES</text>
            <text x="587" y="562" fill={p.parales} fontSize="12" fontWeight="700" fontFamily={MONO}>
              {result.activeColumnCount} und · Ø {formatEsNumber(result.columnDiaInEffective, 2, true)}&quot;
            </text>
            <text x="587" y="578" fill={p.textSecondary} fontSize="9.5" fontFamily={MONO}>
              {result.columnRingSummaryLabel}
            </text>
            <text x="587" y="592" fill={p.textMuted} fontSize="8.2" fontFamily={MONO}>
              {result.activeColumnCount > 0 ? `${formatEsNumber(result.columnAreaUniformEachM2, 2)} m²/und` : 'Sin columnas'}
            </text>

            {/* Cell 5 */}
            <text x="757" y="542" fill={p.textMuted} fontSize="8.5" fontWeight="700" fontFamily={SANS}>VOLUMEN INTERNO</text>
            <text x="757" y="562" fill={p.textPrimary} fontSize="12" fontWeight="700" fontFamily={MONO}>
              {formatEsNumber(result.totalInternalVolumeM3, 1)} m³
            </text>
            <text x="757" y="578" fill={p.textSecondary} fontSize="9.5" fontFamily={MONO}>
              {formatEsNumber(result.totalInternalVolumeBbl, 0)} Bbl
            </text>
            <text x="757" y="592" fill={p.textMuted} fontSize="8.2" fontFamily={MONO}>
              Rev: {input.reviewers.slice(0, 22)}
            </text>

            {/* Cell 6: Total */}
            <text x="914" y="542" fill={p.textMuted} fontSize="8.5" fontWeight="700" fontFamily={SANS}>ÁREA TOTAL LAVADA</text>
            <text x="914" y="568" fill={theme === 'paper' ? '#0f3d56' : '#38bdf8'} fontSize="18" fontWeight="700" fontFamily={MONO}>
              {totalStr}
            </text>
            <text x="914" y="588" fill={p.textSecondary} fontSize="8.5" fontFamily={MONO}>
              {input.precisionMode === 'valuacion' ? 'Criterio valuación' : 'Cálculo exacto π'} · {input.sheetDate}
            </text>
          </g>
        )}

        {/* ================================================================= */}
        {/* VIEW 2: DESGLOSE GEOMÉTRICO (4 PARTIDAS EXPLOTADAS — 1120 x 700)  */}
        {/* ================================================================= */}
        {viewMode === 'desglose' && (
          <g>
            {/* Sheet Title Header */}
            <rect x="18" y="18" width="1084" height="36" fill={p.headerBand} />
            <text x="32" y="40" fill={p.headerBandText} fontSize="12.5" fontWeight="700" fontFamily={MONO}>
              {input.tankCode} · DESGLOSE GEOMÉTRICO Y DESARROLLO DE SUPERFICIES (4 PARTIDAS)
            </text>
            <text x="1088" y="40" textAnchor="end" fill={p.headerBandText} fontSize="10" fontFamily={MONO}>
              Ø nom = {formatEsNumber(result.dNomM, 3)} m · t = {formatEsNumber(result.tMm, 1, true)} mm · H = {formatEsNumber(result.shellHeightM, 3)} m
            </text>

            {/* Q1: PISO (x:28, y:64, w:526, h:280) */}
            <g opacity={opacityFor('piso')} {...interactiveProps('piso')}>
              <rect x="28" y="64" width="526" height="280" fill={p.cardBg} stroke={activePartida === 'piso' ? p.piso : p.strokeHairline} strokeWidth={activePartida === 'piso' ? 2 : 1} />
              <rect x="28" y="64" width="526" height="28" fill={p.pisoFill} />
              <line x1="28" y1="92" x2="554" y2="92" stroke={p.piso} strokeWidth="1" />
              <text x="40" y="82" fill={p.piso} fontSize="11" fontWeight="700" fontFamily={MONO}>
                1. PISO / FONDO CIRCULAR
              </text>
              <text x="542" y="82" textAnchor="end" fill={p.textMuted} fontSize="9" fontFamily={MONO}>
                API 650 §5.4–5.5 · API 653 §4.4
              </text>

              {/* Circle diagram */}
              <circle cx="155" cy="208" r="82" fill={p.pisoFill} stroke={p.paredes} strokeWidth="3.5" />
              <circle cx="155" cy="208" r="79" fill={`url(#plategrid-${uid})`} />
              <circle cx="155" cy="208" r="71" fill="none" stroke={p.piso} strokeWidth="1" strokeDasharray="3 2" />
              {/* Center & Radius */}
              <circle cx="155" cy="208" r="3" fill={p.piso} />
              <line x1="158" y1="208" x2="233" y2="208" stroke={p.piso} strokeWidth="1.8" markerEnd={`url(#arr-piso-${uid})`} />
              <text x="195" y="201" textAnchor="middle" fill={p.textPrimary} fontSize="9.5" fontWeight="700" fontFamily={MONO}>
                R = {formatEsNumber(input.floorBasis === 'nominal' ? result.rNomM : result.rIntM, 3)} m
              </text>
              {/* Diameter bottom */}
              <line x1="77" y1="306" x2="233" y2="306" stroke={p.strokeMain} strokeWidth="1.3" markerStart={`url(#arr-main-${uid})`} markerEnd={`url(#arr-main-${uid})`} />
              <text x="155" y="321" textAnchor="middle" fill={p.textSecondary} fontSize="9.2" fontWeight="700" fontFamily={MONO}>
                Ø nom = {formatEsNumber(result.dNomM, 3)} m · Ø int = {formatEsNumber(result.dIntM, 3)} m
              </text>
              {/* Annular plate callout */}
              <text x="155" y="118" textAnchor="middle" fill={p.textMuted} fontSize="8" fontFamily={MONO}>
                Placa anular ≥ 600 mm · Zona crít. 3&quot; (76 mm)
              </text>

              {/* Formula block right */}
              <text x="278" y="130" fill={p.textMuted} fontSize="9" fontWeight="700" fontFamily={SANS}>FÓRMULA GEOMÉTRICA</text>
              <text x="278" y="150" fill={p.textPrimary} fontSize="13.5" fontWeight="700" fontFamily={MONO}>
                {result.partidasMap.piso.formula}
              </text>
              <text x="278" y="176" fill={p.textMuted} fontSize="9" fontWeight="700" fontFamily={SANS}>SUSTITUCIÓN</text>
              <text x="278" y="194" fill={p.textSecondary} fontSize="10" fontFamily={MONO}>
                {result.partidasMap.piso.substitution}
              </text>
              <text x="278" y="216" fill={p.textMuted} fontSize="8.8" fontFamily={SANS}>
                Base: {input.floorBasis === 'nominal' ? 'Ø nominal (criterio valuación)' : 'Ø interno (Ø nom − 2t)'}
              </text>
              <text x="278" y="232" fill={p.textMuted} fontSize="8.8" fontFamily={MONO}>
                Alt. Ø int: {formatEsNumber(result.floorInternalExactM2, 2)} m² · Huella parales: {formatEsNumber(result.columnFootprintTotalM2, 2)} m²
              </text>
              <rect x="278" y="252" width="256" height="58" rx="3" fill={p.pisoFill} stroke={p.piso} strokeWidth="1" />
              <text x="292" y="271" fill={p.piso} fontSize="8.5" fontWeight="700" fontFamily={MONO}>
                ÁREA DE PISO ({formatEsNumber(result.partidasMap.piso.sharePct, 1)}% DEL TOTAL)
              </text>
              <text x="292" y="297" fill={p.textPrimary} fontSize="20" fontWeight="700" fontFamily={MONO}>
                {floorStr}
              </text>
            </g>

            {/* Q2: PAREDES DESARROLLADAS (x:566, y:64, w:526, h:280) */}
            <g opacity={opacityFor('paredes')} {...interactiveProps('paredes')}>
              <rect x="566" y="64" width="526" height="280" fill={p.cardBg} stroke={activePartida === 'paredes' ? p.paredes : p.strokeHairline} strokeWidth={activePartida === 'paredes' ? 2 : 1} />
              <rect x="566" y="64" width="526" height="28" fill={p.paredesFill} />
              <line x1="566" y1="92" x2="1092" y2="92" stroke={p.paredes} strokeWidth="1" />
              <text x="578" y="82" fill={p.paredes} fontSize="11" fontWeight="700" fontFamily={MONO}>
                2. PAREDES · CILINDRO DESARROLLADO
              </text>
              <text x="1080" y="82" textAnchor="end" fill={p.textMuted} fontSize="9" fontFamily={MONO}>
                API 650 §5.6 · API 653 §4.3
              </text>

              {/* Top length dimension L = P_int */}
              <line x1="634" y1="122" x2="1056" y2="122" stroke={p.paredes} strokeWidth="1.4" markerStart={`url(#arr-par-${uid})`} markerEnd={`url(#arr-par-${uid})`} />
              <text x="845" y="114" textAnchor="middle" fill={p.paredes} fontSize="9.8" fontWeight="700" fontFamily={MONO}>
                L = P int = π × {formatEsNumber(result.dIntM, 3)} m = {formatEsNumber(result.perimeterIntUsedM, 2)} m
              </text>

              {/* Unrolled rectangle */}
              <rect x="630" y="132" width="430" height="106" fill={p.shellFill} stroke={p.paredes} strokeWidth="1.8" />
              {/* Washed band */}
              {(() => {
                const wr = result.shellHeightM > 0 ? result.washedHeightM / result.shellHeightM : 1;
                const wh = 106 * wr;
                return <rect x="631" y={237 - wh} width="428" height={wh} fill={p.paredesFill} />;
              })()}
              {/* Courses V1..Vn */}
              {result.courses.map((c, idx) => {
                const ch = 106 / result.courses.length;
                const yTop = 238 - (idx + 1) * ch;
                const yMid = yTop + ch / 2 + 3;
                return (
                  <g key={c.code}>
                    {idx < result.courses.length - 1 && (
                      <line x1="630" y1={yTop} x2="1060" y2={yTop} stroke={p.paredes} strokeWidth="0.7" strokeDasharray="4 3" />
                    )}
                    <text x="640" y={yMid} fill={p.paredes} fontSize="8" fontWeight="700" fontFamily={MONO}>
                      {c.code} ({formatEsNumber(c.heightM, 2)} m)
                    </text>
                    <text x="1050" y={yMid} textAnchor="end" fill={p.textSecondary} fontSize="8" fontFamily={MONO}>
                      {formatEsNumber(c.areaM2, 2)} m² · t≈{formatEsNumber(c.nominalThicknessMm, 0)} mm
                    </text>
                  </g>
                );
              })}

              {/* Left vertical height arrow */}
              <line x1="612" y1="136" x2="612" y2="234" stroke={p.strokeMain} strokeWidth="1.3" markerStart={`url(#arr-main-${uid})`} markerEnd={`url(#arr-main-${uid})`} />
              <text x="605" y="185" textAnchor="middle" transform="rotate(-90 605 185)" fill={p.textPrimary} fontSize="9.2" fontWeight="700" fontFamily={MONO}>
                H = {formatEsNumber(result.washedHeightM, 3)} m
              </text>

              {/* Bottom formula & result */}
              <text x="586" y="264" fill={p.textMuted} fontSize="8.5" fontWeight="700" fontFamily={SANS}>FÓRMULA Y SUSTITUCIÓN</text>
              <text x="586" y="282" fill={p.textPrimary} fontSize="11.5" fontWeight="700" fontFamily={MONO}>
                A = P int × H
              </text>
              <text x="586" y="299" fill={p.textSecondary} fontSize="9.8" fontFamily={MONO}>
                {result.partidasMap.paredes.substitution}
              </text>
              <text x="586" y="314" fill={p.textMuted} fontSize="8" fontFamily={MONO}>
                {input.precisionMode === 'valuacion'
                  ? `Exacto sin redondear P: ${formatEsNumber(result.partidasMap.paredes.areaExactM2, 3)} m²`
                  : `P int = π × ${formatEsNumber(result.dIntM, 3)} m`}
              </text>

              <rect x="854" y="254" width="222" height="58" rx="3" fill={p.paredesFill} stroke={p.paredes} strokeWidth="1" />
              <text x="866" y="273" fill={p.paredes} fontSize="8.3" fontWeight="700" fontFamily={MONO}>
                ÁREA PAREDES ({formatEsNumber(result.partidasMap.paredes.sharePct, 1)}%)
              </text>
              <text x="866" y="299" fill={p.textPrimary} fontSize="19" fontWeight="700" fontFamily={MONO}>
                {wallStr}
              </text>
            </g>

            {/* Q3: PARALES / COLUMNAS (x:28, y:356, w:526, h:280) */}
            <g opacity={opacityFor('parales')} {...interactiveProps('parales')}>
              <rect x="28" y="356" width="526" height="280" fill={p.cardBg} stroke={activePartida === 'parales' ? p.parales : p.strokeHairline} strokeWidth={activePartida === 'parales' ? 2 : 1} />
              <rect x="28" y="356" width="526" height="28" fill={p.paralesFill} />
              <line x1="28" y1="384" x2="554" y2="384" stroke={p.parales} strokeWidth="1" />
              <text x="40" y="374" fill={p.parales} fontSize="11" fontWeight="700" fontFamily={MONO}>
                3. PARALES / COLUMNAS ({result.activeColumnCount} UND)
              </text>
              <text x="542" y="374" textAnchor="end" fill={p.textMuted} fontSize="9" fontFamily={MONO}>
                {isFloating ? 'API 650 Anexo C' : 'API 650 §5.10.4.5'}
              </text>

              {/* Single column cylinder */}
              <ellipse cx="90" cy="432" rx="18" ry="6" fill={p.paralesFill} stroke={p.parales} strokeWidth="1.6" />
              <rect x="72" y="432" width="36" height="148" fill={p.paralesFill} stroke={p.parales} strokeWidth="1.6" />
              <ellipse cx="90" cy="580" rx="18" ry="6" fill={p.paralesFill} stroke={p.parales} strokeWidth="1.6" />
              <rect x="62" y="586" width="56" height="5" fill={p.parales} />
              <text x="90" y="416" textAnchor="middle" fill={p.parales} fontSize="9" fontWeight="700" fontFamily={MONO}>
                Ø {formatEsNumber(result.columnDiaInEffective, 2, true)}&quot;
              </text>
              <text x="90" y="606" textAnchor="middle" fill={p.textMuted} fontSize="8" fontFamily={MONO}>
                d = {formatEsNumber(result.columnDiaM, 3)} m
              </text>

              {/* Unroll arrow */}
              <line x1="120" y1="506" x2="148" y2="506" stroke={p.parales} strokeWidth="1.5" markerEnd={`url(#arr-col-${uid})`} />

              {/* Unrolled column sleeve */}
              <rect x="160" y="432" width="76" height="148" fill={p.paralesFill} stroke={p.parales} strokeWidth="1.6" strokeDasharray="5 2" />
              <text x="198" y="422" textAnchor="middle" fill={p.textSecondary} fontSize="8.5" fontWeight="700" fontFamily={MONO}>
                π·d = {formatEsNumber(result.columnPerimeterM, 3)} m
              </text>
              <text x="198" y="502" textAnchor="middle" fill={p.textPrimary} fontSize="9.5" fontWeight="700" fontFamily={MONO}>
                {formatEsNumber(result.columnAreaUniformEachM2, 2)} m²
              </text>
              <text x="198" y="516" textAnchor="middle" fill={p.textMuted} fontSize="8" fontFamily={MONO}>
                por unidad
              </text>
              <text x="198" y="598" textAnchor="middle" fill={p.textSecondary} fontSize="8.5" fontFamily={MONO}>
                H = {formatEsNumber(input.columnHeightM, 3)} m
              </text>
              <text x="198" y="612" textAnchor="middle" fill={p.parales} fontSize="9.5" fontWeight="700" fontFamily={MONO}>
                × {result.activeColumnCount} unidades
              </text>

              {/* Formula block right */}
              <text x="274" y="418" fill={p.textMuted} fontSize="9" fontWeight="700" fontFamily={SANS}>FÓRMULA Y DESARROLLO</text>
              <text x="274" y="438" fill={p.textPrimary} fontSize="13" fontWeight="700" fontFamily={MONO}>
                {result.partidasMap.parales.formula}
              </text>
              <text x="274" y="456" fill={p.textSecondary} fontSize="9.2" fontFamily={MONO}>
                {result.activeColumnCount} × {formatEsNumber(result.columnAreaUniformEachM2, 4)} m²
              </text>

              <text x="274" y="482" fill={p.textMuted} fontSize="8.5" fontWeight="700" fontFamily={SANS}>DISTRIBUCIÓN API 650 (REFERENCIAL)</text>
              {result.columnRings.length === 0 ? (
                <text x="274" y="499" fill={p.textMuted} fontSize="9" fontFamily={SANS}>Sin parales configurados.</text>
              ) : (
                result.columnRings.slice(0, 3).map((ring, idx) => (
                  <text key={ring.id} x="274" y={499 + idx * 13} fill={p.textSecondary} fontSize="8.5" fontFamily={MONO}>
                    • {ring.label}: {ring.count} und · r={formatEsNumber(ring.radiusM, 2)} m · H={formatEsNumber(ring.columnHeightM, 2)} m
                  </text>
                ))
              )}

              <rect x="274" y="550" width="260" height="58" rx="3" fill={p.paralesFill} stroke={p.parales} strokeWidth="1" />
              <text x="288" y="569" fill={p.parales} fontSize="8.5" fontWeight="700" fontFamily={MONO}>
                ÁREA PARALES ({formatEsNumber(result.partidasMap.parales.sharePct, 1)}% DEL TOTAL)
              </text>
              <text x="288" y="595" fill={p.textPrimary} fontSize="20" fontWeight="700" fontFamily={MONO}>
                {colStr}
              </text>
            </g>

            {/* Q4: TECHO CÓNICO / FLOTANTE (x:566, y:356, w:526, h:280) */}
            <g opacity={opacityFor('techo')} {...interactiveProps('techo')}>
              <rect x="566" y="356" width="526" height="280" fill={p.cardBg} stroke={activePartida === 'techo' ? p.techo : p.strokeHairline} strokeWidth={activePartida === 'techo' ? 2 : 1} />
              <rect x="566" y="356" width="526" height="28" fill={p.techoFill} />
              <line x1="566" y1="384" x2="1092" y2="384" stroke={p.techo} strokeWidth="1" />
              <text x="578" y="374" fill={p.techo} fontSize="11" fontWeight="700" fontFamily={MONO}>
                4. {isFloating ? 'TECHO FLOTANTE (ANEXO C)' : 'TECHO CÓNICO · SECTOR DESARROLLADO'}
              </text>
              <text x="1080" y="374" textAnchor="end" fill={p.textMuted} fontSize="9" fontFamily={MONO}>
                {result.partidasMap.techo.apiRef}
              </text>

              {!isFloating ? (
                <g>
                  {/* Right triangle (R_int, h_c, g) */}
                  <polygon points="592,482 770,482 592,424" fill={p.techoFill} stroke={p.techo} strokeWidth="1.6" />
                  <rect x="592" y="472" width="10" height="10" fill="none" stroke={p.techo} strokeWidth="1" />
                  <text x="681" y="497" textAnchor="middle" fill={p.textSecondary} fontSize="8.8" fontWeight="700" fontFamily={MONO}>
                    R int = {formatEsNumber(result.rIntM, 3)} m
                  </text>
                  <text x="586" y="456" textAnchor="end" fill={p.techo} fontSize="8" fontWeight="700" fontFamily={MONO}>
                    hc
                  </text>
                  <text x="598" y="458" fill={p.techo} fontSize="8" fontWeight="700" fontFamily={MONO}>
                    {formatEsNumber(result.coneRiseM, 3)} m
                  </text>
                  <text x="692" y="446" fill={p.textPrimary} fontSize="8.8" fontWeight="700" fontFamily={MONO}>
                    g = {formatEsNumber(result.generatrixUsedM, 3)} m
                  </text>
                  <text x="681" y="414" textAnchor="middle" fill={p.textMuted} fontSize="8.2" fontFamily={MONO}>
                    Pendiente {result.slopeLabel} (θ = {formatEsNumber(result.coneAngleDeg, 2)}°)
                  </text>

                  {/* Flattened cone sector */}
                  {(() => {
                    const visualNotch = Math.max(12, Math.min(90, result.coneNotchDeg * 8));
                    const startA = visualNotch / 2;
                    const endA = 360 - visualNotch / 2;
                    return (
                      <g>
                        <path
                          d={buildSectorPath(682, 566, 52, startA, endA)}
                          fill={p.techoFill}
                          stroke={p.techo}
                          strokeWidth="1.5"
                        />
                        <text x="682" y="572" textAnchor="middle" fill={p.textPrimary} fontSize="8.2" fontWeight="700" fontFamily={MONO}>
                          α = {formatEsNumber(result.coneSectorAngleDeg, 2)}°
                        </text>
                        <text x="682" y="628" textAnchor="middle" fill={p.textMuted} fontSize="7.6" fontFamily={MONO}>
                          Arco = {formatEsNumber(result.perimeterIntUsedM, 2)} m · Radio = g (muesca {formatEsNumber(result.coneNotchDeg, 2)}°)
                        </text>
                      </g>
                    );
                  })()}
                </g>
              ) : (
                <g>
                  <circle cx="688" cy="510" r="78" fill={p.techoFill} stroke={p.techo} strokeWidth="2" />
                  <circle
                    cx="688"
                    cy="510"
                    r={Math.max(28, 78 * (1 - result.pontoonWidthM / result.rIntM))}
                    fill={p.cardBg}
                    stroke={p.techo}
                    strokeWidth="1.4"
                  />
                  <text x="688" y="513" textAnchor="middle" fill={p.textPrimary} fontSize="8.8" fontWeight="700" fontFamily={MONO}>
                    Membrana Central
                  </text>
                  <text x="688" y="606" textAnchor="middle" fill={p.textSecondary} fontSize="8.5" fontFamily={MONO}>
                    R int = {formatEsNumber(result.rIntM, 3)} m · Pontón = {formatEsNumber(result.pontoonWidthM, 2)} m
                  </text>
                </g>
              )}

              {/* Formula block right */}
              <text x="808" y="418" fill={p.textMuted} fontSize="9" fontWeight="700" fontFamily={SANS}>FÓRMULA GEOMÉTRICA</text>
              <text x="808" y="438" fill={p.textPrimary} fontSize="13" fontWeight="700" fontFamily={MONO}>
                {isFloating ? 'A = π × R int²' : 'A = π × R int × g'}
              </text>
              {!isFloating && (
                <text x="808" y="456" fill={p.textSecondary} fontSize="9.2" fontFamily={MONO}>
                  g = √(R int² + hc²) = {formatEsNumber(result.generatrixUsedM, 3)} m
                </text>
              )}
              <text x="808" y="482" fill={p.textMuted} fontSize="9" fontWeight="700" fontFamily={SANS}>SUSTITUCIÓN</text>
              <text x="808" y="500" fill={p.textSecondary} fontSize="9.8" fontFamily={MONO}>
                {result.partidasMap.techo.substitution}
              </text>
              <text x="808" y="520" fill={p.textMuted} fontSize="8.2" fontFamily={SANS}>
                {!isFloating && input.precisionMode === 'valuacion'
                  ? `Exacto sin redondear g: ${formatEsNumber(result.partidasMap.techo.areaExactM2, 2)} m²`
                  : 'Cara interna intervenida del techo'}
              </text>

              <rect x="808" y="550" width="268" height="58" rx="3" fill={p.techoFill} stroke={p.techo} strokeWidth="1" />
              <text x="822" y="569" fill={p.techo} fontSize="8.5" fontWeight="700" fontFamily={MONO}>
                ÁREA TECHO ({formatEsNumber(result.partidasMap.techo.sharePct, 1)}% DEL TOTAL)
              </text>
              <text x="822" y="595" fill={p.textPrimary} fontSize="20" fontWeight="700" fontFamily={MONO}>
                {roofStr}
              </text>
            </g>

            {/* Bottom Consolidated Sum Bar */}
            <rect x="28" y="646" width="1064" height="30" rx="2" fill={p.totalFill} stroke={p.totalStroke} strokeWidth="1.2" />
            <text x="42" y="665" fill={theme === 'paper' ? '#0f3d56' : '#f8fafc'} fontSize="10.2" fontWeight="700" fontFamily={MONO}>
              SUMA: {result.partidas.filter((x) => x.enabled).map((x) => formatEsNumber(x.areaFullM2, x.displayDecimals)).join(' + ')}
              {result.optionalExtrasTotalM2 > 0 ? ` + ${formatEsNumber(result.optionalExtrasTotalM2, 2)} (opc.)` : ''}
            </text>
            <text x="1078" y="666" textAnchor="end" fill={theme === 'paper' ? '#0f3d56' : '#38bdf8'} fontSize="13.5" fontWeight="700" fontFamily={MONO}>
              TOTAL = {totalStr}
            </text>
          </g>
        )}

        {/* ================================================================= */}
        {/* VIEW 3: PLANTA AMPLIADA & DETALLES API 650/653 (1120 x 640)       */}
        {/* ================================================================= */}
        {viewMode === 'planta_api' && (
          <g>
            <rect x="18" y="18" width="1084" height="36" fill={p.headerBand} />
            <text x="32" y="40" fill={p.headerBandText} fontSize="12.5" fontWeight="700" fontFamily={MONO}>
              {input.tankCode} · PLANTA DE PARALES Y DETALLES CONSTRUCTIVOS API 650 / API 653
            </text>
            <text x="1088" y="40" textAnchor="end" fill={p.headerBandText} fontSize="9.8" fontFamily={MONO}>
              DIST. REFERENCIAL: {result.columnRingSummaryLabel} · Ø COL. {formatEsNumber(result.columnDiaInEffective, 2, true)}&quot;
            </text>

            {/* Left Panel: Large Plan View */}
            <rect x="28" y="66" width="636" height="546" fill={p.cardBg} stroke={p.strokeHairline} />
            <text x="42" y="88" fill={p.textPrimary} fontSize="11.5" fontWeight="700" fontFamily={MONO}>
              PLANTA GENERAL · NUMERACIÓN DE PARALES Y ANILLOS (C-01…C-{String(Math.max(1, result.activeColumnCount)).padStart(2, '0')})
            </text>
            <text x="42" y="103" fill={p.textMuted} fontSize="9.2" fontFamily={SANS}>
              Orientación horaria estándar API (N = 0°). Nota: la ubicación de anillos es referencial según API 650 §5.10.4; editable en parámetros.
            </text>

            {(() => {
              const cx = 345;
              const cy = 352;
              const R = 198;
              return (
                <g>
                  {/* Ringwall */}
                  <circle cx={cx} cy={cy} r={R + 12} fill={p.concrete} fillOpacity="0.45" stroke={p.concreteStroke} strokeWidth="1" strokeDasharray="5 3" />
                  {/* Shell */}
                  <circle cx={cx} cy={cy} r={R} fill={p.pisoFill} stroke={p.paredes} strokeWidth="4.5" />
                  <circle cx={cx} cy={cy} r={R - 4} fill={`url(#plategrid-${uid})`} />
                  {/* Critical Zone 3" */}
                  <circle cx={cx} cy={cy} r={R - 7} fill="none" stroke={p.critical} strokeWidth="1.2" strokeOpacity="0.8" />
                  {/* Annular plate */}
                  <circle cx={cx} cy={cy} r={R - 18} fill="none" stroke={p.piso} strokeWidth="1.1" strokeDasharray="4 2" />

                  {/* Rafters */}
                  {layers.showRafters && !isFloating && (
                    <g opacity="0.32">
                      {Array.from({ length: 24 }, (_, i) => {
                        const a = (i / 24) * Math.PI * 2;
                        return (
                          <line
                            key={`brf-${i}`}
                            x1={cx}
                            y1={cy}
                            x2={cx + Math.cos(a) * (R - 4)}
                            y2={cy + Math.sin(a) * (R - 4)}
                            stroke={p.techo}
                            strokeWidth="0.7"
                          />
                        );
                      })}
                    </g>
                  )}

                  {/* Floating roof pontoon */}
                  {isFloating && (
                    <circle
                      cx={cx}
                      cy={cy}
                      r={Math.max(40, R * (1 - result.pontoonWidthM / result.rIntM))}
                      fill="none"
                      stroke={p.techo}
                      strokeWidth="2"
                      strokeDasharray="6 3"
                    />
                  )}

                  {/* Girder rings */}
                  {result.columnRings.map((ring) => {
                    if (ring.radiusRatio <= 0.01) return null;
                    const rr = ring.radiusRatio * (R - 5);
                    return (
                      <g key={`br-${ring.id}`}>
                        <circle cx={cx} cy={cy} r={rr} fill="none" stroke={p.parales} strokeWidth="1.3" strokeDasharray="6 3" />
                        <text
                          x={cx + rr * 0.707 + 4}
                          y={cy - rr * 0.707 - 3}
                          fill={p.parales}
                          fontSize="8.5"
                          fontWeight="700"
                          fontFamily={MONO}
                        >
                          r={formatEsNumber(ring.radiusM, 2)} m ({ring.count})
                        </text>
                      </g>
                    );
                  })}

                  {/* Cardinal axes */}
                  <line x1={cx - R - 26} y1={cy} x2={cx + R + 26} y2={cy} stroke={p.centerLine} strokeWidth="0.8" strokeDasharray="10 4 2 4" strokeOpacity="0.7" />
                  <line x1={cx} y1={cy - R - 26} x2={cx} y2={cy + R + 26} stroke={p.centerLine} strokeWidth="0.8" strokeDasharray="10 4 2 4" strokeOpacity="0.7" />
                  <text x={cx} y={cy - R - 30} textAnchor="middle" fill={p.textPrimary} fontSize="10.5" fontWeight="700" fontFamily={MONO}>N 0°</text>
                  <text x={cx + R + 32} y={cy + 4} fill={p.textPrimary} fontSize="10.5" fontWeight="700" fontFamily={MONO}>E 90°</text>
                  <text x={cx} y={cy + R + 38} textAnchor="middle" fill={p.textPrimary} fontSize="10.5" fontWeight="700" fontFamily={MONO}>S 180°</text>
                  <text x={cx - R - 32} y={cy + 4} textAnchor="end" fill={p.textPrimary} fontSize="10.5" fontWeight="700" fontFamily={MONO}>O 270°</text>

                  {/* Manways & Sump */}
                  <rect x={cx - 6} y={cy - R - 11} width="12" height="11" fill={p.critical} stroke={p.strokeMain} strokeWidth="0.9" />
                  <rect x={cx - 6} y={cy + R} width="12" height="11" fill={p.critical} stroke={p.strokeMain} strokeWidth="0.9" />
                  <text x={cx + 12} y={cy - R - 4} fill={p.critical} fontSize="8" fontWeight="700" fontFamily={MONO}>MH-1 ({input.manwayDiameterIn}&quot;)</text>
                  <text x={cx + 12} y={cy + R + 9} fill={p.critical} fontSize="8" fontWeight="700" fontFamily={MONO}>MH-2 ({input.manwayDiameterIn}&quot;)</text>
                  {/* Sump */}
                  <rect x={cx + R * 0.42} y={cy + R * 0.56} width="12" height="12" fill={p.cardBg} stroke={p.piso} strokeWidth="1.5" />
                  <text x={cx + R * 0.42 + 16} y={cy + R * 0.56 + 9} fill={p.piso} fontSize="7.8" fontWeight="700" fontFamily={MONO}>SUMIDERO</text>

                  {/* Numbered columns */}
                  {result.allColumns.map((col) => {
                    const px = cx + (col.xM / result.rIntM) * (R - 5);
                    const py = cy + (col.yM / result.rIntM) * (R - 5);
                    const showLabel = result.activeColumnCount <= 30;
                    const labelOffsetR = col.radiusM <= 0.01 ? 0 : 12;
                    const angRad = ((col.angleDeg - 90) * Math.PI) / 180;
                    const lx = col.radiusM <= 0.01 ? px : px + Math.cos(angRad) * labelOffsetR;
                    const ly = col.radiusM <= 0.01 ? py - 10 : py + Math.sin(angRad) * labelOffsetR + 3;
                    return (
                      <g key={`bc-${col.id}`}>
                        <circle cx={px} cy={py} r={showLabel ? 5.5 : 3.5} fill={p.parales} stroke={p.strokeMain} strokeWidth="1" />
                        {showLabel && (
                          <text x={lx} y={ly} textAnchor="middle" fill={p.textPrimary} fontSize="7.2" fontWeight="700" fontFamily={MONO}>
                            {col.id}
                          </text>
                        )}
                      </g>
                    );
                  })}

                  {/* Bottom Diameter callout */}
                  <text x={cx} y="601" textAnchor="middle" fill={p.textSecondary} fontSize="9.2" fontWeight="700" fontFamily={MONO}>
                    Ø nom = {formatEsNumber(result.dNomM, 3)} m · Ø int = {formatEsNumber(result.dIntM, 3)} m · R int = {formatEsNumber(result.rIntM, 3)} m
                  </text>
                </g>
              );
            })()}

            {/* Right-Top: DETALLE A — UNIÓN PARED–FONDO (API 650 §5.1.5.7 / API 653 §4.4.5.4) */}
            <rect x="678" y="66" width="414" height="266" fill={p.cardBg} stroke={p.strokeHairline} />
            <rect x="678" y="66" width="414" height="26" fill={p.paredesFill} />
            <line x1="678" y1="92" x2="1092" y2="92" stroke={p.paredes} strokeWidth="1" />
            <text x="690" y="83" fill={p.paredes} fontSize="10" fontWeight="700" fontFamily={MONO}>
              DETALLE A · UNIÓN PARED–FONDO (ESC. AMPLIADA)
            </text>

            {/* Concrete base */}
            <rect x="706" y="254" width="358" height="32" fill={p.concrete} stroke={p.concreteStroke} strokeWidth="1.2" />
            <rect x="706" y="254" width="358" height="32" fill={`url(#conc-${uid})`} />
            {/* Annular plate */}
            <rect x="742" y="242" width="218" height="12" fill={p.pisoFill} stroke={p.piso} strokeWidth="1.6" />
            {/* Sketch bottom plate lapped */}
            <rect x="942" y="236" width="122" height="10" fill={p.pisoFill} stroke={p.piso} strokeWidth="1.3" />
            <polygon points="942,242 935,242 942,236" fill={p.piso} />
            {/* Vertical Shell Plate V1 (thickness t) */}
            <rect x="782" y="118" width="28" height="124" fill={`url(#steel-${uid})`} stroke={p.paredes} strokeWidth="2" />
            {/* Double fillet welds (API 650 §5.1.5.7) */}
            <polygon points="782,242 770,242 782,230" fill={p.critical} />
            <polygon points="810,242 822,242 810,230" fill={p.critical} />
            {/* Critical Zone 3" (76.2 mm) shading */}
            <rect x="810" y="232" width="62" height="10" fill={p.criticalFill} stroke={p.critical} strokeWidth="1" strokeDasharray="3 1.5" />

            {/* Detail A Dimensions & Labels */}
            <line x1="782" y1="108" x2="810" y2="108" stroke={p.paredes} strokeWidth="1.4" markerStart={`url(#arr-par-${uid})`} markerEnd={`url(#arr-par-${uid})`} />
            <text x="820" y="112" fill={p.paredes} fontSize="9.2" fontWeight="700" fontFamily={MONO}>
              t = {formatEsNumber(result.tMm, 1, true)} mm (Virola V1)
            </text>
            <text x="720" y="176" fill={p.textMuted} fontSize="8.5" fontWeight="700" fontFamily={MONO}>EXTERIOR</text>
            <text x="720" y="188" fill={p.textMuted} fontSize="8" fontFamily={MONO}>(Ø nom)</text>
            <text x="822" y="160" fill={p.paredes} fontSize="8.8" fontWeight="700" fontFamily={MONO}>INTERIOR DEL TANQUE</text>
            <text x="822" y="173" fill={p.textSecondary} fontSize="8.2" fontFamily={MONO}>Ø int = Ø nom − 2t</text>
            <text x="822" y="185" fill={p.textSecondary} fontSize="8.2" fontFamily={MONO}>
              = {formatEsNumber(result.dNomM, 3)} − {formatEsNumber(2 * result.tM, 3)} = {formatEsNumber(result.dIntM, 3)} m
            </text>
            {/* Critical zone label */}
            <line x1="813" y1="221" x2="869" y2="221" stroke={p.critical} strokeWidth="1.3" markerStart={`url(#arr-crit-${uid})`} markerEnd={`url(#arr-crit-${uid})`} />
            <text x="876" y="224" fill={p.critical} fontSize="8.2" fontWeight="700" fontFamily={MONO}>
              Zona Crítica 3&quot; (76 mm · API 653 §4.4.5.4)
            </text>
            {/* Annular plate width */}
            <line x1="813" y1="298" x2="939" y2="298" stroke={p.piso} strokeWidth="1.3" markerStart={`url(#arr-piso-${uid})`} markerEnd={`url(#arr-piso-${uid})`} />
            <text x="876" y="313" textAnchor="middle" fill={p.piso} fontSize="8.2" fontWeight="700" fontFamily={MONO}>
              Placa anular ≥ 600 mm (API 650 §5.5.2)
            </text>
            <text x="955" y="298" fill={p.textMuted} fontSize="7.8" fontFamily={SANS}>Plancha de fondo</text>

            {/* Right-Bottom: DETALLE B — BASE DE PARAL (API 650 §5.10.4.5) */}
            <rect x="678" y="346" width="414" height="266" fill={p.cardBg} stroke={p.strokeHairline} />
            <rect x="678" y="346" width="414" height="26" fill={p.paralesFill} />
            <line x1="678" y1="372" x2="1092" y2="372" stroke={p.parales} strokeWidth="1" />
            <text x="690" y="363" fill={p.parales} fontSize="10" fontWeight="700" fontFamily={MONO}>
              DETALLE B · BASE DE PARAL (API 650 §5.10.4.5)
            </text>

            {/* Concrete & floor */}
            <rect x="706" y="540" width="220" height="24" fill={p.concrete} stroke={p.concreteStroke} strokeWidth="1" />
            <rect x="706" y="540" width="220" height="24" fill={`url(#conc-${uid})`} />
            <rect x="706" y="530" width="220" height="10" fill={p.pisoFill} stroke={p.piso} strokeWidth="1.4" />
            {/* Wear / drip plate welded to bottom */}
            <rect x="748" y="520" width="136" height="10" fill={p.paralesFill} stroke={p.parales} strokeWidth="1.5" />
            <polygon points="748,530 740,530 748,522" fill={p.piso} />
            <polygon points="884,530 892,530 884,522" fill={p.piso} />
            {/* Lateral guide clips (NOT welded to column base!) */}
            <path d="M 762 520 L 762 504 L 774 504 L 774 510 L 768 510 L 768 520 Z" fill={p.strokeMain} />
            <path d="M 870 520 L 870 504 L 858 504 L 858 510 L 864 510 L 864 520 Z" fill={p.strokeMain} />
            {/* Column base plate (resting freely) */}
            <rect x="774" y="510" width="84" height="10" fill={p.parales} stroke={p.strokeMain} strokeWidth="1.1" />
            {/* Pipe column shaft */}
            <rect x="790" y="408" width="52" height="102" fill={p.paralesFill} stroke={p.parales} strokeWidth="2" />
            <ellipse cx="816" cy="408" rx="26" ry="7" fill={p.paralesFill} stroke={p.parales} strokeWidth="1.6" />
            {/* Pipe diameter dim */}
            <line x1="793" y1="392" x2="839" y2="392" stroke={p.parales} strokeWidth="1.3" markerStart={`url(#arr-col-${uid})`} markerEnd={`url(#arr-col-${uid})`} />
            <text x="816" y="387" textAnchor="middle" fill={p.parales} fontSize="8.8" fontWeight="700" fontFamily={MONO}>
              Ø {formatEsNumber(result.columnDiaInEffective, 2, true)}&quot; ({formatEsNumber(result.columnDiaM, 3)} m)
            </text>

            {/* Detail B notes on right side */}
            <text x="940" y="412" fill={p.textPrimary} fontSize="8.8" fontWeight="700" fontFamily={SANS}>Componentes normativos:</text>
            <text x="940" y="429" fill={p.textSecondary} fontSize="8" fontFamily={SANS}>1. Columna tubular (pipe)</text>
            <text x="940" y="441" fill={p.textMuted} fontSize="7.6" fontFamily={MONO}>   H = {formatEsNumber(input.columnHeightM, 3)} m</text>
            <text x="940" y="458" fill={p.textSecondary} fontSize="8" fontFamily={SANS}>2. Placa base de apoyo</text>
            <text x="940" y="470" fill={p.textMuted} fontSize="7.6" fontFamily={SANS}>   (sin soldar al fondo)</text>
            <text x="940" y="487" fill={p.textSecondary} fontSize="8" fontFamily={SANS}>3. Clips guía laterales</text>
            <text x="940" y="499" fill={p.textMuted} fontSize="7.6" fontFamily={SANS}>   (permite movimiento)</text>
            <text x="940" y="516" fill={p.textSecondary} fontSize="8" fontFamily={SANS}>4. Placa de desgaste</text>
            <text x="940" y="528" fill={p.textMuted} fontSize="7.6" fontFamily={SANS}>   (soldada al piso)</text>
            <text x="706" y="582" fill={p.textMuted} fontSize="8" fontFamily={SANS}>
              API 650 §5.10.4.5: las bases de columnas se apoyan sobre placas de refuerzo/desgaste
            </text>
            <text x="706" y="594" fill={p.textMuted} fontSize="8" fontFamily={SANS}>
              con guías laterales que evitan desplazamiento horizontal sin restringir asentamiento.
            </text>
          </g>
        )}
      </svg>
    );
  }
);
