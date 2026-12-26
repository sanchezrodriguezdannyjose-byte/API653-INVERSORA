import { useMemo, useState } from 'react';
import {
  Calculator,
  CheckCircle2,
  ExternalLink,
  AlertTriangle,
  XCircle,
  RotateCcw,
} from 'lucide-react';
import { QuickCalcId } from '../../data/api653MasterReferenceData';

interface Api653QuickCalculatorsProps {
  activeCalc: QuickCalcId;
  onChangeCalc: (id: QuickCalcId) => void;
  onOpenFullCalculator?: (initialStep: 1 | 2 | 3 | 4 | 5) => void;
}

const CALC_TABS: Array<{ id: QuickCalcId; label: string; ref: string }> = [
  { id: 'shell_tmin', label: 'Envolvente (t_min)', ref: 'Sec. 4.3.3' },
  { id: 'bottom_mrt', label: 'Fondo (MRT)', ref: 'Sec. 4.4.7' },
  { id: 'intervals', label: 'Intervalos', ref: 'Sec. 6.3–6.4' },
  { id: 'tolerances', label: 'Tolerancias', ref: 'Sec. 10.5' },
  { id: 'pitting_welds', label: 'Picaduras y Fig. 9.1', ref: 'Sec. 4.3 / 9' },
  { id: 'ut_hydro', label: 'UT / Hidrostática', ref: 'ASME V / 12.3' },
];

type UnitMode = 'US' | 'SI';

function StatusBanner({
  ok,
  warn,
  title,
  detail,
}: {
  ok: boolean;
  warn?: boolean;
  title: string;
  detail: string;
}) {
  if (ok && !warn) {
    return (
      <div className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-emerald-900">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
        <div className="min-w-0 text-xs">
          <div className="font-bold">{title}</div>
          <div className="mt-0.5 text-emerald-800">{detail}</div>
        </div>
      </div>
    );
  }
  if (warn) {
    return (
      <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-950">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
        <div className="min-w-0 text-xs">
          <div className="font-bold">{title}</div>
          <div className="mt-0.5 text-amber-900">{detail}</div>
        </div>
      </div>
    );
  }
  return (
    <div className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-3 text-rose-950">
      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
      <div className="min-w-0 text-xs">
        <div className="font-bold">{title}</div>
        <div className="mt-0.5 text-rose-900">{detail}</div>
      </div>
    </div>
  );
}

function NumberField({
  label,
  value,
  unit,
  step = '0.01',
  min = 0,
  onChange,
}: {
  label: string;
  value: number;
  unit: string;
  step?: string;
  min?: number;
  onChange: (n: number) => void;
}) {
  return (
    <label className="block space-y-1">
      <span className="text-[11px] font-medium text-slate-600">
        {label} <span className="font-mono text-slate-400">({unit})</span>
      </span>
      <input
        type="number"
        step={step}
        min={min}
        value={Number.isFinite(value) ? value : 0}
        onChange={(e) => {
          const parsed = Number(e.target.value);
          onChange(Number.isFinite(parsed) ? parsed : 0);
        }}
        className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 font-mono text-xs font-semibold text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none"
      />
    </label>
  );
}

export function Api653QuickCalculators({
  activeCalc,
  onChangeCalc,
  onOpenFullCalculator,
}: Api653QuickCalculatorsProps) {
  const [unit, setUnit] = useState<UnitMode>('US');

  // 1. Shell t_min
  const [shellD, setShellD] = useState(120); // ft or m
  const [shellH, setShellH] = useState(40); // ft or m
  const [shellG, setShellG] = useState(0.85);
  const [shellS, setShellS] = useState(23600); // psi or MPa
  const [shellE, setShellE] = useState(0.85);
  const [shellTactual, setShellTactual] = useState(0.42); // in or mm
  const [shellT2, setShellT2] = useState(0.36);

  // 2. Bottom MRT
  const [botRtp, setBotRtp] = useState(0.24); // in or mm
  const [botCa, setBotCa] = useState(0.004); // in/yr or mm/yr
  const [botCp, setBotCp] = useState(0.006);
  const [botYears, setBotYears] = useState(10);
  const [hasThickLining, setHasThickLining] = useState(false);

  // 3. Intervals
  const [intTactual, setIntTactual] = useState(0.45);
  const [intTmin, setIntTmin] = useState(0.32);
  const [intCr, setIntCr] = useState(0.005);
  const [intCrKnown, setIntCrKnown] = useState(true);
  const [intHasRpb, setIntHasRpb] = useState(false);

  // 4. Tolerances
  const [tolD, setTolD] = useState(120);
  const [tolH, setTolH] = useState(480); // in or mm
  const [tolVertMeasured, setTolVertMeasured] = useState(2.2);
  const [tolRoundMeasured, setTolRoundMeasured] = useState(0.5);
  const [tolPeakMeasured, setTolPeakMeasured] = useState(0.35);
  const [tolBandMeasured, setTolBandMeasured] = useState(0.3);

  // 5. Pitting & Weld spacing
  const [pitTmin, setPitTmin] = useState(0.3);
  const [pitTrem, setPitTrem] = useState(0.18);
  const [pitSumVert, setPitSumVert] = useState(1.2);
  const [weldPlateT, setWeldPlateT] = useState(0.625);
  const [weldActualSpace, setWeldActualSpace] = useState(5.5);

  // 6. UT Thermal & Hydrostatic
  const [utMeas, setUtMeas] = useState(0.5);
  const [utTemp, setUtTemp] = useState(140); // F or C
  const [utCalTemp, setUtCalTemp] = useState(70);
  const [hydroD, setHydroD] = useState(120);
  const [hydroH, setHydroH] = useState(40);
  const [hydroG, setHydroG] = useState(1.0);

  const toggleUnit = (next: UnitMode) => {
    if (next === unit) return;
    if (next === 'SI') {
      setShellD((v) => +(v * 0.3048).toFixed(2));
      setShellH((v) => +(v * 0.3048).toFixed(2));
      setShellS((v) => +(v * 0.00689476).toFixed(1));
      setShellTactual((v) => +(v * 25.4).toFixed(2));
      setShellT2((v) => +(v * 25.4).toFixed(2));
      setBotRtp((v) => +(v * 25.4).toFixed(2));
      setBotCa((v) => +(v * 25.4).toFixed(3));
      setBotCp((v) => +(v * 25.4).toFixed(3));
      setIntTactual((v) => +(v * 25.4).toFixed(2));
      setIntTmin((v) => +(v * 25.4).toFixed(2));
      setIntCr((v) => +(v * 25.4).toFixed(3));
      setTolD((v) => +(v * 0.3048).toFixed(2));
      setTolH((v) => +(v * 25.4).toFixed(0));
      setTolVertMeasured((v) => +(v * 25.4).toFixed(1));
      setTolRoundMeasured((v) => +(v * 25.4).toFixed(1));
      setTolPeakMeasured((v) => +(v * 25.4).toFixed(1));
      setTolBandMeasured((v) => +(v * 25.4).toFixed(1));
      setPitTmin((v) => +(v * 25.4).toFixed(2));
      setPitTrem((v) => +(v * 25.4).toFixed(2));
      setPitSumVert((v) => +(v * 25.4).toFixed(1));
      setWeldPlateT((v) => +(v * 25.4).toFixed(2));
      setWeldActualSpace((v) => +(v * 25.4).toFixed(1));
      setUtMeas((v) => +(v * 25.4).toFixed(2));
      setUtTemp((v) => +(((v - 32) * 5) / 9).toFixed(1));
      setUtCalTemp((v) => +(((v - 32) * 5) / 9).toFixed(1));
      setHydroD((v) => +(v * 0.3048).toFixed(2));
      setHydroH((v) => +(v * 0.3048).toFixed(2));
    } else {
      setShellD((v) => +(v / 0.3048).toFixed(1));
      setShellH((v) => +(v / 0.3048).toFixed(1));
      setShellS((v) => Math.round(v / 0.00689476));
      setShellTactual((v) => +(v / 25.4).toFixed(3));
      setShellT2((v) => +(v / 25.4).toFixed(3));
      setBotRtp((v) => +(v / 25.4).toFixed(3));
      setBotCa((v) => +(v / 25.4).toFixed(4));
      setBotCp((v) => +(v / 25.4).toFixed(4));
      setIntTactual((v) => +(v / 25.4).toFixed(3));
      setIntTmin((v) => +(v / 25.4).toFixed(3));
      setIntCr((v) => +(v / 25.4).toFixed(4));
      setTolD((v) => +(v / 0.3048).toFixed(1));
      setTolH((v) => +(v / 25.4).toFixed(1));
      setTolVertMeasured((v) => +(v / 25.4).toFixed(2));
      setTolRoundMeasured((v) => +(v / 25.4).toFixed(2));
      setTolPeakMeasured((v) => +(v / 25.4).toFixed(2));
      setTolBandMeasured((v) => +(v / 25.4).toFixed(2));
      setPitTmin((v) => +(v / 25.4).toFixed(3));
      setPitTrem((v) => +(v / 25.4).toFixed(3));
      setPitSumVert((v) => +(v / 25.4).toFixed(2));
      setWeldPlateT((v) => +(v / 25.4).toFixed(3));
      setWeldActualSpace((v) => +(v / 25.4).toFixed(2));
      setUtMeas((v) => +(v / 25.4).toFixed(3));
      setUtTemp((v) => +((v * 9) / 5 + 32).toFixed(1));
      setUtCalTemp((v) => +((v * 9) / 5 + 32).toFixed(1));
      setHydroD((v) => +(v / 0.3048).toFixed(1));
      setHydroH((v) => +(v / 0.3048).toFixed(1));
    }
    setUnit(next);
  };

  // Calculations
  const shellRes = useMemo(() => {
    const minFloor = unit === 'US' ? 0.1 : 2.54;
    const denom = Math.max(0.0001, shellS * shellE);
    const tMinRaw =
      unit === 'US'
        ? (2.6 * shellD * Math.max(0, shellH - 1) * shellG) / denom
        : (4.9 * shellD * Math.max(0, shellH - 0.3) * shellG) / denom;
    const tMinLocal =
      unit === 'US'
        ? (2.6 * shellD * shellH * shellG) / denom
        : (4.9 * shellD * shellH * shellG) / denom;
    const tMin = Math.max(minFloor, tMinRaw);
    const hMax =
      shellD > 0 && shellG > 0
        ? unit === 'US'
          ? (shellTactual * shellS * shellE) / (2.6 * shellD * shellG) + 1
          : (shellTactual * shellS * shellE) / (4.9 * shellD * shellG) + 0.3
        : 0;
    const lCap = unit === 'US' ? 40 : 1000;
    const lCrit = Math.min(lCap, 3.7 * Math.sqrt(Math.max(0, shellD * shellT2)));
    const ok = shellTactual >= tMin;
    const localOk = shellT2 >= 0.6 * tMin;
    return { tMin, tMinLocal, hMax, lCrit, ok, localOk, margin: shellTactual - tMin };
  }, [unit, shellD, shellH, shellG, shellS, shellE, shellTactual, shellT2]);

  const botRes = useMemo(() => {
    const limit = hasThickLining ? (unit === 'US' ? 0.05 : 1.27) : unit === 'US' ? 0.1 : 2.54;
    const mrtProd = botRtp - botCa * botYears;
    const mrtSoil = botRtp - botCp * botYears;
    const mrt = Math.min(mrtProd, mrtSoil);
    const maxCr = Math.max(botCa, botCp);
    const maxYears = maxCr > 0 ? Math.max(0, (botRtp - limit) / maxCr) : 20;
    return { limit, mrtProd, mrtSoil, mrt, maxYears, ok: mrt >= limit };
  }, [unit, botRtp, botCa, botCp, botYears, hasThickLining]);

  const intRes = useMemo(() => {
    const rca = Math.max(0, intTactual - intTmin);
    const rl = intCr > 0 ? rca / intCr : 99;
    const ext = intCrKnown && intCr > 0 ? Math.min(5, rca / (4 * intCr)) : 5;
    const ut = intCrKnown && intCr > 0 ? Math.min(15, rca / (2 * intCr)) : 5;
    const internalMax = intHasRpb ? 20 : 10;
    return { rca, rl, ext, ut, internalMax };
  }, [intTactual, intTmin, intCr, intCrKnown, intHasRpb]);

  const tolRes = useMemo(() => {
    const maxVert = Math.min(tolH / 100, unit === 'US' ? 5 : 127);
    const dFt = unit === 'US' ? tolD : tolD / 0.3048;
    const maxRoundIn = dFt <= 40 ? 0.5 : dFt <= 150 ? 0.75 : dFt <= 250 ? 1.0 : 1.25;
    const maxRound = unit === 'US' ? maxRoundIn : maxRoundIn * 25.4;
    const maxPeak = unit === 'US' ? 0.5 : 13;
    const ok =
      tolVertMeasured <= maxVert &&
      tolRoundMeasured <= maxRound &&
      tolPeakMeasured <= maxPeak &&
      tolBandMeasured <= maxPeak;
    return { maxVert, maxRound, maxPeak, ok };
  }, [unit, tolD, tolH, tolVertMeasured, tolRoundMeasured, tolPeakMeasured, tolBandMeasured]);

  const pitRes = useMemo(() => {
    const minPitT = 0.5 * pitTmin;
    const maxSumVert = unit === 'US' ? 2.0 : 50;
    const pitOk = pitTrem >= minPitT && pitSumVert <= maxSumVert;
    const halfIn = unit === 'US' ? 0.5 : 12.7;
    const reqSpace =
      weldPlateT > halfIn
        ? Math.max(unit === 'US' ? 6 : 150, 6 * weldPlateT)
        : unit === 'US'
        ? 3
        : 75;
    const weldOk = weldActualSpace >= reqSpace;
    return { minPitT, maxSumVert, pitOk, reqSpace, weldOk };
  }, [unit, pitTmin, pitTrem, pitSumVert, weldPlateT, weldActualSpace]);

  const utRes = useMemo(() => {
    const deltaT = utTemp - utCalTemp;
    const coeff = unit === 'US' ? 0.0001 : 0.00018;
    const tCorr = utMeas * (1 - coeff * deltaT);
    const pressure =
      unit === 'US' ? 0.433 * hydroH * hydroG : 9.81 * hydroH * hydroG;
    const volMain =
      unit === 'US'
        ? 0.1399 * hydroD * hydroD * hydroH
        : (Math.PI / 4) * hydroD * hydroD * hydroH;
    const volAlt = unit === 'US' ? volMain * 0.158987 : volMain / 0.158987;
    return { deltaT, tCorr, pressure, volMain, volAlt };
  }, [unit, utMeas, utTemp, utCalTemp, hydroD, hydroH, hydroG]);

  const tUnit = unit === 'US' ? 'in' : 'mm';
  const lenUnit = unit === 'US' ? 'ft' : 'm';
  const sUnit = unit === 'US' ? 'psi' : 'MPa';
  const crUnit = unit === 'US' ? 'in/año' : 'mm/año';

  const resetActive = () => {
    setUnit('US');
    setShellD(120);
    setShellH(40);
    setShellG(0.85);
    setShellS(23600);
    setShellE(0.85);
    setShellTactual(0.42);
    setShellT2(0.36);
    setBotRtp(0.24);
    setBotCa(0.004);
    setBotCp(0.006);
    setBotYears(10);
    setHasThickLining(false);
    setIntTactual(0.45);
    setIntTmin(0.32);
    setIntCr(0.005);
    setIntCrKnown(true);
    setIntHasRpb(false);
    setTolD(120);
    setTolH(480);
    setTolVertMeasured(2.2);
    setTolRoundMeasured(0.5);
    setTolPeakMeasured(0.35);
    setTolBandMeasured(0.3);
    setPitTmin(0.3);
    setPitTrem(0.18);
    setPitSumVert(1.2);
    setWeldPlateT(0.625);
    setWeldActualSpace(5.5);
    setUtMeas(0.5);
    setUtTemp(140);
    setUtCalTemp(70);
    setHydroD(120);
    setHydroH(40);
    setHydroG(1.0);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          {CALC_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeCalc(tab.id)}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeCalc === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-md border border-slate-300 bg-white p-0.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => toggleUnit('US')}
              className={`rounded px-2 py-1 transition-colors ${
                unit === 'US' ? 'bg-sky-700 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              US (in/ft/psi)
            </button>
            <button
              type="button"
              onClick={() => toggleUnit('SI')}
              className={`rounded px-2 py-1 transition-colors ${
                unit === 'SI' ? 'bg-sky-700 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              SI (mm/m/MPa)
            </button>
          </div>

          <button
            type="button"
            onClick={resetActive}
            title="Restablecer valores por defecto"
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-sky-600 hover:text-sky-700"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Reiniciar</span>
          </button>
        </div>
      </div>

      {activeCalc === 'shell_tmin' && (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-5">
            <div className="text-xs font-semibold text-slate-900">
              Parámetros de Envolvente · API 653 Sec. 4.3.3
            </div>
            <div className="grid grid-cols-2 gap-3">
              <NumberField label="Diámetro (D)" value={shellD} unit={lenUnit} step="1" onChange={setShellD} />
              <NumberField label="Altura líquido (H)" value={shellH} unit={lenUnit} step="0.5" onChange={setShellH} />
              <NumberField label="Grav. específica (G)" value={shellG} unit="adim." step="0.01" onChange={setShellG} />
              <NumberField label="Esfuerzo (S)" value={shellS} unit={sUnit} step={unit === 'US' ? '100' : '1'} onChange={setShellS} />
              <NumberField label="Eficiencia junta (E)" value={shellE} unit="0.35–1" step="0.05" onChange={setShellE} />
              <NumberField label="Espesor prom. (t₁)" value={shellTactual} unit={tUnit} step="0.01" onChange={setShellTactual} />
              <NumberField label="Espesor mín. (t₂)" value={shellT2} unit={tUnit} step="0.01" onChange={setShellT2} />
            </div>
          </div>

          <div className="space-y-3 lg:col-span-7">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="text-[11px] text-slate-500">t_min (anillo completo)</div>
                <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                  {shellRes.tMin.toFixed(3)} {tUnit}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                  Local: {shellRes.tMinLocal.toFixed(3)} {tUnit}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="text-[11px] text-slate-500">Altura máx. H_max</div>
                <div className="mt-1 font-mono text-2xl font-bold text-sky-700 tabular-nums">
                  {shellRes.hMax.toFixed(2)} {lenUnit}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                  Margen: {shellRes.margin >= 0 ? '+' : ''}
                  {shellRes.margin.toFixed(3)} {tUnit}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="text-[11px] text-slate-500">Longitud crítica L</div>
                <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                  {shellRes.lCrit.toFixed(1)} {tUnit}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  Mín. 5 lecturas en L
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-3 font-mono text-[11px] text-slate-700">
              {unit === 'US'
                ? `t_min = [2.6 × ${shellD} × (${shellH} − 1) × ${shellG}] / (${shellS} × ${shellE}) = ${shellRes.tMin.toFixed(4)} in`
                : `t_min = [4.9 × ${shellD} × (${shellH} − 0.3) × ${shellG}] / (${shellS} × ${shellE}) = ${shellRes.tMin.toFixed(3)} mm`}
            </div>

            <StatusBanner
              ok={shellRes.ok && shellRes.localOk}
              warn={shellRes.ok && !shellRes.localOk}
              title={
                shellRes.ok && shellRes.localOk
                  ? 'CUMPLE API 653 Sec. 4.3.3'
                  : shellRes.ok
                  ? 'ATENCIÓN: Mínimo puntual t₂ bajo 60% de t_min'
                  : 'NO CUMPLE: Espesor por debajo del mínimo requerido'
              }
              detail={
                shellRes.ok && shellRes.localOk
                  ? `El anillo posee margen positivo de ${shellRes.margin.toFixed(3)} ${tUnit} y altura segura hasta ${shellRes.hMax.toFixed(2)} ${lenUnit}.`
                  : !shellRes.ok
                  ? `Requiere reparación (inserto/parche) o reducir operación a H_max = ${shellRes.hMax.toFixed(2)} ${lenUnit}.`
                  : `Evaluar picaduras locales según Sec. 4.3.2.2 (límite t₂ ≥ ${(0.6 * shellRes.tMin).toFixed(3)} ${tUnit}).`
              }
            />
          </div>
        </div>
      )}

      {activeCalc === 'bottom_mrt' && (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-5">
            <div className="text-xs font-semibold text-slate-900">
              Espesor Remanente del Fondo · API 653 Sec. 4.4.7
            </div>
            <div className="grid grid-cols-2 gap-3">
              <NumberField label="Espesor medido (R_Tp)" value={botRtp} unit={tUnit} step="0.01" onChange={setBotRtp} />
              <NumberField label="Años proyectados (Or/Ir)" value={botYears} unit="años" step="1" onChange={setBotYears} />
              <NumberField label="Corr. lado producto (Ca)" value={botCa} unit={crUnit} step="0.001" onChange={setBotCa} />
              <NumberField label="Corr. lado suelo (Cp)" value={botCp} unit={crUnit} step="0.001" onChange={setBotCp} />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={hasThickLining}
                onChange={(e) => setHasThickLining(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-sky-700"
              />
              <span>Revestimiento interno grueso reforzado (API RP 652 → mín. {unit === 'US' ? '0.050 in' : '1.27 mm'})</span>
            </label>
          </div>

          <div className="space-y-3 lg:col-span-7">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="text-[11px] text-slate-500">MRT Proyectado</div>
                <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                  {botRes.mrt.toFixed(3)} {tUnit}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                  Límite: {botRes.limit.toFixed(3)} {tUnit}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="text-[11px] text-slate-500">Rama Lado Suelo</div>
                <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                  {botRes.mrtSoil.toFixed(3)} {tUnit}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                  Lado Prod.: {botRes.mrtProd.toFixed(3)} {tUnit}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="text-[11px] text-slate-500">Vida Máx. hasta Límite</div>
                <div className="mt-1 font-mono text-2xl font-bold text-sky-700 tabular-nums">
                  {botRes.maxYears.toFixed(1)} a
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  Antes de parche/reemplazo
                </div>
              </div>
            </div>

            <StatusBanner
              ok={botRes.ok}
              title={botRes.ok ? 'FONDO APTO para el intervalo proyectado' : 'NO CUMPLE MRT mínimo de API 653'}
              detail={
                botRes.ok
                  ? `A los ${botYears} años proyectados conserva ${botRes.mrt.toFixed(3)} ${tUnit} (mínimo ${botRes.limit.toFixed(3)} ${tUnit}).`
                  : `Requiere reparar láminas bajo ${botRes.limit.toFixed(3)} ${tUnit}, instalar revestimiento API 652 o reducir el intervalo a ≤ ${botRes.maxYears.toFixed(1)} años.`
              }
            />
          </div>
        </div>
      )}

      {activeCalc === 'intervals' && (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-5">
            <div className="text-xs font-semibold text-slate-900">
              Intervalos de Inspección · API 653 Sec. 6.3 y 6.4
            </div>
            <div className="grid grid-cols-2 gap-3">
              <NumberField label="Espesor actual (t)" value={intTactual} unit={tUnit} step="0.01" onChange={setIntTactual} />
              <NumberField label="t_min requerido" value={intTmin} unit={tUnit} step="0.01" onChange={setIntTmin} />
              <NumberField label="Tasa corrosión (N)" value={intCr} unit={crUnit} step="0.001" onChange={setIntCr} />
            </div>
            <div className="space-y-1.5 text-xs text-slate-700">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={intCrKnown}
                  onChange={(e) => setIntCrKnown(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-sky-700"
                />
                <span>Tasa de corrosión conocida (histórico previo)</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={intHasRpb}
                  onChange={(e) => setIntHasRpb(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-sky-700"
                />
                <span>Cuenta con RPB, protección catódica efectiva o revestimiento API 652</span>
              </label>
            </div>
          </div>

          <div className="space-y-3 lg:col-span-7">
            <div className="grid gap-3 sm:grid-cols-4">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="text-[11px] text-slate-500">RCA</div>
                <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                  {intRes.rca.toFixed(3)} {tUnit}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                  RL: {intRes.rl.toFixed(1)} años
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="text-[11px] text-slate-500">Externa Formal</div>
                <div className="mt-1 font-mono text-xl font-bold text-sky-700 tabular-nums">
                  {intRes.ext.toFixed(1)} a
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">mín(RCA/4N, 5a)</div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="text-[11px] text-slate-500">Ultrasonido UT</div>
                <div className="mt-1 font-mono text-xl font-bold text-sky-700 tabular-nums">
                  {intRes.ut.toFixed(1)} a
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">mín(RCA/2N, 15a)</div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="text-[11px] text-slate-500">Interna Máx.</div>
                <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                  {intRes.internalMax} a
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">Rutinaria: 1 mes</div>
              </div>
            </div>
            <StatusBanner
              ok={intRes.rca > 0}
              title={
                intRes.rca > 0
                  ? 'Intervalos máximos calculados conforme a Sec. 6'
                  : 'ALERTA: Margen RCA nulo o negativo'
              }
              detail="La inspección rutinaria mensual (Sec. 6.3.1 / Anexo C.1) siempre es obligatoria independientemente de la vida remanente."
            />
          </div>
        </div>
      )}

      {activeCalc === 'tolerances' && (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-5">
            <div className="text-xs font-semibold text-slate-900">
              Control Geométrico · API 653 Sec. 10.5
            </div>
            <div className="grid grid-cols-2 gap-3">
              <NumberField label="Diámetro (D)" value={tolD} unit={lenUnit} step="1" onChange={setTolD} />
              <NumberField label="Altura total (H)" value={tolH} unit={tUnit} step="1" onChange={setTolH} />
              <NumberField label="Desv. verticalidad" value={tolVertMeasured} unit={tUnit} step="0.1" onChange={setTolVertMeasured} />
              <NumberField label="Desv. redondez (1 ft)" value={tolRoundMeasured} unit={tUnit} step="0.05" onChange={setTolRoundMeasured} />
              <NumberField label="Peaking horiz. (36 in)" value={tolPeakMeasured} unit={tUnit} step="0.05" onChange={setTolPeakMeasured} />
              <NumberField label="Banding vert. (36 in)" value={tolBandMeasured} unit={tUnit} step="0.05" onChange={setTolBandMeasured} />
            </div>
          </div>

          <div className="space-y-3 lg:col-span-7">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="text-[11px] text-slate-500">Verticalidad Máx.</div>
                <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                  {tolRes.maxVert.toFixed(2)} {tUnit}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                  Medido: {tolVertMeasured} {tUnit}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="text-[11px] text-slate-500">Redondez Máx. (±)</div>
                <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                  ±{tolRes.maxRound.toFixed(2)} {tUnit}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                  Medido: ±{tolRoundMeasured} {tUnit}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="text-[11px] text-slate-500">Peaking / Banding Máx.</div>
                <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                  {tolRes.maxPeak.toFixed(2)} {tUnit}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                  {tolPeakMeasured} / {tolBandMeasured} {tUnit}
                </div>
              </div>
            </div>

            <StatusBanner
              ok={tolRes.ok}
              title={tolRes.ok ? 'DENTRO DE TOLERANCIAS API 653 Sec. 10.5' : 'FUERA DE TOLERANCIA — Revisar corrección'}
              detail="Toda desviación mayor a los límites requiere realineación mecánica o evaluación de ingeniería especialista antes del cierre."
            />
          </div>
        </div>
      )}

      {activeCalc === 'pitting_welds' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
            <div className="text-xs font-semibold text-slate-900">
              Picaduras Aisladas · Sec. 4.3.2.2
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <NumberField label="t_min anillo" value={pitTmin} unit={tUnit} step="0.01" onChange={setPitTmin} />
              <NumberField label="t remanente pit" value={pitTrem} unit={tUnit} step="0.01" onChange={setPitTrem} />
              <NumberField label="Σ vert. en 8 in" value={pitSumVert} unit={tUnit} step="0.1" onChange={setPitSumVert} />
            </div>
            <StatusBanner
              ok={pitRes.pitOk}
              title={pitRes.pitOk ? 'PICADURA ADMISIBLE' : 'REPARAR PICADURAS'}
              detail={`Límite t_pit ≥ ${pitRes.minPitT.toFixed(3)} ${tUnit} y suma vertical ≤ ${pitRes.maxSumVert} ${tUnit}.`}
            />
          </div>

          <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
            <div className="text-xs font-semibold text-slate-900">
              Espaciamiento de Soldaduras · Figura 9.1
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <NumberField label="Espesor placa (t)" value={weldPlateT} unit={tUnit} step="0.01" onChange={setWeldPlateT} />
              <NumberField label="Separación real" value={weldActualSpace} unit={tUnit} step="0.1" onChange={setWeldActualSpace} />
            </div>
            <StatusBanner
              ok={pitRes.weldOk}
              title={pitRes.weldOk ? 'ESPACIAMIENTO CONFORME' : 'SEPARACIÓN INSUFICIENTE'}
              detail={`Mínimo requerido: ${pitRes.reqSpace.toFixed(2)} ${tUnit} (y radio de esquinas ≥ ${unit === 'US' ? '2.0 in' : '50 mm'}).`}
            />
          </div>
        </div>
      )}

      {activeCalc === 'ut_hydro' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
            <div className="text-xs font-semibold text-slate-900">
              Corrección Térmica UT · ASME Sec. V
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <NumberField label="Espesor medido" value={utMeas} unit={tUnit} step="0.005" onChange={setUtMeas} />
              <NumberField label="Temp. metal" value={utTemp} unit={unit === 'US' ? '°F' : '°C'} step="1" onChange={setUtTemp} />
              <NumberField label="Temp. calib." value={utCalTemp} unit={unit === 'US' ? '°F' : '°C'} step="1" onChange={setUtCalTemp} />
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="text-[11px] text-slate-500">Espesor real corregido (t_corr)</div>
              <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {utRes.tCorr.toFixed(4)} {tUnit}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                ΔT = {utRes.deltaT >= 0 ? '+' : ''}
                {utRes.deltaT.toFixed(1)} {unit === 'US' ? '°F' : '°C'}
              </div>
            </div>
          </div>

          <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
            <div className="text-xs font-semibold text-slate-900">
              Carga Hidrostática y Volumen Nominal · Sec. 12.3
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <NumberField label="Diámetro (D)" value={hydroD} unit={lenUnit} step="1" onChange={setHydroD} />
              <NumberField label="Altura (H)" value={hydroH} unit={lenUnit} step="0.5" onChange={setHydroH} />
              <NumberField label="Grav. esp. (G)" value={hydroG} unit="adim." step="0.01" onChange={setHydroG} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="text-[11px] text-slate-500">Presión en base</div>
                <div className="mt-1 font-mono text-xl font-bold text-sky-700 tabular-nums">
                  {utRes.pressure.toFixed(2)} {unit === 'US' ? 'psi' : 'kPa'}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="text-[11px] text-slate-500">Volumen nominal</div>
                <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                  {Math.round(utRes.volMain).toLocaleString()} {unit === 'US' ? 'bbl' : 'm³'}
                </div>
                <div className="text-[10px] text-slate-500 tabular-nums">
                  ≈ {Math.round(utRes.volAlt).toLocaleString()} {unit === 'US' ? 'm³' : 'bbl'}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {onOpenFullCalculator && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs text-slate-800">
          <div className="flex items-center gap-2">
            <Calculator className="h-4 w-4 shrink-0 text-sky-700" />
            <span>
              ¿Necesitas guardar una evaluación oficial multi-anillo con asentamientos Anexo B y placa Sec. 13 por tanque (T-23-01 a T-23-08)?
            </span>
          </div>
          <button
            type="button"
            onClick={() =>
              onOpenFullCalculator(
                activeCalc === 'shell_tmin'
                  ? 2
                  : activeCalc === 'bottom_mrt'
                  ? 3
                  : activeCalc === 'intervals'
                  ? 5
                  : activeCalc === 'tolerances'
                  ? 4
                  : 1
              )
            }
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-sky-800"
          >
            <span>Abrir Calculadora Completa (5 Pasos)</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
