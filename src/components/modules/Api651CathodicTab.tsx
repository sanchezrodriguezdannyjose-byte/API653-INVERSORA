import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileSpreadsheet,
  Plus,
  RotateCcw,
  Trash2,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  API651_653_STORAGE_KEYS,
  API651_PAD_TYPES,
  API651_SECTIONS,
  API651_SYSTEM_COMPARISON,
} from '../../data/api651And653SuiteData';
import {
  evaluateCsePotential,
  exportApi651AndLightningExcel,
  exportApi651AndLightningPdf,
  PcReadingEntry,
} from '../../utils/api651And653SuiteExports';
import {
  ElectrochemicalCellSvg,
  GalvanicVsIccpSvg,
  LinerAndDoubleBottomSvg,
  PotentialSurveySvg,
  ShallowAndDeepGroundbedSvg,
} from './Api651And653Diagrams';
import type { LightningDesignState } from './LightningFranklinTab';

export interface PcStoredState {
  diameterM: number;
  elevatedTemp: boolean;
  onMv: string;
  offMv: string;
  nativeMv: string;
  readings: PcReadingEntry[];
}

const DEFAULT_READINGS: PcReadingEntry[] = [
  { id: 'p1', point: 'P1 (N · 0°)', onMv: '-940', offMv: '-865', nativeMv: '-610', obs: 'Cerca de anillo' },
  { id: 'p2', point: 'P2 (NE · 45°)', onMv: '-910', offMv: '-842', nativeMv: '-605', obs: '' },
  { id: 'p3', point: 'P3 (E · 90°)', onMv: '-925', offMv: '-855', nativeMv: '-615', obs: '' },
  { id: 'p4', point: 'P4 (SE · 135°)', onMv: '-890', offMv: '-810', nativeMv: '-620', obs: 'Revisar caída IR' },
];

export const DEFAULT_PC_STATE: PcStoredState = {
  diameterM: 36,
  elevatedTemp: false,
  onMv: '-925',
  offMv: '-860',
  nativeMv: '-615',
  readings: DEFAULT_READINGS,
};

export function loadPcState(): PcStoredState {
  try {
    const raw = window.localStorage.getItem(API651_653_STORAGE_KEYS.pcState);
    if (!raw) return DEFAULT_PC_STATE;
    const parsed = JSON.parse(raw) as Partial<PcStoredState>;
    return {
      diameterM: typeof parsed.diameterM === 'number' && parsed.diameterM > 0 ? parsed.diameterM : 36,
      elevatedTemp: Boolean(parsed.elevatedTemp),
      onMv: typeof parsed.onMv === 'string' ? parsed.onMv : '-925',
      offMv: typeof parsed.offMv === 'string' ? parsed.offMv : '-860',
      nativeMv: typeof parsed.nativeMv === 'string' ? parsed.nativeMv : '-615',
      readings: Array.isArray(parsed.readings) ? parsed.readings : DEFAULT_READINGS,
    };
  } catch {
    return DEFAULT_PC_STATE;
  }
}

interface Api651CathodicTabProps {
  tankId: string;
  pcState: PcStoredState;
  onChangePcState: (next: PcStoredState) => void;
  lightningSummary: LightningDesignState;
}

export function Api651CathodicTab({
  tankId,
  pcState,
  onChangePcState,
  lightningSummary,
}: Api651CathodicTabProps) {
  const [openSec, setOpenSec] = useState<string>('4');
  const [diagramView, setDiagramView] = useState<'celda' | 'metodos' | 'liner' | 'medicion' | 'lechos'>('metodos');
  const [busyExport, setBusyExport] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(API651_653_STORAGE_KEYS.pcState, JSON.stringify(pcState));
    } catch {
      // ignore storage errors
    }
  }, [pcState]);

  const calc = useMemo(() => {
    const dM = Math.max(1, pcState.diameterM || 1);
    const areaM2 = (Math.PI * dM * dM) / 4;
    const areaFt2 = areaM2 * 10.7639;
    const minDensity = pcState.elevatedTemp ? 2 : 1;
    const maxDensity = pcState.elevatedTemp ? 8 : 2;
    const currentMinA = (areaFt2 * minDensity) / 1000;
    const currentMaxA = (areaFt2 * maxDensity) / 1000;
    const recommendedSystem =
      dM < 20
        ? 'Sistema Galvánico (ánodos de sacrificio, tanque < 20 m)'
        : 'Sistema de Corriente Impresa — ICCP (rectificador CA→CC, tanque ≥ 20 m)';
    return { areaM2, areaFt2, minDensity, maxDensity, currentMinA, currentMaxA, recommendedSystem };
  }, [pcState.diameterM, pcState.elevatedTemp]);

  const cseEval = useMemo(
    () => evaluateCsePotential(pcState.onMv, pcState.offMv, pcState.nativeMv),
    [pcState.onMv, pcState.offMv, pcState.nativeMv]
  );

  const buildPayload = () => {
    const d =
      lightningSummary.level === 1 ? 20 : lightningSummary.level === 2 ? 30 : lightningSummary.level === 3 ? 45 : 60;
    const deltaL = Math.min(60, Math.max(0, lightningSummary.deltaT));
    const angleLookup: Record<number, Record<20 | 30 | 45 | 60, number | null>> = {
      1: { 20: 25, 30: null, 45: null, 60: null },
      2: { 20: 35, 30: 25, 45: null, 60: null },
      3: { 20: 45, 30: 35, 45: 25, 60: null },
      4: { 20: 55, 30: 45, 45: 35, 60: 25 },
    };
    const hBucket: 20 | 30 | 45 | 60 =
      lightningSummary.heightM <= 20
        ? 20
        : lightningSummary.heightM <= 30
        ? 30
        : lightningSummary.heightM <= 45
        ? 45
        : 60;
    const angleDeg = angleLookup[lightningSummary.level][hBucket];
    const coneR = angleDeg !== null ? lightningSummary.heightM * Math.tan((angleDeg * Math.PI) / 180) : null;
    const downConductorsRequired =
      lightningSummary.heightM > 20 || lightningSummary.horizontalGtVertical ? 2 : 1;

    return {
      tankId,
      diameterM: pcState.diameterM,
      elevatedTemp: pcState.elevatedTemp,
      areaFt2: calc.areaFt2,
      currentMinA: calc.currentMinA,
      currentMaxA: calc.currentMaxA,
      recommendedSystem: calc.recommendedSystem,
      readings: pcState.readings,
      lightningLevel: lightningSummary.level,
      lightningHeightM: lightningSummary.heightM,
      lightningAngleDeg: angleDeg,
      lightningConeRadiusM: coneR,
      lightningSphereM: d,
      lightningMeshM: lightningSummary.level * 5,
      lightningEseD: d,
      lightningEseDeltaT: lightningSummary.deltaT,
      lightningEseTotalR: d + deltaL,
      downConductorsRequired,
    };
  };

  const handleExportExcel = async () => {
    setBusyExport(true);
    try {
      await exportApi651AndLightningExcel(buildPayload());
    } finally {
      setBusyExport(false);
    }
  };

  const handleExportPdf = () => {
    exportApi651AndLightningPdf(buildPayload());
  };

  const addReadingRow = () => {
    const idx = pcState.readings.length + 1;
    onChangePcState({
      ...pcState,
      readings: [
        ...pcState.readings,
        { id: `p-${Date.now()}`, point: `P${idx}`, onMv: '', offMv: '', nativeMv: '', obs: '' },
      ],
    });
  };

  const updateReading = (id: string, field: keyof PcReadingEntry, value: string) => {
    onChangePcState({
      ...pcState,
      readings: pcState.readings.map((r) => (r.id === id ? { ...r, [field]: value } : r)),
    });
  };

  const removeReading = (id: string) => {
    onChangePcState({
      ...pcState,
      readings: pcState.readings.filter((r) => r.id !== id),
    });
  };

  const passCount = pcState.readings.filter(
    (r) => evaluateCsePotential(r.onMv, r.offMv, r.nativeMv).cumpleGlobal
  ).length;

  return (
    <div className="space-y-6">
      {/* Header summary & exports */}
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-sky-700">
            <Zap className="h-3.5 w-3.5" />
            <span>API 651 · Secciones 1–11 · 26 págs. de referencia</span>
          </div>
          <h3 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
            Protección Catódica de Tanques sobre el Suelo
          </h3>
          <p className="mt-0.5 text-sm text-slate-600">
            Evaluador de criterios CSE (−850 mV / 100 mV), dimensionamiento de corriente y registro perimetral para{' '}
            <strong className="text-slate-900">{tankId}</strong>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={busyExport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Exportar Excel
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Reporte PDF
          </button>
        </div>
      </div>

      {/* Live Calculators Row */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Current Requirement & System Selector */}
        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <h4 className="text-sm font-bold text-slate-900">
            Selector de sistema y requerimiento de corriente (Secc. 7)
          </h4>
          <p className="mt-0.5 text-xs text-slate-500">
            Valores guía: 1–2 mA/ft² (temperatura ambiente) y 2–8 mA/ft² (temperaturas elevadas).
          </p>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Diámetro del tanque (m)</span>
              <input
                type="number"
                min={1}
                step={0.5}
                value={pcState.diameterM}
                onChange={(e) => onChangePcState({ ...pcState, diameterM: Number(e.target.value) || 0 })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-100"
              />
            </label>
            <div>
              <span className="text-xs font-medium text-slate-700">Régimen de temperatura</span>
              <div className="mt-1 grid grid-cols-2 rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                <button
                  type="button"
                  onClick={() => onChangePcState({ ...pcState, elevatedTemp: false })}
                  className={`rounded-md py-1 text-xs font-semibold transition ${
                    !pcState.elevatedTemp ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  Ambiente
                </button>
                <button
                  type="button"
                  onClick={() => onChangePcState({ ...pcState, elevatedTemp: true })}
                  className={`rounded-md py-1 text-xs font-semibold transition ${
                    pcState.elevatedTemp ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  Elevada
                </button>
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-3 border-t border-slate-100 pt-3">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Área de fondo</div>
              <div className="mt-0.5 text-base font-bold tabular-nums text-slate-900">
                {calc.areaFt2.toFixed(0)} ft²
              </div>
              <div className="text-[11px] text-slate-500">{calc.areaM2.toFixed(1)} m²</div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Densidad guía</div>
              <div className="mt-0.5 text-base font-bold tabular-nums text-slate-900">
                {calc.minDensity}–{calc.maxDensity}
              </div>
              <div className="text-[11px] text-slate-500">mA / ft²</div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Corriente total</div>
              <div className="mt-0.5 text-base font-bold tabular-nums text-sky-700">
                {calc.currentMinA.toFixed(2)}–{calc.currentMaxA.toFixed(2)} A
              </div>
              <div className="text-[11px] text-slate-500">Rango estimado</div>
            </div>
          </div>

          <div className="mt-3 rounded-lg bg-sky-50 px-3 py-2 text-xs font-medium text-sky-900">
            Recomendación: <strong>{calc.recommendedSystem}</strong>
          </div>
        </section>

        {/* CSE Potential Criteria Evaluator */}
        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <h4 className="text-sm font-bold text-slate-900">
            Evaluador de criterios CSE — Cu/CuSO₄ (Secc. 8)
          </h4>
          <p className="mt-0.5 text-xs text-slate-500">
            Ingrese potenciales negativos en mV respecto a electrodo CSE para verificar cumplimiento.
          </p>

          <div className="mt-4 grid grid-cols-3 gap-2.5">
            <label className="block">
              <span className="text-[11px] font-medium text-slate-700">ON (mV CSE)</span>
              <input
                type="number"
                value={pcState.onMv}
                onChange={(e) => onChangePcState({ ...pcState, onMv: e.target.value })}
                placeholder="-925"
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-semibold tabular-nums text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-100"
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-medium text-slate-700">OFF / Pol. (mV)</span>
              <input
                type="number"
                value={pcState.offMv}
                onChange={(e) => onChangePcState({ ...pcState, offMv: e.target.value })}
                placeholder="-860"
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-semibold tabular-nums text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-100"
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-medium text-slate-700">Nativo (mV)</span>
              <input
                type="number"
                value={pcState.nativeMv}
                onChange={(e) => onChangePcState({ ...pcState, nativeMv: e.target.value })}
                placeholder="-615"
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-semibold tabular-nums text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-100"
              />
            </label>
          </div>

          <div className="mt-4 divide-y divide-slate-100 border-t border-slate-100 text-xs">
            <div className="flex items-center justify-between py-2">
              <span className="text-slate-700">
                1. ≤ −850 mV con corriente aplicada (✓ API 651)
              </span>
              {cseEval.passOn850 === null ? (
                <span className="text-slate-400">Sin dato</span>
              ) : cseEval.passOn850 ? (
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Cumple
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 font-semibold text-rose-700">
                  <XCircle className="h-3.5 w-3.5" /> No cumple
                </span>
              )}
            </div>
            <div className="flex items-center justify-between py-2">
              <span className="text-slate-700">
                2. ≤ −850 mV polarizado (nota caída IR · X en guía)
              </span>
              {cseEval.passOff850 === null ? (
                <span className="text-slate-400">Sin dato</span>
              ) : (
                <span className={`font-semibold ${cseEval.passOff850 ? 'text-emerald-700' : 'text-amber-700'}`}>
                  {cseEval.passOff850 ? 'Ref. ≤ −850' : 'Ref. > −850'}
                </span>
              )}
            </div>
            <div className="flex items-center justify-between py-2">
              <span className="text-slate-700">
                3. Polarización mínima ≥ 100 mV (✓ API 651)
              </span>
              {cseEval.polarizationMv === null ? (
                <span className="text-slate-400">Sin dato</span>
              ) : (
                <span className={`inline-flex items-center gap-1 font-semibold ${cseEval.passPol100 ? 'text-emerald-700' : 'text-rose-700'}`}>
                  {cseEval.passPol100 ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
                  {cseEval.polarizationMv.toFixed(0)} mV
                </span>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Multi-point Perimeter Reading Log */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-2 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h4 className="text-sm font-bold text-slate-900">
              Registro perimetral de lecturas CSE — {tankId}
            </h4>
            <p className="text-xs text-slate-500">
              {passCount} de {pcState.readings.length} puntos cumplen criterios API 651 · Conservación mínima 5 años (Secc. 11).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={addReadingRow}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Agregar punto
            </button>
            <button
              type="button"
              onClick={() => onChangePcState({ ...pcState, readings: DEFAULT_READINGS })}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
              title="Restaurar ejemplo"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
              <tr>
                <th className="px-3 py-2">Punto</th>
                <th className="px-2 py-2">ON (mV)</th>
                <th className="px-2 py-2">OFF (mV)</th>
                <th className="px-2 py-2">Nativo (mV)</th>
                <th className="px-2 py-2 text-right">ΔPol (mV)</th>
                <th className="px-2 py-2">Estado</th>
                <th className="px-2 py-2">Observaciones</th>
                <th className="w-9 px-2 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pcState.readings.map((r) => {
                const ev = evaluateCsePotential(r.onMv, r.offMv, r.nativeMv);
                return (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="px-3 py-1.5">
                      <input
                        value={r.point}
                        onChange={(e) => updateReading(r.id, 'point', e.target.value)}
                        className="w-32 rounded border border-transparent bg-transparent px-1 py-1 font-medium text-slate-900 focus:border-slate-300 focus:bg-white focus:outline-none"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        value={r.onMv}
                        onChange={(e) => updateReading(r.id, 'onMv', e.target.value)}
                        placeholder="-900"
                        className="w-20 rounded border border-slate-200 px-2 py-1 tabular-nums text-slate-900 focus:border-sky-500 focus:outline-none"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        value={r.offMv}
                        onChange={(e) => updateReading(r.id, 'offMv', e.target.value)}
                        placeholder="-850"
                        className="w-20 rounded border border-slate-200 px-2 py-1 tabular-nums text-slate-900 focus:border-sky-500 focus:outline-none"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        value={r.nativeMv}
                        onChange={(e) => updateReading(r.id, 'nativeMv', e.target.value)}
                        placeholder="-610"
                        className="w-20 rounded border border-slate-200 px-2 py-1 tabular-nums text-slate-900 focus:border-sky-500 focus:outline-none"
                      />
                    </td>
                    <td className="px-2 py-1.5 text-right font-semibold tabular-nums text-slate-700">
                      {ev.polarizationMv !== null ? ev.polarizationMv.toFixed(0) : '—'}
                    </td>
                    <td className="px-2 py-1.5">
                      {ev.cumpleGlobal ? (
                        <span className="font-semibold text-emerald-700">Cumple</span>
                      ) : (
                        <span className="font-semibold text-amber-700">Revisar</span>
                      )}
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        value={r.obs}
                        onChange={(e) => updateReading(r.id, 'obs', e.target.value)}
                        placeholder="Nota de campo..."
                        className="w-full min-w-[140px] rounded border border-transparent bg-transparent px-1 py-1 text-slate-700 focus:border-slate-300 focus:bg-white focus:outline-none"
                      />
                    </td>
                    <td className="px-2 py-1.5 text-right">
                      <button
                        type="button"
                        onClick={() => removeReading(r.id)}
                        className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        aria-label="Eliminar lectura"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Interactive Engineering Diagrams */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-bold text-slate-900">Esquemas técnicos API 651 (Figs. 1–8)</h4>
          <div className="flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
            {(
              [
                ['celda', 'Fig. 1 Celda'],
                ['metodos', 'Figs. 2–3 Galv./ICCP'],
                ['liner', 'Figs. 4–5 Liner/Doble'],
                ['medicion', 'Fig. 6 Medición CSE'],
                ['lechos', 'Fig. 8 Lechos'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setDiagramView(id)}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  diagramView === id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        {diagramView === 'celda' && <ElectrochemicalCellSvg />}
        {diagramView === 'metodos' && <GalvanicVsIccpSvg />}
        {diagramView === 'liner' && <LinerAndDoubleBottomSvg />}
        {diagramView === 'medicion' && <PotentialSurveySvg />}
        {diagramView === 'lechos' && <ShallowAndDeepGroundbedSvg />}
      </section>

      {/* Comparison Table: Galvanic vs ICCP */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-2.5">
          <h4 className="text-sm font-bold text-slate-900">
            Comparativa: Sistemas Galvánicos vs. Corriente Impresa (ICCP)
          </h4>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[540px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50/40 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
              <tr>
                <th className="px-4 py-2">Criterio</th>
                <th className="px-4 py-2">Ánodo Galvánico</th>
                <th className="px-4 py-2">Corriente Impresa (ICCP)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {API651_SYSTEM_COMPARISON.map((row) => (
                <tr key={row.criterio}>
                  <td className="px-4 py-2 font-semibold text-slate-800">{row.criterio}</td>
                  <td className="px-4 py-2 text-slate-600">{row.galvanico}</td>
                  <td className="px-4 py-2 text-slate-600">{row.impresa}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Tank Pad Types */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-2.5">
          <h4 className="text-sm font-bold text-slate-900">Tipos de plataforma / almohadilla bajo el fondo (Secc. 5)</h4>
        </div>
        <div className="divide-y divide-slate-100">
          {API651_PAD_TYPES.map((pad) => (
            <div key={pad.nombre} className="grid grid-cols-1 gap-1 px-4 py-2.5 sm:grid-cols-12 sm:items-baseline">
              <div className="sm:col-span-3 text-xs font-bold text-slate-900">{pad.nombre}</div>
              <div className="sm:col-span-3 text-[11px] font-medium text-sky-700">{pad.norma}</div>
              <div className="sm:col-span-6 text-xs leading-relaxed text-slate-600">{pad.caracteristicas}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Accordion: Complete Sections 1–11 */}
      <section className="space-y-2">
        <h4 className="text-sm font-bold text-slate-900">Referencia normativa completa — API 651 (Secciones 1–11)</h4>
        <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {API651_SECTIONS.map((sec) => {
            const isOpen = openSec === sec.num;
            return (
              <div key={sec.num}>
                <button
                  type="button"
                  onClick={() => setOpenSec(isOpen ? '' : sec.num)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-slate-50"
                >
                  <div className="flex items-baseline gap-2.5">
                    <span className="text-xs font-bold tabular-nums text-sky-700">Secc. {sec.num}</span>
                    <span className="text-sm font-semibold text-slate-900">{sec.titulo}</span>
                    <span className="hidden text-[11px] text-slate-400 sm:inline">· {sec.pdfPages}</span>
                  </div>
                  {isOpen ? (
                    <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" />
                  ) : (
                    <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                  )}
                </button>
                {isOpen && (
                  <div className="border-t border-slate-100 bg-slate-50/50 px-4 py-3 text-xs leading-relaxed text-slate-700">
                    <p className="font-medium text-slate-800">{sec.resumen}</p>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-slate-600">
                      {sec.puntosClave.map((pt) => (
                        <li key={pt}>{pt}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
