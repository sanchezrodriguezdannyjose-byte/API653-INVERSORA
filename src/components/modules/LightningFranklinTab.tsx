import { useEffect, useMemo } from 'react';
import { CloudLightning, Download, FileSpreadsheet, ShieldAlert } from 'lucide-react';
import {
  API651_653_STORAGE_KEYS,
  LIGHTNING_COMPONENTS,
  LIGHTNING_DOWN_CONDUCTOR_SPECS,
  LIGHTNING_ESE_DELTA_L_MAX_M,
  LIGHTNING_ESE_DISTANCE_D_M,
  LIGHTNING_MESH_SIZE_M,
  LIGHTNING_PROTECTION_ANGLE_TABLE,
  LIGHTNING_ROLLING_SPHERE_M,
  LightningLevel,
} from '../../data/api651And653SuiteData';
import {
  exportApi651AndLightningExcel,
  exportApi651AndLightningPdf,
} from '../../utils/api651And653SuiteExports';
import type { PcStoredState } from './Api651CathodicTab';
import { EseProtectionSvg, LightningConeSvg, RollingSphereSvg } from './Api651And653Diagrams';

export interface LightningDesignState {
  level: LightningLevel;
  heightM: number;
  deltaT: number;
  horizontalGtVertical: boolean;
}

export const DEFAULT_LIGHTNING_STATE: LightningDesignState = {
  level: 2,
  heightM: 18,
  deltaT: 30,
  horizontalGtVertical: false,
};

export function loadLightningState(): LightningDesignState {
  try {
    const raw = window.localStorage.getItem(API651_653_STORAGE_KEYS.lightningState);
    if (!raw) return DEFAULT_LIGHTNING_STATE;
    const p = JSON.parse(raw) as Partial<LightningDesignState>;
    const lvl = p.level === 1 || p.level === 2 || p.level === 3 || p.level === 4 ? p.level : 2;
    return {
      level: lvl,
      heightM: typeof p.heightM === 'number' && p.heightM > 0 ? p.heightM : 18,
      deltaT: typeof p.deltaT === 'number' && p.deltaT >= 0 ? p.deltaT : 30,
      horizontalGtVertical: Boolean(p.horizontalGtVertical),
    };
  } catch {
    return DEFAULT_LIGHTNING_STATE;
  }
}

interface LightningFranklinTabProps {
  tankId: string;
  state: LightningDesignState;
  onChangeState: (next: LightningDesignState) => void;
  pcState: PcStoredState;
}

export function LightningFranklinTab({
  tankId,
  state,
  onChangeState,
  pcState,
}: LightningFranklinTabProps) {
  useEffect(() => {
    try {
      window.localStorage.setItem(API651_653_STORAGE_KEYS.lightningState, JSON.stringify(state));
    } catch {
      // ignore storage errors
    }
  }, [state]);

  const calc = useMemo(() => {
    const hBucket: 20 | 30 | 45 | 60 =
      state.heightM <= 20 ? 20 : state.heightM <= 30 ? 30 : state.heightM <= 45 ? 45 : 60;
    const angleDeg = LIGHTNING_PROTECTION_ANGLE_TABLE[state.level][hBucket];
    const coneRadiusM = angleDeg !== null ? state.heightM * Math.tan((angleDeg * Math.PI) / 180) : null;
    const sphereR = LIGHTNING_ROLLING_SPHERE_M[state.level];
    const meshSize = LIGHTNING_MESH_SIZE_M[state.level];
    const eseD = LIGHTNING_ESE_DISTANCE_D_M[state.level];
    const deltaLCapped = Math.min(LIGHTNING_ESE_DELTA_L_MAX_M, Math.max(0, state.deltaT));
    const eseTotalR = eseD + deltaLCapped;
    const downConductorsRequired = state.heightM > 20 || state.horizontalGtVertical ? 2 : 1;
    const equipotentialSteps = Math.floor(state.heightM / 20);
    return {
      hBucket,
      angleDeg,
      coneRadiusM,
      sphereR,
      meshSize,
      eseD,
      deltaLCapped,
      eseTotalR,
      downConductorsRequired,
      equipotentialSteps,
    };
  }, [state]);

  const buildPayload = () => {
    const dM = Math.max(1, pcState.diameterM || 1);
    const areaFt2 = ((Math.PI * dM * dM) / 4) * 10.7639;
    return {
      tankId,
      diameterM: pcState.diameterM,
      elevatedTemp: pcState.elevatedTemp,
      areaFt2,
      currentMinA: (areaFt2 * (pcState.elevatedTemp ? 2 : 1)) / 1000,
      currentMaxA: (areaFt2 * (pcState.elevatedTemp ? 8 : 2)) / 1000,
      recommendedSystem: dM < 20 ? 'Sistema Galvánico (< 20 m)' : 'Sistema de Corriente Impresa ICCP (≥ 20 m)',
      readings: pcState.readings,
      lightningLevel: state.level,
      lightningHeightM: state.heightM,
      lightningAngleDeg: calc.angleDeg,
      lightningConeRadiusM: calc.coneRadiusM,
      lightningSphereM: calc.sphereR,
      lightningMeshM: calc.meshSize,
      lightningEseD: calc.eseD,
      lightningEseDeltaT: state.deltaT,
      lightningEseTotalR: calc.eseTotalR,
      downConductorsRequired: calc.downConductorsRequired,
    };
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-indigo-700">
            <CloudLightning className="h-3.5 w-3.5" />
            <span>Pararrayos / Puntas Franklin · 4 métodos oficiales · Págs. 27–35</span>
          </div>
          <h3 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
            Cálculo de Volumen de Protección Contra Rayos
          </h3>
          <p className="mt-0.5 text-sm text-slate-600">
            Ángulo de protección, esfera rodante, mallado/retícula, cebado ESE y verificación de derivadores para{' '}
            <strong className="text-slate-900">{tankId}</strong>.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void exportApi651AndLightningExcel(buildPayload())}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Exportar Excel
          </button>
          <button
            type="button"
            onClick={() => exportApi651AndLightningPdf(buildPayload())}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Reporte PDF
          </button>
        </div>
      </div>

      {/* Controls Bar */}
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
          <div>
            <span className="text-xs font-semibold text-slate-700">Nivel de protección</span>
            <div className="mt-1.5 grid grid-cols-4 gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              {([1, 2, 3, 4] as LightningLevel[]).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => onChangeState({ ...state, level: lvl })}
                  className={`rounded-md py-1.5 text-xs font-bold transition ${
                    state.level === lvl
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  N{lvl}
                </button>
              ))}
            </div>
          </div>

          <label className="block">
            <span className="text-xs font-semibold text-slate-700">Altura punta–plano h (m)</span>
            <input
              type="number"
              min={1}
              max={60}
              step={1}
              value={state.heightM}
              onChange={(e) => onChangeState({ ...state, heightM: Math.max(1, Number(e.target.value) || 1) })}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
            />
          </label>

          <label className="block">
            <span className="text-xs font-semibold text-slate-700">Tiempo de cebado Δt (µs)</span>
            <input
              type="number"
              min={0}
              max={120}
              step={1}
              value={state.deltaT}
              onChange={(e) => onChangeState({ ...state, deltaT: Math.max(0, Number(e.target.value) || 0) })}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
            />
          </label>

          <div className="flex flex-col justify-end">
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={state.horizontalGtVertical}
                onChange={(e) => onChangeState({ ...state, horizontalGtVertical: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>Proyección H &gt; V</span>
            </label>
          </div>
        </div>

        {/* Live KPI Strip */}
        <div className="mt-5 grid grid-cols-2 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-4">
          <div>
            <div className="text-[11px] font-medium text-slate-500">1. Ángulo de protección</div>
            <div className="mt-0.5 text-lg font-bold tabular-nums text-slate-900">
              {calc.angleDeg !== null ? `${calc.angleDeg}°` : 'N/A (*)'}
            </div>
            <div className="text-xs text-sky-700">
              {calc.coneRadiusM !== null ? `r = ${calc.coneRadiusM.toFixed(2)} m` : 'Usar esfera rodante'}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500">2. Esfera rodante</div>
            <div className="mt-0.5 text-lg font-bold tabular-nums text-slate-900">R = {calc.sphereR} m</div>
            <div className="text-xs text-slate-500">Nivel {state.level}</div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500">3. Mallado / Retícula</div>
            <div className="mt-0.5 text-lg font-bold tabular-nums text-slate-900">{calc.meshSize} × {calc.meshSize} m</div>
            <div className="text-xs text-slate-500">Malla rectangular</div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500">4. Cebado ESE (R = D+ΔL)</div>
            <div className="mt-0.5 text-lg font-bold tabular-nums text-indigo-700">
              {calc.eseTotalR.toFixed(1)} m
            </div>
            <div className="text-xs text-slate-500">
              D={calc.eseD} + ΔL={calc.deltaLCapped} m
              {state.deltaT > 60 && ' (tope 60 m)'}
            </div>
          </div>
        </div>
      </section>

      {/* Interactive SVG Schematics */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <LightningConeSvg
          heightM={state.heightM}
          angleDeg={calc.angleDeg}
          radiusM={calc.coneRadiusM}
        />
        <RollingSphereSvg sphereRadiusM={calc.sphereR} />
        <EseProtectionSvg
          distanceDM={calc.eseD}
          deltaLM={calc.deltaLCapped}
          totalRM={calc.eseTotalR}
        />
      </div>

      {/* Down-Conductor Verifier + Components */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-amber-600" />
            <h4 className="text-sm font-bold text-slate-900">Verificador de derivadores (bajadas a tierra)</h4>
          </div>
          <div className="mt-3 flex items-baseline gap-3 rounded-lg bg-slate-50 px-3.5 py-3">
            <span className="text-2xl font-extrabold tabular-nums text-slate-900">
              {calc.downConductorsRequired}
            </span>
            <span className="text-xs font-medium text-slate-700">
              {calc.downConductorsRequired === 2
                ? 'conductores de bajada mínimos requeridos (altura > 20 m o proyección horizontal > vertical).'
                : 'conductor de bajada mínimo por instrumento/receptor (altura ≤ 20 m y proyección H ≤ V).'}
            </span>
          </div>
          <div className="mt-2.5 text-xs text-slate-600">
            Uniones equipotenciales recomendadas cada 20 m:{' '}
            <strong className="text-slate-900">{calc.equipotentialSteps} nivel(es)</strong> intermedio(s) para h ={' '}
            {state.heightM} m.
          </div>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-slate-600">
            {LIGHTNING_DOWN_CONDUCTOR_SPECS.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <h4 className="text-sm font-bold text-slate-900">Componentes del sistema Franklin (pág. 27)</h4>
          <div className="mt-3 divide-y divide-slate-100">
            {LIGHTNING_COMPONENTS.map((c) => (
              <div key={c.nombre} className="py-2.5 first:pt-0 last:pb-0">
                <div className="text-xs font-bold text-slate-900">{c.nombre}</div>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-600">{c.detalle}</p>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Official Reference Tables */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-2.5">
          <h4 className="text-sm font-bold text-slate-900">
            Tablas oficiales consolidadas — Niveles de protección 1 a 4
          </h4>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50/40 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
              <tr>
                <th className="px-4 py-2">Nivel</th>
                <th className="px-3 py-2 text-center">α (h=20 m)</th>
                <th className="px-3 py-2 text-center">α (h=30 m)</th>
                <th className="px-3 py-2 text-center">α (h=45 m)</th>
                <th className="px-3 py-2 text-center">α (h=60 m)</th>
                <th className="px-3 py-2 text-center">Esfera R (m)</th>
                <th className="px-3 py-2 text-center">Retícula (m)</th>
                <th className="px-3 py-2 text-center">ESE D (m)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {([1, 2, 3, 4] as LightningLevel[]).map((lvl) => {
                const row = LIGHTNING_PROTECTION_ANGLE_TABLE[lvl];
                const active = state.level === lvl;
                return (
                  <tr
                    key={lvl}
                    onClick={() => onChangeState({ ...state, level: lvl })}
                    className={`cursor-pointer transition ${active ? 'bg-indigo-50/80 font-semibold' : 'hover:bg-slate-50'}`}
                  >
                    <td className="px-4 py-2 text-slate-900">Nivel {lvl}</td>
                    <td className="px-3 py-2 text-center tabular-nums">{row[20] !== null ? `${row[20]}°` : '*'}</td>
                    <td className="px-3 py-2 text-center tabular-nums">{row[30] !== null ? `${row[30]}°` : '*'}</td>
                    <td className="px-3 py-2 text-center tabular-nums">{row[45] !== null ? `${row[45]}°` : '*'}</td>
                    <td className="px-3 py-2 text-center tabular-nums">{row[60] !== null ? `${row[60]}°` : '*'}</td>
                    <td className="px-3 py-2 text-center tabular-nums">{LIGHTNING_ROLLING_SPHERE_M[lvl]}</td>
                    <td className="px-3 py-2 text-center tabular-nums">{LIGHTNING_MESH_SIZE_M[lvl]}</td>
                    <td className="px-3 py-2 text-center tabular-nums">{LIGHTNING_ESE_DISTANCE_D_M[lvl]}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="border-t border-slate-100 bg-slate-50/40 px-4 py-2 text-[11px] text-slate-500">
          (*) El método de ángulo de protección no aplica para esa combinación altura–nivel; utilizar esfera rodante o mallado. En cebado ESE: ΔL (m) = Δt (µs), con ΔL máx = 60 m.
        </div>
      </section>
    </div>
  );
}
