import { useId, useMemo, useRef, useState } from 'react';
import { Download, Maximize2, Minimize2, Moon, Sun } from 'lucide-react';
import { TankTechMetadata } from '../data/activitiesData';
import { useFullscreenState } from '../hooks/useFullscreenState';

interface TankTwoDBlueprintProps {
  tank: TankTechMetadata;
  fillPct?: number;
  onChangeFillPct?: (pct: number) => void;
  className?: string;
}

export function TankTwoDBlueprint({
  tank,
  fillPct: externalFillPct,
  onChangeFillPct,
  className = '',
}: TankTwoDBlueprintProps) {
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

  const isFloating = tank.roofType === 'Flotante';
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
        dimDiam: '#38bdf8',
        dimHeight: '#34d399',
        dimRad: '#fbbf24',
        concrete: '#334155',
        concreteStroke: '#64748b',
        shellFill: '#162b47',
        roofFill: '#1e3a5f',
        pontoonFill: '#294c78',
        safety: '#facc15',
        accent: '#f87171',
        fluidFill:
          tank.fuelType === 'Diésel'
            ? 'rgba(245, 158, 11, 0.28)'
            : tank.fuelType === 'Gasolina'
              ? 'rgba(16, 185, 129, 0.26)'
              : 'rgba(148, 163, 184, 0.28)',
        fluidStroke:
          tank.fuelType === 'Diésel'
            ? '#fbbf24'
            : tank.fuelType === 'Gasolina'
              ? '#34d399'
              : '#cbd5e1',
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
        dimDiam: '#0369a1',
        dimHeight: '#047857',
        dimRad: '#b45309',
        concrete: '#cbd5e1',
        concreteStroke: '#475569',
        shellFill: '#f1f5f9',
        roofFill: '#e2e8f0',
        pontoonFill: '#cbd5e1',
        safety: '#ca8a04',
        accent: '#dc2626',
        fluidFill:
          tank.fuelType === 'Diésel'
            ? 'rgba(217, 119, 6, 0.20)'
            : tank.fuelType === 'Gasolina'
              ? 'rgba(5, 150, 105, 0.18)'
              : 'rgba(100, 116, 139, 0.22)',
        fluidStroke:
          tank.fuelType === 'Diésel'
            ? '#b45309'
            : tank.fuelType === 'Gasolina'
              ? '#047857'
              : '#475569',
        textPrimary: '#0f172a',
        textMuted: '#475569',
      };

  // Compute exact orthographic geometry scaling inside viewBox="0 0 1120 620"
  const geom = useMemo(() => {
    const D = tank.diameterM;
    const H = tank.heightM;
    const R = tank.radiusM;

    // Left panel: Elevation (Alzado / Sección A-A) in box x:[45..615], y:[70..470]
    const elevAreaW = 420;
    const elevAreaH = 265;
    // Right panel: Plan View (Vista en Planta) in box x:[645..1075], y:[70..470]
    const planMaxD = 265;

    // Use unified scale when tank is large; clamp min visual proportion for small T 23-08 so details remain readable
    const elevScale = Math.min(elevAreaW / D, elevAreaH / (H * 1.28));
    const drawW = Math.max(96, D * elevScale);
    const drawH = Math.max(104, H * elevScale);
    const coneH = isFloating ? 0 : Math.max(18, drawW * 0.082);

    const elevCx = 315;
    const baseBottomY = 415;
    const shellLeft = elevCx - drawW / 2;
    const shellRight = elevCx + drawW / 2;
    const shellTopY = baseBottomY - drawH;
    const ringWallH = Math.max(10, Math.min(18, drawH * 0.065));

    const fluidRatio = Math.max(0.05, Math.min(0.98, fillPct / 100));
    const fluidH = drawH * fluidRatio;
    const fluidTopY = baseBottomY - fluidH;

    // Live volumetric figures at selected fillPct
    const liveFraction = Math.max(0, Math.min(1, fillPct / 100));
    const liquidHeightM = tank.heightM * liveFraction;
    const freeboardM = Math.max(0, tank.heightM - liquidHeightM);
    const liveM3 = tank.volumeM3 * liveFraction;
    const liveLiters = tank.volumeLiters * liveFraction;
    const liveBarrels = tank.volumeBarrels * liveFraction;

    // Course divisions (Virolas)
    const courseCount = tank.heightM > 10 ? 6 : 4;
    const courseLines = Array.from({ length: courseCount - 1 }, (_, i) => {
      const idx = i + 1;
      return baseBottomY - (drawH / courseCount) * idx;
    });

    // Plan View circle centered at (865, 255)
    const planCx = 865;
    const planCy = 258;
    const planR = Math.min(planMaxD * 0.45, Math.max(58, (drawW / 2) * 0.62));
    const pontoonInnerR = planR * 0.78;
    const crossAreaM2 = Math.PI * R * R;

    return {
      drawW,
      drawH,
      coneH,
      elevCx,
      baseBottomY,
      shellLeft,
      shellRight,
      shellTopY,
      ringWallH,
      fluidH,
      fluidTopY,
      liquidHeightM,
      freeboardM,
      liveM3,
      liveLiters,
      liveBarrels,
      courseCount,
      courseLines,
      planCx,
      planCy,
      planR,
      pontoonInnerR,
      crossAreaM2,
    };
  }, [tank, fillPct, isFloating]);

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
    a.download = `Plano_2D_${tank.id}_Planta_Guatire.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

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
          <span className="font-mono font-extrabold text-sky-500">PLANO 2D CAD</span>
          <span className={isBlueprint ? 'text-slate-600' : 'text-slate-300'}>·</span>
          <span className="font-semibold">
            {tank.displayCode} — Alzado Ortogonal &amp; Vista en Planta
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
              className="h-1.5 w-20 cursor-pointer accent-sky-500"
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
            {isBlueprint ? <Sun className="h-3.5 w-3.5 text-amber-300" /> : <Moon className="h-3.5 w-3.5 text-sky-700" />}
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
            aria-label={isFullscreen ? 'Salir de pantalla completa Plano 2D' : 'Ver Plano 2D en pantalla completa'}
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
          aria-label={`Plano 2D de ingeniería del tanque ${tank.displayCode}: vista en alzado y vista en planta con dimensiones`}
          className={
            isFullscreen
              ? 'h-full max-h-full w-full select-none'
              : 'h-auto w-full min-w-[640px] select-none'
          }
        >
          <defs>
            {/* Minor & Major Drafting Grid */}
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

            {/* Concrete Hatch */}
            <pattern
              id={`concrete-${uid}`}
              width="8"
              height="8"
              patternTransform="rotate(45 0 0)"
              patternUnits="userSpaceOnUse"
            >
              <line x1="0" y1="0" x2="0" y2="8" stroke={palette.concreteStroke} strokeWidth="1.2" />
            </pattern>

            {/* Arrowheads for engineering dimensions */}
            <marker
              id={`arrow-diam-${uid}`}
              viewBox="0 0 10 10"
              refX="5"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill={palette.dimDiam} />
            </marker>
            <marker
              id={`arrow-height-${uid}`}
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
              id={`arrow-rad-${uid}`}
              viewBox="0 0 10 10"
              refX="5"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill={palette.dimRad} />
            </marker>

            {/* Metallic Cylindrical Shading Gradients */}
            <linearGradient id={`shellGrad-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={isBlueprint ? '#0d1d34' : '#cbd5e1'} />
              <stop offset="22%" stopColor={isBlueprint ? '#1d385b' : '#f1f5f9'} />
              <stop offset="48%" stopColor={isBlueprint ? '#294c7a' : '#ffffff'} />
              <stop offset="78%" stopColor={isBlueprint ? '#162c4a' : '#e2e8f0'} />
              <stop offset="100%" stopColor={isBlueprint ? '#0b182c' : '#cbd5e1'} />
            </linearGradient>

            <linearGradient id={`roofGrad-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={isBlueprint ? '#132845' : '#cbd5e1'} />
              <stop offset="50%" stopColor={isBlueprint ? '#2c507f' : '#f8fafc'} />
              <stop offset="100%" stopColor={isBlueprint ? '#10213a' : '#cbd5e1'} />
            </linearGradient>

            <radialGradient id={`planGrad-${uid}`} cx="38%" cy="35%" r="65%">
              <stop offset="0%" stopColor={isBlueprint ? '#2d5383' : '#ffffff'} />
              <stop offset="65%" stopColor={isBlueprint ? '#1a3356' : '#e2e8f0'} />
              <stop offset="100%" stopColor={isBlueprint ? '#0d1c33' : '#cbd5e1'} />
            </radialGradient>

            <linearGradient id={`fluidGrad-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop
                offset="0%"
                stopColor={
                  tank.fuelType === 'Diésel'
                    ? '#fbbf24'
                    : tank.fuelType === 'Gasolina'
                      ? '#34d399'
                      : '#94a3b8'
                }
                stopOpacity={isBlueprint ? 0.5 : 0.34}
              />
              <stop
                offset="100%"
                stopColor={
                  tank.fuelType === 'Diésel'
                    ? '#b45309'
                    : tank.fuelType === 'Gasolina'
                      ? '#047857'
                      : '#475569'
                }
                stopOpacity={isBlueprint ? 0.62 : 0.42}
              />
            </linearGradient>
          </defs>

          {/* Sheet Background & Outer CAD Border */}
          <rect width="1120" height="610" fill={palette.bg} />
          <rect x="14" y="14" width="1092" height="582" fill={`url(#gridMajor-${uid})`} stroke={palette.strokeSecondary} strokeWidth="1.5" />
          <rect x="20" y="20" width="1080" height="570" fill="none" stroke={palette.strokeMain} strokeWidth="0.9" strokeOpacity="0.6" />

          {/* Divider between Elevation & Plan Views */}
          <line x1="635" y1="20" x2="635" y2="482" stroke={palette.strokeSecondary} strokeWidth="1" strokeDasharray="6 4" />

          {/* ================================================================
           * LEFT PANEL: VISTA EN ALZADO / SECCIÓN A–A (ELEVATION)
           * ================================================================ */}
          <text
            x="38"
            y="46"
            fill={palette.textPrimary}
            fontSize="13"
            fontWeight="700"
            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          >
            VISTA EN ALZADO / SECCIÓN A–A · PROPORCIÓN REAL
          </text>
          <text
            x="38"
            y="63"
            fill={palette.textMuted}
            fontSize="11"
            fontFamily="system-ui, sans-serif"
          >
            {isFloating
              ? 'Techo Flotante Externo con Pontón Anular, Sello Primario y Anillo Atiesador'
              : 'Techo Cónico Fijo Autosoportado con Venteo Central P/V y Baranda Perimetral'}
          </text>

          {/* Centerline Vertical Axis */}
          <line
            x1={geom.elevCx}
            y1={geom.shellTopY - geom.coneH - 42}
            x2={geom.elevCx}
            y2={geom.baseBottomY + geom.ringWallH + 28}
            stroke={palette.centerLine}
            strokeWidth="1"
            strokeDasharray="10 4 2 4"
            strokeOpacity="0.85"
          />

          {/* Concrete Foundation Ringwall */}
          <rect
            x={geom.shellLeft - 14}
            y={geom.baseBottomY}
            width={geom.drawW + 28}
            height={geom.ringWallH}
            fill={palette.concrete}
            stroke={palette.concreteStroke}
            strokeWidth="1.4"
          />
          <rect
            x={geom.shellLeft - 14}
            y={geom.baseBottomY}
            width={geom.drawW + 28}
            height={geom.ringWallH}
            fill={`url(#concrete-${uid})`}
          />
          {/* Ground Line */}
          <line
            x1={geom.shellLeft - 38}
            y1={geom.baseBottomY + geom.ringWallH}
            x2={geom.shellRight + 55}
            y2={geom.baseBottomY + geom.ringWallH}
            stroke={palette.strokeSecondary}
            strokeWidth="1.5"
          />

          {/* Tank Shell Body with Cylindrical Shading */}
          <rect
            x={geom.shellLeft}
            y={geom.shellTopY}
            width={geom.drawW}
            height={geom.drawH}
            fill={`url(#shellGrad-${uid})`}
            stroke={palette.strokeMain}
            strokeWidth="2.2"
          />

          {/* Internal Liquid Level Column with Depth Gradient */}
          <rect
            x={geom.shellLeft + 2}
            y={geom.fluidTopY}
            width={geom.drawW - 4}
            height={Math.max(1, geom.fluidH - 1)}
            fill={`url(#fluidGrad-${uid})`}
          />
          {/* Subtle Wave Meniscus Surface */}
          <path
            d={`M ${geom.shellLeft + 2} ${geom.fluidTopY} Q ${geom.shellLeft + geom.drawW * 0.25} ${geom.fluidTopY - 2.6} ${geom.elevCx} ${geom.fluidTopY} T ${geom.shellRight - 2} ${geom.fluidTopY}`}
            fill="none"
            stroke={palette.fluidStroke}
            strokeWidth="2.2"
          />
          {/* Liquid Meniscus Triangle Marker */}
          <polygon
            points={`${geom.elevCx},${geom.fluidTopY} ${geom.elevCx - 6},${geom.fluidTopY - 9} ${geom.elevCx + 6},${geom.fluidTopY - 9}`}
            fill={palette.fluidStroke}
          />
          <rect
            x={geom.elevCx + 8}
            y={geom.fluidTopY - 17}
            width={Math.min(182, Math.max(132, geom.drawW * 0.56))}
            height={14}
            rx="2.5"
            fill={palette.cardBg}
            fillOpacity="0.92"
            stroke={palette.fluidStroke}
            strokeWidth="0.7"
          />
          <text
            x={geom.elevCx + 13}
            y={geom.fluidTopY - 7}
            fill={palette.fluidStroke}
            fontSize="9.2"
            fontWeight="700"
            fontFamily="ui-monospace, monospace"
          >
            {fillPct}% · {geom.liquidHeightM.toFixed(2)}m · {Math.round(geom.liveBarrels).toLocaleString('es-VE')} Bbl
          </text>

          {/* Vertical Freeboard Indicator (Espacio Libre) when below 96% */}
          {fillPct < 96 && geom.fluidTopY - geom.shellTopY > 22 && (
            <g>
              <line
                x1={geom.shellLeft + 14}
                y1={geom.shellTopY + 3}
                x2={geom.shellLeft + 14}
                y2={geom.fluidTopY - 3}
                stroke={palette.centerLine}
                strokeWidth="1.1"
                strokeDasharray="3 2"
                markerStart={`url(#arrow-diam-${uid})`}
                markerEnd={`url(#arrow-diam-${uid})`}
              />
              <text
                x={geom.shellLeft + 20}
                y={(geom.shellTopY + geom.fluidTopY) / 2 + 3}
                fill={palette.centerLine}
                fontSize="8.8"
                fontWeight="700"
                fontFamily="ui-monospace, monospace"
              >
                Libre: {geom.freeboardM.toFixed(2)}m
              </text>
            </g>
          )}

          {/* Horizontal Shell Courses (Virolas) */}
          {geom.courseLines.map((cy, idx) => (
            <g key={`course-${idx}`}>
              <line
                x1={geom.shellLeft}
                y1={cy}
                x2={geom.shellRight}
                y2={cy}
                stroke={palette.strokeSecondary}
                strokeWidth="0.9"
                strokeDasharray="4 2"
              />
              <text
                x={geom.shellLeft + 6}
                y={cy + 12}
                fill={palette.textMuted}
                fontSize="8.5"
                fontFamily="ui-monospace, monospace"
              >
                V{geom.courseCount - idx - 1}
              </text>
            </g>
          ))}

          {/* Top Curb Ring / Wind Girder */}
          <rect
            x={geom.shellLeft - 4}
            y={geom.shellTopY - 3}
            width={geom.drawW + 8}
            height={5}
            fill={palette.strokeMain}
          />
          {isFloating && (
            <rect
              x={geom.shellLeft - 6}
              y={geom.shellTopY + geom.drawH * 0.16}
              width={geom.drawW + 12}
              height={4}
              fill={palette.strokeSecondary}
            />
          )}

          {/* Spiral Staircase Projection on Left Side */}
          <g stroke={palette.safety} strokeWidth="1.3" fill="none">
            <line
              x1={geom.shellLeft - 11}
              y1={geom.baseBottomY}
              x2={geom.shellLeft - 11}
              y2={geom.shellTopY - 12}
            />
            <line
              x1={geom.shellLeft}
              y1={geom.shellTopY - 12}
              x2={geom.shellLeft - 14}
              y2={geom.shellTopY - 12}
            />
            {Array.from({ length: 12 }, (_, idx) => {
              const sy = geom.baseBottomY - ((idx + 1) / 13) * geom.drawH;
              return (
                <line
                  key={`step-${idx}`}
                  x1={geom.shellLeft - 11}
                  y1={sy}
                  x2={geom.shellLeft}
                  y2={sy}
                  strokeWidth="1"
                />
              );
            })}
          </g>

          {/* 24" Manway + Suction Nozzle on Right Shell Base */}
          <g>
            <rect
              x={geom.shellRight}
              y={geom.baseBottomY - Math.max(20, geom.drawH * 0.11)}
              width={16}
              height={12}
              fill={palette.roofFill}
              stroke={palette.strokeMain}
              strokeWidth="1.4"
            />
            <line
              x1={geom.shellRight + 16}
              y1={geom.baseBottomY - Math.max(20, geom.drawH * 0.11) - 3}
              x2={geom.shellRight + 16}
              y2={geom.baseBottomY - Math.max(20, geom.drawH * 0.11) + 15}
              stroke={palette.accent}
              strokeWidth="2.4"
            />
            <circle
              cx={geom.shellLeft + geom.drawW * 0.18}
              cy={geom.baseBottomY - Math.max(22, geom.drawH * 0.12)}
              r={6.5}
              fill="none"
              stroke={palette.strokeMain}
              strokeWidth="1.3"
            />
          </g>

          {/* Roof Detail in Elevation */}
          {!isFloating ? (
            <g>
              {/* Cone Roof Polygon */}
              <polygon
                points={`${geom.shellLeft - 4},${geom.shellTopY} ${geom.elevCx},${geom.shellTopY - geom.coneH} ${geom.shellRight + 4},${geom.shellTopY}`}
                fill={`url(#roofGrad-${uid})`}
                stroke={palette.strokeMain}
                strokeWidth="2"
              />
              {/* Center Vent P/V */}
              <rect
                x={geom.elevCx - 5}
                y={geom.shellTopY - geom.coneH - 13}
                width={10}
                height={13}
                fill={palette.strokeSecondary}
                stroke={palette.strokeMain}
                strokeWidth="1"
              />
              <polygon
                points={`${geom.elevCx - 9},${geom.shellTopY - geom.coneH - 13} ${geom.elevCx},${geom.shellTopY - geom.coneH - 21} ${geom.elevCx + 9},${geom.shellTopY - geom.coneH - 13}`}
                fill={palette.accent}
              />
              {/* Safety Rail on Roof Rim */}
              <line
                x1={geom.shellLeft + 2}
                y1={geom.shellTopY - 11}
                x2={geom.shellRight - 2}
                y2={geom.shellTopY - 11}
                stroke={palette.safety}
                strokeWidth="1.2"
                strokeDasharray="3 2"
              />
            </g>
          ) : (
            <g>
              {/* Floating Roof Deck positioned at fluid level */}
              {(() => {
                const floatY = Math.min(geom.baseBottomY - 16, Math.max(geom.shellTopY + 8, geom.fluidTopY - 4));
                const pontW = Math.max(16, geom.drawW * 0.11);
                return (
                  <g>
                    {/* Left & Right Annular Pontoon Boxes */}
                    <rect
                      x={geom.shellLeft + 5}
                      y={floatY - 8}
                      width={pontW}
                      height={12}
                      fill={palette.pontoonFill}
                      stroke={palette.strokeMain}
                      strokeWidth="1.5"
                    />
                    <rect
                      x={geom.shellRight - 5 - pontW}
                      y={floatY - 8}
                      width={pontW}
                      height={12}
                      fill={palette.pontoonFill}
                      stroke={palette.strokeMain}
                      strokeWidth="1.5"
                    />
                    {/* Center Single-Deck Plate */}
                    <rect
                      x={geom.shellLeft + 5 + pontW}
                      y={floatY - 2}
                      width={Math.max(10, geom.drawW - 10 - pontW * 2)}
                      height={5}
                      fill={palette.roofFill}
                      stroke={palette.strokeMain}
                      strokeWidth="1.4"
                    />
                    {/* Primary Wiper Seals */}
                    <line
                      x1={geom.shellLeft + 1}
                      y1={floatY - 6}
                      x2={geom.shellLeft + 5}
                      y2={floatY - 6}
                      stroke={palette.safety}
                      strokeWidth="3"
                    />
                    <line
                      x1={geom.shellRight - 5}
                      y1={floatY - 6}
                      x2={geom.shellRight - 1}
                      y2={floatY - 6}
                      stroke={palette.safety}
                      strokeWidth="3"
                    />
                    {/* Guide / Anti-Rotation Pole */}
                    <line
                      x1={geom.elevCx + geom.drawW * 0.2}
                      y1={geom.shellTopY}
                      x2={geom.elevCx + geom.drawW * 0.2}
                      y2={floatY - 14}
                      stroke={palette.accent}
                      strokeWidth="2"
                    />
                  </g>
                );
              })()}
            </g>
          )}

          {/* Elevation Dimension Callout 1: DIAMETER (Ø) across Top */}
          {(() => {
            const dimY = geom.shellTopY - geom.coneH - 36;
            return (
              <g>
                <line
                  x1={geom.shellLeft}
                  y1={geom.shellTopY - 4}
                  x2={geom.shellLeft}
                  y2={dimY - 6}
                  stroke={palette.dimDiam}
                  strokeWidth="1"
                  strokeOpacity="0.65"
                />
                <line
                  x1={geom.shellRight}
                  y1={geom.shellTopY - 4}
                  x2={geom.shellRight}
                  y2={dimY - 6}
                  stroke={palette.dimDiam}
                  strokeWidth="1"
                  strokeOpacity="0.65"
                />
                <line
                  x1={geom.shellLeft + 4}
                  y1={dimY}
                  x2={geom.shellRight - 4}
                  y2={dimY}
                  stroke={palette.dimDiam}
                  strokeWidth="1.8"
                  markerStart={`url(#arrow-diam-${uid})`}
                  markerEnd={`url(#arrow-diam-${uid})`}
                />
                <rect
                  x={geom.elevCx - 74}
                  y={dimY - 21}
                  width={148}
                  height={18}
                  rx="3"
                  fill={palette.cardBg}
                  stroke={palette.dimDiam}
                  strokeWidth="1"
                />
                <text
                  x={geom.elevCx}
                  y={dimY - 9}
                  textAnchor="middle"
                  fill={palette.dimDiam}
                  fontSize="11.5"
                  fontWeight="700"
                  fontFamily="ui-monospace, monospace"
                >
                  Ø = {tank.diameterM} m
                </text>
              </g>
            );
          })()}

          {/* Elevation Dimension Callout 2: HEIGHT (H) on Right Side */}
          {(() => {
            const dimX = geom.shellRight + 36;
            const midY = (geom.shellTopY + geom.baseBottomY) / 2;
            return (
              <g>
                <line
                  x1={geom.shellRight + 4}
                  y1={geom.shellTopY}
                  x2={dimX + 8}
                  y2={geom.shellTopY}
                  stroke={palette.dimHeight}
                  strokeWidth="1"
                  strokeOpacity="0.65"
                />
                <line
                  x1={geom.shellRight + 4}
                  y1={geom.baseBottomY}
                  x2={dimX + 8}
                  y2={geom.baseBottomY}
                  stroke={palette.dimHeight}
                  strokeWidth="1"
                  strokeOpacity="0.65"
                />
                <line
                  x1={dimX}
                  y1={geom.shellTopY + 4}
                  x2={dimX}
                  y2={geom.baseBottomY - 4}
                  stroke={palette.dimHeight}
                  strokeWidth="1.8"
                  markerStart={`url(#arrow-height-${uid})`}
                  markerEnd={`url(#arrow-height-${uid})`}
                />
                <rect
                  x={dimX + 8}
                  y={midY - 11}
                  width={102}
                  height={22}
                  rx="3"
                  fill={palette.cardBg}
                  stroke={palette.dimHeight}
                  strokeWidth="1"
                />
                <text
                  x={dimX + 59}
                  y={midY + 4}
                  textAnchor="middle"
                  fill={palette.dimHeight}
                  fontSize="11.5"
                  fontWeight="700"
                  fontFamily="ui-monospace, monospace"
                >
                  H = {tank.heightM} m
                </text>
              </g>
            );
          })()}

          {/* Elevation Dimension Callout 3: RADIUS (R) below Ringwall */}
          {(() => {
            const dimY = geom.baseBottomY + geom.ringWallH + 22;
            return (
              <g>
                <line
                  x1={geom.elevCx + 4}
                  y1={dimY}
                  x2={geom.shellRight - 4}
                  y2={dimY}
                  stroke={palette.dimRad}
                  strokeWidth="1.8"
                  markerStart={`url(#arrow-rad-${uid})`}
                  markerEnd={`url(#arrow-rad-${uid})`}
                />
                <line
                  x1={geom.shellRight}
                  y1={geom.baseBottomY + geom.ringWallH}
                  x2={geom.shellRight}
                  y2={dimY + 6}
                  stroke={palette.dimRad}
                  strokeWidth="1"
                  strokeOpacity="0.65"
                />
                <rect
                  x={geom.elevCx + geom.drawW * 0.25 - 56}
                  y={dimY + 6}
                  width={112}
                  height={19}
                  rx="3"
                  fill={palette.cardBg}
                  stroke={palette.dimRad}
                  strokeWidth="1"
                />
                <text
                  x={geom.elevCx + geom.drawW * 0.25}
                  y={dimY + 19}
                  textAnchor="middle"
                  fill={palette.dimRad}
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="ui-monospace, monospace"
                >
                  R = {tank.radiusM} m
                </text>
              </g>
            );
          })()}

          {/* ================================================================
           * RIGHT PANEL: VISTA EN PLANTA (TOP PLAN VIEW)
           * ================================================================ */}
          <text
            x="658"
            y="46"
            fill={palette.textPrimary}
            fontSize="13"
            fontWeight="700"
            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          >
            VISTA EN PLANTA (SUPERIOR)
          </text>
          <text
            x="658"
            y="63"
            fill={palette.textMuted}
            fontSize="11"
            fontFamily="system-ui, sans-serif"
          >
            Área Sección: {geom.crossAreaM2.toLocaleString('es-VE', { maximumFractionDigits: 2 })} m² · Base Anular y Accesorios
          </text>

          {/* Outer Concrete Ringwall Circle */}
          <circle
            cx={geom.planCx}
            cy={geom.planCy}
            r={geom.planR + 12}
            fill={palette.concrete}
            fillOpacity="0.4"
            stroke={palette.concreteStroke}
            strokeWidth="1.4"
            strokeDasharray="5 3"
          />

          {/* Tank Shell Circle with Radial Shading */}
          <circle
            cx={geom.planCx}
            cy={geom.planCy}
            r={geom.planR}
            fill={`url(#planGrad-${uid})`}
            stroke={palette.strokeMain}
            strokeWidth="2.4"
          />

          {/* Roof Plan Details */}
          {!isFloating ? (
            <g>
              {/* Radial Cone Roof Seam Ribs */}
              {Array.from({ length: 12 }, (_, idx) => {
                const ang = (idx / 12) * Math.PI * 2;
                return (
                  <line
                    key={`rib-${idx}`}
                    x1={geom.planCx + Math.cos(ang) * 10}
                    y1={geom.planCy + Math.sin(ang) * 10}
                    x2={geom.planCx + Math.cos(ang) * geom.planR}
                    y2={geom.planCy + Math.sin(ang) * geom.planR}
                    stroke={palette.strokeSecondary}
                    strokeWidth="0.8"
                    strokeOpacity="0.65"
                  />
                );
              })}
              {/* Safety Rail Ring */}
              <circle
                cx={geom.planCx}
                cy={geom.planCy}
                r={geom.planR - 4}
                fill="none"
                stroke={palette.safety}
                strokeWidth="1.4"
                strokeDasharray="4 3"
              />
              {/* Center PV Vent */}
              <circle
                cx={geom.planCx}
                cy={geom.planCy}
                r={8}
                fill={palette.accent}
                stroke={palette.strokeMain}
                strokeWidth="1.2"
              />
            </g>
          ) : (
            <g>
              {/* Floating Roof Annular Pontoon Ring */}
              <circle
                cx={geom.planCx}
                cy={geom.planCy}
                r={geom.planR - 4}
                fill={palette.pontoonFill}
                stroke={palette.safety}
                strokeWidth="2"
              />
              <circle
                cx={geom.planCx}
                cy={geom.planCy}
                r={geom.pontoonInnerR}
                fill={palette.shellFill}
                stroke={palette.strokeMain}
                strokeWidth="1.6"
              />
              {/* Pontoon Bulkhead Partitions */}
              {Array.from({ length: 16 }, (_, idx) => {
                const ang = (idx / 16) * Math.PI * 2;
                return (
                  <line
                    key={`bh-${idx}`}
                    x1={geom.planCx + Math.cos(ang) * geom.pontoonInnerR}
                    y1={geom.planCy + Math.sin(ang) * geom.pontoonInnerR}
                    x2={geom.planCx + Math.cos(ang) * (geom.planR - 4)}
                    y2={geom.planCy + Math.sin(ang) * (geom.planR - 4)}
                    stroke={palette.strokeSecondary}
                    strokeWidth="0.9"
                  />
                );
              })}
              {/* Gauge Pole & Center Sump */}
              <circle
                cx={geom.planCx + geom.planR * 0.45}
                cy={geom.planCy}
                r={4.5}
                fill={palette.accent}
              />
              <circle
                cx={geom.planCx}
                cy={geom.planCy}
                r={6}
                fill="none"
                stroke={palette.strokeMain}
                strokeWidth="1.3"
              />
            </g>
          )}

          {/* Plan View Spiral Stairway Arc (Upper-Left Quadrant) */}
          <path
            d={`M ${geom.planCx - geom.planR - 7} ${geom.planCy} A ${geom.planR + 7} ${geom.planR + 7} 0 0 1 ${geom.planCx} ${geom.planCy - geom.planR - 7}`}
            fill="none"
            stroke={palette.safety}
            strokeWidth="4"
            strokeDasharray="3 3"
          />

          {/* Plan View Nozzle & Manway Markers */}
          <rect
            x={geom.planCx + geom.planR}
            y={geom.planCy - 5}
            width={14}
            height={10}
            fill={palette.accent}
            stroke={palette.strokeMain}
            strokeWidth="1"
          />
          <text
            x={geom.planCx + geom.planR + 18}
            y={geom.planCy + 3}
            fill={palette.textMuted}
            fontSize="9"
            fontFamily="ui-monospace, monospace"
          >
            MANWAY 24&quot;
          </text>

          {/* Plan Centerlines */}
          <line
            x1={geom.planCx - geom.planR - 24}
            y1={geom.planCy}
            x2={geom.planCx + geom.planR + 24}
            y2={geom.planCy}
            stroke={palette.centerLine}
            strokeWidth="0.9"
            strokeDasharray="10 4 2 4"
            strokeOpacity="0.8"
          />
          <line
            x1={geom.planCx}
            y1={geom.planCy - geom.planR - 24}
            x2={geom.planCx}
            y2={geom.planCy + geom.planR + 24}
            stroke={palette.centerLine}
            strokeWidth="0.9"
            strokeDasharray="10 4 2 4"
            strokeOpacity="0.8"
          />

          {/* Plan View Diameter Callout (Bottom) */}
          {(() => {
            const dimY = geom.planCy + geom.planR + 38;
            return (
              <g>
                <line
                  x1={geom.planCx - geom.planR}
                  y1={geom.planCy}
                  x2={geom.planCx - geom.planR}
                  y2={dimY + 6}
                  stroke={palette.dimDiam}
                  strokeWidth="0.9"
                  strokeOpacity="0.65"
                />
                <line
                  x1={geom.planCx + geom.planR}
                  y1={geom.planCy}
                  x2={geom.planCx + geom.planR}
                  y2={dimY + 6}
                  stroke={palette.dimDiam}
                  strokeWidth="0.9"
                  strokeOpacity="0.65"
                />
                <line
                  x1={geom.planCx - geom.planR + 4}
                  y1={dimY}
                  x2={geom.planCx + geom.planR - 4}
                  y2={dimY}
                  stroke={palette.dimDiam}
                  strokeWidth="1.8"
                  markerStart={`url(#arrow-diam-${uid})`}
                  markerEnd={`url(#arrow-diam-${uid})`}
                />
                <rect
                  x={geom.planCx - 66}
                  y={dimY + 6}
                  width={132}
                  height={19}
                  rx="3"
                  fill={palette.cardBg}
                  stroke={palette.dimDiam}
                  strokeWidth="1"
                />
                <text
                  x={geom.planCx}
                  y={dimY + 19}
                  textAnchor="middle"
                  fill={palette.dimDiam}
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="ui-monospace, monospace"
                >
                  Ø = {tank.diameterM} m
                </text>
              </g>
            );
          })()}

          {/* Plan View Radius Diagonal Arrow */}
          {(() => {
            const ang = -Math.PI / 4;
            const endX = geom.planCx + Math.cos(ang) * (geom.planR - 3);
            const endY = geom.planCy + Math.sin(ang) * (geom.planR - 3);
            const labelX = geom.planCx + Math.cos(ang) * (geom.planR + 36);
            const labelY = geom.planCy + Math.sin(ang) * (geom.planR + 36);
            return (
              <g>
                <line
                  x1={geom.planCx + 3}
                  y1={geom.planCy - 3}
                  x2={endX}
                  y2={endY}
                  stroke={palette.dimRad}
                  strokeWidth="1.8"
                  markerEnd={`url(#arrow-rad-${uid})`}
                />
                <line
                  x1={endX}
                  y1={endY}
                  x2={labelX}
                  y2={labelY}
                  stroke={palette.dimRad}
                  strokeWidth="1"
                  strokeDasharray="3 2"
                />
                <rect
                  x={labelX - 24}
                  y={labelY - 22}
                  width={98}
                  height={20}
                  rx="3"
                  fill={palette.cardBg}
                  stroke={palette.dimRad}
                  strokeWidth="1"
                />
                <text
                  x={labelX + 25}
                  y={labelY - 8}
                  textAnchor="middle"
                  fill={palette.dimRad}
                  fontSize="10.5"
                  fontWeight="700"
                  fontFamily="ui-monospace, monospace"
                >
                  R = {tank.radiusM} m
                </text>
              </g>
            );
          })()}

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
          {[220, 390, 560, 740, 920].map((vx) => (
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

          {/* Title Row */}
          <text
            x="34"
            y="504"
            fill={palette.textPrimary}
            fontSize="12.5"
            fontWeight="700"
            fontFamily="ui-monospace, monospace"
          >
            TANQUE {tank.displayCode} · PLANTA DE DISTRIBUCIÓN Y LLENADO GUATIRE, EDO. MIRANDA
          </text>
          <text
            x="1084"
            y="504"
            textAnchor="end"
            fill={palette.dimDiam}
            fontSize="11.5"
            fontWeight="700"
            fontFamily="ui-monospace, monospace"
          >
            NORMATIVA: API 653 / API 650 · ESCALA AJUSTADA
          </text>

          {/* Cell 1: Tipo de Techo & Combustible */}
          <text x="34" y="538" fill={palette.textMuted} fontSize="10" fontWeight="700">
            TECHO / COMBUSTIBLE
          </text>
          <text x="34" y="559" fill={palette.textPrimary} fontSize="13.5" fontWeight="700">
            {tank.roofType.toUpperCase()} · {tank.fuelType.toUpperCase()}
          </text>
          <text x="34" y="578" fill={palette.textMuted} fontSize="10">
            Área Fondo: {geom.crossAreaM2.toLocaleString('es-VE', { maximumFractionDigits: 2 })} m²
          </text>

          {/* Cell 2: Diámetro */}
          <text x="234" y="538" fill={palette.textMuted} fontSize="10" fontWeight="700">
            DIÁMETRO (Ø)
          </text>
          <text x="234" y="563" fill={palette.dimDiam} fontSize="16" fontWeight="700" fontFamily="ui-monospace, monospace">
            {tank.diameterM} m
          </text>
          <text x="234" y="580" fill={palette.textMuted} fontSize="10">
            {(tank.diameterM * 3.28084).toFixed(2)} ft
          </text>

          {/* Cell 3: Radio */}
          <text x="404" y="538" fill={palette.textMuted} fontSize="10" fontWeight="700">
            RADIO (R)
          </text>
          <text x="404" y="563" fill={palette.dimRad} fontSize="16" fontWeight="700" fontFamily="ui-monospace, monospace">
            {tank.radiusM} m
          </text>
          <text x="404" y="580" fill={palette.textMuted} fontSize="10">
            {(tank.radiusM * 3.28084).toFixed(2)} ft
          </text>

          {/* Cell 4: Altura */}
          <text x="574" y="538" fill={palette.textMuted} fontSize="10" fontWeight="700">
            ALTURA (H)
          </text>
          <text x="574" y="563" fill={palette.dimHeight} fontSize="16" fontWeight="700" fontFamily="ui-monospace, monospace">
            {tank.heightM} m
          </text>
          <text x="574" y="580" fill={palette.textMuted} fontSize="10">
            {(tank.heightM * 3.28084).toFixed(2)} ft
          </text>

          {/* Cell 5: Volumen Nominal & Act. */}
          <text x="754" y="538" fill={palette.textMuted} fontSize="10" fontWeight="700">
            VOL. NOMINAL / AL {fillPct}%
          </text>
          <text x="754" y="559" fill={palette.textPrimary} fontSize="13.5" fontWeight="700" fontFamily="ui-monospace, monospace">
            {tank.volumeM3.toLocaleString('es-VE', { maximumFractionDigits: 3 })} m³
          </text>
          <text x="754" y="579" fill={palette.fluidStroke} fontSize="10.5" fontWeight="700" fontFamily="ui-monospace, monospace">
            Act: {geom.liveM3.toLocaleString('es-VE', { maximumFractionDigits: 2 })} m³ · {Math.round(geom.liveLiters).toLocaleString('es-VE')} L
          </text>

          {/* Cell 6: Capacidad en Barriles */}
          <text x="934" y="538" fill={palette.textMuted} fontSize="10" fontWeight="700">
            CAPACIDAD (BARRILES)
          </text>
          <text x="934" y="560" fill={palette.dimHeight} fontSize="15" fontWeight="700" fontFamily="ui-monospace, monospace">
            {tank.volumeBarrels.toLocaleString('es-VE', { maximumFractionDigits: 2 })} Bbl
          </text>
          <text x="934" y="579" fill={palette.fluidStroke} fontSize="10.5" fontWeight="700" fontFamily="ui-monospace, monospace">
            Al {fillPct}%: {geom.liveBarrels.toLocaleString('es-VE', { maximumFractionDigits: 1 })} Bbl
          </text>
        </svg>
      </div>
    </div>
  );
}
