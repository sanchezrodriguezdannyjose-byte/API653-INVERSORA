import { HydraulicComparisonMetrics, formatNumVe } from '../data/cierreT2307Data';

interface DrainHeightSchematicSvgProps {
  metrics: HydraulicComparisonMetrics;
}

export function DrainHeightSchematicSvg({ metrics }: DrainHeightSchematicSvgProps) {
  // Visual scaling inside each panel (sump floor at y = 262, sump top at y = 92 -> 170px = 12 in)
  const sumpFloorY = 262;
  const sumpTopY = 92;
  const pxPerIn = 14.5;
  const clampIn = (val: number) => Math.max(0.8, Math.min(9.5, val));
  const beforeHpx = clampIn(metrics.beforeIn) * pxPerIn;
  const afterHpx = clampIn(metrics.afterIn) * pxPerIn;

  const beforePipeBottomY = sumpFloorY - beforeHpx;
  const afterPipeBottomY = sumpFloorY - afterHpx;
  const cutBandH = Math.max(0, beforePipeBottomY - afterPipeBottomY);

  const pipeW = 72;
  const leftCx = 205;
  const rightCx = 635;

  return (
    <div className="w-full overflow-x-auto rounded-lg border border-slate-200 bg-white">
      <svg
        viewBox="0 0 840 340"
        className="w-full min-w-[640px] h-auto block"
        role="img"
        aria-label={`Esquema comparativo del drenaje de fondo de ${formatNumVe(metrics.pipeNominalIn, 0)} pulgadas: antes ${formatNumVe(metrics.beforeIn, 2)} pulgadas y después ${formatNumVe(metrics.afterIn, 2)} pulgadas`}
      >
        <defs>
          <pattern id="sumpHatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="8" stroke="#CBD5E1" strokeWidth="1.5" />
          </pattern>
          <pattern id="cutHatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
            <line x1="0" y1="0" x2="0" y2="6" stroke="#D97706" strokeWidth="1.4" strokeOpacity="0.65" />
          </pattern>
          <marker id="arrowNavy" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 1 2 L 9 5 L 1 8 z" fill="#0F3D56" />
          </marker>
          <marker id="arrowAmber" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 1 2 L 9 5 L 1 8 z" fill="#B45309" />
          </marker>
          <marker id="arrowEmerald" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 1 2 L 9 5 L 1 8 z" fill="#047857" />
          </marker>
          <marker id="arrowSky" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto">
            <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#0284C7" />
          </marker>
        </defs>

        {/* Background canvas */}
        <rect x="0" y="0" width="840" height="340" fill="#F8FAFC" />
        <line x1="420" y1="18" x2="420" y2="322" stroke="#CBD5E1" strokeWidth="1" strokeDasharray="4 4" />

        {/* Center transition chevron */}
        <circle cx="420" cy="176" r="18" fill="#0F3D56" />
        <path d="M 413 176 L 425 176 M 420 170 L 426 176 L 420 182" stroke="#FFFFFF" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />

        {/* ================= LEFT PANEL: ANTES ================= */}
        <text x="36" y="34" fill="#92400E" fontSize="11.5" fontWeight="700" letterSpacing="0.06em">
          CONDICIÓN INICIAL (ANTES)
        </text>
        <text x="36" y="51" fill="#475569" fontSize="11">
          Lectura de campo: h₀ = {formatNumVe(metrics.hdBefore, 2)}·D · Cortina restringida
        </text>

        {/* Tank floor + sump cavity (left) */}
        <rect x="36" y={sumpTopY} width="46" height="14" fill="url(#sumpHatch)" stroke="#64748B" strokeWidth="1.2" />
        <rect x="328" y={sumpTopY} width="46" height="14" fill="url(#sumpHatch)" stroke="#64748B" strokeWidth="1.2" />
        <rect x="82" y={sumpTopY} width="246" height={sumpFloorY - sumpTopY} fill="#FFFFFF" stroke="#64748B" strokeWidth="1.5" />
        {/* Sump bottom steel plate & concrete hatch */}
        <rect x="70" y={sumpFloorY} width="270" height="16" fill="url(#sumpHatch)" stroke="#475569" strokeWidth="1.4" />
        {/* Sediment layer indicator */}
        <rect x="84" y={sumpFloorY - 14} width="242" height="14" fill="#FEF3C7" fillOpacity="0.85" />
        <text x="205" y={sumpFloorY - 3.5} textAnchor="middle" fill="#92400E" fontSize="9" fontWeight="600">
          Zona de sedimentos / óxidos del sumidero
        </text>

        {/* Horizontal 6" pipe curving into elbow (left) */}
        <path
          d={`M 36 58 L ${leftCx - 16} 58 Q ${leftCx + pipeW / 2} 58 ${leftCx + pipeW / 2} 112 L ${leftCx + pipeW / 2} 142 L ${leftCx - pipeW / 2} 142 L ${leftCx - pipeW / 2} 112 Q ${leftCx - pipeW / 2} 112 ${leftCx - pipeW / 2} 112 L 36 112 Z`}
          fill="#E2E8F0"
          stroke="#334155"
          strokeWidth="1.5"
        />
        {/* Bare steel drop leg (left, full before length) */}
        <rect
          x={leftCx - pipeW / 2}
          y={136}
          width={pipeW}
          height={Math.max(20, beforePipeBottomY - 136)}
          fill="#CBD5E1"
          stroke="#334155"
          strokeWidth="1.6"
        />
        {/* Dashed band showing segment to be cut off */}
        {cutBandH > 4 && (
          <g>
            <rect
              x={leftCx - pipeW / 2}
              y={afterPipeBottomY}
              width={pipeW}
              height={cutBandH}
              fill="url(#cutHatch)"
              stroke="#B45309"
              strokeWidth="1.4"
              strokeDasharray="4 2"
            />
            <line
              x1={leftCx - pipeW / 2 - 14}
              y1={afterPipeBottomY}
              x2={leftCx + pipeW / 2 + 10}
              y2={afterPipeBottomY}
              stroke="#DC2626"
              strokeWidth="1.4"
              strokeDasharray="5 3"
            />
            <text x={leftCx - pipeW / 2 - 18} y={afterPipeBottomY + 4} textAnchor="end" fill="#B91C1C" fontSize="9.5" fontWeight="700">
              Línea corte
            </text>
            <text x={leftCx} y={afterPipeBottomY + cutBandH / 2 + 3.5} textAnchor="middle" fill="#78350F" fontSize="9.5" fontWeight="700">
              Δ {formatNumVe(metrics.cutIn, 2)}&quot;
            </text>
          </g>
        )}

        {/* Pipe diameter label */}
        <line
          x1={leftCx - pipeW / 2}
          y1={152}
          x2={leftCx + pipeW / 2}
          y2={152}
          stroke="#0F3D56"
          strokeWidth="1.1"
          markerStart="url(#arrowNavy)"
          markerEnd="url(#arrowNavy)"
        />
        <text x={leftCx} y={148} textAnchor="middle" fill="#0F3D56" fontSize="9.5" fontWeight="700">
          D = {formatNumVe(metrics.pipeNominalIn, 0)}&quot;
        </text>

        {/* Dimension arrow h0 (before) */}
        <line x1={leftCx + pipeW / 2 + 4} y1={beforePipeBottomY} x2={leftCx + pipeW / 2 + 54} y2={beforePipeBottomY} stroke="#B45309" strokeWidth="1" strokeDasharray="2 2" />
        <line
          x1={leftCx + pipeW / 2 + 34}
          y1={beforePipeBottomY + 2}
          x2={leftCx + pipeW / 2 + 34}
          y2={sumpFloorY - 2}
          stroke="#B45309"
          strokeWidth="1.6"
          markerStart="url(#arrowAmber)"
          markerEnd="url(#arrowAmber)"
        />
        <text x={leftCx + pipeW / 2 + 42} y={(beforePipeBottomY + sumpFloorY) / 2 - 2} fill="#92400E" fontSize="12" fontWeight="700">
          ~{formatNumVe(metrics.beforeIn, 2)}&quot;
        </text>
        <text x={leftCx + pipeW / 2 + 42} y={(beforePipeBottomY + sumpFloorY) / 2 + 12} fill="#78350F" fontSize="9.5">
          ({formatNumVe(metrics.beforeMm, 1)} mm)
        </text>

        {/* Left footer stats */}
        <text x="205" y="299" textAnchor="middle" fill="#0F172A" fontSize="11" fontWeight="600">
          A cortina = {formatNumVe(metrics.areaRatioBefore, 2)} × A tubo ({formatNumVe(metrics.curtainBeforeCm2, 1)} cm²)
        </text>
        <text x="205" y="315" textAnchor="middle" fill="#92400E" fontSize="10">
          v radial = {formatNumVe(metrics.velFactorBefore * 100, 0)}% de v tubo · Mayor riesgo de arrastre
        </text>

        {/* ================= RIGHT PANEL: DESPUÉS ================= */}
        <text x="466" y="34" fill="#065F46" fontSize="11.5" fontWeight="700" letterSpacing="0.06em">
          CONDICIÓN FINAL (VERIFICADA)
        </text>
        <text x="466" y="51" fill="#475569" fontSize="11">
          Cinta INGCO: h = {formatNumVe(metrics.hdAfter, 2)}·D · Criterio hidráulico cumplido
        </text>

        {/* Tank floor + sump cavity (right) */}
        <rect x="466" y={sumpTopY} width="46" height="14" fill="url(#sumpHatch)" stroke="#64748B" strokeWidth="1.2" />
        <rect x="758" y={sumpTopY} width="46" height="14" fill="url(#sumpHatch)" stroke="#64748B" strokeWidth="1.2" />
        <rect x="512" y={sumpTopY} width="246" height={sumpFloorY - sumpTopY} fill="#FFFFFF" stroke="#64748B" strokeWidth="1.5" />
        <rect x="500" y={sumpFloorY} width="270" height="16" fill="url(#sumpHatch)" stroke="#475569" strokeWidth="1.4" />

        {/* Sediment cushion at bottom (safely below intake) */}
        <rect x="514" y={sumpFloorY - 14} width="242" height="14" fill="#E2E8F0" fillOpacity="0.7" />
        <text x="635" y={sumpFloorY - 3.5} textAnchor="middle" fill="#475569" fontSize="9">
          Colchón libre de decantación (sin arrastre)
        </text>

        {/* Circumferential curtain area shading */}
        <rect
          x={rightCx - pipeW / 2}
          y={afterPipeBottomY}
          width={pipeW}
          height={Math.max(10, afterHpx)}
          fill="#DCFCE7"
          fillOpacity="0.65"
          stroke="#10B981"
          strokeWidth="1"
          strokeDasharray="3 2"
        />
        <text x={rightCx} y={afterPipeBottomY + afterHpx / 2 - 2} textAnchor="middle" fill="#065F46" fontSize="9.5" fontWeight="700">
          Cortina
        </text>
        <text x={rightCx} y={afterPipeBottomY + afterHpx / 2 + 10} textAnchor="middle" fill="#047857" fontSize="8.8">
          π·D·h
        </text>

        {/* Smooth radial inflow arrows */}
        <path d={`M ${rightCx - pipeW / 2 - 36} ${afterPipeBottomY + afterHpx * 0.45} Q ${rightCx - pipeW / 2 - 8} ${afterPipeBottomY + afterHpx * 0.45} ${rightCx - pipeW / 2 + 10} ${afterPipeBottomY + 12}`} fill="none" stroke="#0284C7" strokeWidth="1.6" markerEnd="url(#arrowSky)" />
        <path d={`M ${rightCx - pipeW / 2 - 36} ${afterPipeBottomY + afterHpx * 0.72} Q ${rightCx - pipeW / 2 - 10} ${afterPipeBottomY + afterHpx * 0.72} ${rightCx - pipeW / 2 + 18} ${afterPipeBottomY + 18}`} fill="none" stroke="#0284C7" strokeWidth="1.6" markerEnd="url(#arrowSky)" />

        {/* Horizontal 6" pipe curving into elbow (right) */}
        <path
          d={`M 466 58 L ${rightCx - 16} 58 Q ${rightCx + pipeW / 2} 58 ${rightCx + pipeW / 2} 112 L ${rightCx + pipeW / 2} 142 L ${rightCx - pipeW / 2} 142 L ${rightCx - pipeW / 2} 112 L 466 112 Z`}
          fill="#E2E8F0"
          stroke="#334155"
          strokeWidth="1.5"
        />
        {/* Bare steel drop leg (right, trimmed to 6") */}
        <rect
          x={rightCx - pipeW / 2}
          y={136}
          width={pipeW}
          height={Math.max(16, afterPipeBottomY - 136)}
          fill="#CBD5E1"
          stroke="#065F46"
          strokeWidth="1.8"
        />
        {/* Pipe diameter label */}
        <line
          x1={rightCx - pipeW / 2}
          y1={152}
          x2={rightCx + pipeW / 2}
          y2={152}
          stroke="#0F3D56"
          strokeWidth="1.1"
          markerStart="url(#arrowNavy)"
          markerEnd="url(#arrowNavy)"
        />
        <text x={rightCx} y={148} textAnchor="middle" fill="#0F3D56" fontSize="9.5" fontWeight="700">
          D = {formatNumVe(metrics.pipeNominalIn, 0)}&quot;
        </text>

        {/* Dimension arrow h1 (after) */}
        <line x1={rightCx + pipeW / 2 + 4} y1={afterPipeBottomY} x2={rightCx + pipeW / 2 + 54} y2={afterPipeBottomY} stroke="#047857" strokeWidth="1" strokeDasharray="2 2" />
        <line
          x1={rightCx + pipeW / 2 + 34}
          y1={afterPipeBottomY + 2}
          x2={rightCx + pipeW / 2 + 34}
          y2={sumpFloorY - 2}
          stroke="#047857"
          strokeWidth="1.8"
          markerStart="url(#arrowEmerald)"
          markerEnd="url(#arrowEmerald)"
        />
        <text x={rightCx + pipeW / 2 + 42} y={(afterPipeBottomY + sumpFloorY) / 2 - 4} fill="#065F46" fontSize="13" fontWeight="700">
          {formatNumVe(metrics.afterIn, 2)}&quot;
        </text>
        <text x={rightCx + pipeW / 2 + 42} y={(afterPipeBottomY + sumpFloorY) / 2 + 11} fill="#047857" fontSize="9.8">
          ({formatNumVe(metrics.afterMm, 1)} mm)
        </text>
        <text x={rightCx + pipeW / 2 + 42} y={(afterPipeBottomY + sumpFloorY) / 2 + 25} fill="#0F3D56" fontSize="9.5" fontWeight="700">
          h = {formatNumVe(metrics.hdAfter, 2)}·D
        </text>

        {/* Right footer stats */}
        <text x="635" y="299" textAnchor="middle" fill="#0F172A" fontSize="11" fontWeight="600">
          A cortina = {formatNumVe(metrics.areaRatioAfter, 2)} × A tubo ({formatNumVe(metrics.curtainAfterCm2, 1)} cm²)
        </text>
        <text x="635" y="315" textAnchor="middle" fill="#065F46" fontSize="10" fontWeight="600">
          v radial = {formatNumVe(metrics.velFactorAfter * 100, 0)}% de v tubo · +{formatNumVe(metrics.areaGainPct, 0)}% área de entrada
        </text>

        {/* Shared label for sump floor */}
        <text x="205" y="274" textAnchor="middle" fill="#334155" fontSize="8.8" fontWeight="600">
          Fondo del sumidero circular (T-23-07)
        </text>
        <text x="635" y="274" textAnchor="middle" fill="#334155" fontSize="8.8" fontWeight="600">
          Fondo del sumidero circular (T-23-07)
        </text>
      </svg>
    </div>
  );
}
