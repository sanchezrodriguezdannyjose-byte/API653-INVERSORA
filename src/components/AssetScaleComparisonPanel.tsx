import { useId, useMemo, useState } from 'react';
import { BarChart3, Maximize2, Ruler } from 'lucide-react';
import { TankTechMetadata } from '../data/activitiesData';
import { FracTankTechMetadata, StudioAssetId } from '../data/fracTankData';

interface AssetScaleComparisonPanelProps {
  tanks: TankTechMetadata[];
  fracTank: FracTankTechMetadata;
  selectedAssetId: StudioAssetId;
  fillPct: number;
  onSelectAsset: (id: StudioAssetId) => void;
  onOpenFullscreen?: () => void;
}

type CompareSubView = 'silhouette' | 'capacity';

function getFuelColors(fuelType: string): {
  top: string;
  bottom: string;
  stroke: string;
  bar: string;
  label: string;
} {
  if (fuelType === 'Diésel') {
    return {
      top: '#fbbf24',
      bottom: '#b45309',
      stroke: '#fcd34d',
      bar: 'bg-amber-500',
      label: 'text-amber-700',
    };
  }
  if (fuelType === 'Gasolina') {
    return {
      top: '#34d399',
      bottom: '#047857',
      stroke: '#6ee7b7',
      bar: 'bg-emerald-500',
      label: 'text-emerald-700',
    };
  }
  return {
    top: '#94a3b8',
    bottom: '#475569',
    stroke: '#cbd5e1',
    bar: 'bg-slate-500',
    label: 'text-slate-700',
  };
}

export function AssetScaleComparisonPanel({
  tanks,
  fracTank,
  selectedAssetId,
  fillPct,
  onSelectAsset,
  onOpenFullscreen,
}: AssetScaleComparisonPanelProps) {
  const [subView, setSubView] = useState<CompareSubView>('silhouette');
  const uid = useId().replace(/:/g, '');

  const layout = useMemo(() => {
    const viewW = 1200;
    const viewH = 290;
    const leftPad = 56;
    const rightPad = 28;
    const groundY = 222;
    const topPad = 36;
    const gapM = 3.2;
    const dividerExtraM = 4.5;

    const totalTanksW = tanks.reduce((s, t) => s + t.diameterM, 0);
    const totalGapsM = gapM * tanks.length + dividerExtraM;
    const totalMetersW = totalTanksW + totalGapsM + fracTank.lengthM;
    const maxHeightM = Math.max(...tanks.map((t) => t.heightM), fracTank.heightM) * 1.18;

    const pxPerMW = (viewW - leftPad - rightPad) / totalMetersW;
    const pxPerMH = (groundY - topPad) / maxHeightM;
    const scale = Math.min(pxPerMW, pxPerMH);

    // Center horizontally when height constrains the scale
    const drawnTotalW = totalMetersW * scale;
    let cursorX = leftPad + (viewW - leftPad - rightPad - drawnTotalW) / 2;

    const tankRects = tanks.map((t) => {
      const w = t.diameterM * scale;
      const h = t.heightM * scale;
      const x = cursorX;
      cursorX += w + gapM * scale;
      return { tank: t, x, w, h, y: groundY - h, cx: x + w / 2 };
    });

    const dividerX = cursorX + (dividerExtraM * scale) / 2 - (gapM * scale) / 2;
    cursorX += dividerExtraM * scale;

    const fracW = fracTank.lengthM * scale;
    const fracH = fracTank.heightM * scale;
    const fracX = cursorX;
    const fracY = groundY - fracH;

    // Height grid ticks every 5 m
    const maxTick = Math.ceil(maxHeightM / 5) * 5;
    const ticks: number[] = [];
    for (let m = 0; m <= maxTick; m += 5) {
      if (groundY - m * scale >= topPad - 4) {
        ticks.push(m);
      }
    }

    return {
      viewW,
      viewH,
      groundY,
      scale,
      tankRects,
      dividerX,
      fracRect: { x: fracX, y: fracY, w: fracW, h: fracH, cx: fracX + fracW / 2 },
      ticks,
    };
  }, [tanks, fracTank]);

  const ranking = useMemo(() => {
    const totalTanksBbl = tanks.reduce((s, t) => s + t.volumeBarrels, 0);
    const items = [
      ...tanks.map((t) => ({
        id: t.id as StudioAssetId,
        code: t.displayCode,
        subtitle: `${t.roofType} · ${t.fuelType}`,
        dims: `Ø ${t.diameterM}m × ${t.heightM}m`,
        barrels: t.volumeBarrels,
        m3: t.volumeM3,
        sharePct: totalTanksBbl > 0 ? (t.volumeBarrels / totalTanksBbl) * 100 : 0,
        fuelType: t.fuelType,
        isFrac: false,
      })),
      {
        id: fracTank.id as StudioAssetId,
        code: fracTank.displayCode,
        subtitle: `Auxiliar · Asoc. ${fracTank.linkedTankId}`,
        dims: `${fracTank.lengthM.toFixed(2)}×${fracTank.widthM.toFixed(2)}×${fracTank.heightM.toFixed(2)}m`,
        barrels: fracTank.volumeBarrels,
        m3: fracTank.volumeM3,
        sharePct: totalTanksBbl > 0 ? (fracTank.volumeBarrels / totalTanksBbl) * 100 : 0,
        fuelType: 'Frac Tank',
        isFrac: true,
      },
    ].sort((a, b) => b.barrels - a.barrels);

    const maxBarrels = items[0]?.barrels || 1;
    return { items, maxBarrels, totalTanksBbl };
  }, [tanks, fracTank]);

  const fillRatio = Math.max(0.05, Math.min(0.98, fillPct / 100));

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      {/* Header Bar */}
      <div className="flex flex-col gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h3 className="text-xs font-bold text-slate-900 sm:text-sm">
            Comparativa Gráfica a Escala — 8 Tanques y Frac Tank T 23-03
          </h3>
          <p className="text-[11px] text-slate-600">
            Proporción física unificada al {fillPct}% de llenado · Haga clic en cualquier unidad para abrir su vista 3D y plano 2D
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg bg-slate-200/80 p-1">
            <button
              type="button"
              onClick={() => setSubView('silhouette')}
              className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                subView === 'silhouette'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <Ruler className="h-3.5 w-3.5" />
              <span>Escala Real</span>
            </button>
            <button
              type="button"
              onClick={() => setSubView('capacity')}
              className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                subView === 'capacity'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              <span>Capacidad Bbl</span>
            </button>
          </div>

          {onOpenFullscreen && (
            <button
              type="button"
              onClick={onOpenFullscreen}
              className="inline-flex min-h-[30px] shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-100"
            >
              <Maximize2 className="h-3 w-3" />
              <span className="hidden sm:inline">Ampliar</span>
            </button>
          )}
        </div>
      </div>

      {/* View 1: True Proportional Elevation Lineup */}
      {subView === 'silhouette' ? (
        <div className="bg-[#071324] px-2 pt-2 pb-1">
          <div className="overflow-x-auto">
            <svg
              viewBox={`0 0 ${layout.viewW} ${layout.viewH}`}
              role="img"
              aria-label="Comparativa a escala real de los 8 tanques verticales y el Frac Tank T 23-03"
              className="h-auto w-full min-w-[780px] select-none"
            >
              <defs>
                <linearGradient id={`cmp-shell-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#0f233e" />
                  <stop offset="28%" stopColor="#264770" />
                  <stop offset="52%" stopColor="#355e90" />
                  <stop offset="82%" stopColor="#193456" />
                  <stop offset="100%" stopColor="#0d1c33" />
                </linearGradient>
                <linearGradient id={`cmp-shell-active-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#0c4a6e" />
                  <stop offset="48%" stopColor="#0284c7" />
                  <stop offset="100%" stopColor="#0c4a6e" />
                </linearGradient>
                <linearGradient id={`cmp-oxide-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#8d4a3d" />
                  <stop offset="100%" stopColor="#4f2720" />
                </linearGradient>
                <linearGradient id={`cmp-diesel-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.65" />
                  <stop offset="100%" stopColor="#b45309" stopOpacity="0.82" />
                </linearGradient>
                <linearGradient id={`cmp-gas-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#34d399" stopOpacity="0.62" />
                  <stop offset="100%" stopColor="#047857" stopOpacity="0.8" />
                </linearGradient>
                <linearGradient id={`cmp-rec-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#94a3b8" stopOpacity="0.58" />
                  <stop offset="100%" stopColor="#475569" stopOpacity="0.78" />
                </linearGradient>
              </defs>

              {/* Elevation Horizontal Gridlines */}
              {layout.ticks.map((m) => {
                const ty = layout.groundY - m * layout.scale;
                return (
                  <g key={`tick-${m}`}>
                    <line
                      x1="46"
                      y1={ty}
                      x2={layout.viewW - 20}
                      y2={ty}
                      stroke={m === 0 ? '#64748b' : '#1e3a5f'}
                      strokeWidth={m === 0 ? 1.5 : 0.75}
                      strokeDasharray={m === 0 ? undefined : '4 4'}
                    />
                    <text
                      x="40"
                      y={ty + 3.5}
                      textAnchor="end"
                      fill="#94a3b8"
                      fontSize="9.5"
                      fontFamily="ui-monospace, monospace"
                    >
                      {m}m
                    </text>
                  </g>
                );
              })}

              {/* 8 Vertical Atmospheric Tanks */}
              {layout.tankRects.map(({ tank, x, y, w, h, cx }) => {
                const isSelected = tank.id === selectedAssetId;
                const isFloating = tank.roofType === 'Flotante';
                const colors = getFuelColors(tank.fuelType);
                const fluidGradId =
                  tank.fuelType === 'Diésel'
                    ? `cmp-diesel-${uid}`
                    : tank.fuelType === 'Gasolina'
                      ? `cmp-gas-${uid}`
                      : `cmp-rec-${uid}`;
                const fluidH = Math.max(2, h * fillRatio);
                const fluidY = layout.groundY - fluidH;
                const coneH = isFloating ? 0 : Math.max(6, Math.min(18, w * 0.085));

                return (
                  <g
                    key={tank.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`Seleccionar ${tank.displayCode}, ${tank.roofType}, ${Math.round(tank.volumeBarrels)} barriles`}
                    onClick={() => onSelectAsset(tank.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectAsset(tank.id);
                      }
                    }}
                    className="cursor-pointer focus:outline-none"
                  >
                    {/* Active Highlight Backing */}
                    {isSelected && (
                      <rect
                        x={x - 5}
                        y={y - coneH - 10}
                        width={w + 10}
                        height={h + coneH + 14}
                        rx="4"
                        fill="rgba(56, 189, 248, 0.12)"
                        stroke="#38bdf8"
                        strokeWidth="1.4"
                        strokeDasharray="4 2"
                      />
                    )}

                    {/* Foundation Ringwall */}
                    <rect
                      x={x - 2}
                      y={layout.groundY - 2}
                      width={w + 4}
                      height={4}
                      fill="#475569"
                    />

                    {/* Shell Cylinder */}
                    <rect
                      x={x}
                      y={y}
                      width={w}
                      height={h}
                      fill={isSelected ? `url(#cmp-shell-active-${uid})` : `url(#cmp-shell-${uid})`}
                      stroke={isSelected ? '#7dd3fc' : '#cbd5e1'}
                      strokeWidth={isSelected ? 1.8 : 1.1}
                    />

                    {/* Live Fill Fluid */}
                    <rect
                      x={x + 1}
                      y={fluidY}
                      width={Math.max(1, w - 2)}
                      height={Math.max(1, fluidH - 1)}
                      fill={`url(#${fluidGradId})`}
                    />
                    <line
                      x1={x + 1}
                      y1={fluidY}
                      x2={x + w - 1}
                      y2={fluidY}
                      stroke={colors.stroke}
                      strokeWidth="1.6"
                    />

                    {/* Roof Silhouette */}
                    {!isFloating ? (
                      <g>
                        <polygon
                          points={`${x - 1.5},${y} ${cx},${y - coneH} ${x + w + 1.5},${y}`}
                          fill={isSelected ? '#38bdf8' : '#475569'}
                          fillOpacity={isSelected ? 0.5 : 0.85}
                          stroke={isSelected ? '#7dd3fc' : '#e2e8f0'}
                          strokeWidth="1.1"
                        />
                        <rect x={cx - 2} y={y - coneH - 4} width="4" height="4" fill="#ef4444" />
                      </g>
                    ) : (
                      <g>
                        {/* Wind Girder */}
                        <line
                          x1={x - 2}
                          y1={y + h * 0.14}
                          x2={x + w + 2}
                          y2={y + h * 0.14}
                          stroke="#94a3b8"
                          strokeWidth="1.4"
                        />
                        {/* Floating Deck riding on liquid */}
                        <rect
                          x={x + 2}
                          y={Math.max(y + 2, fluidY - 4)}
                          width={Math.max(4, w - 4)}
                          height={4}
                          fill="#e2e8f0"
                          stroke="#facc15"
                          strokeWidth="0.9"
                        />
                      </g>
                    )}

                    {/* Dimension Caption below Ground */}
                    <text
                      x={cx}
                      y={layout.groundY + 17}
                      textAnchor="middle"
                      fill={isSelected ? '#7dd3fc' : '#f8fafc'}
                      fontSize="10"
                      fontWeight="700"
                      fontFamily="ui-monospace, monospace"
                    >
                      {tank.displayCode.replace('T ', 'T')}
                    </text>
                    <text
                      x={cx}
                      y={layout.groundY + 30}
                      textAnchor="middle"
                      fill={colors.stroke}
                      fontSize="8.8"
                      fontWeight="600"
                      fontFamily="ui-monospace, monospace"
                    >
                      {Math.round(tank.volumeBarrels).toLocaleString('es-VE')} Bbl
                    </text>
                    <text
                      x={cx}
                      y={layout.groundY + 42}
                      textAnchor="middle"
                      fill="#94a3b8"
                      fontSize="8"
                      fontFamily="ui-monospace, monospace"
                    >
                      Ø{tank.diameterM}×{tank.heightM}
                    </text>
                  </g>
                );
              })}

              {/* Divider separating Permanent Tanks vs Auxiliary Frac Tank */}
              <line
                x1={layout.dividerX}
                y1="26"
                x2={layout.dividerX}
                y2={layout.groundY + 46}
                stroke="#475569"
                strokeWidth="1"
                strokeDasharray="4 4"
              />
              <text
                x={layout.dividerX + 8}
                y="34"
                fill="#fbbf24"
                fontSize="8.5"
                fontWeight="700"
                fontFamily="ui-monospace, monospace"
              >
                AUXILIAR
              </text>

              {/* FRAC TANK T 23-03 drawn at EXACT SAME physical scale */}
              {(() => {
                const { x, y, w, h, cx } = layout.fracRect;
                const isSelected = fracTank.id === selectedAssetId;
                const fluidH = Math.max(2, (h - 2) * fillRatio);
                const fluidY = layout.groundY - 2 - fluidH;
                return (
                  <g
                    role="button"
                    tabIndex={0}
                    aria-label={`Seleccionar ${fracTank.displayCode}, ${Math.round(fracTank.volumeBarrels)} barriles`}
                    onClick={() => onSelectAsset(fracTank.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectAsset(fracTank.id);
                      }
                    }}
                    className="cursor-pointer focus:outline-none"
                  >
                    {isSelected && (
                      <rect
                        x={x - 5}
                        y={y - 10}
                        width={w + 10}
                        height={h + 14}
                        rx="4"
                        fill="rgba(245, 158, 11, 0.14)"
                        stroke="#fbbf24"
                        strokeWidth="1.4"
                        strokeDasharray="4 2"
                      />
                    )}
                    {/* Skid Rail */}
                    <rect x={x - 2} y={layout.groundY - 2} width={w + 4} height={3} fill="#64748b" />
                    {/* Oxide Body */}
                    <rect
                      x={x}
                      y={y}
                      width={w}
                      height={h}
                      fill={`url(#cmp-oxide-${uid})`}
                      stroke={isSelected ? '#fcd34d' : '#e2e8f0'}
                      strokeWidth={isSelected ? 1.8 : 1.1}
                    />
                    {/* Live Amber Fluid */}
                    <rect
                      x={x + 1}
                      y={fluidY}
                      width={Math.max(1, w - 2)}
                      height={Math.max(1, fluidH)}
                      fill={`url(#cmp-diesel-${uid})`}
                    />
                    {/* Gooseneck Left + Yellow Ladder Right */}
                    <line x1={x - 2} y1={y + 2} x2={x - 2} y2={layout.groundY - 3} stroke="#cbd5e1" strokeWidth="1.4" />
                    <line x1={x + w + 2} y1={y - 2} x2={x + w + 2} y2={layout.groundY - 2} stroke="#facc15" strokeWidth="1.4" />

                    <text
                      x={cx}
                      y={layout.groundY + 17}
                      textAnchor="middle"
                      fill={isSelected ? '#fcd34d' : '#fbbf24'}
                      fontSize="10"
                      fontWeight="700"
                      fontFamily="ui-monospace, monospace"
                    >
                      FRAC T23-03
                    </text>
                    <text
                      x={cx}
                      y={layout.groundY + 30}
                      textAnchor="middle"
                      fill="#fcd34d"
                      fontSize="8.8"
                      fontWeight="600"
                      fontFamily="ui-monospace, monospace"
                    >
                      {Math.round(fracTank.volumeBarrels).toLocaleString('es-VE')} Bbl
                    </text>
                    <text
                      x={cx}
                      y={layout.groundY + 42}
                      textAnchor="middle"
                      fill="#94a3b8"
                      fontSize="8"
                      fontFamily="ui-monospace, monospace"
                    >
                      {fracTank.lengthM}×{fracTank.heightM}m
                    </text>
                  </g>
                );
              })()}
            </svg>
          </div>

          {/* Quiet Legend Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 px-3 py-1.5 text-[10px] text-slate-300">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-amber-500" />
                Diésel
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" />
                Gasolina
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-slate-400" />
                Recuperación
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-[#8d4a3d]" />
                Frac Tank (Óxido Rojo)
              </span>
            </div>
            <span className="font-mono text-slate-400 tabular-nums">
              Escala común: 1 m ≈ {layout.scale.toFixed(1)} px
            </span>
          </div>
        </div>
      ) : (
        /* View 2: Horizontal Volumetric Capacity Ranking */
        <div className="divide-y divide-slate-100 p-3 sm:px-4">
          {ranking.items.map((item) => {
            const isSelected = item.id === selectedAssetId;
            const totalBarPct = Math.max(1.5, (item.barrels / ranking.maxBarrels) * 100);
            const filledBarPct = totalBarPct * (fillPct / 100);
            const colors = item.isFrac
              ? { bar: 'bg-[#8d4a3d]', fill: 'bg-amber-500', label: 'text-amber-800' }
              : { ...getFuelColors(item.fuelType), fill: getFuelColors(item.fuelType).bar };

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectAsset(item.id)}
                className={`flex w-full flex-col gap-1.5 rounded-lg px-2.5 py-2 text-left transition-colors sm:flex-row sm:items-center sm:gap-4 ${
                  isSelected ? 'bg-sky-50 ring-1 ring-inset ring-sky-300' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex w-full shrink-0 items-baseline justify-between sm:w-48 sm:flex-col sm:justify-start">
                  <span className="font-mono text-xs font-bold text-slate-900">{item.code}</span>
                  <span className="text-[10px] text-slate-500">{item.subtitle}</span>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="relative h-5 w-full overflow-hidden rounded-md bg-slate-100">
                    <div
                      className={`h-full rounded-md opacity-25 ${colors.bar}`}
                      style={{ width: `${totalBarPct}%` }}
                    />
                    <div
                      className={`absolute inset-y-0 left-0 rounded-md transition-all duration-200 ${colors.fill}`}
                      style={{ width: `${filledBarPct}%` }}
                    />
                    <span className="absolute right-2 top-1/2 -translate-y-1/2 font-mono text-[10px] font-semibold text-slate-700 tabular-nums">
                      {item.dims}
                    </span>
                  </div>
                </div>

                <div className="flex shrink-0 items-baseline justify-between gap-3 font-mono text-xs tabular-nums sm:w-44 sm:justify-end">
                  <span className={`font-bold ${colors.label}`}>
                    {Math.round(item.barrels).toLocaleString('es-VE')} Bbl
                  </span>
                  <span className="text-[10px] text-slate-500">
                    {item.isFrac ? 'Aux.' : `${item.sharePct.toFixed(1)}%`}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
