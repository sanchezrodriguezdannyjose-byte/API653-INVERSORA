import { useMemo, useState } from 'react';
import { BookOpen, Calculator, GitBranch, RotateCcw, Search, Table2 } from 'lucide-react';
import {
  API653_ANNEXES_LIST,
  API653_FIG_9_1_WELD_SPACING,
  API653_HOT_TAP_LIMITS,
  API653_RESUMEN_SECTIONS,
  API653_TABLE_10_1_REINFORCEMENT,
  API653_TABLE_10_2_RADII,
  API653_TABLE_4_1,
  API653_TABLE_4_2_WELDED_E,
  API653_TABLE_4_3_RIVETED_E,
  API653_TABLE_4_4_BOTTOM_MRT,
  API653_TABLE_4_5_ANNULAR,
  API653_TABLE_6_1_SAFEGUARDS,
  BRITTLE_FRACTURE_TREE_FIG51,
  COMPLEMENTARY_SUMMARIES_LIST,
} from '../../data/api651And653SuiteData';

type SubTab = 'calculadoras' | 'tablas' | 'fragil' | 'secciones';

export function Api653ResumenTab() {
  const [subTab, setSubTab] = useState<SubTab>('calculadoras');

  // Shell tmin & H calculator (Secc. 4.3.3)
  const [selectedMat, setSelectedMat] = useState<string>('A 283-C');
  const [coursePos, setCoursePos] = useState<'lower' | 'upper'>('lower');
  const [diamFt, setDiamFt] = useState<number>(100);
  const [heightFt, setHeightFt] = useState<number>(40);
  const [gravSpec, setGravSpec] = useState<number>(1.0);
  const [jointE, setJointE] = useState<number>(0.85);
  const [isCorrodedArea, setIsCorrodedArea] = useState<boolean>(false);
  const [tMeasuredIn, setTMeasuredIn] = useState<number>(0.5);

  // Fig. 4.1 averaging length L
  const [t2MinIn, setT2MinIn] = useState<number>(0.32);

  // MRT & Interval (Secc. 4.4.5 + Tabla 6.1)
  const [rtBcIn, setRtBcIn] = useState<number>(0.22);
  const [rtIpIn, setRtIpIn] = useState<number>(0.24);
  const [stPrMpy, setStPrMpy] = useState<number>(2);
  const [uPrMpy, setUPrMpy] = useState<number>(4);
  const [intervalYr, setIntervalYr] = useState<number>(10);
  const [selectedSafeguards, setSelectedSafeguards] = useState<string[]>(['cp']);
  const [hasRpb, setHasRpb] = useState<boolean>(false);

  // Hot Tap (Secc. 9.14)
  const [htHeightFt, setHtHeightFt] = useState<number>(30);
  const [htGrav, setHtGrav] = useState<number>(1.0);
  const [htDensity, setHtDensity] = useState<number>(0.433); // psi/ft water

  // Search filters
  const [steelQuery, setSteelQuery] = useState('');
  const [secQuery, setSecQuery] = useState('');

  // Brittle fracture interactive tree
  const [bfNodeId, setBfNodeId] = useState<string>('bf-1');
  const [bfTrail, setBfTrail] = useState<Array<{ step: number; answer: 'SÍ' | 'NO' }>>([]);
  const [bfOutcome, setBfOutcome] = useState<{ status: 'safe' | 'assess' | 'hydro'; message: string } | null>(null);

  const shellCalc = useMemo(() => {
    const mat = API653_TABLE_4_1.find((m) => m.material === selectedMat) ?? API653_TABLE_4_1[0];
    const S = coursePos === 'lower' ? mat.sLowerPsi : mat.sUpperPsi;
    const St = coursePos === 'lower' ? mat.stLowerPsi : mat.stUpperPsi;
    const effH = isCorrodedArea ? heightFt : Math.max(0, heightFt - 1);
    const tminRaw = (2.6 * effH * diamFt * gravSpec) / Math.max(1, S * jointE);
    const tminIn = Math.max(0.1, tminRaw);
    const tTestMinIn = Math.max(0.1, (2.6 * effH * diamFt * 1.0) / Math.max(1, St * jointE));
    const hMaxProduct = (S * jointE * tMeasuredIn) / Math.max(0.01, 2.6 * diamFt * gravSpec) + (isCorrodedArea ? 0 : 1);
    const hMaxHydro = (St * jointE * tMeasuredIn) / Math.max(0.01, 2.6 * diamFt * 1.0) + (isCorrodedArea ? 0 : 1);
    const lAvgIn = Math.min(40, 3.7 * Math.sqrt(Math.max(0, diamFt * t2MinIn)));
    const passes60 = t2MinIn >= 0.6 * tminIn;
    return { mat, S, St, tminRaw, tminIn, tTestMinIn, hMaxProduct, hMaxHydro, lAvgIn, passes60 };
  }, [selectedMat, coursePos, diamFt, heightFt, gravSpec, jointE, isCorrodedArea, tMeasuredIn, t2MinIn]);

  const mrtCalc = useMemo(() => {
    const baseRt = Math.min(rtBcIn, rtIpIn);
    const lossIn = (intervalYr * (stPrMpy + uPrMpy)) / 1000;
    const mrtIn = baseRt - lossIn;
    const limitIn = hasRpb ? 0.05 : 0.10;
    const bonusYrs = API653_TABLE_6_1_SAFEGUARDS.filter((s) => selectedSafeguards.includes(s.id)).reduce(
      (acc, s) => acc + s.bonusYears,
      0
    );
    const internalMaxYr = Math.min(hasRpb ? 30 : 20, 10 + bonusYrs);
    return { baseRt, lossIn, mrtIn, limitIn, passes: mrtIn >= limitIn, bonusYrs, internalMaxYr };
  }, [rtBcIn, rtIpIn, stPrMpy, uPrMpy, intervalYr, selectedSafeguards, hasRpb]);

  const hotTapP = useMemo(() => {
    const gEff = Math.max(1, htGrav);
    return 1.5 * htHeightFt * gEff * htDensity;
  }, [htHeightFt, htGrav, htDensity]);

  const filteredSteels = useMemo(() => {
    const q = steelQuery.trim().toLowerCase();
    if (!q) return API653_TABLE_4_1;
    return API653_TABLE_4_1.filter(
      (r) => r.material.toLowerCase().includes(q) || r.specGroup.toLowerCase().includes(q)
    );
  }, [steelQuery]);

  const filteredSections = useMemo(() => {
    const q = secQuery.trim().toLowerCase();
    if (!q) return API653_RESUMEN_SECTIONS;
    return API653_RESUMEN_SECTIONS.filter(
      (s) => s.title.toLowerCase().includes(q) || s.summary.toLowerCase().includes(q) || s.num.includes(q)
    );
  }, [secQuery]);

  const toggleSafeguard = (id: string) => {
    setSelectedSafeguards((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleBfAnswer = (ans: 'SÍ' | 'NO') => {
    const node = BRITTLE_FRACTURE_TREE_FIG51[bfNodeId];
    if (!node) return;
    const target = ans === 'SÍ' ? node.yesTarget : node.noTarget;
    setBfTrail((prev) => [...prev, { step: node.stepNum, answer: ans }]);
    if (typeof target === 'string') {
      setBfNodeId(target);
    } else {
      setBfOutcome(target);
    }
  };

  const resetBf = () => {
    setBfNodeId('bf-1');
    setBfTrail([]);
    setBfOutcome(null);
  };

  const currentBfNode = BRITTLE_FRACTURE_TREE_FIG51[bfNodeId];

  return (
    <div className="space-y-5">
      {/* Header + Sub-tabs */}
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-amber-700">
            <BookOpen className="h-3.5 w-3.5" />
            <span>API 653 · 4ª Ed. Abr 2009 + Add. Nov 2013 · 15 hojas condensadas</span>
          </div>
          <h3 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
            Resumen Técnico API 653 — Cálculos, Tablas y Fractura Frágil
          </h3>
        </div>
        <div className="flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
          {(
            [
              ['calculadoras', 'Calculadoras', Calculator],
              ['tablas', 'Tablas 4.1–11.1', Table2],
              ['fragil', 'Árbol Fig. 5.1', GitBranch],
              ['secciones', 'Secc. 1–13 y Anexos', BookOpen],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-semibold transition ${
                subTab === id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* 1. CALCULADORAS */}
      {subTab === 'calculadoras' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* tmin + H + L */}
          <section className="rounded-xl border border-slate-200 bg-white p-4">
            <h4 className="text-sm font-bold text-slate-900">
              Espesor mínimo de pared (Secc. 4.3.3) y promediación L (Fig. 4.1)
            </h4>
            <p className="mt-0.5 text-xs text-slate-500">
              tmin = 2.6·(H−1)·D·G / (S·E) · Área corroída: 2.6·H·D·G / (S·E), mínimo 0.1".
            </p>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <label className="col-span-2 sm:col-span-2">
                <span className="text-[11px] font-semibold text-slate-600">Material (Tabla 4.1)</span>
                <select
                  value={selectedMat}
                  onChange={(e) => setSelectedMat(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                >
                  {API653_TABLE_4_1.map((m) => (
                    <option key={m.material} value={m.material}>
                      {m.material} (S={m.sLowerPsi.toLocaleString()} / {m.sUpperPsi.toLocaleString()})
                    </option>
                  ))}
                </select>
              </label>

              <label>
                <span className="text-[11px] font-semibold text-slate-600">Anillo</span>
                <select
                  value={coursePos}
                  onChange={(e) => setCoursePos(e.target.value as 'lower' | 'upper')}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold text-slate-900"
                >
                  <option value="lower">Inf. (1–2)</option>
                  <option value="upper">Superior</option>
                </select>
              </label>

              <label>
                <span className="text-[11px] font-semibold text-slate-600">Diámetro D (ft)</span>
                <input
                  type="number"
                  value={diamFt}
                  onChange={(e) => setDiamFt(Math.max(1, Number(e.target.value) || 1))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold tabular-nums text-slate-900"
                />
              </label>
              <label>
                <span className="text-[11px] font-semibold text-slate-600">Altura H (ft)</span>
                <input
                  type="number"
                  value={heightFt}
                  onChange={(e) => setHeightFt(Math.max(1, Number(e.target.value) || 1))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold tabular-nums text-slate-900"
                />
              </label>
              <label>
                <span className="text-[11px] font-semibold text-slate-600">Gravedad esp. G</span>
                <input
                  type="number"
                  step={0.05}
                  value={gravSpec}
                  onChange={(e) => setGravSpec(Math.max(0.1, Number(e.target.value) || 1))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold tabular-nums text-slate-900"
                />
              </label>

              <label>
                <span className="text-[11px] font-semibold text-slate-600">Eficiencia E</span>
                <input
                  type="number"
                  step={0.05}
                  min={0.35}
                  max={1}
                  value={jointE}
                  onChange={(e) => setJointE(Math.max(0.35, Math.min(1, Number(e.target.value) || 0.85)))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold tabular-nums text-slate-900"
                />
              </label>
              <label>
                <span className="text-[11px] font-semibold text-slate-600">t medido (in)</span>
                <input
                  type="number"
                  step={0.01}
                  value={tMeasuredIn}
                  onChange={(e) => setTMeasuredIn(Math.max(0.05, Number(e.target.value) || 0.1))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold tabular-nums text-slate-900"
                />
              </label>
              <label>
                <span className="text-[11px] font-semibold text-slate-600">t2 mín. (in)</span>
                <input
                  type="number"
                  step={0.01}
                  value={t2MinIn}
                  onChange={(e) => setT2MinIn(Math.max(0.05, Number(e.target.value) || 0.1))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold tabular-nums text-slate-900"
                />
              </label>
            </div>

            <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={isCorrodedArea}
                onChange={(e) => setIsCorrodedArea(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-amber-600"
              />
              <span>Área corroída (usa H en lugar de H−1)</span>
            </label>

            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-4">
              <div>
                <div className="text-[11px] text-slate-500">tmin servicio</div>
                <div className="text-base font-bold tabular-nums text-slate-900">{shellCalc.tminIn.toFixed(3)}"</div>
                <div className="text-[10px] text-slate-500">S={shellCalc.S.toLocaleString()} psi</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">tmin hidrost.</div>
                <div className="text-base font-bold tabular-nums text-sky-700">{shellCalc.tTestMinIn.toFixed(3)}"</div>
                <div className="text-[10px] text-slate-500">St={shellCalc.St.toLocaleString()} psi</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">H máx. producto</div>
                <div className="text-base font-bold tabular-nums text-emerald-700">{shellCalc.hMaxProduct.toFixed(1)} ft</div>
                <div className="text-[10px] text-slate-500">Hidrost: {shellCalc.hMaxHydro.toFixed(1)} ft</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">L Fig. 4.1</div>
                <div className="text-base font-bold tabular-nums text-indigo-700">{shellCalc.lAvgIn.toFixed(1)}"</div>
                <div className={`text-[10px] font-semibold ${shellCalc.passes60 ? 'text-emerald-700' : 'text-rose-700'}`}>
                  t2 {shellCalc.passes60 ? '≥' : '<'} 60% tmin
                </div>
              </div>
            </div>
          </section>

          {/* MRT + Tabla 6.1 + Hot Tap */}
          <div className="space-y-4">
            <section className="rounded-xl border border-slate-200 bg-white p-4">
              <h4 className="text-sm font-bold text-slate-900">
                Fondo MRT (Secc. 4.4.5) e Intervalo Interno (Tabla 6.1)
              </h4>
              <p className="mt-0.5 text-xs text-slate-500">MRT = mín(RTbc, RTip) − Or·(StPr + UPr)</p>
              <div className="mt-3 grid grid-cols-3 gap-2.5 sm:grid-cols-5">
                <label>
                  <span className="text-[10px] font-semibold text-slate-600">RTbc (in)</span>
                  <input type="number" step={0.01} value={rtBcIn} onChange={(e) => setRtBcIn(Number(e.target.value) || 0)} className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs font-semibold tabular-nums" />
                </label>
                <label>
                  <span className="text-[10px] font-semibold text-slate-600">RTip (in)</span>
                  <input type="number" step={0.01} value={rtIpIn} onChange={(e) => setRtIpIn(Number(e.target.value) || 0)} className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs font-semibold tabular-nums" />
                </label>
                <label>
                  <span className="text-[10px] font-semibold text-slate-600">StPr (mpy)</span>
                  <input type="number" step={0.5} value={stPrMpy} onChange={(e) => setStPrMpy(Number(e.target.value) || 0)} className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs font-semibold tabular-nums" />
                </label>
                <label>
                  <span className="text-[10px] font-semibold text-slate-600">UPr (mpy)</span>
                  <input type="number" step={0.5} value={uPrMpy} onChange={(e) => setUPrMpy(Number(e.target.value) || 0)} className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs font-semibold tabular-nums" />
                </label>
                <label>
                  <span className="text-[10px] font-semibold text-slate-600">Or (años)</span>
                  <input type="number" step={1} value={intervalYr} onChange={(e) => setIntervalYr(Number(e.target.value) || 0)} className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs font-semibold tabular-nums" />
                </label>
              </div>

              <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-2.5 text-xs">
                {API653_TABLE_6_1_SAFEGUARDS.map((s) => (
                  <label key={s.id} className="flex cursor-pointer items-center justify-between gap-2 text-slate-700">
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={selectedSafeguards.includes(s.id)}
                        onChange={() => {
                          toggleSafeguard(s.id);
                          if (s.id === 'rpb') setHasRpb((v) => !v);
                        }}
                        className="h-3.5 w-3.5 rounded border-slate-300 text-teal-600"
                      />
                      <span>{s.safeguard}</span>
                    </span>
                    <span className="shrink-0 font-bold text-teal-700">+{s.bonusYears} a</span>
                  </label>
                ))}
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs">
                <span>
                  MRT = <strong className="tabular-nums">{mrtCalc.mrtIn.toFixed(3)}"</strong>{' '}
                  (límite {mrtCalc.limitIn.toFixed(2)}") →{' '}
                  <strong className={mrtCalc.passes ? 'text-emerald-700' : 'text-rose-700'}>
                    {mrtCalc.passes ? 'CUMPLE' : 'REPARAR'}
                  </strong>
                </span>
                <span className="font-semibold text-slate-900">
                  Intervalo máx. Tabla 6.1: {mrtCalc.internalMaxYr} años
                </span>
              </div>
            </section>

            {/* Hot Tap Calculator */}
            <section className="rounded-xl border border-slate-200 bg-white p-4">
              <h4 className="text-sm font-bold text-slate-900">
                Hot Tap — Presión mínima de prueba (Secc. 9.14.5)
              </h4>
              <p className="mt-0.5 text-xs text-slate-500">P = 1.5 · H · G · γ (G nunca menor a 1)</p>
              <div className="mt-3 grid grid-cols-3 gap-2.5">
                <label>
                  <span className="text-[11px] font-semibold text-slate-600">H líquido (ft)</span>
                  <input type="number" value={htHeightFt} onChange={(e) => setHtHeightFt(Number(e.target.value) || 0)} className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1 text-xs font-semibold tabular-nums" />
                </label>
                <label>
                  <span className="text-[11px] font-semibold text-slate-600">G (mín. 1.0)</span>
                  <input type="number" step={0.05} value={htGrav} onChange={(e) => setHtGrav(Number(e.target.value) || 1)} className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1 text-xs font-semibold tabular-nums" />
                </label>
                <label>
                  <span className="text-[11px] font-semibold text-slate-600">γ (psi/ft)</span>
                  <input type="number" step={0.001} value={htDensity} onChange={(e) => setHtDensity(Number(e.target.value) || 0.433)} className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1 text-xs font-semibold tabular-nums" />
                </label>
              </div>
              <div className="mt-3 flex items-center justify-between rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-950">
                <span>Presión de prueba neumática mínima (antes de perforar):</span>
                <strong className="text-sm tabular-nums">{hotTapP.toFixed(2)} psi</strong>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* 2. TABLAS OFICIALES */}
      {subTab === 'tablas' && (
        <div className="space-y-5">
          {/* Tabla 4.1 Searchable */}
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="flex flex-col gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
              <h4 className="text-sm font-bold text-slate-900">
                Tabla 4.1 — Esfuerzos Máximos Admisibles en Pared ({filteredSteels.length} aceros)
              </h4>
              <div className="relative w-full sm:w-56">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  value={steelQuery}
                  onChange={(e) => setSteelQuery(e.target.value)}
                  placeholder="Filtrar acero (ej. A 516)..."
                  className="w-full rounded-md border border-slate-300 bg-white py-1 pl-8 pr-2 text-xs"
                />
              </div>
            </div>
            <div className="max-h-80 overflow-auto">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead className="sticky top-0 border-b border-slate-200 bg-slate-100 text-[11px] font-semibold text-slate-700">
                  <tr>
                    <th className="px-3 py-2">Material</th>
                    <th className="px-2 py-2">Grupo</th>
                    <th className="px-2 py-2 text-right">Y (psi)</th>
                    <th className="px-2 py-2 text-right">T (psi)</th>
                    <th className="px-2 py-2 text-right">S Inf.</th>
                    <th className="px-2 py-2 text-right">S Sup.</th>
                    <th className="px-2 py-2 text-right">St Inf.</th>
                    <th className="px-2 py-2 text-right">St Sup.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSteels.map((r) => (
                    <tr key={r.material} className="hover:bg-slate-50">
                      <td className="px-3 py-1.5 font-semibold text-slate-900">{r.material}</td>
                      <td className="px-2 py-1.5 text-slate-500">{r.specGroup}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{r.yPsi?.toLocaleString() ?? 'N/A'}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{r.tPsi?.toLocaleString() ?? 'N/A'}</td>
                      <td className="px-2 py-1.5 text-right font-semibold tabular-nums text-sky-800">{r.sLowerPsi.toLocaleString()}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{r.sUpperPsi.toLocaleString()}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{r.stLowerPsi.toLocaleString()}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{r.stUpperPsi.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Tabla 4.2 */}
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-900">
                Tabla 4.2 — Eficiencia de Juntas Soldadas (E)
              </div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-100 bg-slate-50/50 text-[10px] font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-1.5">Norma / Edición</th>
                    <th className="px-2 py-1.5">Junta</th>
                    <th className="px-2 py-1.5 text-right">E</th>
                    <th className="px-2 py-1.5">Notas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {API653_TABLE_4_2_WELDED_E.map((r, i) => (
                    <tr key={i}>
                      <td className="px-3 py-1.5 text-slate-800"><strong>{r.standard}</strong> · {r.edition}</td>
                      <td className="px-2 py-1.5 text-slate-600">{r.type}</td>
                      <td className="px-2 py-1.5 text-right font-bold tabular-nums text-sky-800">{r.e.toFixed(2)}</td>
                      <td className="px-2 py-1.5 text-slate-500">{r.notes}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            {/* Tabla 4.3 + Tabla 4.4 */}
            <div className="space-y-4">
              <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-900">
                  Tabla 4.3 — Eficiencia de Juntas Remachadas (S = 21,000 PSI)
                </div>
                <div className="grid grid-cols-3 gap-1 p-3 text-xs">
                  {API653_TABLE_4_3_RIVETED_E.map((r, i) => (
                    <div key={i} className="flex items-center justify-between rounded bg-slate-50 px-2.5 py-1.5">
                      <span className="text-slate-600">{r.type.split(' ')[0]} {r.rows}h</span>
                      <strong className="tabular-nums text-slate-900">{r.e.toFixed(2)}</strong>
                    </div>
                  ))}
                </div>
              </section>

              <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-900">
                  Tabla 4.4 — Espesor Mínimo de Fondo (MRT)
                </div>
                <div className="divide-y divide-slate-100 text-xs">
                  {API653_TABLE_4_4_BOTTOM_MRT.map((r, i) => (
                    <div key={i} className="flex items-baseline gap-3 px-4 py-2">
                      <strong className="shrink-0 tabular-nums text-slate-900">{r.minIn.toFixed(2)}"</strong>
                      <span className="text-slate-600">{r.design}</span>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </div>

          {/* Tabla 4.5 + Fig 9.1 */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-900">
                Tabla 4.5 — Espesor Anular (pulg.) · G &lt; 1.0
              </div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-100 bg-slate-50/50 text-[10px] font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-1.5">Espesor 1er anillo</th>
                    <th className="px-2 py-1.5 text-center">&lt; 24,300</th>
                    <th className="px-2 py-1.5 text-center">&lt; 27,000</th>
                    <th className="px-2 py-1.5 text-center">&lt; 29,700</th>
                    <th className="px-2 py-1.5 text-center">&lt; 32,400</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {API653_TABLE_4_5_ANNULAR.map((r) => (
                    <tr key={r.tRange}>
                      <td className="px-3 py-1.5 font-semibold text-slate-800">{r.tRange}</td>
                      <td className="px-2 py-1.5 text-center">{r.lt24300.toFixed(2)}</td>
                      <td className="px-2 py-1.5 text-center">{r.lt27000.toFixed(2)}</td>
                      <td className="px-2 py-1.5 text-center">{r.lt29700.toFixed(2)}</td>
                      <td className="px-2 py-1.5 text-center">{r.lt32400.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-900">
                Fig. 9.1 — Espaciamiento Mínimo de Soldaduras
              </div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-100 bg-slate-50/50 text-[10px] font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-1.5">Cota</th>
                    <th className="px-2 py-1.5">Descripción</th>
                    <th className="px-2 py-1.5">t ≤ 0.5"</th>
                    <th className="px-2 py-1.5">t &gt; 0.5"</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {API653_FIG_9_1_WELD_SPACING.map((r) => (
                    <tr key={r.dim}>
                      <td className="px-3 py-1.5 font-bold text-amber-800">{r.dim}</td>
                      <td className="px-2 py-1.5 text-slate-600">{r.desc}</td>
                      <td className="px-2 py-1.5 font-medium text-slate-800">{r.tLeHalf}</td>
                      <td className="px-2 py-1.5 font-medium text-slate-800">{r.tGtHalf}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>

          {/* Tabla 10.1, 10.2 & Hot Tap limits */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-900">
                Tabla 10.1 — Refuerzo Máx. Soldaduras
              </div>
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/50 text-[10px] text-slate-500">
                  <tr>
                    <th className="px-3 py-1.5">Espesor</th>
                    <th className="px-2 py-1.5 text-center">Vertical</th>
                    <th className="px-2 py-1.5 text-center">Horizontal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {API653_TABLE_10_1_REINFORCEMENT.map((r) => (
                    <tr key={r.thickness}>
                      <td className="px-3 py-1.5 font-semibold">{r.thickness}</td>
                      <td className="px-2 py-1.5 text-center tabular-nums">{r.vertical}</td>
                      <td className="px-2 py-1.5 text-center tabular-nums">{r.horizontal}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-900">
                Tabla 10.2 — Tolerancias de Radio
              </div>
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/50 text-[10px] text-slate-500">
                  <tr>
                    <th className="px-3 py-1.5">Diámetro (ft)</th>
                    <th className="px-2 py-1.5 text-center">Tolerancia</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {API653_TABLE_10_2_RADII.map((r) => (
                    <tr key={r.diameterFt}>
                      <td className="px-3 py-1.5 font-semibold">{r.diameterFt}</td>
                      <td className="px-2 py-1.5 text-center tabular-nums">{r.tolIn}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-900">
                Secc. 9.14.1 — Límites Hot Tap (Tabla 9.1)
              </div>
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/50 text-[10px] text-slate-500">
                  <tr>
                    <th className="px-3 py-1.5">NPS</th>
                    <th className="px-2 py-1.5 text-center">t mín.</th>
                    <th className="px-2 py-1.5">Condición</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {API653_HOT_TAP_LIMITS.map((r) => (
                    <tr key={r.nps}>
                      <td className="px-3 py-1.5 font-semibold">{r.nps}</td>
                      <td className="px-2 py-1.5 text-center tabular-nums">{r.minT}</td>
                      <td className="px-2 py-1.5 text-slate-500">{r.maxTNote}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>
        </div>
      )}

      {/* 3. FRACTURA FRÁGIL (FIG. 5.1) */}
      {subTab === 'fragil' && (
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-base font-bold text-slate-900">
                Árbol de Decisión Interactivo — Fractura Frágil (Fig. 5.1, 11 pasos)
              </h4>
              <p className="text-xs text-slate-500">
                Evalúe paso a paso si el tanque puede continuar operando o requiere re-evaluación / prueba hidrostática.
              </p>
            </div>
            <button
              type="button"
              onClick={resetBf}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reiniciar árbol
            </button>
          </div>

          {bfTrail.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
              {bfTrail.map((t, i) => (
                <span key={i} className="inline-flex items-center gap-1">
                  {i > 0 && <span className="text-slate-300">→</span>}
                  <span className="rounded bg-slate-100 px-2 py-0.5 font-semibold text-slate-800">
                    Paso {t.step}: {t.answer}
                  </span>
                </span>
              ))}
            </div>
          )}

          {bfOutcome ? (
            <div
              className={`mt-5 rounded-xl border p-4 ${
                bfOutcome.status === 'safe'
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                  : bfOutcome.status === 'hydro'
                  ? 'border-rose-300 bg-rose-50 text-rose-950'
                  : 'border-amber-300 bg-amber-50 text-amber-950'
              }`}
            >
              <div className="text-xs font-bold uppercase tracking-wide">
                {bfOutcome.status === 'safe'
                  ? 'Resultado: Apto para continuar en uso'
                  : bfOutcome.status === 'hydro'
                  ? 'Resultado: Prueba hidrostática / evaluación requerida'
                  : 'Resultado: Re-clasificación / restricciones (Paso 9)'}
              </div>
              <p className="mt-1 text-sm font-medium">{bfOutcome.message}</p>
            </div>
          ) : (
            currentBfNode && (
              <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50/70 p-5">
                <div className="text-xs font-bold uppercase tracking-wide text-indigo-700">
                  Paso {currentBfNode.stepNum} de 11
                </div>
                <p className="mt-1 text-base font-bold text-slate-900">{currentBfNode.question}</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{currentBfNode.detail}</p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => handleBfAnswer('SÍ')}
                    className="rounded-lg bg-emerald-600 px-5 py-2 text-xs font-bold text-white transition hover:bg-emerald-700"
                  >
                    SÍ
                  </button>
                  <button
                    type="button"
                    onClick={() => handleBfAnswer('NO')}
                    className="rounded-lg bg-slate-900 px-5 py-2 text-xs font-bold text-white transition hover:bg-slate-800"
                  >
                    NO
                  </button>
                </div>
              </div>
            )
          )}
        </section>
      )}

      {/* 4. SECCIONES 1–13 Y ANEXOS */}
      {subTab === 'secciones' && (
        <div className="space-y-5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={secQuery}
              onChange={(e) => setSecQuery(e.target.value)}
              placeholder="Buscar en Secciones 1–13 (ej. soldadura, hidrostática, hot tap, IBR)..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-amber-500 focus:outline-none"
            />
          </div>

          <section className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
            {filteredSections.map((sec) => (
              <div key={sec.num} className="grid grid-cols-1 gap-1.5 px-4 py-3 sm:grid-cols-12">
                <div className="sm:col-span-3">
                  <div className="text-xs font-bold text-amber-800">Secc. {sec.num} · {sec.page}</div>
                  <div className="text-xs font-bold text-slate-900">{sec.title}</div>
                </div>
                <p className="text-xs leading-relaxed text-slate-600 sm:col-span-9">{sec.summary}</p>
              </div>
            ))}
          </section>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-900">
                Anexos Oficiales API 653 (A – X)
              </div>
              <div className="divide-y divide-slate-100">
                {API653_ANNEXES_LIST.map((a) => (
                  <div key={a.code} className="flex gap-3 px-4 py-2 text-xs">
                    <strong className="w-20 shrink-0 text-slate-900">{a.code}</strong>
                    <span className="text-slate-600">{a.desc}</span>
                  </div>
                ))}
              </div>
            </section>

            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-900">
                Normas y Resúmenes Complementarios Recomendados (Hoja 15)
              </div>
              <ul className="divide-y divide-slate-100 text-xs text-slate-700">
                {COMPLEMENTARY_SUMMARIES_LIST.map((c) => (
                  <li key={c} className="px-4 py-2">
                    {c}
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
