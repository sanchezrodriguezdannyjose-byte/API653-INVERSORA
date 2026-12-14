import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Cpu,
  Flame,
  Gauge,
  OctagonAlert,
  Play,
  Power,
  Repeat,
  RotateCcw,
  ShieldAlert,
  Sliders,
  Square,
  Thermometer,
  Trash2,
  Wind,
  Zap,
} from 'lucide-react';
import { INSTITUTIONAL_META, TANK_INFO, TankId } from '../../data/activitiesData';
import {
  LadderContactNode,
  SCADA_PHASES,
  ScadaActuators,
  ScadaPhaseId,
  ScadaTankSimState,
  createInitialScadaTankState,
  evaluatePhaseCompletionProgress,
  evaluatePhaseLadderLogic,
  resetScadaTankSequence,
  stepScadaTankSimulation,
  switchScadaTankPhase,
} from '../../utils/scadaPlcEngine';
import {
  ScadaAlarmHistoryRecord,
  ScadaHeatmapFilterMode,
  ScadaHeatmapZoneId,
  appendScadaAlarmRecord,
  computeTankHeatmapStats,
  detectScadaIncident,
  loadScadaAlarmHistory,
  saveScadaAlarmHistory,
} from '../../utils/scadaAlarmHeatmap';
import { subscribeCloudStoreUpdated } from '../../utils/cloudSyncBus';

type TankSimMap = Record<TankId, ScadaTankSimState>;

function buildInitialFleet(): TankSimMap {
  const map = {} as TankSimMap;
  INSTITUTIONAL_META.tanques.forEach((tankId, idx) => {
    const initialPhase: ScadaPhaseId =
      idx === 0
        ? 'OP_NORMAL'
        : idx === 1
          ? 'FASE_I'
          : idx === 2
            ? 'FASE_IV'
            : idx % 2 === 0
              ? 'OP_NORMAL'
              : 'FASE_II';
    map[tankId] = createInitialScadaTankState(tankId, initialPhase);
  });
  return map;
}

function buildNullSigMap(): Record<TankId, string | null> {
  const map = {} as Record<TankId, string | null>;
  INSTITUTIONAL_META.tanques.forEach((tankId) => {
    map[tankId] = null;
  });
  return map;
}

function LadderNodeBox({ node }: { node: LadderContactNode }) {
  const activeColor = node.closed ? 'text-emerald-700' : 'text-slate-400';
  const strokeClass = node.closed ? 'stroke-emerald-600' : 'stroke-slate-400';

  return (
    <div className="flex shrink-0 flex-col items-center">
      <span className="font-mono text-[9.5px] font-bold text-slate-700">{node.address}</span>
      {node.kind === 'XIC' || node.kind === 'XIO' ? (
        <div className="flex items-center">
          <div className={`h-0.5 w-2 ${node.closed ? 'bg-emerald-600' : 'bg-slate-300'}`} />
          <svg width="24" height="20" viewBox="0 0 28 22" className="shrink-0">
            <line x1="0" y1="11" x2="8" y2="11" className={strokeClass} strokeWidth="2" />
            <line x1="8" y1="3" x2="8" y2="19" className={strokeClass} strokeWidth="2.4" />
            <line x1="20" y1="3" x2="20" y2="19" className={strokeClass} strokeWidth="2.4" />
            <line x1="20" y1="11" x2="28" y2="11" className={strokeClass} strokeWidth="2" />
            {node.kind === 'XIO' && (
              <line x1="6" y1="18" x2="22" y2="4" className={strokeClass} strokeWidth="2" />
            )}
          </svg>
          <div className={`h-0.5 w-2 ${node.closed ? 'bg-emerald-600' : 'bg-slate-300'}`} />
        </div>
      ) : (
        <div className="flex items-center">
          <div className={`h-0.5 w-1.5 ${node.closed ? 'bg-emerald-600' : 'bg-slate-300'}`} />
          <div
            className={`rounded border px-1.5 py-0.5 text-center font-mono text-[9.5px] font-bold leading-tight tabular-nums ${
              node.closed
                ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                : 'border-slate-300 bg-slate-50 text-slate-600'
            }`}
          >
            <div>{node.kind}</div>
            {node.liveValueText && <div className="text-[8.5px]">{node.liveValueText}</div>}
          </div>
          <div className={`h-0.5 w-1.5 ${node.closed ? 'bg-emerald-600' : 'bg-slate-300'}`} />
        </div>
      )}
      <span className={`max-w-[68px] truncate font-mono text-[9.5px] font-semibold ${activeColor}`}>
        {node.label}
      </span>
    </div>
  );
}

interface ScadaAutomationModuleViewProps {
  programEpoch?: number;
}

export function ScadaAutomationModuleView({ programEpoch = 0 }: ScadaAutomationModuleViewProps = {}) {
  const [fleet, setFleet] = useState<TankSimMap>(buildInitialFleet);
  const [activeTank, setActiveTank] = useState<TankId>(INSTITUTIONAL_META.tanques[0]);
  const [bottomPanelTab, setBottomPanelTab] = useState<'io' | 'trends'>('io');

  // Historical alarm & auto-shutdown heatmap persisted in localStorage
  const [alarmHistory, setAlarmHistory] = useState<Record<TankId, ScadaAlarmHistoryRecord[]>>(() =>
    loadScadaAlarmHistory()
  );
  const [showHeatmapOverlay, setShowHeatmapOverlay] = useState(true);
  const [heatmapFilterMode, setHeatmapFilterMode] = useState<ScadaHeatmapFilterMode>('ALL');
  const [selectedHeatmapZone, setSelectedHeatmapZone] = useState<ScadaHeatmapZoneId | null>(null);
  const lastIncidentSigRef = useRef<Record<TankId, string | null>>(buildNullSigMap());

  // Real-time 250ms simulation loop updating all 8 Guatire tanks simultaneously
  useEffect(() => {
    const timer = window.setInterval(() => {
      setFleet((prev) => {
        const next = { ...prev };
        INSTITUTIONAL_META.tanques.forEach((tId) => {
          next[tId] = stepScadaTankSimulation(prev[tId]);
        });
        return next;
      });
    }, 250);
    return () => window.clearInterval(timer);
  }, []);

  const skipNextAlarmSaveRef = useRef(false);

  // Sync reset to 0 whenever the system program is re-initialized
  useEffect(() => {
    if (programEpoch === 0) return;
    setFleet(buildInitialFleet());
    skipNextAlarmSaveRef.current = true;
    setAlarmHistory(loadScadaAlarmHistory());
    setSelectedHeatmapZone(null);
    lastIncidentSigRef.current = buildNullSigMap();
  }, [programEpoch]);

  // Persist alarm & auto-shutdown history to localStorage whenever updated
  useEffect(() => {
    if (skipNextAlarmSaveRef.current) {
      skipNextAlarmSaveRef.current = false;
      return;
    }
    saveScadaAlarmHistory(alarmHistory);
  }, [alarmHistory]);

  useEffect(() => {
    return subscribeCloudStoreUpdated((keys) => {
      if (keys.includes('scada_alarms')) {
        skipNextAlarmSaveRef.current = true;
        setAlarmHistory(loadScadaAlarmHistory());
      }
    });
  }, []);

  // Edge-triggered capture of real-time alarms / auto-trips across all 8 Guatire tanks
  useEffect(() => {
    const tankIds: TankId[] = INSTITUTIONAL_META.tanques;
    const pending: Array<{
      tankId: TankId;
      incident: NonNullable<ReturnType<typeof detectScadaIncident>>;
      phase: ScadaPhaseId;
    }> = [];

    for (const id of tankIds) {
      const incident = detectScadaIncident(fleet[id]);
      const nextSig = incident?.signature ?? null;
      if (nextSig && nextSig !== lastIncidentSigRef.current[id] && incident) {
        pending.push({ tankId: id, incident, phase: fleet[id].phase });
      }
      lastIncidentSigRef.current[id] = nextSig;
    }

    if (pending.length > 0) {
      setAlarmHistory((prev) => {
        let updated = prev;
        for (const item of pending) {
          updated = appendScadaAlarmRecord(updated, item.tankId, item.incident, item.phase);
        }
        return updated;
      });
    }
  }, [fleet]);

  const tank = fleet[activeTank];
  const phaseMeta = SCADA_PHASES.find((p) => p.id === tank.phase) ?? SCADA_PHASES[0];
  const plcSnapshot = useMemo(() => evaluatePhaseLadderLogic(tank), [tank]);
  const phaseCompletion = useMemo(() => evaluatePhaseCompletionProgress(tank), [tank]);
  const tankAlarmRecords = alarmHistory[activeTank] ?? [];
  const heatmapStats = useMemo(
    () => computeTankHeatmapStats(tankAlarmRecords, heatmapFilterMode),
    [tankAlarmRecords, heatmapFilterMode]
  );
  const inspectedZoneStats = useMemo(() => {
    if (selectedHeatmapZone) {
      return heatmapStats.zones.find((z) => z.zone.id === selectedHeatmapZone) ?? null;
    }
    return heatmapStats.hottestZone;
  }, [heatmapStats, selectedHeatmapZone]);

  const handleClearTankHeatmapHistory = () => {
    setAlarmHistory((prev) => ({
      ...prev,
      [activeTank]: [],
    }));
    setSelectedHeatmapZone(null);
  };

  const updateActiveTank = (updater: (curr: ScadaTankSimState) => ScadaTankSimState) => {
    setFleet((prev) => ({
      ...prev,
      [activeTank]: updater(prev[activeTank]),
    }));
  };

  const toggleActuatorManual = (key: keyof ScadaActuators) => {
    updateActiveTank((curr) => {
      if (curr.eStop) return curr;
      return {
        ...curr,
        autoMode: false,
        actuators: {
          ...curr.actuators,
          [key]: !curr.actuators[key],
        },
      };
    });
  };

  const handleToggleIoInput = (
    toggleKey?: 'masterRun' | 'eStop' | 'lotoConfirmed' | 'manholeClosed' | 'autoMode'
  ) => {
    if (!toggleKey) return;
    updateActiveTank((curr) => {
      if (toggleKey === 'eStop') {
        return { ...curr, eStop: !curr.eStop, masterRun: curr.eStop ? curr.masterRun : false };
      }
      if (toggleKey === 'masterRun') {
        if (curr.eStop) return curr;
        return { ...curr, masterRun: !curr.masterRun };
      }
      return { ...curr, [toggleKey]: !curr[toggleKey] };
    });
  };

  const handleToggleAutoCycle = () => {
    updateActiveTank((curr) => {
      const nextEnabled = !curr.autoCycleEnabled;
      return {
        ...curr,
        autoCycleEnabled: nextEnabled,
        autoMode: nextEnabled ? true : curr.autoMode,
        masterRun: nextEnabled ? (curr.eStop ? false : true) : curr.masterRun,
        phaseElapsedSec: 0,
      };
    });
  };

  const handleResetSequence = () => {
    updateActiveTank((curr) =>
      resetScadaTankSequence(
        curr,
        'OP_NORMAL',
        `Reset secuencia SCADA/PLC ejecutado en ${curr.tankId}`
      )
    );
  };

  const handleResetCurrentPhase = () => {
    updateActiveTank((curr) =>
      resetScadaTankSequence(
        curr,
        curr.phase,
        `Reinicio de fase ${phaseMeta.shortLabel} en ${curr.tankId}`
      )
    );
  };

  const phaseOffset = (tank.tickCount * 4) % 24;
  const fanAngle = (tank.tickCount * 36) % 360;
  const liquidHeightPx = Math.round((tank.levelPct / 100) * 145);
  const liquidTopY = 278 - liquidHeightPx;
  const roofY =
    tank.phase === 'FASE_II' || tank.phase === 'FASE_III' || tank.phase === 'FASE_V'
      ? 250
      : Math.min(266, Math.max(130, liquidTopY - 6));

  return (
    <div className="min-w-0 space-y-4">
      {/* Fleet Selector Strip (T-23-01 .. T-23-08) + Master ON/OFF + Auto-Cycle & Reset */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          {INSTITUTIONAL_META.tanques.map((tId) => {
            const st = fleet[tId];
            const isSelected = activeTank === tId;
            const meta = SCADA_PHASES.find((p) => p.id === st.phase);
            return (
              <button
                key={tId}
                type="button"
                onClick={() => setActiveTank(tId)}
                className={`flex items-center gap-2.5 rounded-md border px-3 py-1.5 text-left transition-colors ${
                  isSelected
                    ? 'border-sky-700 bg-sky-700 text-white'
                    : 'border-slate-300 bg-slate-50 text-slate-800 hover:border-sky-600'
                }`}
              >
                <span
                  className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                    st.eStop || st.alarmActive
                      ? 'bg-rose-500'
                      : st.masterRun
                        ? 'bg-emerald-400'
                        : 'bg-slate-400'
                  }`}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 font-mono text-xs font-bold tabular-nums">
                    <span>{tId}</span>
                    <span className={isSelected ? 'text-sky-100' : 'text-slate-500'}>
                      · {st.levelPct.toFixed(0)}%
                    </span>
                  </div>
                  <div
                    className={`truncate text-[10px] font-semibold ${
                      isSelected ? 'text-sky-100' : 'text-slate-600'
                    }`}
                  >
                    {meta?.shortLabel} · {st.autoCycleEnabled ? `Auto #${st.cycleCount + 1}` : st.masterRun ? 'ON' : 'OFF'}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Master SCADA ON / OFF / E-STOP / AUTO-CYCLE / RESET */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              updateActiveTank((c) => ({
                ...c,
                eStop: false,
                masterRun: true,
              }))
            }
            disabled={tank.masterRun && !tank.eStop}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-bold transition-colors ${
              tank.masterRun && !tank.eStop
                ? 'border border-emerald-600 bg-emerald-100 text-emerald-950'
                : 'bg-emerald-700 text-white hover:bg-emerald-800'
            }`}
          >
            <Play className="h-3.5 w-3.5" />
            <span>ON</span>
          </button>

          <button
            type="button"
            onClick={() =>
              updateActiveTank((c) => ({
                ...c,
                masterRun: false,
              }))
            }
            disabled={!tank.masterRun}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 transition-colors hover:border-slate-500 hover:bg-slate-100 disabled:opacity-45"
          >
            <Square className="h-3.5 w-3.5 text-slate-700" />
            <span>OFF</span>
          </button>

          <button
            type="button"
            onClick={handleToggleAutoCycle}
            title="Secuencia automática por todas las fases (0 -> VI) con reinicio automático al completar cada ciclo"
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-3 py-1.5 text-xs font-bold transition-colors tabular-nums ${
              tank.autoCycleEnabled
                ? 'border-emerald-700 bg-emerald-700 text-white hover:bg-emerald-800'
                : 'border-indigo-400 bg-indigo-50 text-indigo-950 hover:bg-indigo-100'
            }`}
          >
            <Repeat className={`h-3.5 w-3.5 ${tank.autoCycleEnabled ? 'animate-spin' : ''}`} />
            <span>
              Auto-Ciclo {tank.autoCycleEnabled ? `ON (#${tank.cycleCount + 1})` : 'OFF'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleResetSequence}
            title="Reiniciar secuencia completa a Operación Normal (Fase 0) y limpiar fallas"
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-sky-400 bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-950 transition-colors hover:bg-sky-100"
          >
            <RotateCcw className="h-3.5 w-3.5 text-sky-700" />
            <span>Reset Ciclo</span>
          </button>

          <button
            type="button"
            onClick={() =>
              updateActiveTank((c) => ({
                ...c,
                eStop: !c.eStop,
                masterRun: c.eStop ? c.masterRun : false,
              }))
            }
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-bold transition-colors ${
              tank.eStop
                ? 'border-2 border-rose-800 bg-rose-700 text-white'
                : 'border border-rose-400 bg-rose-50 text-rose-900 hover:bg-rose-100'
            }`}
          >
            <OctagonAlert className="h-3.5 w-3.5" />
            <span>{tank.eStop ? 'Liberar E-STOP' : 'E-STOP'}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              updateActiveTank((c) => ({
                ...c,
                autoMode: !c.autoMode,
              }))
            }
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1.5 text-xs font-bold transition-colors ${
              tank.autoMode
                ? 'border-sky-600 bg-sky-50 text-sky-900'
                : 'border-amber-500 bg-amber-50 text-amber-950'
            }`}
          >
            <Cpu className="h-3.5 w-3.5" />
            <span>{tank.autoMode ? 'PLC AUTO' : 'MANUAL'}</span>
          </button>
        </div>
      </div>

      {/* Phase Sequence Ribbon & Live Auto-Cycle Progress */}
      <div className="rounded-lg border border-slate-200 bg-white p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-xs font-bold text-slate-900">
              {TANK_INFO[activeTank].label} — {phaseMeta.fullTitle}
            </h3>
            <p className="text-[11px] text-slate-600">
              {phaseMeta.norma} · {phaseMeta.description}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700">
              <span>Ciclo/Fase:</span>
              <select
                aria-label="Duración por fase en Auto-Ciclo"
                value={tank.phaseTargetSec}
                onChange={(e) =>
                  updateActiveTank((c) => ({
                    ...c,
                    phaseTargetSec: Number(e.target.value),
                  }))
                }
                className="bg-transparent font-mono font-bold text-sky-800 focus:outline-none"
              >
                <option value={5}>5 s (Rápido)</option>
                <option value={8}>8 s (Estándar)</option>
                <option value={12}>12 s (Detallado)</option>
                <option value={20}>20 s (Lento)</option>
              </select>
            </label>

            <button
              type="button"
              onClick={handleResetCurrentPhase}
              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-sky-600 hover:text-sky-700"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset Fase</span>
            </button>

            <span
              className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-[11px] font-bold ${
                tank.alarmActive
                  ? 'border-rose-400 bg-rose-50 text-rose-900'
                  : tank.masterRun
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                    : 'border-slate-300 bg-slate-50 text-slate-700'
              }`}
            >
              <Activity className="h-3.5 w-3.5" />
              <span>{tank.alarmMessage}</span>
            </span>
          </div>
        </div>

        {/* Phase Stepper Buttons + Auto-Cycle Sequence Progress Bar */}
        <div className="flex flex-wrap gap-1.5">
          {SCADA_PHASES.map((ph, idx) => {
            const active = tank.phase === ph.id;
            const activeIdx = SCADA_PHASES.findIndex((x) => x.id === tank.phase);
            const passedInCycle = tank.autoCycleEnabled && idx < activeIdx;
            return (
              <button
                key={ph.id}
                type="button"
                onClick={() =>
                  updateActiveTank((c) => switchScadaTankPhase(c, ph.id as ScadaPhaseId))
                }
                className={`whitespace-nowrap rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-sky-700 bg-sky-700 text-white'
                    : passedInCycle
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:border-sky-500'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-sky-500 hover:bg-white'
                }`}
              >
                {ph.shortLabel}
              </button>
            );
          })}
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span className="shrink-0 font-bold text-slate-700">
              Progreso {phaseMeta.shortLabel}:
            </span>
            <div className="h-2 min-w-[140px] flex-1 overflow-hidden rounded-full bg-slate-200">
              <div
                className={`h-full transition-all ${
                  tank.alarmActive ? 'bg-rose-600' : 'bg-emerald-600'
                }`}
                style={{ width: `${phaseCompletion.pct}%` }}
              />
            </div>
            <span className="font-mono font-bold text-slate-900">
              {phaseCompletion.pct}% ({tank.phaseElapsedSec.toFixed(1)}s / {tank.phaseTargetSec}s)
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-slate-600">
            <span>Criterio: {phaseCompletion.criterionLabel}</span>
            <span className="font-mono font-bold text-indigo-800">
              Ciclos Completados: {tank.cycleCount}
            </span>
          </div>
        </div>
      </div>

      {/* PARALLEL VIEW: Animated SCADA Tank Drawing (Left) + Live PLC Ladder Diagram (Right) */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* LEFT: Animated SVG SCADA P&ID Schematic + Thermal Alarm Heatmap Overlay */}
        <section className="flex flex-col overflow-hidden rounded-lg border border-slate-300 bg-slate-950 p-3 text-slate-100 xl:col-span-7">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2 text-xs">
            <div className="flex flex-wrap items-center gap-2 font-mono">
              <span className="font-bold text-sky-400">SCADA P&amp;ID · {activeTank}</span>
              <span className="text-slate-600">|</span>
              <span className="text-slate-300">Proceso Animado en Paralelo</span>
              <span className="text-slate-600">|</span>
              <span className="text-emerald-400 tabular-nums">
                TON: {tank.timerAccSec.toFixed(1)} s
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowHeatmapOverlay((v) => !v)}
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded border px-2.5 py-1 font-mono text-[10.5px] font-bold transition-colors ${
                  showHeatmapOverlay
                    ? 'border-amber-500 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
                    : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                }`}
              >
                <Thermometer className="h-3.5 w-3.5" />
                <span>Mapa de Calor: {showHeatmapOverlay ? 'ON' : 'OFF'}</span>
              </button>

              {showHeatmapOverlay && (
                <div className="flex items-center rounded border border-slate-700 bg-slate-900 p-0.5 font-mono text-[10px]">
                  {(
                    [
                      { id: 'ALL', label: 'Todos' },
                      { id: 'PARADA_AUTO', label: 'Paradas' },
                      { id: 'ALARMA', label: 'Alarmas' },
                    ] as Array<{ id: ScadaHeatmapFilterMode; label: string }>
                  ).map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setHeatmapFilterMode(mode.id)}
                      className={`whitespace-nowrap rounded px-2 py-0.5 font-bold transition-colors ${
                        heatmapFilterMode === mode.id
                          ? 'bg-amber-600 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-x-auto">
            <svg
              viewBox="0 0 860 390"
              className="h-auto w-full min-w-[540px] select-none"
              role="img"
              aria-label={`Diagrama SCADA animado de ${activeTank}`}
            >
              <defs>
                <linearGradient id="tankShellGrad" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#334155" />
                  <stop offset="50%" stopColor="#64748b" />
                  <stop offset="100%" stopColor="#1e293b" />
                </linearGradient>
                <linearGradient id="crudeFluid" x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="0%"
                    stopColor={
                      tank.phase === 'FASE_IV' || tank.phase === 'FASE_VI'
                        ? '#0ea5e9'
                        : '#475569'
                    }
                    stopOpacity="0.9"
                  />
                  <stop
                    offset="100%"
                    stopColor={
                      tank.phase === 'FASE_IV' || tank.phase === 'FASE_VI'
                        ? '#0369a1'
                        : '#0f172a'
                    }
                    stopOpacity="0.95"
                  />
                </linearGradient>
                {/* Calibrated thermal radial gradients for historical alarm & shutdown heatmap */}
                <radialGradient id="heatZoneCritical" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#ef4444" stopOpacity="0.68" />
                  <stop offset="48%" stopColor="#f97316" stopOpacity="0.38" />
                  <stop offset="100%" stopColor="#ef4444" stopOpacity="0" />
                </radialGradient>
                <radialGradient id="heatZoneHigh" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#f97316" stopOpacity="0.60" />
                  <stop offset="52%" stopColor="#f59e0b" stopOpacity="0.30" />
                  <stop offset="100%" stopColor="#f97316" stopOpacity="0" />
                </radialGradient>
                <radialGradient id="heatZoneMedium" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.52" />
                  <stop offset="55%" stopColor="#eab308" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
                </radialGradient>
                <radialGradient id="heatZoneLow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#06b6d4" stopOpacity="0.44" />
                  <stop offset="55%" stopColor="#10b981" stopOpacity="0.18" />
                  <stop offset="100%" stopColor="#06b6d4" stopOpacity="0" />
                </radialGradient>
              </defs>

              <rect x="0" y="0" width="860" height="390" fill="#090d16" rx="8" />
              <g stroke="#1e293b" strokeWidth="0.6" opacity="0.55">
                {[60, 120, 180, 240, 300, 360].map((y) => (
                  <line key={`hy-${y}`} x1="12" y1={y} x2="848" y2={y} />
                ))}
                {[120, 240, 360, 480, 600, 720].map((x) => (
                  <line key={`vx-${x}`} x1={x} y1="12" x2={x} y2="378" />
                ))}
              </g>

              <rect x="200" y="280" width="440" height="14" fill="#334155" rx="2" />
              <path d="M 190 294 L 190 262 M 650 294 L 650 262" stroke="#475569" strokeWidth="4" />

              <g>
                <line
                  x1="420"
                  y1="294"
                  x2="420"
                  y2="340"
                  stroke={tank.actuators.workToolOn && tank.phase === 'OP_NORMAL' ? '#38bdf8' : '#475569'}
                  strokeWidth="2"
                  strokeDasharray="4 4"
                  strokeDashoffset={-phaseOffset}
                />
                <rect x="360" y="336" width="120" height="24" rx="4" fill="#0f172a" stroke="#0284c7" />
                <text x="420" y="352" textAnchor="middle" fill="#38bdf8" fontSize="10" fontFamily="monospace" fontWeight="bold">
                  CP-101: {tank.cathodicMv} mV
                </text>
              </g>

              <rect
                x="260"
                y="110"
                width="320"
                height="170"
                fill="#0f172a"
                stroke="#64748b"
                strokeWidth="3"
              />
              {[145, 180, 215, 250].map((cy) => (
                <line key={`course-${cy}`} x1="260" y1={cy} x2="580" y2={cy} stroke="#334155" strokeWidth="1" />
              ))}

              {tank.levelPct > 0.5 && (
                <g>
                  <rect
                    x="262"
                    y={liquidTopY}
                    width="316"
                    height={Math.max(2, 278 - liquidTopY)}
                    fill="url(#crudeFluid)"
                  />
                  <line
                    x1="264"
                    y1={liquidTopY}
                    x2="576"
                    y2={liquidTopY}
                    stroke="#38bdf8"
                    strokeWidth="2"
                    strokeDasharray="10 6"
                    strokeDashoffset={tank.flowGpm > 0 ? -phaseOffset : 0}
                    opacity="0.7"
                  />
                </g>
              )}

              <g>
                <line x1="310" y1={roofY + 12} x2="310" y2="278" stroke="#94a3b8" strokeWidth="2.5" strokeDasharray="3 2" />
                <line x1="530" y1={roofY + 12} x2="530" y2="278" stroke="#94a3b8" strokeWidth="2.5" strokeDasharray="3 2" />
                <rect x="262" y={roofY - 3} width="8" height="16" fill="#f59e0b" />
                <rect x="570" y={roofY - 3} width="8" height="16" fill="#f59e0b" />
                <rect
                  x="270"
                  y={roofY}
                  width="300"
                  height="12"
                  rx="2"
                  fill="url(#tankShellGrad)"
                  stroke="#cbd5e1"
                  strokeWidth="1.5"
                />
                <text x="420" y={roofY + 9} textAnchor="middle" fill="#f8fafc" fontSize="8.5" fontFamily="monospace" fontWeight="bold">
                  TECHO FLOTANTE · {activeTank}
                </text>
              </g>

              <polyline
                points={`420,${roofY + 12} 360,${Math.min(270, (roofY + 270) / 2)} 420,270 578,270`}
                fill="none"
                stroke={tank.phase === 'FASE_IV' && tank.actuators.workToolOn ? '#38bdf8' : '#64748b'}
                strokeWidth="3"
                strokeDasharray={tank.phase === 'FASE_IV' && tank.actuators.workToolOn ? '6 4' : undefined}
                strokeDashoffset={-phaseOffset}
              />

              <line x1="248" y1="112" x2="592" y2="112" stroke={tank.actuators.xv201DelugeOpen ? '#38bdf8' : '#ef4444'} strokeWidth="4" />
              <rect x="250" y="96" width="18" height="14" rx="2" fill="#dc2626" stroke="#fecaca" />
              <rect x="572" y="96" width="18" height="14" rx="2" fill="#dc2626" stroke="#fecaca" />
              {tank.actuators.xv201DelugeOpen && (
                <g stroke="#38bdf8" strokeWidth="2" strokeDasharray="4 6" strokeDashoffset={-phaseOffset * 1.5}>
                  {[272, 310, 350, 390, 450, 490, 530, 568].map((sx) => (
                    <line key={`spray-${sx}`} x1={sx} y1="114" x2={sx} y2="275" opacity="0.85" />
                  ))}
                </g>
              )}

              {tank.phase === 'FASE_II' && tank.actuators.workToolOn && (
                <g>
                  <rect
                    x={280 + ((tank.tickCount * 14) % 240)}
                    y="262"
                    width="34"
                    height="14"
                    rx="2"
                    fill="#10b981"
                    stroke="#ecfdf5"
                  />
                  <line
                    x1={297 + ((tank.tickCount * 14) % 240)}
                    y1="262"
                    x2={297 + ((tank.tickCount * 14) % 240)}
                    y2="145"
                    stroke="#34d399"
                    strokeWidth="1.5"
                    strokeDasharray="3 3"
                  />
                  <text x="420" y="210" textAnchor="middle" fill="#34d399" fontSize="11" fontFamily="monospace" fontWeight="bold">
                    BARRIDO NDT MFL/UT ACTIVO
                  </text>
                </g>
              )}

              {tank.phase === 'FASE_III' && tank.actuators.workToolOn && (
                <g>
                  <circle
                    cx="335"
                    cy="232"
                    r={tank.tickCount % 2 === 0 ? 11 : 6}
                    fill="#fbbf24"
                    opacity={tank.tickCount % 2 === 0 ? 0.9 : 0.45}
                  />
                  <circle cx="335" cy="232" r="4" fill="#ffffff" />
                  <text x="420" y="210" textAnchor="middle" fill="#fcd34d" fontSize="11" fontFamily="monospace" fontWeight="bold">
                    ARCO SOLDADURA 6G ACTIVO (ASME IX)
                  </text>
                </g>
              )}

              {tank.phase === 'FASE_V' && (
                <g>
                  {tank.actuators.dh101DehumidifierOn && (
                    <rect x="275" y="160" width="290" height="80" fill="none" stroke="#38bdf8" strokeWidth="1.5" strokeDasharray="6 6" strokeDashoffset={-phaseOffset} opacity="0.6" />
                  )}
                  <text
                    x="420"
                    y="196"
                    textAnchor="middle"
                    fill={tank.actuators.workToolOn ? '#38bdf8' : '#fb7185'}
                    fontSize="11"
                    fontFamily="monospace"
                    fontWeight="bold"
                  >
                    {tank.actuators.workToolOn
                      ? 'SANDBLAST / AIRLESS HABILITADO'
                      : 'INHIBIDO POR PSICROMETRÍA / LEL'}
                  </text>
                </g>
              )}

              {tank.phase === 'FASE_VI' && tank.actuators.workToolOn && (
                <g>
                  <rect x="370" y="255" width="90" height="20" rx="3" fill="#0284c7" stroke="#e0f2fe" />
                  <text x="415" y="268" textAnchor="middle" fill="#ffffff" fontSize="9.5" fontFamily="monospace" fontWeight="bold">
                    VACUUM {tank.vacuumPsi.toFixed(1)} PSI
                  </text>
                </g>
              )}

              {/* LEFT PIPING: SUCTION / INLET + XV-101 */}
              <g>
                <line x1="30" y1="220" x2="260" y2="220" stroke="#475569" strokeWidth="8" />
                {tank.actuators.xv101InletOpen && (
                  <line
                    x1="30"
                    y1="220"
                    x2="260"
                    y2="220"
                    stroke="#38bdf8"
                    strokeWidth="4"
                    strokeDasharray="10 8"
                    strokeDashoffset={-phaseOffset}
                  />
                )}
                <text x="42" y="206" fill="#94a3b8" fontSize="10" fontFamily="monospace" fontWeight="bold">
                  ENTRADA SUCCIÓN
                </text>
                <g onClick={() => toggleActuatorManual('xv101InletOpen')} className="cursor-pointer">
                  <polygon
                    points="125,208 145,220 125,232"
                    fill={tank.actuators.xv101InletOpen ? '#10b981' : '#ef4444'}
                    stroke="#f8fafc"
                    strokeWidth="1.2"
                  />
                  <polygon
                    points="165,208 145,220 165,232"
                    fill={tank.actuators.xv101InletOpen ? '#10b981' : '#ef4444'}
                    stroke="#f8fafc"
                    strokeWidth="1.2"
                  />
                  <rect
                    x="133"
                    y="182"
                    width="24"
                    height="16"
                    rx="3"
                    fill={tank.actuators.xv101InletOpen ? '#065f46' : '#7f1d1d'}
                    stroke="#cbd5e1"
                  />
                  <text x="145" y="193" textAnchor="middle" fill="#ffffff" fontSize="9" fontFamily="monospace" fontWeight="bold">
                    XV
                  </text>
                  <text x="145" y="248" textAnchor="middle" fill="#e2e8f0" fontSize="10" fontFamily="monospace" fontWeight="bold">
                    XV-101 ({tank.actuators.xv101InletOpen ? 'OPEN' : 'SHUT'})
                  </text>
                </g>
              </g>

              {/* TOP VENTURI BLOWER BL-101 */}
              <g onClick={() => toggleActuatorManual('bl101VenturiOn')} className="cursor-pointer">
                <line x1="420" y1="52" x2="420" y2="110" stroke="#475569" strokeWidth="8" />
                {tank.actuators.bl101VenturiOn && (
                  <line
                    x1="420"
                    y1="110"
                    x2="420"
                    y2="14"
                    stroke="#38bdf8"
                    strokeWidth="3.5"
                    strokeDasharray="8 6"
                    strokeDashoffset={phaseOffset}
                  />
                )}
                <circle
                  cx="420"
                  cy="54"
                  r="19"
                  fill={tank.actuators.bl101VenturiOn ? '#0369a1' : '#1e293b'}
                  stroke="#cbd5e1"
                  strokeWidth="2"
                />
                <g transform={`translate(420 54) rotate(${tank.actuators.bl101VenturiOn ? fanAngle : 0})`}>
                  <line x1="-12" y1="0" x2="12" y2="0" stroke="#e0f2fe" strokeWidth="3" />
                  <line x1="0" y1="-12" x2="0" y2="12" stroke="#e0f2fe" strokeWidth="3" />
                </g>
                <text x="450" y="48" fill="#f8fafc" fontSize="10" fontFamily="monospace" fontWeight="bold">
                  BL-101 VENTURI
                </text>
                <text
                  x="450"
                  y="62"
                  fill={tank.actuators.bl101VenturiOn ? '#34d399' : '#94a3b8'}
                  fontSize="10"
                  fontFamily="monospace"
                  fontWeight="bold"
                >
                  {tank.actuators.bl101VenturiOn ? 'RUN (>=10 ACH)' : 'OFF'}
                </text>
              </g>

              {/* RIGHT UPPER SCI DELUGE PIPE & PUMP P-201 / XV-201 */}
              <g>
                <polyline points="592,112 730,112 730,65 820,65" fill="none" stroke="#991b1b" strokeWidth="6" />
                {tank.actuators.p201SciPumpOn && (
                  <polyline
                    points="820,65 730,65 730,112 592,112"
                    fill="none"
                    stroke="#38bdf8"
                    strokeWidth="3"
                    strokeDasharray="8 6"
                    strokeDashoffset={-phaseOffset}
                  />
                )}
                <g onClick={() => toggleActuatorManual('xv201DelugeOpen')} className="cursor-pointer">
                  <circle cx="655" cy="112" r="13" fill={tank.actuators.xv201DelugeOpen ? '#059669' : '#7f1d1d'} stroke="#fecaca" strokeWidth="1.5" />
                  <text x="655" y="116" textAnchor="middle" fill="#fff" fontSize="8.5" fontFamily="monospace" fontWeight="bold">XV</text>
                  <text x="655" y="136" textAnchor="middle" fill="#fca5a5" fontSize="9.5" fontFamily="monospace" fontWeight="bold">
                    XV-201 SCI
                  </text>
                </g>
                <g onClick={() => toggleActuatorManual('p201SciPumpOn')} className="cursor-pointer">
                  <circle cx="755" cy="65" r="16" fill={tank.actuators.p201SciPumpOn ? '#0284c7' : '#1e293b'} stroke="#fca5a5" strokeWidth="2" />
                  <g transform={`translate(755 65) rotate(${tank.actuators.p201SciPumpOn ? fanAngle : 0})`}>
                    <line x1="-9" y1="0" x2="9" y2="0" stroke="#fff" strokeWidth="2.5" />
                    <line x1="0" y1="-9" x2="0" y2="9" stroke="#fff" strokeWidth="2.5" />
                  </g>
                  <text x="755" y="39" textAnchor="middle" fill="#fecaca" fontSize="10" fontFamily="monospace" fontWeight="bold">
                    P-201 SCI
                  </text>
                </g>
              </g>

              {/* RIGHT LOWER DISCHARGE PIPE: P-101 + XV-102 + AODD P-102 */}
              <g>
                <line x1="580" y1="242" x2="835" y2="242" stroke="#475569" strokeWidth="8" />
                {(tank.actuators.p101MainPumpOn || tank.actuators.p102DrainPumpOn) && (
                  <line
                    x1="580"
                    y1="242"
                    x2="835"
                    y2="242"
                    stroke="#10b981"
                    strokeWidth="4"
                    strokeDasharray="10 8"
                    strokeDashoffset={-phaseOffset}
                  />
                )}
                <g onClick={() => toggleActuatorManual('p101MainPumpOn')} className="cursor-pointer">
                  <circle cx="655" cy="242" r="18" fill={tank.actuators.p101MainPumpOn ? '#059669' : '#1e293b'} stroke="#cbd5e1" strokeWidth="2" />
                  <g transform={`translate(655 242) rotate(${tank.actuators.p101MainPumpOn ? fanAngle : 0})`}>
                    <line x1="-11" y1="0" x2="11" y2="0" stroke="#ecfdf5" strokeWidth="2.8" />
                    <line x1="0" y1="-11" x2="0" y2="11" stroke="#ecfdf5" strokeWidth="2.8" />
                  </g>
                  <text x="655" y="216" textAnchor="middle" fill="#f8fafc" fontSize="10" fontFamily="monospace" fontWeight="bold">
                    P-101
                  </text>
                  <text x="655" y="274" textAnchor="middle" fill={tank.actuators.p101MainPumpOn ? '#34d399' : '#94a3b8'} fontSize="9.5" fontFamily="monospace" fontWeight="bold">
                    {tank.actuators.p101MainPumpOn ? 'RUN' : 'OFF'}
                  </text>
                </g>

                <g onClick={() => toggleActuatorManual('xv102OutletOpen')} className="cursor-pointer">
                  <polygon points="732,230 750,242 732,254" fill={tank.actuators.xv102OutletOpen ? '#10b981' : '#ef4444'} stroke="#f8fafc" strokeWidth="1.2" />
                  <polygon points="768,230 750,242 768,254" fill={tank.actuators.xv102OutletOpen ? '#10b981' : '#ef4444'} stroke="#f8fafc" strokeWidth="1.2" />
                  <text x="750" y="274" textAnchor="middle" fill="#e2e8f0" fontSize="9.5" fontFamily="monospace" fontWeight="bold">
                    XV-102
                  </text>
                </g>

                <polyline points="580,270 615,270 615,318 740,318" fill="none" stroke="#475569" strokeWidth="5" />
                {tank.actuators.p102DrainPumpOn && (
                  <polyline
                    points="580,270 615,270 615,318 740,318"
                    fill="none"
                    stroke="#f59e0b"
                    strokeWidth="2.5"
                    strokeDasharray="8 6"
                    strokeDashoffset={-phaseOffset}
                  />
                )}
                <g onClick={() => toggleActuatorManual('p102DrainPumpOn')} className="cursor-pointer">
                  <rect
                    x="650"
                    y="304"
                    width="56"
                    height="26"
                    rx="4"
                    fill={tank.actuators.p102DrainPumpOn ? '#d97706' : '#1e293b'}
                    stroke="#fbbf24"
                  />
                  <text x="678" y="320" textAnchor="middle" fill="#fff" fontSize="9.5" fontFamily="monospace" fontWeight="bold">
                    P-102 AODD
                  </text>
                </g>
              </g>

              {/* LIVE ISA-5.1 INSTRUMENT BUBBLES */}
              <g>
                <rect x="278" y="26" width="108" height="44" rx="5" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.5" />
                <text x="332" y="42" textAnchor="middle" fill="#38bdf8" fontSize="10" fontFamily="monospace" fontWeight="bold">
                  LT-101 NIVEL
                </text>
                <text x="332" y="60" textAnchor="middle" fill="#ffffff" fontSize="13" fontFamily="monospace" fontWeight="bold">
                  {tank.levelPct.toFixed(1)}%
                </text>
              </g>

              <g>
                <rect
                  x="16"
                  y="26"
                  width="168"
                  height="52"
                  rx="5"
                  fill="#0f172a"
                  stroke={tank.lelPct >= 1.0 && tank.phase !== 'OP_NORMAL' ? '#f43f5e' : '#10b981'}
                  strokeWidth="1.5"
                />
                <text x="100" y="43" textAnchor="middle" fill="#94a3b8" fontSize="10" fontFamily="monospace" fontWeight="bold">
                  AT-101/102 ATMÓSFERA
                </text>
                <text
                  x="100"
                  y="62"
                  textAnchor="middle"
                  fill={tank.lelPct >= 1.0 && tank.phase !== 'OP_NORMAL' ? '#fb7185' : '#34d399'}
                  fontSize="12"
                  fontFamily="monospace"
                  fontWeight="bold"
                >
                  LEL {tank.lelPct.toFixed(1)}% · O₂ {tank.o2Pct.toFixed(1)}%
                </text>
              </g>

              <g>
                <rect
                  x="16"
                  y="92"
                  width="168"
                  height="50"
                  rx="5"
                  fill="#0f172a"
                  stroke={tank.phase === 'FASE_V' && (tank.humidityPct >= tank.spHumidityMaxPct || tank.dewPointDeltaC < 3) ? '#f59e0b' : '#334155'}
                  strokeWidth="1.5"
                />
                <text x="100" y="108" textAnchor="middle" fill="#94a3b8" fontSize="9.5" fontFamily="monospace" fontWeight="bold">
                  MT-101 PSICROMETRÍA
                </text>
                <text x="100" y="127" textAnchor="middle" fill="#e2e8f0" fontSize="11.5" fontFamily="monospace" fontWeight="bold">
                  HR {tank.humidityPct.toFixed(0)}% · ΔT +{tank.dewPointDeltaC.toFixed(1)}°C
                </text>
              </g>

              <g>
                <rect x="615" y="150" width="225" height="48" rx="5" fill="#0f172a" stroke="#0284c7" strokeWidth="1.5" />
                <text x="727" y="166" textAnchor="middle" fill="#38bdf8" fontSize="9.5" fontFamily="monospace" fontWeight="bold">
                  PT-103/104 · FT-101 · VT-101
                </text>
                <text x="727" y="185" textAnchor="middle" fill="#ffffff" fontSize="11.5" fontFamily="monospace" fontWeight="bold">
                  {tank.pressurePsi.toFixed(1)} PSI · {tank.flowGpm} GPM · {tank.vibrationMmS.toFixed(1)}mm/s
                </text>
              </g>

              {/* HISTORICAL ALARM & AUTO-SHUTDOWN HEATMAP OVERLAY (localStorage) */}
              {showHeatmapOverlay && (
                <g aria-label="Mapa de calor histórico de alarmas y paradas automáticas">
                  {heatmapStats.zones.map((item) => {
                    if (item.filteredCount === 0) return null;
                    const gradId =
                      item.intensity >= 0.78
                        ? 'url(#heatZoneCritical)'
                        : item.intensity >= 0.52
                          ? 'url(#heatZoneHigh)'
                          : item.intensity >= 0.30
                            ? 'url(#heatZoneMedium)'
                            : 'url(#heatZoneLow)';
                    const strokeColor =
                      item.intensity >= 0.78
                        ? '#f87171'
                        : item.intensity >= 0.52
                          ? '#fb923c'
                          : item.intensity >= 0.30
                            ? '#fbbf24'
                            : '#22d3ee';
                    const isSelected = inspectedZoneStats?.zone.id === item.zone.id;
                    const scale = 0.85 + item.intensity * 0.25;

                    return (
                      <g key={item.zone.id}>
                        <ellipse
                          cx={item.zone.cx}
                          cy={item.zone.cy}
                          rx={item.zone.rx * scale}
                          ry={item.zone.ry * scale}
                          fill={gradId}
                          pointerEvents="none"
                        />
                        <ellipse
                          cx={item.zone.cx}
                          cy={item.zone.cy}
                          rx={item.zone.rx * 0.72}
                          ry={item.zone.ry * 0.72}
                          fill="none"
                          stroke={strokeColor}
                          strokeWidth={isSelected ? 1.8 : 1}
                          strokeDasharray={isSelected ? '5 3' : '3 4'}
                          opacity={isSelected ? 0.95 : 0.6}
                          pointerEvents="none"
                        />
                        <g
                          transform={`translate(${item.zone.badgeX}, ${item.zone.badgeY})`}
                          onClick={() =>
                            setSelectedHeatmapZone((curr) =>
                              curr === item.zone.id ? null : item.zone.id
                            )
                          }
                          className="cursor-pointer"
                        >
                          <rect
                            x="0"
                            y="0"
                            width="74"
                            height="19"
                            rx="4"
                            fill="#090d16"
                            fillOpacity="0.92"
                            stroke={strokeColor}
                            strokeWidth={isSelected ? '1.8' : '1.2'}
                          />
                          <text
                            x="37"
                            y="13"
                            textAnchor="middle"
                            fill="#f8fafc"
                            fontSize="9"
                            fontFamily="monospace"
                            fontWeight="bold"
                          >
                            {item.filteredCount} EV · {item.autoStopCount}P
                          </text>
                        </g>
                      </g>
                    );
                  })}
                </g>
              )}
            </svg>
          </div>

          {/* Thermal Scale Legend & localStorage Alarm Breakdown Strip */}
          <div className="mt-2.5 space-y-2 rounded-md border border-slate-800 bg-slate-900/90 p-2.5 text-[11px]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono font-bold text-amber-300">
                  Frecuencia Histórica ({activeTank}):
                </span>
                <div className="flex items-center gap-1 font-mono text-[10px] text-slate-300">
                  <span>0</span>
                  <span className="h-2.5 w-4 rounded-sm bg-cyan-500/80" title="Baja" />
                  <span className="h-2.5 w-4 rounded-sm bg-amber-400/90" title="Media" />
                  <span className="h-2.5 w-4 rounded-sm bg-orange-500" title="Alta" />
                  <span className="h-2.5 w-4 rounded-sm bg-rose-500" title="Crítica" />
                  <span>Crítica</span>
                </div>
                <span className="text-slate-600">|</span>
                <span className="font-mono text-slate-200 tabular-nums">
                  {heatmapStats.totalEvents} eventos · {heatmapStats.totalAutoStops} paradas auto ·{' '}
                  {heatmapStats.totalAlarms} alarmas
                </span>
              </div>

              <div className="flex items-center gap-2">
                {heatmapStats.totalEvents === 0 ? (
                  <span className="font-mono text-[10px] font-semibold text-slate-400">
                    0 eventos · Monitoreo activo desde 0
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={handleClearTankHeatmapHistory}
                    className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-300 hover:border-rose-500 hover:text-rose-300"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>Limpiar Historial</span>
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {heatmapStats.zones.map((item) => {
                const isSelected = inspectedZoneStats?.zone.id === item.zone.id;
                const badgeColor =
                  item.filteredCount === 0
                    ? 'text-slate-500'
                    : item.intensity >= 0.78
                      ? 'text-rose-400'
                      : item.intensity >= 0.52
                        ? 'text-orange-400'
                        : item.intensity >= 0.30
                          ? 'text-amber-300'
                          : 'text-cyan-300';
                return (
                  <button
                    key={item.zone.id}
                    type="button"
                    onClick={() =>
                      setSelectedHeatmapZone((curr) =>
                        curr === item.zone.id ? null : item.zone.id
                      )
                    }
                    className={`flex flex-col rounded border px-2 py-1 text-left transition-colors ${
                      isSelected
                        ? 'border-amber-500 bg-slate-800'
                        : 'border-slate-800 bg-slate-950/70 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate font-semibold text-slate-200">
                        {item.zone.shortLabel}
                      </span>
                      <span className={`font-mono font-bold tabular-nums ${badgeColor}`}>
                        {item.filteredCount}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center justify-between font-mono text-[9.5px] text-slate-400 tabular-nums">
                      <span>{item.autoStopCount} paradas</span>
                      <span>{item.alarmCount} alm</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {inspectedZoneStats && inspectedZoneStats.lastEvent && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-800 bg-slate-950/90 px-2.5 py-1.5 text-[10.5px]">
                <div className="min-w-0 flex-1">
                  <span className="font-mono font-bold text-amber-300">
                    Zona: {inspectedZoneStats.zone.label}
                  </span>
                  <div className="truncate text-slate-300">
                    Último evento ({inspectedZoneStats.lastEvent.tag}):{' '}
                    {inspectedZoneStats.lastEvent.message}
                  </div>
                </div>
                <div className="shrink-0 text-right font-mono text-[10px] text-slate-400 tabular-nums">
                  <div>
                    {inspectedZoneStats.lastEvent.kind === 'PARADA_AUTO'
                      ? 'PARADA AUTO'
                      : 'ALARMA'}{' '}
                    · {inspectedZoneStats.lastEvent.phase}
                  </div>
                  <div>
                    {new Date(inspectedZoneStats.lastEvent.timestamp).toLocaleTimeString('es-VE', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* RIGHT IN PARALLEL: Live PLC Ladder Logic Diagram (IEC 61131-3) */}
        <section className="flex flex-col rounded-lg border border-slate-200 bg-white xl:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-emerald-700" />
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-900">
                  Diagrama Ladder PLC (Paralelo) — {phaseMeta.shortLabel}
                </h4>
                <p className="text-[10.5px] text-slate-500">
                  Sincronizado en tiempo real con el proceso ({plcSnapshot.rungs.length} escalones)
                </p>
              </div>
            </div>
            <span className="font-mono text-[10px] font-bold text-emerald-700">
              {tank.masterRun && !tank.eStop ? 'PLC RUN' : 'PLC STOP'}
            </span>
          </div>

          <div className="max-h-[410px] flex-1 divide-y divide-slate-200 overflow-y-auto p-3">
            {plcSnapshot.rungs.map((rung) => {
              const railColor = rung.coil.energized ? 'bg-emerald-600' : 'bg-slate-300';
              return (
                <div key={rung.rungNumber} className="py-2.5 first:pt-0 last:pb-0">
                  <div className="mb-1.5 flex items-baseline justify-between gap-2">
                    <div className="min-w-0 truncate">
                      <span className="mr-1.5 font-mono text-[10px] font-bold text-sky-700">
                        NET {rung.rungNumber}
                      </span>
                      <span className="text-[11px] font-bold text-slate-900">{rung.title}</span>
                    </div>
                  </div>

                  <div className="overflow-x-auto rounded border border-slate-200 bg-slate-50/70 px-2.5 py-2">
                    <div className="flex min-w-[390px] items-center">
                      {/* L+ 24VDC Rail */}
                      <div className="flex flex-col items-center pr-1.5">
                        <span className="font-mono text-[8.5px] font-bold text-emerald-700">L+</span>
                        <div className="h-9 w-1 bg-emerald-600" />
                      </div>

                      {/* Contacts */}
                      <div className="flex flex-1 items-center">
                        {rung.contacts.map((contact, idx) => (
                          <div key={contact.id} className="flex items-center">
                            <div className="flex flex-col items-center">
                              <LadderNodeBox node={contact} />
                              {idx === 0 && rung.parallelSealIn && (
                                <div className="mt-1 flex items-center border-t border-dashed border-slate-300 pt-1">
                                  <LadderNodeBox node={rung.parallelSealIn} />
                                </div>
                              )}
                            </div>
                            <div
                              className={`h-0.5 min-w-[8px] flex-1 ${
                                contact.closed ? 'bg-emerald-600' : 'bg-slate-300'
                              }`}
                            />
                          </div>
                        ))}
                        <div className={`h-0.5 min-w-[10px] flex-1 ${railColor}`} />
                      </div>

                      {/* Coil */}
                      <div className="flex shrink-0 items-center gap-1.5 pl-1">
                        <div className={`h-0.5 w-2.5 ${railColor}`} />
                        <div className="flex flex-col items-center">
                          <span className="font-mono text-[9.5px] font-bold text-slate-700">
                            {rung.coil.address}
                          </span>
                          <div
                            className={`flex h-7 min-w-[46px] items-center justify-center rounded-full border-2 px-1.5 font-mono text-[10px] font-bold ${
                              rung.coil.energized
                                ? 'border-emerald-600 bg-emerald-100 text-emerald-950'
                                : 'border-slate-400 bg-white text-slate-600'
                            }`}
                          >
                            {rung.coil.coilType === 'OTL' ? '( L )' : '(   )'}
                          </div>
                          <span
                            className={`font-mono text-[9.5px] font-bold ${
                              rung.coil.energized ? 'text-emerald-700' : 'text-slate-500'
                            }`}
                          >
                            {rung.coil.tag}
                          </span>
                        </div>
                        <div className={`h-0.5 w-2 ${railColor}`} />
                      </div>

                      {/* COM Rail */}
                      <div className="flex flex-col items-center pl-1">
                        <span className="font-mono text-[8.5px] font-bold text-slate-500">COM</span>
                        <div className="h-9 w-1 bg-slate-500" />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Bottom Row: Operator Controls & Setpoints (Left) + PLC I/O & Trends (Right) */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Operator Controls, Actuators & Setpoints */}
        <section className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4 xl:col-span-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-800">
                <Sliders className="h-4 w-4 text-sky-700" />
                <span>Consola SCADA · Variables y Actuadores ON / OFF</span>
              </div>
              <span className="font-mono text-[11px] font-bold text-sky-700">{activeTank}</span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded border border-slate-200 bg-slate-50 px-2 py-1.5">
                <div className="text-[10px] font-semibold text-slate-500">LT-101 Nivel</div>
                <div className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                  {tank.levelPct.toFixed(1)}%
                </div>
              </div>
              <div className="rounded border border-slate-200 bg-slate-50 px-2 py-1.5">
                <div className="text-[10px] font-semibold text-slate-500">FT-101 Caudal</div>
                <div className="font-mono text-sm font-bold text-sky-800 tabular-nums">
                  {tank.flowGpm} GPM
                </div>
              </div>
              <div className="rounded border border-slate-200 bg-slate-50 px-2 py-1.5">
                <div className="text-[10px] font-semibold text-slate-500">PT Presión</div>
                <div className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                  {tank.pressurePsi.toFixed(1)} PSI
                </div>
              </div>
              <div className="rounded border border-slate-200 bg-slate-50 px-2 py-1.5">
                <div className="text-[10px] font-semibold text-slate-500">AT-101 LEL</div>
                <div
                  className={`font-mono text-sm font-bold tabular-nums ${
                    tank.lelPct >= 1.0 && tank.phase !== 'OP_NORMAL'
                      ? 'text-rose-700'
                      : 'text-emerald-700'
                  }`}
                >
                  {tank.lelPct.toFixed(1)}%
                </div>
              </div>
              <div className="rounded border border-slate-200 bg-slate-50 px-2 py-1.5">
                <div className="text-[10px] font-semibold text-slate-500">TT-102 Temp.</div>
                <div className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                  {tank.tempC.toFixed(1)} °C
                </div>
              </div>
              <div className="rounded border border-slate-200 bg-slate-50 px-2 py-1.5">
                <div className="text-[10px] font-semibold text-slate-500">VT-101 Vib.</div>
                <div
                  className={`font-mono text-sm font-bold tabular-nums ${
                    tank.vibrationMmS >= 4.5 ? 'text-rose-700' : 'text-slate-900'
                  }`}
                >
                  {tank.vibrationMmS.toFixed(1)} mm/s
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {(
                [
                  { key: 'xv101InletOpen', label: 'XV-101 Entr.' },
                  { key: 'xv102OutletOpen', label: 'XV-102 Sal.' },
                  { key: 'p101MainPumpOn', label: 'P-101 Bomba' },
                  { key: 'p102DrainPumpOn', label: 'P-102 AODD' },
                  { key: 'bl101VenturiOn', label: 'BL-101 Vent.' },
                  { key: 'p201SciPumpOn', label: 'P-201 SCI' },
                  { key: 'xv201DelugeOpen', label: 'XV-201 Diluv.' },
                  { key: 'dh101DehumidifierOn', label: 'DH-101 Desh.' },
                  { key: 'workToolOn', label: 'Herr. Fase' },
                ] as Array<{ key: keyof ScadaActuators; label: string }>
              ).map((item) => {
                const isOn = tank.actuators[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => toggleActuatorManual(item.key)}
                    className={`flex items-center justify-between gap-1 rounded border px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                      isOn
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-950'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-400'
                    }`}
                  >
                    <span className="truncate">{item.label}</span>
                    <span className="inline-flex items-center gap-0.5 font-mono text-[10px] font-bold">
                      <Power className="h-2.5 w-2.5" />
                      {isOn ? 'ON' : 'OFF'}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Setpoints */}
            <div className="grid grid-cols-1 gap-2 rounded-md border border-slate-200 bg-slate-50/70 p-2.5 sm:grid-cols-3">
              <label className="block text-[11px]">
                <div className="flex justify-between font-semibold text-slate-700 tabular-nums">
                  <span>SP Nivel</span>
                  <span className="font-mono text-sky-800">{tank.spLevelPct}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={95}
                  value={tank.spLevelPct}
                  onChange={(e) =>
                    updateActiveTank((c) => ({ ...c, spLevelPct: Number(e.target.value) }))
                  }
                  className="mt-0.5 w-full accent-sky-700"
                />
              </label>

              <label className="block text-[11px]">
                <div className="flex justify-between font-semibold text-slate-700 tabular-nums">
                  <span>SP Caudal</span>
                  <span className="font-mono text-sky-800">{tank.spFlowGpm}</span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={800}
                  step={10}
                  value={tank.spFlowGpm}
                  onChange={(e) =>
                    updateActiveTank((c) => ({ ...c, spFlowGpm: Number(e.target.value) }))
                  }
                  className="mt-0.5 w-full accent-sky-700"
                />
              </label>

              <label className="block text-[11px]">
                <div className="flex justify-between font-semibold text-slate-700 tabular-nums">
                  <span>SP Presión</span>
                  <span className="font-mono text-sky-800">{tank.spPressurePsi}</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={160}
                  step={5}
                  value={tank.spPressurePsi}
                  onChange={(e) =>
                    updateActiveTank((c) => ({ ...c, spPressurePsi: Number(e.target.value) }))
                  }
                  className="mt-0.5 w-full accent-sky-700"
                />
              </label>
            </div>
          </div>

          {/* Safety Interlock Tests */}
          <div className="border-t border-slate-200 pt-2">
            <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold uppercase tracking-wide text-slate-600">
              <span>Pruebas de Fallas / Interlocks</span>
              <button
                type="button"
                onClick={() =>
                  updateActiveTank((c) => ({
                    ...c,
                    faultLelSpike: false,
                    faultHighHumidity: false,
                    faultHighVib: false,
                    eStop: false,
                    lelPct: 0,
                    humidityPct: 62,
                    dewPointDeltaC: 5.5,
                  }))
                }
                className="inline-flex items-center gap-1 font-semibold text-sky-700 hover:underline"
              >
                <RotateCcw className="h-3 w-3" />
                Limpiar Fallas
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() =>
                  updateActiveTank((c) => ({ ...c, faultLelSpike: !c.faultLelSpike }))
                }
                className={`rounded border px-2 py-1 text-[10px] font-bold transition-colors ${
                  tank.faultLelSpike
                    ? 'border-rose-600 bg-rose-100 text-rose-900'
                    : 'border-slate-300 bg-white text-slate-700 hover:border-rose-400'
                }`}
              >
                <Flame className="mx-auto mb-0.5 h-3 w-3 text-rose-600" />
                Fuga LEL
              </button>
              <button
                type="button"
                onClick={() =>
                  updateActiveTank((c) => ({ ...c, faultHighHumidity: !c.faultHighHumidity }))
                }
                className={`rounded border px-2 py-1 text-[10px] font-bold transition-colors ${
                  tank.faultHighHumidity
                    ? 'border-amber-600 bg-amber-100 text-amber-950'
                    : 'border-slate-300 bg-white text-slate-700 hover:border-amber-400'
                }`}
              >
                <Wind className="mx-auto mb-0.5 h-3 w-3 text-amber-700" />
                HR &gt; 85%
              </button>
              <button
                type="button"
                onClick={() =>
                  updateActiveTank((c) => ({ ...c, faultHighVib: !c.faultHighVib }))
                }
                className={`rounded border px-2 py-1 text-[10px] font-bold transition-colors ${
                  tank.faultHighVib
                    ? 'border-rose-600 bg-rose-100 text-rose-900'
                    : 'border-slate-300 bg-white text-slate-700 hover:border-rose-400'
                }`}
              >
                <ShieldAlert className="mx-auto mb-0.5 h-3 w-3 text-orange-600" />
                Alta Vib.
              </button>
            </div>
          </div>
        </section>

        {/* Right: PLC I/O Mapping Table & Real-Time Trends */}
        <section className="rounded-lg border border-slate-200 bg-white xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-900">
                Tabla de Entradas / Salidas PLC &amp; Tendencias ({activeTank})
              </h4>
              <p className="text-[11px] text-slate-500">
                Conmute entradas digitales I0.x directamente o supervise el histórico del lazo
              </p>
            </div>

            <div className="flex rounded-md border border-slate-300 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => setBottomPanelTab('io')}
                className={`whitespace-nowrap rounded px-3 py-1 text-xs font-semibold transition-colors ${
                  bottomPanelTab === 'io'
                    ? 'bg-sky-700 text-white'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                Entradas / Salidas ({plcSnapshot.ioTable.length})
              </button>
              <button
                type="button"
                onClick={() => setBottomPanelTab('trends')}
                className={`whitespace-nowrap rounded px-3 py-1 text-xs font-semibold transition-colors ${
                  bottomPanelTab === 'trends'
                    ? 'bg-sky-700 text-white'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                Tendencia Tiempo Real
              </button>
            </div>
          </div>

          {bottomPanelTab === 'io' ? (
            <div className="max-h-[340px] overflow-auto">
              <table className="w-full min-w-[580px] border-collapse text-left text-xs">
                <thead className="sticky top-0 bg-slate-50">
                  <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    <th className="px-3 py-2">Dir.</th>
                    <th className="px-3 py-2">Tipo</th>
                    <th className="px-3 py-2">Tag</th>
                    <th className="px-3 py-2">Descripción</th>
                    <th className="px-3 py-2">Valor Vivo</th>
                    <th className="px-3 py-2 text-right">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {plcSnapshot.ioTable.map((io) => (
                    <tr key={`${io.address}-${io.tag}`} className="hover:bg-slate-50/70">
                      <td className="whitespace-nowrap px-3 py-2 font-mono font-bold text-sky-800">
                        {io.address}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 font-mono text-[11px] font-semibold text-slate-600">
                        {io.type}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 font-mono font-bold text-slate-900">
                        {io.tag}
                      </td>
                      <td className="px-3 py-2 text-slate-700">{io.description}</td>
                      <td className="whitespace-nowrap px-3 py-2 font-mono font-bold tabular-nums">
                        <span
                          className={
                            io.type === 'AI'
                              ? 'text-sky-800'
                              : io.stateBool
                                ? 'text-emerald-700'
                                : 'text-slate-500'
                          }
                        >
                          {io.valueLabel}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-right">
                        {io.toggleKey ? (
                          <button
                            type="button"
                            onClick={() => handleToggleIoInput(io.toggleKey)}
                            className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-800 hover:border-sky-600 hover:text-sky-700"
                          >
                            Conmutar
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">Auto</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 font-bold text-slate-800">
                  <Gauge className="h-4 w-4 text-sky-700" />
                  <span>Histórico en Tiempo Real (Últimos 40 ciclos · {activeTank})</span>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold tabular-nums">
                  <span className="text-sky-700">● Nivel LT-101 ({tank.levelPct.toFixed(1)}%)</span>
                  <span className="text-emerald-700">● Presión ({tank.pressurePsi.toFixed(1)} PSI)</span>
                  <span className="text-rose-700">● LEL x20 ({tank.lelPct.toFixed(1)}%)</span>
                </div>
              </div>

              {(() => {
                const pts = tank.history;
                const width = 680;
                const height = 180;
                const toPoints = (getter: (p: (typeof pts)[number]) => number, maxVal: number) =>
                  pts
                    .map((p, idx) => {
                      const x = pts.length > 1 ? (idx / (pts.length - 1)) * (width - 20) + 10 : 10;
                      const clamped = Math.max(0, Math.min(maxVal, getter(p)));
                      const y = height - 12 - (clamped / maxVal) * (height - 24);
                      return `${x.toFixed(1)},${y.toFixed(1)}`;
                    })
                    .join(' ');

                return (
                  <div className="overflow-x-auto rounded border border-slate-200 bg-slate-50 p-2">
                    <svg viewBox={`0 0 ${width} ${height}`} className="h-52 w-full min-w-[460px]">
                      <line x1="10" y1={height - 12} x2={width - 10} y2={height - 12} stroke="#cbd5e1" />
                      <line x1="10" y1={height / 2} x2={width - 10} y2={height / 2} stroke="#e2e8f0" strokeDasharray="4 4" />
                      <polyline
                        fill="none"
                        stroke="#0369a1"
                        strokeWidth="2.5"
                        points={toPoints((p) => p.level, 100)}
                      />
                      <polyline
                        fill="none"
                        stroke="#059669"
                        strokeWidth="2"
                        points={toPoints((p) => p.pressure, 160)}
                      />
                      <polyline
                        fill="none"
                        stroke="#e11d48"
                        strokeWidth="2"
                        points={toPoints((p) => p.lel, 100)}
                      />
                    </svg>
                  </div>
                );
              })()}
            </div>
          )}
        </section>
      </div>

      {/* Telemetría y Enclavamientos MM-MANT-API-001 */}
      <section className="rounded-lg border border-indigo-200 bg-indigo-50/40 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-900">
            Telemetría y Enclavamientos MM-MANT-API-001 ({activeTank})
          </div>
          <div className="font-mono text-[10px] font-semibold text-indigo-700">
            INS-01 / INS-02 / ELE-01 / HID-01 / MPD-01 / SIAHO Sec. 5
          </div>
        </div>
        <div className="mt-2 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded border border-slate-200 bg-white px-2.5 py-1.5">
            <div className="text-[10px] font-bold uppercase text-slate-500">ATG / LAHH (API 2350)</div>
            <div
              className={`mt-0.5 font-mono text-xs font-bold tabular-nums ${
                tank.levelPct >= 90 ? 'text-rose-700' : 'text-emerald-700'
              }`}
            >
              {tank.levelPct.toFixed(1)}% · {tank.levelPct >= 90 ? 'DISPARO LAHH' : '±3 mm OK'}
            </div>
          </div>

          <div className="rounded border border-slate-200 bg-white px-2.5 py-1.5">
            <div className="text-[10px] font-bold uppercase text-slate-500">Vibración (ISO 10816-3)</div>
            <div
              className={`mt-0.5 font-mono text-xs font-bold tabular-nums ${
                tank.vibrationMmS > 7.1
                  ? 'text-rose-700'
                  : tank.vibrationMmS > 4.5
                    ? 'text-amber-700'
                    : 'text-emerald-700'
              }`}
            >
              {tank.vibrationMmS.toFixed(2)} mm/s ·{' '}
              {tank.vibrationMmS > 7.1 ? 'PARADA >7.1' : tank.vibrationMmS > 4.5 ? 'ALERTA >4.5' : 'NORMAL'}
            </div>
          </div>

          <div className="rounded border border-slate-200 bg-white px-2.5 py-1.5">
            <div className="text-[10px] font-bold uppercase text-slate-500">Catódica (NACE SP0169)</div>
            <div
              className={`mt-0.5 font-mono text-xs font-bold tabular-nums ${
                tank.cathodicMv <= -850 && tank.cathodicMv >= -1200
                  ? 'text-emerald-700'
                  : 'text-amber-700'
              }`}
            >
              {tank.cathodicMv.toFixed(0)} mV ·{' '}
              {tank.cathodicMv <= -850 && tank.cathodicMv >= -1200 ? 'PROTEGIDO' : 'REVISAR TAP'}
            </div>
          </div>

          <div className="rounded border border-slate-200 bg-white px-2.5 py-1.5">
            <div className="text-[10px] font-bold uppercase text-slate-500">Gases (MM-001 Sec. 5)</div>
            <div
              className={`mt-0.5 font-mono text-xs font-bold tabular-nums ${
                tank.lelPct === 0 && tank.h2sPpm < 1 ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              LEL {tank.lelPct.toFixed(1)}% · H₂S {tank.h2sPpm.toFixed(1)} ppm
            </div>
          </div>

          <div className="rounded border border-slate-200 bg-white px-2.5 py-1.5">
            <div className="text-[10px] font-bold uppercase text-slate-500">Rocío / Aire / HPU</div>
            <div
              className={`mt-0.5 font-mono text-xs font-bold tabular-nums ${
                tank.humidityPct < 85 && tank.dewPointDeltaC >= 3
                  ? 'text-emerald-700'
                  : 'text-amber-700'
              }`}
            >
              HR {tank.humidityPct.toFixed(0)}% · ΔT +{tank.dewPointDeltaC.toFixed(1)} °C
            </div>
          </div>
        </div>
      </section>

      {tank.alarmActive && (
        <div className="flex items-center gap-2 rounded-md border border-rose-300 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-950">
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-700" />
          <span>{tank.alarmMessage}</span>
        </div>
      )}
    </div>
  );
}
