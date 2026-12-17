import React, { forwardRef, useMemo } from 'react';
import { PatternShape } from '../data/boltingTorqueData';
import { SequenceMode, generateBoltSequence } from '../utils/boltingTorqueEngine';

export interface BoltFlangeSequenceSvgProps {
  boltCount: number;
  shape: PatternShape;
  rectAspect?: number;
  mode: SequenceMode;
  /** 1..N to highlight that step and trace sequence up to it; 0 shows full overview */
  activeStep: number;
  showStarLines?: boolean;
  checkedSteps: ReadonlySet<number>;
  onToggleBolt?: (step: number) => void;
  title: string;
  subtitle?: string;
  odLabel?: string;
  bcLabel?: string;
  targetTorqueLabel: string;
  roundLabel: string;
  boltSummary: string;
  wrenchLabel: string;
  className?: string;
}

const VIEW_W = 560;
const VIEW_H = 600;
const CX = 280;
const CY = 266;
const BC_R = 166;

export const BoltFlangeSequenceSvg = forwardRef<SVGSVGElement, BoltFlangeSequenceSvgProps>(
  function BoltFlangeSequenceSvg(
    {
      boltCount,
      shape,
      rectAspect = 1.35,
      mode,
      activeStep,
      showStarLines = true,
      checkedSteps,
      onToggleBolt,
      title,
      subtitle,
      odLabel,
      bcLabel,
      targetTorqueLabel,
      roundLabel,
      boltSummary,
      wrenchLabel,
      className,
    },
    ref
  ) {
    const safeCount = Math.max(4, Math.min(80, Math.round(boltCount || 4)));
    const isDisassembly = mode === 'disassembly';

    const points = useMemo(
      () => generateBoltSequence(safeCount, shape, mode, rectAspect),
      [safeCount, shape, mode, rectAspect]
    );

    const screenPoints = useMemo(
      () =>
        points.map((pt) => ({
          ...pt,
          sx: CX + pt.x * BC_R,
          sy: CY + pt.y * BC_R,
        })),
      [points]
    );

    const orderedByStep = useMemo(
      () => [...screenPoints].sort((a, b) => a.step - b.step),
      [screenPoints]
    );

    // Dynamic bolt marker sizing so 4 up to 52+ bolts remain crisp and non-overlapping
    const boltRadius = useMemo(() => {
      if (safeCount <= 8) return 18;
      if (safeCount <= 16) return 15.5;
      if (safeCount <= 24) return 13.5;
      if (safeCount <= 32) return 11.8;
      if (safeCount <= 42) return 10.2;
      return 9.1;
    }, [safeCount]);

    const boltFontSize = useMemo(() => {
      if (safeCount <= 8) return 12.5;
      if (safeCount <= 16) return 11;
      if (safeCount <= 24) return 10;
      if (safeCount <= 32) return 9;
      if (safeCount <= 42) return 8;
      return 7.4;
    }, [safeCount]);

    // Trace segments to show star/crisscross or circular path
    const traceSegments = useMemo(() => {
      if (!showStarLines) return [];
      const limit =
        activeStep > 0
          ? Math.min(activeStep, orderedByStep.length)
          : mode === 'circular'
            ? orderedByStep.length
            : Math.min(orderedByStep.length, safeCount > 24 ? 12 : orderedByStep.length);

      const segs: Array<{
        x1: number;
        y1: number;
        x2: number;
        y2: number;
        isCurrent: boolean;
        isOppositePair: boolean;
        idx: number;
      }> = [];
      for (let i = 1; i < limit; i++) {
        const prev = orderedByStep[i - 1];
        const curr = orderedByStep[i];
        const isCurrent = activeStep > 0 && curr.step === activeStep;
        const isOppositePair = mode === 'crisscross' && i % 2 === 1;
        segs.push({
          x1: prev.sx,
          y1: prev.sy,
          x2: curr.sx,
          y2: curr.sy,
          isCurrent,
          isOppositePair,
          idx: i,
        });
      }
      return segs;
    }, [showStarLines, activeStep, orderedByStep, mode, safeCount]);

    // Rectangular geometry mirrors generateBoltSequence normalization
    const rectDims = useMemo(() => {
      const hw = Math.min(1.08, Math.max(0.75, 0.82 * Math.sqrt(rectAspect))) * BC_R;
      const hh = (0.82 / Math.sqrt(rectAspect)) * BC_R;
      return { hw, hh };
    }, [rectAspect]);

    const shortTitle = title.length > 46 ? `${title.slice(0, 44)}…` : title;
    const shortSubtitle =
      subtitle && subtitle.length > 58 ? `${subtitle.slice(0, 56)}…` : subtitle ?? '';

    const accentStroke = isDisassembly ? '#B45309' : '#0284C7';
    const accentFill = isDisassembly ? '#D97706' : '#0F3D56';
    const modeTag =
      mode === 'crisscross'
        ? 'PATRÓN EN ESTRELLA · ASME PCC-1'
        : mode === 'circular'
          ? 'VERIFICACIÓN ROTACIONAL · RONDA 4'
          : 'DESMONTAJE SEGURO · OPUESTO PRIMERO';

    return (
      <svg
        ref={ref}
        xmlns="http://www.w3.org/2000/svg"
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        role="img"
        aria-label={`Diagrama de secuencia de apriete para ${title}`}
        className={className ?? 'w-full h-auto block select-none'}
        style={{ fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif" }}
      >
        <defs>
          <pattern id="bt-grid-minor" width="20" height="20" patternUnits="userSpaceOnUse">
            <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#E2E8F0" strokeWidth="0.6" />
          </pattern>
          <marker
            id="bt-arrow-active"
            viewBox="0 0 10 10"
            refX="7.5"
            refY="5"
            markerWidth="5.5"
            markerHeight="5.5"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill={accentStroke} />
          </marker>
          <marker
            id="bt-arrow-soft"
            viewBox="0 0 10 10"
            refX="7.5"
            refY="5"
            markerWidth="4.5"
            markerHeight="4.5"
            orient="auto-start-reverse"
          >
            <path d="M 0 2 L 10 5 L 0 8 z" fill={isDisassembly ? '#F59E0B' : '#7DD3FC'} />
          </marker>
        </defs>

        {/* Clean technical sheet background */}
        <rect x="0" y="0" width={VIEW_W} height={VIEW_H} fill="#FFFFFF" />
        <rect x="12" y="12" width={VIEW_W - 24} height={VIEW_H - 24} fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1" />
        <rect x="12" y="54" width={VIEW_W - 24} height="432" fill="url(#bt-grid-minor)" />

        {/* Header band */}
        <rect x="12" y="12" width={VIEW_W - 24} height="42" fill="#0F3D56" />
        <text x="24" y="30" fill="#FFFFFF" fontSize="11.5" fontWeight="700" letterSpacing="0.02em">
          {shortTitle}
        </text>
        <text x="24" y="45" fill="#BAE6FD" fontSize="8.8" fontWeight="500">
          {shortSubtitle || modeTag}
        </text>
        <text
          x={VIEW_W - 24}
          y="36"
          textAnchor="end"
          fill="#E0F2FE"
          fontSize="8.4"
          fontWeight="600"
          letterSpacing="0.06em"
        >
          {modeTag}
        </text>

        {/* Centerlines */}
        <line
          x1={CX}
          y1="68"
          x2={CX}
          y2="462"
          stroke="#94A3B8"
          strokeWidth="0.9"
          strokeDasharray="6 4 1.5 4"
        />
        <line
          x1="44"
          y1={CY}
          x2={VIEW_W - 44}
          y2={CY}
          stroke="#94A3B8"
          strokeWidth="0.9"
          strokeDasharray="6 4 1.5 4"
        />

        {/* Flange / Cleanout Body */}
        {shape === 'rectangular' ? (
          <g>
            {/* Outer flange plate */}
            <rect
              x={CX - rectDims.hw - 28}
              y={CY - rectDims.hh - 28}
              width={(rectDims.hw + 28) * 2}
              height={(rectDims.hh + 28) * 2}
              rx="18"
              fill="#E2E8F0"
              stroke="#334155"
              strokeWidth="1.8"
            />
            {/* Bolt pitch rectangle */}
            <rect
              x={CX - rectDims.hw}
              y={CY - rectDims.hh}
              width={rectDims.hw * 2}
              height={rectDims.hh * 2}
              rx="8"
              fill="none"
              stroke="#475569"
              strokeWidth="1"
              strokeDasharray="5 3"
            />
            {/* Gasket face */}
            <rect
              x={CX - rectDims.hw + 22}
              y={CY - rectDims.hh + 22}
              width={(rectDims.hw - 22) * 2}
              height={(rectDims.hh - 22) * 2}
              rx="10"
              fill="#F1F5F9"
              stroke="#64748B"
              strokeWidth="1.1"
            />
            {/* Inner bore opening */}
            <rect
              x={CX - rectDims.hw + 44}
              y={CY - rectDims.hh + 44}
              width={(rectDims.hw - 44) * 2}
              height={(rectDims.hh - 44) * 2}
              rx="6"
              fill="#FFFFFF"
              stroke="#0F172A"
              strokeWidth="1.6"
            />
          </g>
        ) : (
          <g>
            {/* Outer diameter */}
            <circle cx={CX} cy={CY} r={BC_R + 28} fill="#E2E8F0" stroke="#334155" strokeWidth="1.8" />
            {/* Machined inner ring shading */}
            <circle cx={CX} cy={CY} r={BC_R + 24} fill="none" stroke="#FFFFFF" strokeWidth="0.8" opacity="0.65" />
            {/* Bolt circle */}
            <circle
              cx={CX}
              cy={CY}
              r={BC_R}
              fill="none"
              stroke="#475569"
              strokeWidth="1"
              strokeDasharray="5 3"
            />
            {/* Raised face / gasket seating area */}
            <circle cx={CX} cy={CY} r={BC_R - 26} fill="#CBD5E1" stroke="#475569" strokeWidth="1.2" opacity="0.6" />
            <circle cx={CX} cy={CY} r={BC_R - 36} fill="#F1F5F9" stroke="#64748B" strokeWidth="0.9" strokeDasharray="3 2" />
            {/* Inner bore */}
            <circle cx={CX} cy={CY} r={BC_R - 54} fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.6" />
          </g>
        )}

        {/* Clock orientation markers */}
        <g fill="#475569" fontSize="9.5" fontWeight="700" textAnchor="middle">
          <text x={CX} y={CY - BC_R - 36}>12h</text>
          <text x={CX} y={CY + BC_R + 46}>6h</text>
          <text x={CX + BC_R + 45} y={CY + 3.5}>3h</text>
          <text x={CX - BC_R - 45} y={CY + 3.5}>9h</text>
        </g>

        {/* Disassembly operator safety callouts */}
        {isDisassembly && (
          <g>
            <text
              x={CX}
              y={66}
              textAnchor="middle"
              fill="#B45309"
              fontSize="8.8"
              fontWeight="700"
              letterSpacing="0.03em"
            >
              1º AFLOJAR PRIMERO (LADO OPUESTO AL OPERARIO)
            </text>
            <text
              x={CX}
              y={478}
              textAnchor="middle"
              fill="#991B1B"
              fontSize="8.8"
              fontWeight="700"
              letterSpacing="0.03em"
            >
              ZONA DEL OPERARIO — AFLOJAR AL FINAL (RETENEDORES)
            </text>
          </g>
        )}

        {/* Center bore readout */}
        <g textAnchor="middle">
          <text x={CX} y={CY - 22} fill="#64748B" fontSize="8.5" fontWeight="600" letterSpacing="0.05em">
            {roundLabel.toUpperCase()}
          </text>
          <text
            x={CX}
            y={CY + 6}
            fill="#0F172A"
            fontSize="24"
            fontWeight="800"
            style={{ fontVariantNumeric: 'tabular-nums' }}
          >
            {targetTorqueLabel}
          </text>
          <text x={CX} y={CY + 24} fill="#334155" fontSize="10" fontWeight="600">
            {boltSummary}
          </text>
          <text x={CX} y={CY + 39} fill="#64748B" fontSize="8.8" fontWeight="500">
            Llave AF: {wrenchLabel}
          </text>
          {shape === 'circular' && (
            <text x={CX} y={CY + 58} fill="#94A3B8" fontSize="7.6" fontWeight="500">
              A horcajadas del eje (API 650 §5.7.5)
            </text>
          )}
        </g>

        {/* Sequence connector lines */}
        <g pointerEvents="none">
          {traceSegments.map((seg) => {
            // Shorten line slightly so arrowhead stops near the bolt perimeter
            const dx = seg.x2 - seg.x1;
            const dy = seg.y2 - seg.y1;
            const len = Math.hypot(dx, dy) || 1;
            const pad = boltRadius + 3;
            const ux = dx / len;
            const uy = dy / len;
            const x1 = seg.x1 + ux * pad;
            const y1 = seg.y1 + uy * pad;
            const x2 = seg.x2 - ux * pad;
            const y2 = seg.y2 - uy * pad;
            if (len <= pad * 2) return null;

            return (
              <line
                key={seg.idx}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={
                  seg.isCurrent
                    ? accentStroke
                    : seg.isOppositePair
                      ? isDisassembly
                        ? '#D97706'
                        : '#0284C7'
                      : '#94A3B8'
                }
                strokeWidth={seg.isCurrent ? 2.4 : seg.isOppositePair ? 1.25 : 0.85}
                strokeDasharray={seg.isCurrent ? undefined : seg.isOppositePair ? undefined : '3 3'}
                opacity={
                  seg.isCurrent
                    ? 1
                    : activeStep === 0
                      ? seg.isOppositePair
                        ? 0.48
                        : 0.28
                      : seg.isOppositePair
                        ? 0.65
                        : 0.35
                }
                markerEnd={
                  seg.isCurrent
                    ? 'url(#bt-arrow-active)'
                    : seg.isOppositePair && (activeStep > 0 || safeCount <= 16)
                      ? 'url(#bt-arrow-soft)'
                      : undefined
                }
              />
            );
          })}
        </g>

        {/* Bolt nodes numbered by active step */}
        <g>
          {screenPoints.map((pt) => {
            const isChecked = checkedSteps.has(pt.step);
            const isActive = activeStep > 0 && pt.step === activeStep;
            const isPast = activeStep > 0 && pt.step < activeStep;
            const isFirstFour = activeStep === 0 && pt.step <= 4;

            let fill = '#FFFFFF';
            let stroke = '#334155';
            let strokeW = 1.4;
            let textFill = '#0F172A';

            if (isChecked) {
              fill = '#059669';
              stroke = '#065F46';
              textFill = '#FFFFFF';
            } else if (isActive) {
              fill = accentStroke;
              stroke = accentFill;
              strokeW = 2.4;
              textFill = '#FFFFFF';
            } else if (isPast) {
              fill = isDisassembly ? '#FEF3C7' : '#E0F2FE';
              stroke = accentStroke;
              textFill = '#0F172A';
            } else if (isFirstFour) {
              fill = isDisassembly ? '#D97706' : '#0F3D56';
              stroke = isDisassembly ? '#92400E' : '#0F172A';
              textFill = '#FFFFFF';
            }

            return (
              <g
                key={pt.position}
                onClick={onToggleBolt ? () => onToggleBolt(pt.step) : undefined}
                style={{ cursor: onToggleBolt ? 'pointer' : 'default' }}
              >
                <title>
                  {`Paso ${pt.step} de ${safeCount} · Posición ${pt.clockLabel}${isChecked ? ' (Completado)' : ''}`}
                </title>
                {isActive && (
                  <circle
                    cx={pt.sx}
                    cy={pt.sy}
                    r={boltRadius + 4.5}
                    fill="none"
                    stroke={accentStroke}
                    strokeWidth="2"
                    opacity="0.7"
                  />
                )}
                <circle
                  cx={pt.sx}
                  cy={pt.sy}
                  r={boltRadius}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={strokeW}
                />
                <text
                  x={pt.sx}
                  y={pt.sy + boltFontSize * 0.35}
                  textAnchor="middle"
                  fill={textFill}
                  fontSize={boltFontSize}
                  fontWeight="700"
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {pt.step}
                </text>
              </g>
            );
          })}
        </g>

        {/* Bottom dimension & legend strip */}
        <rect x="12" y="486" width={VIEW_W - 24} height="102" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1" />
        <line x1="12" y1="528" x2={VIEW_W - 12} y2="528" stroke="#E2E8F0" strokeWidth="1" />

        {/* Dimensions row */}
        <g fontSize="8.8">
          <text x="24" y="503" fill="#64748B" fontWeight="600">
            {shape === 'rectangular' ? 'ABERTURA / GEOMETRÍA' : 'DIÁMETRO EXTERIOR (OD)'}
          </text>
          <text x="24" y="518" fill="#0F172A" fontSize="10.5" fontWeight="700" style={{ fontVariantNumeric: 'tabular-nums' }}>
            {odLabel || '—'}
          </text>

          <line x1="205" y1="494" x2="205" y2="522" stroke="#E2E8F0" strokeWidth="1" />
          <text x="218" y="503" fill="#64748B" fontWeight="600">
            {shape === 'rectangular' ? 'PERÍMETRO PERNOS' : 'CÍRCULO DE PERNOS (BC)'}
          </text>
          <text x="218" y="518" fill="#0F172A" fontSize="10.5" fontWeight="700" style={{ fontVariantNumeric: 'tabular-nums' }}>
            {bcLabel || '—'}
          </text>

          <line x1="400" y1="494" x2="400" y2="522" stroke="#E2E8F0" strokeWidth="1" />
          <text x="413" y="503" fill="#64748B" fontWeight="600">
            AVANCE CHECKLIST
          </text>
          <text x="413" y="518" fill="#0F172A" fontSize="10.5" fontWeight="700" style={{ fontVariantNumeric: 'tabular-nums' }}>
            {`${checkedSteps.size} / ${safeCount} pernos`}
          </text>
        </g>

        {/* Legend row */}
        <g fontSize="8.6" fill="#334155" fontWeight="600">
          <circle cx="30" cy="548" r="6" fill={isDisassembly ? '#D97706' : '#0F3D56'} />
          <text x="42" y="551">Pasos iniciales (1–4)</text>

          <circle cx="158" cy="548" r="6" fill={accentStroke} />
          <text x="170" y="551">Paso activo</text>

          <circle cx="246" cy="548" r="6" fill="#059669" />
          <text x="258" y="551">Torqueado / marcado</text>

          <circle cx="378" cy="548" r="6" fill="#FFFFFF" stroke="#334155" strokeWidth="1.3" />
          <text x="390" y="551">Pendiente</text>
        </g>

        <text x="24" y="574" fill="#64748B" fontSize="7.9">
          {safeCount > 24 && activeStep === 0 && showStarLines && mode !== 'circular'
            ? `Vista resumida: se muestran las primeras 6 parejas opuestas (1–12). Use «Siguiente» o «Reproducir» para trazar los ${safeCount} pasos.`
            : 'Los números indican el orden secuencial de ejecución (toque cualquier perno para marcarlo como completado).'}
        </text>
      </svg>
    );
  }
);
