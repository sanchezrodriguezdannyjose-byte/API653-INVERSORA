import { TankId } from '../data/activitiesData';

export type ScadaPhaseId =
  | 'OP_NORMAL'
  | 'FASE_I'
  | 'FASE_II'
  | 'FASE_III'
  | 'FASE_IV'
  | 'FASE_V'
  | 'FASE_VI';

export interface ScadaPhaseMeta {
  id: ScadaPhaseId;
  shortLabel: string;
  fullTitle: string;
  norma: string;
  description: string;
  defaultTargetLevel: number;
  defaultTargetFlow: number;
  defaultTargetPressure: number;
  mediumLabel: string;
  mediumColor: string;
}

export const SCADA_PHASES: ScadaPhaseMeta[] = [
  {
    id: 'OP_NORMAL',
    shortLabel: 'Operación / CBM',
    fullTitle: 'En Servicio Normal · Llenado/Despacho & Rutinas CBM',
    norma: 'API 653 Sec. 6 · API 650 · ISO 10816 · NACE SP0169',
    description:
      'Operación continua con lazo LIC-101, bombeo P-101, rectificador catódico CP-101 y monitoreo predictivo de vibraciones/termografía.',
    defaultTargetLevel: 72,
    defaultTargetFlow: 420,
    defaultTargetPressure: 18,
    mediumLabel: 'Crudo Pesado / Mediano',
    mediumColor: '#1e293b',
  },
  {
    id: 'FASE_I',
    shortLabel: 'Fase I · Desgasif.',
    fullTitle: 'FASE I · Aislamiento LOTO, Achique AODD & Desgasificación Venturi',
    norma: 'OSHA 1910.147 · API 2015 / API 2016',
    description:
      'Bloqueo positivo XV-101/102, trasiego de borra con bomba neumática P-102 y barrido forzado BL-101 hasta LEL = 0.0% y O₂ = 20.9%.',
    defaultTargetLevel: 6,
    defaultTargetFlow: 140,
    defaultTargetPressure: 0.5,
    mediumLabel: 'Remanente / Agua Aceitosa',
    mediumColor: '#475569',
  },
  {
    id: 'FASE_II',
    shortLabel: 'Fase II · NDT',
    fullTitle: 'FASE II · Inspección Técnica NDT (MFL/UT) & Atmósfera Segura',
    norma: 'API 653 Sec. 4 & 6 · ASME Sec. V',
    description:
      'Ventilación sostenida >= 10 ACH, iluminación Ex 24V y barrido NDT en fondo/pared con bloqueo inmediato si LEL >= 1.0%.',
    defaultTargetLevel: 0,
    defaultTargetFlow: 0,
    defaultTargetPressure: 0,
    mediumLabel: 'Tanque Desgasificado (Aire)',
    mediumColor: '#94a3b8',
  },
  {
    id: 'FASE_III',
    shortLabel: 'Fase III · Soldadura',
    fullTitle: 'FASE III · Rehabilitación Mecánica, Izaje & Soldadura Estructural',
    norma: 'API 653 Sec. 9 · ASME Sec. IX',
    description:
      'Techo apoyado en patas, máquinas de soldar 6G habilitadas solo con permiso SIAHO activo (LEL = 0% y ventilación BL-101 ON).',
    defaultTargetLevel: 0,
    defaultTargetFlow: 0,
    defaultTargetPressure: 0,
    mediumLabel: 'Zona Trabajo en Caliente',
    mediumColor: '#94a3b8',
  },
  {
    id: 'FASE_IV',
    shortLabel: 'Fase IV · SCI / Sellos',
    fullTitle: 'FASE IV · Sellos Techo, Drenaje Articulado & Red Contra Incendio',
    norma: 'API 650 Anexo H · NFPA 11 / 15 / 25',
    description:
      'Prueba hidrostática de drenaje (50 PSI) y activación de bomba SCI P-201 + válvula diluvio XV-201 en anillo de enfriamiento y espuma.',
    defaultTargetLevel: 12,
    defaultTargetFlow: 650,
    defaultTargetPressure: 115,
    mediumLabel: 'Agua SCI / Solución Espuma',
    mediumColor: '#0284c7',
  },
  {
    id: 'FASE_V',
    shortLabel: 'Fase V · Blasting/Pint.',
    fullTitle: 'FASE V · Sand Blasting SSPC-SP10 & Pintura Airless Controlada',
    norma: 'SSPC-SP10 / PA2 · API RP 652 · NACE SP0188',
    description:
      'Control psicrométrico con deshumidificador DH-101: PLC inhibe granallado/pintura si HR >= 85% o ΔT (Chapa - Rocío) < +3.0 °C.',
    defaultTargetLevel: 0,
    defaultTargetFlow: 0,
    defaultTargetPressure: 98,
    mediumLabel: 'Ambiente Seco Controlado',
    mediumColor: '#cbd5e1',
  },
  {
    id: 'FASE_VI',
    shortLabel: 'Fase VI · Pruebas',
    fullTitle: 'FASE VI · Vacuum Box, Prueba Hidrostática & Entrega API 653',
    norma: 'API 653 Sec. 12 y 13 · API 650 Sec. 7.3.3',
    description:
      'Ensayo de caja de vacío (-7 PSI), retiro de LOTO y llenado hidráulico controlado monitoreando nivel LT-101 y presión de fondo.',
    defaultTargetLevel: 84,
    defaultTargetFlow: 480,
    defaultTargetPressure: 24,
    mediumLabel: 'Agua Prueba Hidrostática',
    mediumColor: '#0369a1',
  },
];

export interface ScadaActuators {
  xv101InletOpen: boolean;
  xv102OutletOpen: boolean;
  p101MainPumpOn: boolean;
  p102DrainPumpOn: boolean;
  bl101VenturiOn: boolean;
  p201SciPumpOn: boolean;
  xv201DelugeOpen: boolean;
  dh101DehumidifierOn: boolean;
  workToolOn: boolean; // NDT scanner / Welding / Blasting-Airless / Vacuum Pump depending on phase
}

export interface ScadaTankSimState {
  tankId: TankId;
  phase: ScadaPhaseId;
  masterRun: boolean;
  autoMode: boolean;
  eStop: boolean;
  lotoConfirmed: boolean;
  manholeClosed: boolean;

  // Measured analog variables
  levelPct: number; // LT-101 (0..100%)
  flowGpm: number; // FT-101 (0..900 GPM)
  pressurePsi: number; // PT-103 / PT-104 (0..180 PSI)
  vacuumPsi: number; // PT-401 (0..-12 PSI)
  tempC: number; // TT-102 (°C)
  lelPct: number; // AT-101 (0..5%)
  o2Pct: number; // AT-102 (17..23%)
  h2sPpm: number; // AT-103 (0..25 ppm)
  humidityPct: number; // MT-101 HR (30..98%)
  dewPointDeltaC: number; // TT-plate - DewPoint (°C)
  vibrationMmS: number; // VT-101 (0..12 mm/s)
  cathodicMv: number; // CT-101 (-1250..-600 mV)
  timerAccSec: number; // TON Timer accumulator

  // Operator Setpoints
  spLevelPct: number;
  spFlowGpm: number;
  spPressurePsi: number;
  spHumidityMaxPct: number;

  // Fault injection flags for testing PLC trips
  faultLelSpike: boolean;
  faultHighHumidity: boolean;
  faultHighVib: boolean;

  // Actuators
  actuators: ScadaActuators;

  // Derived Alarm status
  alarmActive: boolean;
  alarmMessage: string;

  // Auto-cycle sequence & Reset control
  autoCycleEnabled: boolean;
  cycleCount: number;
  phaseElapsedSec: number;
  phaseTargetSec: number;
  lastResetReason?: string;

  // Rolling sparkline history
  history: Array<{
    tick: number;
    level: number;
    lel: number;
    pressure: number;
    flow: number;
  }>;
  tickCount: number;
}

export function createInitialScadaTankState(
  tankId: TankId,
  phase: ScadaPhaseId
): ScadaTankSimState {
  const meta = SCADA_PHASES.find((p) => p.id === phase) ?? SCADA_PHASES[0];
  const baseLevel =
    phase === 'OP_NORMAL'
      ? 68
      : phase === 'FASE_I'
        ? 18
        : phase === 'FASE_IV'
          ? 12
          : phase === 'FASE_VI'
            ? 35
            : 0;

  return {
    tankId,
    phase,
    masterRun: phase === 'OP_NORMAL',
    autoMode: true,
    eStop: false,
    lotoConfirmed: phase !== 'OP_NORMAL' && phase !== 'FASE_VI',
    manholeClosed: phase === 'OP_NORMAL' || phase === 'FASE_VI',
    levelPct: baseLevel,
    flowGpm: phase === 'OP_NORMAL' ? 380 : 0,
    pressurePsi: phase === 'OP_NORMAL' ? 16.5 : 0,
    vacuumPsi: 0,
    tempC: phase === 'OP_NORMAL' ? 42.5 : 29.0,
    lelPct: phase === 'FASE_I' ? 2.4 : 0.0,
    o2Pct: phase === 'FASE_I' ? 18.8 : 20.9,
    h2sPpm: phase === 'FASE_I' ? 6.0 : 0.0,
    humidityPct: phase === 'FASE_V' ? 72 : 64,
    dewPointDeltaC: phase === 'FASE_V' ? 4.8 : 6.2,
    vibrationMmS: phase === 'OP_NORMAL' ? 1.8 : 0.2,
    cathodicMv: -985,
    timerAccSec: 0,
    spLevelPct: meta.defaultTargetLevel,
    spFlowGpm: meta.defaultTargetFlow,
    spPressurePsi: meta.defaultTargetPressure,
    spHumidityMaxPct: 80,
    faultLelSpike: false,
    faultHighHumidity: false,
    faultHighVib: false,
    actuators: {
      xv101InletOpen: phase === 'OP_NORMAL',
      xv102OutletOpen: phase === 'OP_NORMAL',
      p101MainPumpOn: phase === 'OP_NORMAL',
      p102DrainPumpOn: false,
      bl101VenturiOn: false,
      p201SciPumpOn: false,
      xv201DelugeOpen: false,
      dh101DehumidifierOn: false,
      workToolOn: phase === 'OP_NORMAL',
    },
    alarmActive: false,
    alarmMessage: 'Sistema en condición nominal',
    autoCycleEnabled: false,
    cycleCount: 0,
    phaseElapsedSec: 0,
    phaseTargetSec: 8,
    history: [
      { tick: 0, level: baseLevel, lel: phase === 'FASE_I' ? 2.4 : 0, pressure: 15, flow: phase === 'OP_NORMAL' ? 380 : 0 },
    ],
    tickCount: 1,
  };
}

export function switchScadaTankPhase(
  prev: ScadaTankSimState,
  newPhase: ScadaPhaseId
): ScadaTankSimState {
  const fresh = createInitialScadaTankState(prev.tankId, newPhase);
  fresh.masterRun = prev.masterRun;
  fresh.autoMode = prev.autoMode;
  fresh.eStop = prev.eStop;
  fresh.autoCycleEnabled = prev.autoCycleEnabled;
  fresh.cycleCount = prev.cycleCount;
  fresh.history = prev.history;
  fresh.tickCount = prev.tickCount;
  return fresh;
}

export function resetScadaTankSequence(
  prev: ScadaTankSimState,
  targetPhase: ScadaPhaseId = 'OP_NORMAL',
  reason: string = 'Reinicio manual de secuencia SCADA/PLC'
): ScadaTankSimState {
  const fresh = createInitialScadaTankState(prev.tankId, targetPhase);
  fresh.masterRun = prev.autoCycleEnabled ? true : false;
  fresh.autoMode = true;
  fresh.eStop = false;
  fresh.autoCycleEnabled = prev.autoCycleEnabled;
  fresh.cycleCount = prev.cycleCount;
  fresh.tickCount = prev.tickCount;
  fresh.lastResetReason = reason;
  fresh.alarmMessage = prev.autoCycleEnabled
    ? `${reason} — Ciclo automático activo en Fase 0`
    : `${reason} — Secuencia reiniciada en espera de ARRANQUE (ON)`;
  return fresh;
}

export function evaluatePhaseCompletionProgress(state: ScadaTankSimState): {
  pct: number;
  isComplete: boolean;
  criterionLabel: string;
} {
  const targetSec = Math.max(4, state.phaseTargetSec || 8);
  const timeRatio = Math.min(1, state.phaseElapsedSec / targetSec);

  let conditionMet = state.masterRun && !state.eStop && !state.alarmActive;
  let criterionLabel = 'Secuencia PLC en ejecución';

  switch (state.phase) {
    case 'OP_NORMAL':
      conditionMet = conditionMet && Math.abs(state.levelPct - state.spLevelPct) <= 10;
      criterionLabel = 'Estabilización lazo LIC-101 y bombeo P-101';
      break;
    case 'FASE_I':
      conditionMet =
        conditionMet &&
        state.lelPct <= 0.1 &&
        state.o2Pct >= 19.5 &&
        state.levelPct <= state.spLevelPct + 3;
      criterionLabel = 'Achique AODD y desgasificación LEL = 0%';
      break;
    case 'FASE_II':
      conditionMet = conditionMet && state.actuators.workToolOn;
      criterionLabel = 'Barrido NDT MFL/UT bajo atmósfera segura';
      break;
    case 'FASE_III':
      conditionMet = conditionMet && state.actuators.workToolOn;
      criterionLabel = 'Rehabilitación mecánica y soldadura 6G ASME IX';
      break;
    case 'FASE_IV':
      conditionMet =
        conditionMet && state.actuators.xv201DelugeOpen && state.pressurePsi >= 40;
      criterionLabel = 'Prueba drenaje 50 PSI y diluvio SCI NFPA 15';
      break;
    case 'FASE_V':
      conditionMet = conditionMet && state.actuators.workToolOn;
      criterionLabel = 'Granallado SSPC-SP10 y recubrimiento controlado';
      break;
    case 'FASE_VI':
      conditionMet = conditionMet && state.levelPct >= Math.min(80, state.spLevelPct - 5);
      criterionLabel = 'Vacuum Box y prueba hidrostática API 653';
      break;
  }

  const pct = conditionMet
    ? Math.min(100, Math.round(timeRatio * 100))
    : Math.min(85, Math.round(timeRatio * 80));

  return {
    pct,
    isComplete: conditionMet && state.phaseElapsedSec >= targetSec,
    criterionLabel,
  };
}

export function stepScadaTankSimulation(prev: ScadaTankSimState): ScadaTankSimState {
  const next: ScadaTankSimState = {
    ...prev,
    actuators: { ...prev.actuators },
    tickCount: prev.tickCount + 1,
  };

  const dt = 0.25; // 250ms simulation tick

  // 1. E-STOP overrides everything
  if (next.eStop) {
    next.masterRun = false;
    next.actuators = {
      xv101InletOpen: false,
      xv102OutletOpen: false,
      p101MainPumpOn: false,
      p102DrainPumpOn: false,
      bl101VenturiOn: false,
      p201SciPumpOn: false,
      xv201DelugeOpen: false,
      dh101DehumidifierOn: false,
      workToolOn: false,
    };
    next.flowGpm = Math.max(0, next.flowGpm - 90);
    next.pressurePsi = Math.max(0, next.pressurePsi - 18);
    next.vacuumPsi = Math.min(0, next.vacuumPsi + 1.5);
    next.alarmActive = true;
    next.alarmMessage = 'PARO DE EMERGENCIA (E-STOP) ACTIVADO — Bobinas PLC desenergizadas';
  } else {
    // Update atmospheric / environmental disturbances first
    if (next.faultLelSpike) {
      next.lelPct = Math.min(4.2, +(next.lelPct + 0.35).toFixed(2));
      next.h2sPpm = Math.min(18, +(next.h2sPpm + 1.2).toFixed(1));
      next.o2Pct = Math.max(18.2, +(next.o2Pct - 0.12).toFixed(1));
    } else if (next.actuators.bl101VenturiOn) {
      next.lelPct = Math.max(0, +(next.lelPct - 0.18).toFixed(2));
      next.h2sPpm = Math.max(0, +(next.h2sPpm - 0.8).toFixed(1));
      next.o2Pct = Math.min(20.9, +(next.o2Pct + 0.15).toFixed(1));
    } else if (next.phase === 'FASE_I' && next.levelPct > 2) {
      next.lelPct = Math.min(2.8, +(next.lelPct + 0.04).toFixed(2));
    } else {
      next.lelPct = Math.max(0, +(next.lelPct - 0.03).toFixed(2));
      next.o2Pct = Math.min(20.9, +(next.o2Pct + 0.05).toFixed(1));
    }

    if (next.faultHighHumidity) {
      next.humidityPct = Math.min(94, +(next.humidityPct + 1.8).toFixed(1));
      next.dewPointDeltaC = Math.max(1.2, +(next.dewPointDeltaC - 0.35).toFixed(1));
    } else if (next.actuators.dh101DehumidifierOn) {
      next.humidityPct = Math.max(46, +(next.humidityPct - 1.4).toFixed(1));
      next.dewPointDeltaC = Math.min(7.5, +(next.dewPointDeltaC + 0.28).toFixed(1));
    } else {
      next.humidityPct = Math.min(78, Math.max(55, +(next.humidityPct + (Math.sin(next.tickCount * 0.2) * 0.2)).toFixed(1)));
      next.dewPointDeltaC = Math.max(3.8, Math.min(6.4, +(next.dewPointDeltaC + 0.05).toFixed(1)));
    }

    // Safety interlock flags
    const highLevelTrip = next.levelPct >= 92;
    const lowLevelTrip = next.levelPct <= 6;
    const gasTrip = next.lelPct >= 1.0 || next.o2Pct < 19.5 || next.h2sPpm >= 10;
    const psychrometricInhibit = next.humidityPct >= next.spHumidityMaxPct || next.dewPointDeltaC < 3.0;
    const vibTrip = next.faultHighVib;

    // 2. AUTO PLC logic per phase
    if (next.autoMode) {
      if (!next.masterRun) {
        next.actuators = {
          xv101InletOpen: false,
          xv102OutletOpen: false,
          p101MainPumpOn: false,
          p102DrainPumpOn: false,
          bl101VenturiOn: false,
          p201SciPumpOn: false,
          xv201DelugeOpen: false,
          dh101DehumidifierOn: false,
          workToolOn: false,
        };
      } else {
        switch (next.phase) {
          case 'OP_NORMAL': {
            next.actuators.xv101InletOpen = !highLevelTrip && next.levelPct < next.spLevelPct + 1.5;
            next.actuators.xv102OutletOpen = !lowLevelTrip && next.levelPct > next.spLevelPct - 3;
            next.actuators.p101MainPumpOn = next.actuators.xv102OutletOpen && !vibTrip && !lowLevelTrip;
            next.actuators.workToolOn = true; // CP-101 + side mixer
            break;
          }
          case 'FASE_I': {
            next.actuators.xv101InletOpen = false;
            next.actuators.xv102OutletOpen = false;
            next.actuators.p101MainPumpOn = false;
            next.actuators.p102DrainPumpOn = next.lotoConfirmed && next.levelPct > next.spLevelPct;
            next.actuators.bl101VenturiOn = !next.manholeClosed && (next.lelPct > 0 || next.o2Pct < 20.9 || true);
            next.actuators.workToolOn = next.actuators.bl101VenturiOn && next.lelPct === 0;
            break;
          }
          case 'FASE_II': {
            next.actuators.bl101VenturiOn = !next.manholeClosed;
            next.actuators.workToolOn = next.lotoConfirmed && next.actuators.bl101VenturiOn && !gasTrip;
            break;
          }
          case 'FASE_III': {
            next.actuators.bl101VenturiOn = !next.manholeClosed;
            next.actuators.workToolOn = next.lotoConfirmed && next.actuators.bl101VenturiOn && !gasTrip;
            break;
          }
          case 'FASE_IV': {
            next.actuators.p201SciPumpOn = !gasTrip;
            next.actuators.xv201DelugeOpen = next.actuators.p201SciPumpOn && next.pressurePsi >= 40;
            next.actuators.workToolOn = next.actuators.p201SciPumpOn; // Swivel drain hydrotest
            break;
          }
          case 'FASE_V': {
            next.actuators.bl101VenturiOn = true;
            next.actuators.dh101DehumidifierOn = true;
            next.actuators.workToolOn = next.lotoConfirmed && !gasTrip && !psychrometricInhibit;
            break;
          }
          case 'FASE_VI': {
            next.actuators.xv101InletOpen = !highLevelTrip && next.levelPct < next.spLevelPct;
            next.actuators.p101MainPumpOn = next.actuators.xv101InletOpen && !vibTrip;
            next.actuators.xv102OutletOpen = false;
            next.actuators.workToolOn = next.levelPct < 20; // Vacuum box pre-fill
            break;
          }
        }
      }
    }

    // 3. Enforce hard safety interlocks even in Manual mode
    if (next.phase === 'FASE_III' && gasTrip) {
      next.actuators.workToolOn = false;
    }
    if (next.phase === 'FASE_V' && (gasTrip || psychrometricInhibit)) {
      next.actuators.workToolOn = false;
    }
    if (next.phase === 'OP_NORMAL' && highLevelTrip) {
      next.actuators.xv101InletOpen = false;
    }

    // 4. Simulate physical process dynamics
    const targetVib = next.faultHighVib
      ? 7.8
      : next.actuators.p101MainPumpOn || next.actuators.p201SciPumpOn
        ? 2.1 + Math.sin(next.tickCount * 0.6) * 0.25
        : 0.2;
    next.vibrationMmS = +(next.vibrationMmS + (targetVib - next.vibrationMmS) * 0.35).toFixed(2);

    // Level and Flow
    let netFlowRate = 0;
    let displayFlow = 0;
    if (next.phase === 'OP_NORMAL') {
      const inFlow = next.actuators.xv101InletOpen ? next.spFlowGpm * 0.95 : 0;
      const outFlow = next.actuators.p101MainPumpOn && next.actuators.xv102OutletOpen
        ? next.spFlowGpm * (0.9 + Math.sin(next.tickCount * 0.25) * 0.05)
        : 0;
      netFlowRate = (inFlow - outFlow) * 0.004;
      displayFlow = Math.round(Math.max(inFlow, outFlow));
    } else if (next.phase === 'FASE_I') {
      const drainFlow = next.actuators.p102DrainPumpOn && next.levelPct > 0 ? next.spFlowGpm : 0;
      netFlowRate = -drainFlow * 0.012;
      displayFlow = Math.round(drainFlow);
    } else if (next.phase === 'FASE_IV') {
      const sciFlow = next.actuators.p201SciPumpOn ? (next.actuators.xv201DelugeOpen ? next.spFlowGpm : 180) : 0;
      displayFlow = Math.round(sciFlow);
    } else if (next.phase === 'FASE_VI') {
      const hydroFlow = next.actuators.p101MainPumpOn && next.actuators.xv101InletOpen ? next.spFlowGpm : 0;
      netFlowRate = hydroFlow * 0.0075;
      displayFlow = Math.round(hydroFlow);
    }

    next.levelPct = Math.max(0, Math.min(98, +(next.levelPct + netFlowRate).toFixed(1)));
    next.flowGpm = Math.round(next.flowGpm + (displayFlow - next.flowGpm) * 0.4);

    // Pressure / Vacuum
    let targetPressure = 0;
    if (next.phase === 'OP_NORMAL') {
      targetPressure = next.actuators.p101MainPumpOn ? 18 + (next.levelPct * 0.08) : 4 + (next.levelPct * 0.06);
    } else if (next.phase === 'FASE_IV') {
      targetPressure = next.actuators.p201SciPumpOn ? next.spPressurePsi : 0;
    } else if (next.phase === 'FASE_V') {
      targetPressure = next.actuators.workToolOn ? next.spPressurePsi : 0;
    } else if (next.phase === 'FASE_VI') {
      targetPressure = next.levelPct * 0.28 + (next.actuators.p101MainPumpOn ? 5 : 0);
    }
    next.pressurePsi = +(next.pressurePsi + (targetPressure - next.pressurePsi) * 0.35).toFixed(1);

    const targetVac = next.phase === 'FASE_VI' && next.actuators.workToolOn ? -7.2 : 0;
    next.vacuumPsi = +(next.vacuumPsi + (targetVac - next.vacuumPsi) * 0.4).toFixed(1);

    // Temperature
    const targetTemp =
      next.phase === 'OP_NORMAL'
        ? 41.5 + Math.sin(next.tickCount * 0.12) * 0.8
        : next.phase === 'FASE_III' && next.actuators.workToolOn
          ? 34.5
          : 28.5;
    next.tempC = +(next.tempC + (targetTemp - next.tempC) * 0.2).toFixed(1);

    // Cathodic potential
    next.cathodicMv = Math.round(-985 + Math.sin(next.tickCount * 0.18) * 18);

    // Timer TON accumulator (counts while masterRun active without alarm trip)
    if (next.masterRun && !gasTrip) {
      next.timerAccSec = Math.min(999, +(next.timerAccSec + dt).toFixed(1));
    } else if (!next.masterRun) {
      next.timerAccSec = 0;
    }

    // 5. Evaluate Alarms
    if (gasTrip && next.phase !== 'OP_NORMAL') {
      next.alarmActive = true;
      next.alarmMessage = `ALARMA ATMÓSFERA SIAHO: LEL ${next.lelPct.toFixed(1)}% / O₂ ${next.o2Pct.toFixed(1)}% — Bloqueo automático activo`;
    } else if (next.phase === 'FASE_V' && psychrometricInhibit) {
      next.alarmActive = true;
      next.alarmMessage = `INHIBICIÓN PSICROMÉTRICA: HR ${next.humidityPct.toFixed(0)}% / ΔT ${next.dewPointDeltaC.toFixed(1)}°C — Pintura/Blasting bloqueado`;
    } else if (highLevelTrip) {
      next.alarmActive = true;
      next.alarmMessage = `ALARMA NIVEL ALTO-ALTO (LAHH LT-101 = ${next.levelPct.toFixed(1)}%) — Cierre XV-101`;
    } else if (vibTrip) {
      next.alarmActive = true;
      next.alarmMessage = `ALARMA VIBRACIÓN ISO 10816-3 (VT-101 = ${next.vibrationMmS.toFixed(1)} mm/s) — Disparo bomba P-101`;
    } else {
      next.alarmActive = false;
      next.alarmMessage = next.masterRun
        ? 'Lazo SCADA y PLC operando dentro de parámetros nominales'
        : 'Sistema detenido / en espera de orden de arranque ON';
    }
  }

  const nextHistory = [
    ...prev.history.slice(-39),
    {
      tick: next.tickCount,
      level: next.levelPct,
      lel: +(next.lelPct * 20).toFixed(1),
      pressure: next.pressurePsi,
      flow: Math.round(next.flowGpm / 10),
    },
  ];
  next.history = nextHistory;

  // 6. Auto-Cycle phase progression & automatic cycle Reset
  if (next.masterRun && !next.eStop && !next.alarmActive) {
    next.phaseElapsedSec = +(next.phaseElapsedSec + dt).toFixed(2);
  }

  if (next.autoCycleEnabled && next.masterRun && !next.eStop && !next.alarmActive) {
    const progress = evaluatePhaseCompletionProgress(next);
    if (progress.isComplete) {
      const idx = SCADA_PHASES.findIndex((p) => p.id === next.phase);
      const nextIdx = (idx + 1) % SCADA_PHASES.length;
      if (nextIdx === 0) {
        const completedCycleNum = next.cycleCount + 1;
        const restarted = createInitialScadaTankState(next.tankId, 'OP_NORMAL');
        restarted.masterRun = true;
        restarted.autoMode = true;
        restarted.autoCycleEnabled = true;
        restarted.cycleCount = completedCycleNum;
        restarted.tickCount = next.tickCount;
        restarted.history = nextHistory;
        restarted.lastResetReason = `Ciclo operativo #${completedCycleNum} completado — Reset automático`;
        restarted.alarmMessage = `Ciclo #${completedCycleNum} completado — Reinicio automático a Operación Normal`;
        return restarted;
      }

      const nextPhaseId = SCADA_PHASES[nextIdx].id;
      const advanced = switchScadaTankPhase(next, nextPhaseId);
      advanced.masterRun = true;
      advanced.autoMode = true;
      advanced.autoCycleEnabled = true;
      advanced.cycleCount = next.cycleCount;
      advanced.history = nextHistory;
      advanced.alarmMessage = `Auto-Ciclo avanzó a ${SCADA_PHASES[nextIdx].shortLabel}`;
      return advanced;
    }
  }

  return next;
}

/* ============================================================================
 * PLC LADDER LOGIC DEFINITION & LIVE EVALUATION PER PHASE
 * ============================================================================ */
export type LadderElementKind = 'XIC' | 'XIO' | 'CMP' | 'TON';

export interface LadderContactNode {
  id: string;
  kind: LadderElementKind;
  address: string;
  label: string;
  liveValueText?: string;
  closed: boolean; // true if power passes through this node
}

export interface LadderRung {
  rungNumber: string;
  title: string;
  comment: string;
  contacts: LadderContactNode[]; // Series contacts evaluated left-to-right
  parallelSealIn?: LadderContactNode; // Optional OR seal-in branch across first contact
  coil: {
    address: string;
    tag: string;
    label: string;
    coilType: 'OTE' | 'OTL';
    energized: boolean;
  };
}

export interface PlcIoItem {
  address: string;
  tag: string;
  description: string;
  type: 'DI' | 'AI' | 'DO';
  stateBool?: boolean;
  valueLabel: string;
  toggleKey?: 'masterRun' | 'eStop' | 'lotoConfirmed' | 'manholeClosed' | 'autoMode';
}

export interface PhasePlcSnapshot {
  rungs: LadderRung[];
  ioTable: PlcIoItem[];
}

export function evaluatePhaseLadderLogic(state: ScadaTankSimState): PhasePlcSnapshot {
  const { actuators } = state;
  const gasSafe = state.lelPct < 1.0 && state.o2Pct >= 19.5 && state.h2sPpm < 10;
  const psychroOk = state.humidityPct < state.spHumidityMaxPct && state.dewPointDeltaC >= 3.0;
  const notHighLevel = state.levelPct < 92;
  const notLowLevel = state.levelPct > 6;
  const vibOk = state.vibrationMmS < 4.5;

  const baseIo: PlcIoItem[] = [
    {
      address: 'I0.0',
      tag: 'HS_START',
      description: 'Pulsador Arranque SCADA (ON)',
      type: 'DI',
      stateBool: state.masterRun && !state.eStop,
      valueLabel: state.masterRun && !state.eStop ? '1 (ON)' : '0 (OFF)',
      toggleKey: 'masterRun',
    },
    {
      address: 'I0.1',
      tag: 'ESTOP_NC',
      description: 'Paro de Emergencia Campo (NC)',
      type: 'DI',
      stateBool: !state.eStop,
      valueLabel: !state.eStop ? '1 (OK)' : '0 (TRIP)',
      toggleKey: 'eStop',
    },
    {
      address: 'I0.2',
      tag: 'SEL_AUTO',
      description: 'Selector Modo Automático PLC',
      type: 'DI',
      stateBool: state.autoMode,
      valueLabel: state.autoMode ? '1 (AUTO)' : '0 (MAN)',
      toggleKey: 'autoMode',
    },
    {
      address: 'I0.3',
      tag: 'ZS_LOTO',
      description: 'Confirmación Bloqueo LOTO',
      type: 'DI',
      stateBool: state.lotoConfirmed,
      valueLabel: state.lotoConfirmed ? '1 (BLOQ.)' : '0 (LIBRE)',
      toggleKey: 'lotoConfirmed',
    },
    {
      address: 'I0.4',
      tag: 'ZS_MH',
      description: 'Final de Carrera Tapas Manhole',
      type: 'DI',
      stateBool: state.manholeClosed,
      valueLabel: state.manholeClosed ? '1 (CERR.)' : '0 (ABIERT.)',
      toggleKey: 'manholeClosed',
    },
    {
      address: 'IW64',
      tag: 'LT-101',
      description: 'Transmisor Nivel Radar Tanque',
      type: 'AI',
      valueLabel: `${state.levelPct.toFixed(1)} %`,
    },
    {
      address: 'IW66',
      tag: 'AT-101/102',
      description: 'Analizador Atmósfera (LEL / O₂)',
      type: 'AI',
      valueLabel: `${state.lelPct.toFixed(1)}% LEL · ${state.o2Pct.toFixed(1)}% O₂`,
    },
    {
      address: 'IW68',
      tag: 'PT-103/104',
      description: 'Transmisor Presión / Hidrostática',
      type: 'AI',
      valueLabel: `${state.pressurePsi.toFixed(1)} PSI`,
    },
    {
      address: 'IW70',
      tag: 'MT-101',
      description: 'Psicrómetro Digital (HR / ΔT Rocío)',
      type: 'AI',
      valueLabel: `${state.humidityPct.toFixed(0)}% HR · ΔT +${state.dewPointDeltaC.toFixed(1)}°C`,
    },
  ];

  const evaluateRungSeries = (contacts: LadderContactNode[], sealIn?: LadderContactNode): boolean => {
    if (contacts.length === 0) return false;
    const firstPass = contacts[0].closed || Boolean(sealIn?.closed);
    if (!firstPass) return false;
    for (let i = 1; i < contacts.length; i += 1) {
      if (!contacts[i].closed) return false;
    }
    return true;
  };

  let rungs: LadderRung[] = [];
  let outputsIo: PlcIoItem[] = [];

  switch (state.phase) {
    case 'OP_NORMAL': {
      const r0Contacts: LadderContactNode[] = [
        { id: 'c0', kind: 'XIC', address: 'I0.0', label: 'HS_START', closed: state.masterRun },
        { id: 'c1', kind: 'XIC', address: 'I0.1', label: 'ESTOP_NC', closed: !state.eStop },
        { id: 'c2', kind: 'CMP', address: 'IW64', label: 'LT-101 < 92%', liveValueText: `${state.levelPct.toFixed(0)}%`, closed: notHighLevel },
      ];
      const r1Contacts: LadderContactNode[] = [
        { id: 'c0', kind: 'XIC', address: 'I0.0', label: 'HS_START', closed: state.masterRun },
        { id: 'c1', kind: 'XIC', address: 'I0.1', label: 'ESTOP_NC', closed: !state.eStop },
        { id: 'c2', kind: 'CMP', address: 'IW64', label: 'LT-101 > 6%', liveValueText: `${state.levelPct.toFixed(0)}%`, closed: notLowLevel },
        { id: 'c3', kind: 'CMP', address: 'IW72', label: 'VT-101 < 4.5', liveValueText: `${state.vibrationMmS.toFixed(1)}`, closed: vibOk },
      ];
      const r2Contacts: LadderContactNode[] = [
        { id: 'c0', kind: 'XIC', address: 'Q0.1', label: 'P101_RUN', closed: actuators.p101MainPumpOn },
        { id: 'c1', kind: 'TON', address: 'T4:0', label: 'TON 2s ESTAB.', liveValueText: `${Math.min(2, state.timerAccSec).toFixed(1)}s`, closed: actuators.p101MainPumpOn && state.timerAccSec >= 0.5 },
      ];
      const r3Contacts: LadderContactNode[] = [
        { id: 'c0', kind: 'XIO', address: 'M0.1', label: 'TRIP_LAHH', closed: notHighLevel },
        { id: 'c1', kind: 'XIO', address: 'M0.2', label: 'TRIP_VIB', closed: vibOk },
      ];

      rungs = [
        {
          rungNumber: '0000',
          title: 'Lazo Apertura Válvula Llenado (LIC-101 → XV-101)',
          comment: 'Habilita entrada de crudo mientras nivel < HH (92%) y sin E-STOP',
          contacts: r0Contacts,
          coil: {
            address: 'Q0.0',
            tag: 'XV-101',
            label: 'Válv. Entrada',
            coilType: 'OTE',
            energized: actuators.xv101InletOpen && evaluateRungSeries(r0Contacts),
          },
        },
        {
          rungNumber: '0001',
          title: 'Enclavamiento Bomba Despacho P-101',
          comment: 'Protección contra cavitación (LALL 6%) y vibración ISO 10816-3 (< 4.5 mm/s)',
          contacts: r1Contacts,
          parallelSealIn: {
            id: 's1',
            kind: 'XIC',
            address: 'Q0.1',
            label: 'SEAL P101',
            closed: actuators.p101MainPumpOn,
          },
          coil: {
            address: 'Q0.1',
            tag: 'P-101',
            label: 'Bomba Trasiego',
            coilType: 'OTE',
            energized: actuators.p101MainPumpOn && evaluateRungSeries(r1Contacts),
          },
        },
        {
          rungNumber: '0002',
          title: 'Válvula Descarga XV-102 + Rectificador Catódico CP-101',
          comment: 'Temporización de apertura sincronizada tras arranque de bomba P-101',
          contacts: r2Contacts,
          coil: {
            address: 'Q0.2',
            tag: 'XV-102 / CP',
            label: 'Descarga + CP',
            coilType: 'OTE',
            energized: actuators.xv102OutletOpen,
          },
        },
        {
          rungNumber: '0003',
          title: 'Supervisión de Enclavamientos y Alarma General',
          comment: 'Dispara baliza si nivel supera 92% o vibración supera Zona B',
          contacts: r3Contacts,
          coil: {
            address: 'Q0.7',
            tag: 'ALM_OK',
            label: 'Sistema Normal',
            coilType: 'OTE',
            energized: !state.alarmActive,
          },
        },
      ];

      outputsIo = [
        { address: 'Q0.0', tag: 'XV-101', description: 'Solenoide Válvula Entrada', type: 'DO', stateBool: actuators.xv101InletOpen, valueLabel: actuators.xv101InletOpen ? '1 (ABIERTA)' : '0 (CERRADA)' },
        { address: 'Q0.1', tag: 'P-101', description: 'Contactor Bomba Trasiego Principal', type: 'DO', stateBool: actuators.p101MainPumpOn, valueLabel: actuators.p101MainPumpOn ? '1 (RUN)' : '0 (STOP)' },
        { address: 'Q0.2', tag: 'XV-102', description: 'Solenoide Válvula Despacho', type: 'DO', stateBool: actuators.xv102OutletOpen, valueLabel: actuators.xv102OutletOpen ? '1 (ABIERTA)' : '0 (CERRADA)' },
        { address: 'Q0.7', tag: 'ALM_OK', description: 'Permisivo Sin Alarmas Críticas', type: 'DO', stateBool: !state.alarmActive, valueLabel: !state.alarmActive ? '1 (OK)' : '0 (ALARMA)' },
      ];
      break;
    }

    case 'FASE_I': {
      const r0Contacts: LadderContactNode[] = [
        { id: 'c0', kind: 'XIC', address: 'I0.3', label: 'ZS_LOTO', closed: state.lotoConfirmed },
        { id: 'c1', kind: 'XIC', address: 'I0.1', label: 'ESTOP_NC', closed: !state.eStop },
        { id: 'c2', kind: 'XIO', address: 'I0.0', label: 'BLOQ_XV', closed: true },
      ];
      const r1Contacts: LadderContactNode[] = [
        { id: 'c0', kind: 'XIC', address: 'I0.0', label: 'HS_START', closed: state.masterRun },
        { id: 'c1', kind: 'XIC', address: 'I0.3', label: 'ZS_LOTO', closed: state.lotoConfirmed },
        { id: 'c2', kind: 'CMP', address: 'IW64', label: 'LT-101 > SP', liveValueText: `${state.levelPct.toFixed(0)}%`, closed: state.levelPct > state.spLevelPct },
      ];
      const r2Contacts: LadderContactNode[] = [
        { id: 'c0', kind: 'XIC', address: 'I0.0', label: 'HS_START', closed: state.masterRun },
        { id: 'c1', kind: 'XIO', address: 'I0.4', label: 'MH_OPEN', closed: !state.manholeClosed },
        { id: 'c2', kind: 'TON', address: 'T4:1', label: 'TON BARRIDO', liveValueText: `${state.timerAccSec.toFixed(0)}s`, closed: actuators.bl101VenturiOn },
      ];
      const r3Contacts: LadderContactNode[] = [
        { id: 'c0', kind: 'CMP', address: 'IW66', label: 'LEL == 0.0%', liveValueText: `${state.lelPct.toFixed(1)}%`, closed: state.lelPct <= 0.05 },
        { id: 'c1', kind: 'CMP', address: 'IW66b', label: 'O₂ >= 19.5%', liveValueText: `${state.o2Pct.toFixed(1)}%`, closed: state.o2Pct >= 19.5 },
        { id: 'c2', kind: 'XIC', address: 'Q0.2', label: 'BL101_ON', closed: actuators.bl101VenturiOn },
      ];

      rungs = [
        {
          rungNumber: '0000',
          title: 'Verificación Cegado Positivo y Enclavamiento LOTO (OSHA 1910.147)',
          comment: 'Mantiene XV-101/102 cerradas e inhibe P-101 durante saneamiento',
          contacts: r0Contacts,
          coil: {
            address: 'M1.0',
            tag: 'LOTO_SAFE',
            label: 'Aislamiento OK',
            coilType: 'OTE',
            energized: evaluateRungSeries(r0Contacts),
          },
        },
        {
          rungNumber: '0001',
          title: 'Control Bomba Neumática Achique AODD (P-102)',
          comment: 'Evacúa afluentes y borra hasta nivel de fondo con LOTO confirmado',
          contacts: r1Contacts,
          coil: {
            address: 'Q0.1',
            tag: 'P-102',
            label: 'Bomba AODD',
            coilType: 'OTE',
            energized: actuators.p102DrainPumpOn,
          },
        },
        {
          rungNumber: '0002',
          title: 'Extractores Venturi Desgasificación (BL-101/102)',
          comment: 'Requiere manholes abiertos (I0.4 = 0) para efecto chimenea (>= 10 ACH)',
          contacts: r2Contacts,
          coil: {
            address: 'Q0.2',
            tag: 'BL-101',
            label: 'Extractores Venturi',
            coilType: 'OTE',
            energized: actuators.bl101VenturiOn,
          },
        },
        {
          rungNumber: '0003',
          title: 'Permisivo Entrada Espacio Confinado (API 2015 / 2016)',
          comment: 'Habilita ingreso seguro únicamente cuando LEL = 0% y O₂ estable',
          contacts: r3Contacts,
          coil: {
            address: 'Q0.3',
            tag: 'PERM_EC',
            label: 'Habilitado EC',
            coilType: 'OTE',
            energized: evaluateRungSeries(r3Contacts),
          },
        },
      ];

      outputsIo = [
        { address: 'M1.0', tag: 'LOTO_SAFE', description: 'Cegado Positivo Confirmado', type: 'DO', stateBool: evaluateRungSeries(r0Contacts), valueLabel: evaluateRungSeries(r0Contacts) ? '1 (SEGURO)' : '0 (SIN LOTO)' },
        { address: 'Q0.1', tag: 'P-102', description: 'Solenoide Aire Bomba AODD', type: 'DO', stateBool: actuators.p102DrainPumpOn, valueLabel: actuators.p102DrainPumpOn ? '1 (ACHICANDO)' : '0 (OFF)' },
        { address: 'Q0.2', tag: 'BL-101', description: 'Válvula Neumática Venturi', type: 'DO', stateBool: actuators.bl101VenturiOn, valueLabel: actuators.bl101VenturiOn ? '1 (VENTILANDO)' : '0 (OFF)' },
        { address: 'Q0.3', tag: 'PERM_EC', description: 'Baliza Verde Espacio Confinado', type: 'DO', stateBool: evaluateRungSeries(r3Contacts), valueLabel: evaluateRungSeries(r3Contacts) ? '1 (APTO)' : '0 (NO APTO)' },
      ];
      break;
    }

    case 'FASE_II':
    case 'FASE_III': {
      const isWelding = state.phase === 'FASE_III';
      const r0Contacts: LadderContactNode[] = [
        { id: 'c0', kind: 'XIC', address: 'I0.0', label: 'HS_START', closed: state.masterRun },
        { id: 'c1', kind: 'XIC', address: 'I0.1', label: 'ESTOP_NC', closed: !state.eStop },
        { id: 'c2', kind: 'XIO', address: 'I0.4', label: 'MH_OPEN', closed: !state.manholeClosed },
      ];
      const r1Contacts: LadderContactNode[] = [
        { id: 'c0', kind: 'XIC', address: 'I0.3', label: 'ZS_LOTO', closed: state.lotoConfirmed },
        { id: 'c1', kind: 'XIC', address: 'Q0.2', label: 'BL101_ON', closed: actuators.bl101VenturiOn },
        { id: 'c2', kind: 'CMP', address: 'IW66', label: 'LEL < 1.0%', liveValueText: `${state.lelPct.toFixed(1)}%`, closed: gasSafe },
      ];
      const r2Contacts: LadderContactNode[] = [
        { id: 'c0', kind: 'XIC', address: 'M2.0', label: 'ATMOS_OK', closed: evaluateRungSeries(r1Contacts) },
        { id: 'c1', kind: 'TON', address: 'T4:2', label: 'MON. CONT.', liveValueText: `${state.timerAccSec.toFixed(0)}s`, closed: actuators.workToolOn },
      ];
      const r3Contacts: LadderContactNode[] = [
        { id: 'c0', kind: 'CMP', address: 'IW66', label: 'LEL >= 1.0%', liveValueText: `${state.lelPct.toFixed(1)}%`, closed: !gasSafe },
      ];

      rungs = [
        {
          rungNumber: '0000',
          title: 'Ventilación Forzada Continua en Espacio Confinado',
          comment: 'Mantiene flujo de aire limpio mientras personal opera dentro del tanque',
          contacts: r0Contacts,
          coil: {
            address: 'Q0.2',
            tag: 'BL-101',
            label: 'Ventilación ON',
            coilType: 'OTE',
            energized: actuators.bl101VenturiOn,
          },
        },
        {
          rungNumber: '0001',
          title: 'Permiso SIAHO Continuo (LOTO + O₂ + LEL = 0%)',
          comment: 'Cualquier traza de LEL >= 1.0% abre inmediatamente la cadena de seguridad',
          contacts: r1Contacts,
          coil: {
            address: 'M2.0',
            tag: 'ATMOS_OK',
            label: 'Atmósfera OK',
            coilType: 'OTE',
            energized: evaluateRungSeries(r1Contacts),
          },
        },
        {
          rungNumber: '0002',
          title: isWelding
            ? 'Habilitación Soldadoras 6G / Trabajo en Caliente (ASME IX)'
            : 'Habilitación Scanner MFL/UT e Iluminación Ex 24V (ASME V)',
          comment: isWelding
            ? 'Corte inmediato de energía de soldadura ante alarma atmosférica'
            : 'Alimenta circuito intrínsecamente seguro de inspección NDT',
          contacts: r2Contacts,
          coil: {
            address: 'Q0.4',
            tag: isWelding ? 'WELD_PWR' : 'NDT_24V',
            label: isWelding ? 'Soldadura 6G' : 'Equipos NDT',
            coilType: 'OTE',
            energized: actuators.workToolOn,
          },
        },
        {
          rungNumber: '0003',
          title: 'Enclavamiento Evacuación Automática SIAHO',
          comment: 'Activa sirena de evacuación si LEL >= 1.0% o caída de oxígeno',
          contacts: r3Contacts,
          coil: {
            address: 'Q0.6',
            tag: 'ALM_SIAHO',
            label: 'Sirena Evac.',
            coilType: 'OTL',
            energized: !gasSafe,
          },
        },
      ];

      outputsIo = [
        { address: 'Q0.2', tag: 'BL-101', description: 'Ventilación Forzada EC', type: 'DO', stateBool: actuators.bl101VenturiOn, valueLabel: actuators.bl101VenturiOn ? '1 (ON)' : '0 (OFF)' },
        { address: 'Q0.4', tag: isWelding ? 'WELD_PWR' : 'NDT_24V', description: isWelding ? 'Contactores Máquinas Soldar 6G' : 'Habilitación Scanner NDT / Luz Ex', type: 'DO', stateBool: actuators.workToolOn, valueLabel: actuators.workToolOn ? '1 (ENERG.)' : '0 (CORTE)' },
        { address: 'Q0.6', tag: 'ALM_SIAHO', description: 'Alarma Sonora Evacuación EC', type: 'DO', stateBool: !gasSafe, valueLabel: !gasSafe ? '1 (EVACUAR!)' : '0 (NORMAL)' },
      ];
      break;
    }

    case 'FASE_IV': {
      const r0Contacts: LadderContactNode[] = [
        { id: 'c0', kind: 'XIC', address: 'I0.0', label: 'HS_START', closed: state.masterRun },
        { id: 'c1', kind: 'XIC', address: 'I0.1', label: 'ESTOP_NC', closed: !state.eStop },
        { id: 'c2', kind: 'CMP', address: 'IW66', label: 'LEL < 1.0%', liveValueText: `${state.lelPct.toFixed(1)}%`, closed: gasSafe },
      ];
      const r1Contacts: LadderContactNode[] = [
        { id: 'c0', kind: 'XIC', address: 'Q0.4', label: 'P201_SCI', closed: actuators.p201SciPumpOn },
        { id: 'c1', kind: 'CMP', address: 'IW68', label: 'PT-104 >= 40', liveValueText: `${state.pressurePsi.toFixed(0)} PSI`, closed: state.pressurePsi >= 40 },
      ];
      const r2Contacts: LadderContactNode[] = [
        { id: 'c0', kind: 'XIC', address: 'I0.0', label: 'HS_START', closed: state.masterRun },
        { id: 'c1', kind: 'XIC', address: 'Q0.4', label: 'P201_SCI', closed: actuators.p201SciPumpOn },
        { id: 'c2', kind: 'TON', address: 'T4:3', label: 'HOLD 50 PSI', liveValueText: `${state.timerAccSec.toFixed(0)}s`, closed: actuators.workToolOn && state.pressurePsi >= 45 },
      ];

      rungs = [
        {
          rungNumber: '0000',
          title: 'Arranque Bomba Contra Incendio SCI (P-201 · NFPA 25)',
          comment: 'Presuriza cabezal de enfriamiento y cámaras de espuma al confirmar START',
          contacts: r0Contacts,
          coil: {
            address: 'Q0.4',
            tag: 'P-201 SCI',
            label: 'Bomba SCI',
            coilType: 'OTE',
            energized: actuators.p201SciPumpOn,
          },
        },
        {
          rungNumber: '0001',
          title: 'Apertura Válvula Diluvio Anillo Superior (XV-201 · NFPA 15)',
          comment: 'Abre rociadores perimetrales al alcanzar >= 40 PSI en múltiple SCI',
          contacts: r1Contacts,
          coil: {
            address: 'Q0.5',
            tag: 'XV-201',
            label: 'Válv. Diluvio',
            coilType: 'OTE',
            energized: actuators.xv201DelugeOpen,
          },
        },
        {
          rungNumber: '0002',
          title: 'Prueba Hidrostática Drenaje Articulado & Sellos (API 650 Anexo H)',
          comment: 'Temporizador TON de sostenimiento de presión de prueba en juntas giratorias',
          contacts: r2Contacts,
          coil: {
            address: 'Q0.3',
            tag: 'HT_DRAIN',
            label: 'Prueba Drenaje',
            coilType: 'OTE',
            energized: actuators.workToolOn,
          },
        },
      ];

      outputsIo = [
        { address: 'Q0.4', tag: 'P-201 SCI', description: 'Arranque Bomba Red Contra Incendio', type: 'DO', stateBool: actuators.p201SciPumpOn, valueLabel: actuators.p201SciPumpOn ? '1 (PRESUR.)' : '0 (OFF)' },
        { address: 'Q0.5', tag: 'XV-201', description: 'Solenoide Válvula Diluvio SCI', type: 'DO', stateBool: actuators.xv201DelugeOpen, valueLabel: actuators.xv201DelugeOpen ? '1 (ROCIANDO)' : '0 (CERRADA)' },
        { address: 'Q0.3', tag: 'HT_DRAIN', description: 'Habilitación Prueba Drenaje 50 PSI', type: 'DO', stateBool: actuators.workToolOn, valueLabel: actuators.workToolOn ? '1 (ACTIVA)' : '0 (OFF)' },
      ];
      break;
    }

    case 'FASE_V': {
      const r0Contacts: LadderContactNode[] = [
        { id: 'c0', kind: 'XIC', address: 'I0.0', label: 'HS_START', closed: state.masterRun },
        { id: 'c1', kind: 'XIC', address: 'I0.1', label: 'ESTOP_NC', closed: !state.eStop },
      ];
      const r1Contacts: LadderContactNode[] = [
        { id: 'c0', kind: 'XIC', address: 'Q0.5', label: 'DH101_ON', closed: actuators.dh101DehumidifierOn },
        { id: 'c1', kind: 'CMP', address: 'IW70a', label: `HR < ${state.spHumidityMaxPct}%`, liveValueText: `${state.humidityPct.toFixed(0)}%`, closed: state.humidityPct < state.spHumidityMaxPct },
        { id: 'c2', kind: 'CMP', address: 'IW70b', label: 'ΔT >= +3.0°C', liveValueText: `+${state.dewPointDeltaC.toFixed(1)}°C`, closed: state.dewPointDeltaC >= 3.0 },
      ];
      const r2Contacts: LadderContactNode[] = [
        { id: 'c0', kind: 'XIC', address: 'M5.0', label: 'PSICRO_OK', closed: psychroOk && actuators.dh101DehumidifierOn },
        { id: 'c1', kind: 'CMP', address: 'IW66', label: 'LEL < 1.0%', liveValueText: `${state.lelPct.toFixed(1)}%`, closed: gasSafe },
        { id: 'c2', kind: 'XIC', address: 'I0.3', label: 'ZS_LOTO', closed: state.lotoConfirmed },
      ];

      rungs = [
        {
          rungNumber: '0000',
          title: 'Deshumidificador Industrial DH-101 & Extracción VOC (BL-101)',
          comment: 'Controla humedad relativa y vapores de solventes en espacio confinado',
          contacts: r0Contacts,
          coil: {
            address: 'Q0.5',
            tag: 'DH-101',
            label: 'Deshumidificador',
            coilType: 'OTE',
            energized: actuators.dh101DehumidifierOn,
          },
        },
        {
          rungNumber: '0001',
          title: 'Interlock Psicrométrico SSPC-PA2 (Evitar Punto de Rocío)',
          comment: 'Permisivo válido solo con HR < 80% y ΔT (Chapa - Rocío) >= +3.0 °C',
          contacts: r1Contacts,
          coil: {
            address: 'M5.0',
            tag: 'PSICRO_OK',
            label: 'Clima Apto',
            coilType: 'OTE',
            energized: evaluateRungSeries(r1Contacts),
          },
        },
        {
          rungNumber: '0002',
          title: 'Habilitación Tolva Sand Blasting & Bomba Airless 60:1',
          comment: 'Inhibe aplicación automáticamente si hay condensación o vapor solvente',
          contacts: r2Contacts,
          coil: {
            address: 'Q0.4',
            tag: 'BLAST_AIR',
            label: 'Blasting/Pintura',
            coilType: 'OTE',
            energized: actuators.workToolOn,
          },
        },
      ];

      outputsIo = [
        { address: 'Q0.5', tag: 'DH-101', description: 'Contactor Deshumidificador Industrial', type: 'DO', stateBool: actuators.dh101DehumidifierOn, valueLabel: actuators.dh101DehumidifierOn ? '1 (SECANDO)' : '0 (OFF)' },
        { address: 'M5.0', tag: 'PSICRO_OK', description: 'Permiso Psicrométrico SSPC', type: 'DO', stateBool: psychroOk, valueLabel: psychroOk ? '1 (APTO)' : '0 (INHIBIDO)' },
        { address: 'Q0.4', tag: 'BLAST_AIR', description: 'Habilitación Aire Granallado / Airless', type: 'DO', stateBool: actuators.workToolOn, valueLabel: actuators.workToolOn ? '1 (HABILIT.)' : '0 (BLOQ.)' },
      ];
      break;
    }

    case 'FASE_VI': {
      const r0Contacts: LadderContactNode[] = [
        { id: 'c0', kind: 'XIC', address: 'I0.0', label: 'HS_START', closed: state.masterRun },
        { id: 'c1', kind: 'CMP', address: 'IW64', label: 'LT-101 < 20%', liveValueText: `${state.levelPct.toFixed(0)}%`, closed: state.levelPct < 20 },
      ];
      const r1Contacts: LadderContactNode[] = [
        { id: 'c0', kind: 'XIC', address: 'I0.0', label: 'HS_START', closed: state.masterRun },
        { id: 'c1', kind: 'XIC', address: 'I0.1', label: 'ESTOP_NC', closed: !state.eStop },
        { id: 'c2', kind: 'XIO', address: 'I0.3', label: 'LOTO_RET.', closed: !state.lotoConfirmed },
        { id: 'c3', kind: 'XIC', address: 'I0.4', label: 'MH_CERR.', closed: state.manholeClosed },
      ];
      const r2Contacts: LadderContactNode[] = [
        { id: 'c0', kind: 'XIC', address: 'Q0.0', label: 'XV-101', closed: actuators.xv101InletOpen },
        { id: 'c1', kind: 'CMP', address: 'IW64', label: 'LT-101 < SP', liveValueText: `${state.levelPct.toFixed(0)}%`, closed: state.levelPct < state.spLevelPct },
      ];

      rungs = [
        {
          rungNumber: '0000',
          title: 'Bomba de Vacío — Ensayo Caja de Vacío (-7 PSI · API 650 Sec. 7.3.3)',
          comment: 'Activa succión en cordones de fondo previo al llenado hidrostático',
          contacts: r0Contacts,
          coil: {
            address: 'Q0.4',
            tag: 'VAC_BOX',
            label: 'Bomba Vacío',
            coilType: 'OTE',
            energized: actuators.workToolOn,
          },
        },
        {
          rungNumber: '0001',
          title: 'Apertura XV-101 Llenado Prueba Hidrostática (API 653 Sec. 12)',
          comment: 'Exige retiro de LOTO (I0.3 = 0) y manholes cerrados (I0.4 = 1)',
          contacts: r1Contacts,
          coil: {
            address: 'Q0.0',
            tag: 'XV-101',
            label: 'Válv. Llenado',
            coilType: 'OTE',
            energized: actuators.xv101InletOpen,
          },
        },
        {
          rungNumber: '0002',
          title: 'Bomba Llenado Hidrostático P-101 hasta Setpoint de Altura',
          comment: 'Detiene bombeo al alcanzar nivel de prueba programado',
          contacts: r2Contacts,
          coil: {
            address: 'Q0.1',
            tag: 'P-101',
            label: 'Bomba Llenado',
            coilType: 'OTE',
            energized: actuators.p101MainPumpOn,
          },
        },
      ];

      outputsIo = [
        { address: 'Q0.4', tag: 'VAC_BOX', description: 'Bomba Vacío Cordones Soldadura', type: 'DO', stateBool: actuators.workToolOn, valueLabel: actuators.workToolOn ? '1 (-7.2 PSI)' : '0 (OFF)' },
        { address: 'Q0.0', tag: 'XV-101', description: 'Válvula Ingreso Agua Prueba', type: 'DO', stateBool: actuators.xv101InletOpen, valueLabel: actuators.xv101InletOpen ? '1 (ABIERTA)' : '0 (CERRADA)' },
        { address: 'Q0.1', tag: 'P-101', description: 'Bomba Llenado Hidrostático', type: 'DO', stateBool: actuators.p101MainPumpOn, valueLabel: actuators.p101MainPumpOn ? '1 (LLENANDO)' : '0 (STOP)' },
      ];
      break;
    }
  }

  return {
    rungs,
    ioTable: [...baseIo, ...outputsIo],
  };
}
