import {
  ActivityArchetype,
  DEFAULT_TANK_ID,
  INSTITUTIONAL_META,
  Modality,
  TANK_INFO,
  TankId,
  WorkOrder,
  normalizeTankId,
} from '../data/activitiesData';
import {
  ALL_STEPS_EVALUATED,
  Api653CalculatorInput,
  Api653EvaluationResult,
  ComplianceStatus,
  EvaluatedStepsMap,
  NO_STEPS_EVALUATED,
  StepId,
  UnitSystem,
  convertInputUnits,
  createDefaultApi653Input,
  evaluateApi653Integrity,
} from './api653CalculatorEngine';
import { emitLocalStoreChanged } from './cloudSyncBus';
import {
  FieldStateMap,
  OrderFieldState,
  getOrderStatus,
} from '../types/fieldState';

export const TANK_API653_STORAGE_KEY = 'sgm_api653_tank_evaluations_v1';
export const LEGACY_CALCULATOR_STORAGE_KEY = 'sgm_api653_integral_calculator_v1';
export const LEGACY_CALCULATOR_STEPS_KEY = 'sgm_api653_evaluated_steps_v1';

export interface TankApi653EvaluationRecord {
  tankId: TankId;
  input: Api653CalculatorInput;
  evaluatedSteps: EvaluatedStepsMap;
  updatedAt: string | null;
  updatedBy: string;
  syncedOtCodes: string[];
}

export type TankApi653EvaluationsMap = Record<TankId, TankApi653EvaluationRecord>;

export interface Api653CalculatorContextTarget {
  tankId: TankId;
  initialStep?: StepId;
  otCode?: string;
  archetypeCode?: string;
  formatCode?: string;
  sourceLabel?: string;
}

export interface Api653NormativeLink {
  isApplicable: boolean;
  primaryStep: StepId;
  applicableSteps: StepId[];
  normativeClause: string;
  stepLabels: string[];
  scopeNote: string;
}

export interface TankApi653Summary {
  tankId: TankId;
  status: ComplianceStatus | 'PENDIENTE';
  evaluatedCount: number;
  isComplete: boolean;
  evalResult: Api653EvaluationResult;
  compliantCount: number;
  warningCount: number;
  nonCompliantCount: number;
  hMaxLabel: string;
  mrtLabel: string;
  intervalsLabel: string;
  summaryLine: string;
}

export interface Api653SystemRecommendation {
  id: string;
  tankId: TankId;
  modality: Modality;
  severity: 'CRITICA' | 'ALTA' | 'PREVENTIVA';
  title: string;
  detail: string;
  targetArchetypeCodes: string[];
  targetFormat: string;
  normativeRef: string;
}

const STEP_SHORT_TITLES: Record<StepId, string> = {
  1: 'Paso 1: Datos, UT y Cargas Externas',
  2: 'Paso 2: Envolvente y Picaduras',
  3: 'Paso 3: Fondo, Anular y Techo',
  4: 'Paso 4: Asentamientos y Verticalidad',
  5: 'Paso 5: Intervalos, Secc. 9 y 13',
};

export function createDefaultTankApi653Input(
  tankId: TankId,
  unitSystem: UnitSystem = 'US'
): Api653CalculatorInput {
  const info = TANK_INFO[tankId];
  const baseUs = createDefaultApi653Input('US');
  const diameterFt = Number((info.diameterM / 0.3048).toFixed(2));
  const totalHeightFt = Number((info.heightM / 0.3048).toFixed(2));
  const liquidHeightFt = Number((totalHeightFt * 0.88).toFixed(2));
  const specificGravity =
    info.fuelType === 'Gasolina' ? 0.74 : info.fuelType === 'Diésel' ? 0.85 : 0.88;
  const roofType = info.roofType === 'Flotante' ? 'FLOTANTE_EXTERNO' : 'FIJO_CONICO';

  const courses =
    tankId === 'T-23-08'
      ? baseUs.courses.slice(0, 3).map((c, idx) => ({
          ...c,
          courseNumber: idx + 1,
          height: Number((totalHeightFt / 3).toFixed(2)),
          tNom: idx === 0 ? 0.3125 : 0.25,
          tPrev: idx === 0 ? 0.298 : 0.24,
          t1: idx === 0 ? 0.29 : 0.234,
          t2: idx === 0 ? 0.275 : 0.22,
        }))
      : baseUs.courses.map((c) => ({
          ...c,
          height: Number((totalHeightFt / baseUs.courses.length).toFixed(2)),
        }));

  const configuredUs: Api653CalculatorInput = {
    ...baseUs,
    tag: info.id,
    diameter: diameterFt,
    totalHeight: totalHeightFt,
    liquidHeight: liquidHeightFt,
    specificGravity,
    unstiffenedHeight: totalHeightFt,
    roofType,
    courses,
  };

  return unitSystem === 'SI' ? convertInputUnits(configuredUs, 'SI') : configuredUs;
}

export function createDefaultTankEvaluationRecord(
  tankId: TankId,
  unitSystem: UnitSystem = 'US'
): TankApi653EvaluationRecord {
  return {
    tankId,
    input: createDefaultTankApi653Input(tankId, unitSystem),
    evaluatedSteps: { ...NO_STEPS_EVALUATED },
    updatedAt: null,
    updatedBy: INSTITUTIONAL_META.residente,
    syncedOtCodes: [],
  };
}

export function createDefaultTankEvaluationsMap(): TankApi653EvaluationsMap {
  const map = {} as TankApi653EvaluationsMap;
  INSTITUTIONAL_META.tanques.forEach((tankId) => {
    map[tankId] = createDefaultTankEvaluationRecord(tankId);
  });
  return map;
}

function normalizeEvaluatedSteps(raw: unknown): EvaluatedStepsMap {
  if (!raw || typeof raw !== 'object') return { ...NO_STEPS_EVALUATED };
  const obj = raw as Record<string, unknown>;
  return {
    1: Boolean(obj['1']),
    2: Boolean(obj['2']),
    3: Boolean(obj['3']),
    4: Boolean(obj['4']),
    5: Boolean(obj['5']),
  };
}

function normalizeTankInput(
  tankId: TankId,
  rawInput: Partial<Api653CalculatorInput> | undefined
): Api653CalculatorInput {
  const unit: UnitSystem = rawInput?.unitSystem === 'SI' ? 'SI' : 'US';
  const base = createDefaultTankApi653Input(tankId, unit);
  if (!rawInput || !Array.isArray(rawInput.courses) || rawInput.courses.length === 0) {
    return base;
  }
  return {
    ...base,
    ...rawInput,
    tag: typeof rawInput.tag === 'string' && rawInput.tag.trim() ? rawInput.tag : tankId,
  };
}

export function loadTankApi653Evaluations(): TankApi653EvaluationsMap {
  const defaults = createDefaultTankEvaluationsMap();
  try {
    const raw = window.localStorage.getItem(TANK_API653_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, Partial<TankApi653EvaluationRecord>>;
      INSTITUTIONAL_META.tanques.forEach((tankId) => {
        const legacyFallback = tankId === 'T-23-03' ? parsed?.['T-2303'] : undefined;
        const entry = parsed?.[tankId] ?? legacyFallback;
        if (entry) {
          defaults[tankId] = {
            tankId,
            input: normalizeTankInput(tankId, entry.input),
            evaluatedSteps: normalizeEvaluatedSteps(entry.evaluatedSteps),
            updatedAt: typeof entry.updatedAt === 'string' ? entry.updatedAt : null,
            updatedBy:
              typeof entry.updatedBy === 'string' && entry.updatedBy.trim()
                ? entry.updatedBy
                : INSTITUTIONAL_META.residente,
            syncedOtCodes: Array.isArray(entry.syncedOtCodes)
              ? entry.syncedOtCodes.filter((c): c is string => typeof c === 'string')
              : [],
          };
        }
      });
      return defaults;
    }

    // Migrate legacy single-tank calculator storage cleanly if present
    const legacyRaw = window.localStorage.getItem(LEGACY_CALCULATOR_STORAGE_KEY);
    if (legacyRaw) {
      const legacyInput = JSON.parse(legacyRaw) as Partial<Api653CalculatorInput>;
      const legacyStepsRaw = window.localStorage.getItem(LEGACY_CALCULATOR_STEPS_KEY);
      const legacySteps = legacyStepsRaw
        ? normalizeEvaluatedSteps(JSON.parse(legacyStepsRaw))
        : { ...NO_STEPS_EVALUATED };
      const targetTank: TankId = legacyInput.tag
        ? normalizeTankId(legacyInput.tag)
        : DEFAULT_TANK_ID;
      defaults[targetTank] = {
        tankId: targetTank,
        input: normalizeTankInput(targetTank, legacyInput),
        evaluatedSteps: legacySteps,
        updatedAt: Object.values(legacySteps).some(Boolean) ? new Date().toISOString() : null,
        updatedBy: INSTITUTIONAL_META.residente,
        syncedOtCodes: [],
      };
    }
  } catch {
    return createDefaultTankEvaluationsMap();
  }
  return defaults;
}

export function saveTankApi653Evaluations(map: TankApi653EvaluationsMap): void {
  try {
    window.localStorage.setItem(TANK_API653_STORAGE_KEY, JSON.stringify(map));
    emitLocalStoreChanged('tank_evaluations');
  } catch {
    // Ignore storage quota errors
  }
}

export function resetTankApi653EvaluationsToZero(): TankApi653EvaluationsMap {
  const fresh = createDefaultTankEvaluationsMap();
  saveTankApi653Evaluations(fresh);
  try {
    window.localStorage.removeItem(LEGACY_CALCULATOR_STORAGE_KEY);
    window.localStorage.removeItem(LEGACY_CALCULATOR_STEPS_KEY);
  } catch {
    // Ignore storage errors
  }
  return fresh;
}

export function summarizeTankApi653Status(
  record: TankApi653EvaluationRecord
): TankApi653Summary {
  const { input, evaluatedSteps, tankId } = record;
  const evalResult = evaluateApi653Integrity(input);
  const u = evalResult.unitLabels;
  const evaluatedCount = ([1, 2, 3, 4, 5] as StepId[]).filter((s) => evaluatedSteps[s]).length;

  const activeStatuses: ComplianceStatus[] = [];
  if (evaluatedSteps[1]) {
    activeStatuses.push(
      evalResult.windStatus,
      evalResult.seismicStatus,
      evalResult.hotTapStatus,
      evalResult.brittleStatus
    );
  }
  if (evaluatedSteps[2]) {
    activeStatuses.push(
      evalResult.shellStatus,
      evalResult.pittingStatus,
      evalResult.shellDistortionStatus
    );
  }
  if (evaluatedSteps[3]) {
    activeStatuses.push(
      evalResult.bottomMrtStatus,
      evalResult.cpStatus,
      evalResult.criticalZoneStatus,
      evalResult.annularRoofStatus
    );
  }
  if (evaluatedSteps[4]) {
    activeStatuses.push(evalResult.settlementStatus);
  }
  if (evaluatedSteps[5]) {
    activeStatuses.push(evalResult.nozzleRepairStatus);
  }

  const nonCompliantCount = activeStatuses.filter((s) => s === 'NO CUMPLE').length;
  const warningCount = activeStatuses.filter((s) => s === 'ADVERTENCIA').length;
  const compliantCount = activeStatuses.filter((s) => s === 'CUMPLE').length;

  const status: ComplianceStatus | 'PENDIENTE' =
    evaluatedCount === 0
      ? 'PENDIENTE'
      : nonCompliantCount > 0
        ? 'NO CUMPLE'
        : warningCount > 0
          ? 'ADVERTENCIA'
          : 'CUMPLE';

  const hMaxLabel =
    evaluatedSteps[1] || evaluatedSteps[2]
      ? `${evalResult.tankMaxFillHeightHmax.toFixed(2)} ${u.lenLarge}`
      : 'Pendiente';
  const mrtLabel = evaluatedSteps[3]
    ? `${evalResult.mrtProjected.toFixed(3)} ${u.lenSmall}`
    : 'Pendiente';
  const intervalsLabel =
    evaluatedSteps[2] && evaluatedSteps[3]
      ? `Ext ${evalResult.externalFormalIntervalYears.toFixed(1)}a / UT ${evalResult.externalUtIntervalYears.toFixed(1)}a / Fondo ${evalResult.internalBottomIntervalYears.toFixed(1)}a`
      : 'Pendiente (requiere Pasos 2 y 3)';

  const summaryLine =
    evaluatedCount === 0
      ? 'PENDIENTE DE INGRESO DE DATOS'
      : `${status} (${evaluatedCount}/5 pasos) · H_max ${hMaxLabel} · MRT ${mrtLabel}`;

  return {
    tankId,
    status,
    evaluatedCount,
    isComplete: evaluatedCount === 5,
    evalResult,
    compliantCount,
    warningCount,
    nonCompliantCount,
    hMaxLabel,
    mrtLabel,
    intervalsLabel,
    summaryLine,
  };
}

/**
 * Maps every activity / work order to its exact API 653 / API 650 / ASME calculator steps.
 */
export function resolveApi653LinkForArchetype(
  arch: Pick<ActivityArchetype, 'code' | 'edt' | 'norma' | 'formatoNormativo' | 'name'>
): Api653NormativeLink {
  const makeLink = (
    primaryStep: StepId,
    applicableSteps: StepId[],
    normativeClause: string,
    scopeNote: string
  ): Api653NormativeLink => ({
    isApplicable: true,
    primaryStep,
    applicableSteps,
    normativeClause,
    stepLabels: applicableSteps.map((s) => STEP_SHORT_TITLES[s]),
    scopeNote,
  });

  switch (arch.code) {
    case 'P06':
      return makeLink(
        4,
        [1, 4, 5],
        'API 653 Sec. 4, Sec. 6, Anexo B y Sec. 10.5',
        'Validacion geometrica de asentamientos (S_med, R2 >= 0.90, Bew, BB), verticalidad Sec. 10.5, anclajes y estabilidad por viento.'
      );
    case 'P07':
      return makeLink(
        3,
        [3, 5],
        'API 653 Sec. 4.4.5, Tabla 4-4, Sec. 4.4.6 y Sec. 6.4.2',
        'Evaluacion de espesor remanente MRT del fondo (RT_bc / RT_ip), franja critica de 3 in (75 mm), placa anular, chime e intervalo interno.'
      );
    case 'P08':
      return makeLink(
        2,
        [1, 2, 3, 5],
        'API 653 Sec. 4.3, Tabla 4-1, Sec. 4.2.1.2 y Sec. 6.3.3',
        'Correccion termica UT, calculo anillo por anillo (t_min, H_max, CR, RL), picaduras dispersas (regla 8 in), espesor de techo e intervalo UT.'
      );
    case 'P09':
      return makeLink(
        3,
        [1, 3, 5],
        'API 653 Sec. 9, Fig. 9-1, Sec. 9.10.1.2 y ASME Sec. V',
        'Control MT/PT en filetes cuerpo-fondo (franja critica 3 in), sillas de anclaje y soldaduras de reparacion.'
      );
    case 'P10':
      return makeLink(
        3,
        [3],
        'API 653 Sec. 4.2.1.2 y API 650 Anexo C',
        'Evaluacion de integridad de laminas y pontones de techo (espesor promedio en 100 in2 / 650 cm2 >= 0.09 in / 2.3 mm).'
      );
    case 'P11':
      return makeLink(
        5,
        [3, 5],
        'API 653 Sec. 4.4, Sec. 9.10 y Sec. 12',
        'Verificacion de MRT y zona critica previa al reemplazo o parcheo de fondo (>= 6 in / 12 in si cruza costura, distancia >= 12 in a pared).'
      );
    case 'P12':
      return makeLink(
        5,
        [1, 2, 5],
        'API 653 Sec. 9.3, Fig. 9-1, Sec. 9.14 y ASME Sec. IX',
        'Validacion de parches traslapados en envolvente (permitido solo t <= 0.50 in / 12.7 mm), espaciamientos Fig. 9-1 y matriz de 3 rutas.'
      );
    case 'P13':
      return makeLink(
        2,
        [1, 2, 3, 5],
        'API 653 Sec. 4.3.7, Sec. 9.2 - 9.11 y API 650 5.9.7',
        'Verificacion estructural de envolvente, rigidizadores de viento (Z_req / H_tr), laminas de techo y espaciamientos entre soldaduras.'
      );
    case 'P14':
      return makeLink(
        1,
        [1, 5],
        'API 653 Sec. 9.9, Sec. 9.14 (Hot Tapping) y Fig. 9-1',
        'Verificacion de boquillas, laminaciones UT, columna minima de liquido (3.0 ft / 0.9 m) y distancias de soldadura Fig. 9-1.'
      );
    case 'P15':
      return makeLink(
        3,
        [3],
        'API 653 Sec. 4.2.1 y API 650 Anexo H',
        'Verificacion dimensional y de corrosión en borde superior de envolvente y cubierta/sellos de techo.'
      );
    case 'P20':
      return makeLink(
        3,
        [3, 5],
        'API RP 652 y API 653 Sec. 4.4.5 / Sec. 6.4.2',
        'Aplica barrera de prevencion de fuga o recubrimiento RPB: ajusta MRT minimo requerido a 0.05 in (1.3 mm) y tope de intervalo interno a 30 anios.'
      );
    case 'P22':
      return makeLink(
        5,
        [3, 5],
        'API 653 Sec. 9.10, Sec. 12.3 y API 650 Sec. 7.3.3',
        'Liberacion por caja de vacio (3-5 psi / 8-10 psi), franja critica y definicion de prueba hidrostatica o exencion Sec. 12.3.2.'
      );
    case 'P23':
      return makeLink(
        5,
        [1, 5],
        'API 653 Sec. 12 y Sec. 13',
        'Verificacion previa al llenado de servicio (H_max operativo / H_t hidrostatico) y cierre de expediente.'
      );
    case 'P24':
      return makeLink(
        5,
        [1, 2, 3, 4, 5],
        'API 653 Sec. 13.1 (Placa) y Sec. 13.2 (Expediente)',
        'Consolidacion de los 5 pasos, generacion de Placa de Estampado Seccion 13.1, checklist de 3 bloques y reporte tecnico final.'
      );
    case 'RUT-M01':
      return makeLink(
        5,
        [1, 4, 5],
        'API 653 Sec. 6.3.1 (Inspeccion Rutinaria Mensual)',
        'Seguimiento mensual en servicio: condicion de anclajes, nivel maximo H_max, signos de asentamiento e intervalos vigentes Sec. 6.'
      );
  }

  const normUpper = `${arch.norma} ${arch.formatoNormativo} ${arch.name}`.toUpperCase();
  if (
    normUpper.includes('API 653') ||
    normUpper.includes('API 650') ||
    normUpper.includes('API RP 652') ||
    normUpper.includes('FMT-SGM-NDT-653') ||
    normUpper.includes('FMT-SGM-SOL-653') ||
    normUpper.includes('FMT-SGM-ENT-653') ||
    normUpper.includes('FMT-SGM-MEC-653')
  ) {
    const step: StepId = normUpper.includes('FONDO') || normUpper.includes('TECHO')
      ? 3
      : normUpper.includes('ASENTAMIENTO') || normUpper.includes('VERTICALIDAD')
        ? 4
        : normUpper.includes('REPARACION') || normUpper.includes('PARCHE') || normUpper.includes('SOLDADURA') || normUpper.includes('DOSSIER')
          ? 5
          : 2;
    return makeLink(
      step,
      [step, 5],
      arch.norma || 'API 653 vigente',
      'Actividad complementaria vinculada a evaluacion de integridad mecanica y criterios normativos API 653.'
    );
  }

  return {
    isApplicable: false,
    primaryStep: 1,
    applicableSteps: [],
    normativeClause: '',
    stepLabels: [],
    scopeNote: '',
  };
}

export function resolveApi653LinkForFormat(formatoNormativo: string): Api653NormativeLink {
  const fmt = formatoNormativo.toUpperCase();
  if (fmt.includes('FMT-SGM-NDT-653')) {
    return {
      isApplicable: true,
      primaryStep: 2,
      applicableSteps: [1, 2, 3, 4, 5],
      normativeClause: 'API 653 Sec. 4, Sec. 6, Anexo B, Sec. 10.5 y ASME Sec. V',
      stepLabels: [1, 2, 3, 4, 5].map((s) => STEP_SHORT_TITLES[s as StepId]),
      scopeNote:
        'Registra inspeccion visual, UT con correccion termica, MFL de fondo, franja critica 3 in, asentamientos Anexo B e intervalos Sec. 6.',
    };
  }
  if (fmt.includes('FMT-SGM-SOL-653IX')) {
    return {
      isApplicable: true,
      primaryStep: 5,
      applicableSteps: [1, 2, 3, 5],
      normativeClause: 'API 653 Sec. 9, Fig. 9-1, Sec. 9.3, Sec. 9.10, Sec. 9.14 y ASME Sec. IX',
      stepLabels: [1, 2, 3, 5].map((s) => STEP_SHORT_TITLES[s as StepId]),
      scopeNote:
        'Valida criterios dimensionales Fig. 9-1, parches traslapados (t <= 0.50 in / 12.7 mm), parches de fondo, hot tapping y matriz de 3 rutas.',
    };
  }
  if (fmt.includes('FMT-SGM-ENT-653')) {
    return {
      isApplicable: true,
      primaryStep: 5,
      applicableSteps: [1, 2, 3, 4, 5],
      normativeClause: 'API 653 Sec. 12 (Prueba Hidrostatica) y Sec. 13 (Placa 13.1 y Expediente 13.2)',
      stepLabels: [1, 2, 3, 4, 5].map((s) => STEP_SHORT_TITLES[s as StepId]),
      scopeNote:
        'Cierre formal de tanque: Placa de Identificacion Seccion 13.1, Expediente Historico Seccion 13.2 y dictamen final de integridad.',
    };
  }
  if (fmt.includes('FMT-SGM-API653-C1')) {
    return {
      isApplicable: true,
      primaryStep: 4,
      applicableSteps: [1, 4, 5],
      normativeClause: 'API 653 Sec. 6.3.1 (Rutina Mensual) y Anexo B / Sec. 10.5',
      stepLabels: [1, 4, 5].map((s) => STEP_SHORT_TITLES[s as StepId]),
      scopeNote:
        'Checklist mensual en servicio alineado con estabilidad externa, anclajes, asentamientos y proxima fecha de inspeccion.',
    };
  }
  if (fmt.includes('FMT-SGM-MEC-650H')) {
    return {
      isApplicable: true,
      primaryStep: 3,
      applicableSteps: [3],
      normativeClause: 'API 650 Anexo H y API 653 Sec. 4.2.1.2',
      stepLabels: [STEP_SHORT_TITLES[3]],
      scopeNote:
        'Verifica integridad de laminas y borde de techo flotante/fijo asociadas al sello primario y secundario.',
    };
  }
  if (fmt.includes('FMT-SGM-REC-SSPC')) {
    return {
      isApplicable: true,
      primaryStep: 3,
      applicableSteps: [3, 5],
      normativeClause: 'API RP 652 y API 653 Sec. 4.4.5 / Sec. 6.4.2',
      stepLabels: [3, 5].map((s) => STEP_SHORT_TITLES[s as StepId]),
      scopeNote:
        'Soporta el parametro de barrera RPB/recubrimiento interno en el calculo de MRT minimo (0.05 in / 1.3 mm) e intervalo de fondo.',
    };
  }
  if (fmt.includes('653')) {
    return {
      isApplicable: true,
      primaryStep: 2,
      applicableSteps: [2, 5],
      normativeClause: 'API 653 vigente',
      stepLabels: [2, 5].map((s) => STEP_SHORT_TITLES[s as StepId]),
      scopeNote: 'Formato vinculado a evaluacion mecanica bajo API 653.',
    };
  }
  return {
    isApplicable: false,
    primaryStep: 1,
    applicableSteps: [],
    normativeClause: '',
    stepLabels: [],
    scopeNote: '',
  };
}

/**
 * Generates plain-text (zero asterisks) API 653 evaluation summary suitable for OT notes & PDF appendices.
 */
export function buildOrderApi653SummaryText(
  record: TankApi653EvaluationRecord,
  link: Api653NormativeLink
): string {
  const summary = summarizeTankApi653Status(record);
  const res = summary.evalResult;
  const u = res.unitLabels;
  const { input, evaluatedSteps } = record;

  if (summary.evaluatedCount === 0) {
    return [
      `[CALCULADORA API 653 - ${record.tankId}] Estado: PENDIENTE DE INGRESO DE DATOS.`,
      `Normativa aplicable: ${link.normativeClause}.`,
      `Pasos requeridos: ${link.stepLabels.join(' | ')}.`,
    ].join('\n');
  }

  const lines: string[] = [
    `[CALCULADORA API 653 - ${record.tankId}] Dictamen: ${summary.status} (${summary.evaluatedCount}/5 pasos confirmados)`,
    `Normativa: ${link.normativeClause}`,
    `Geometria y UT: D=${input.diameter.toFixed(1)} ${u.lenLarge} x H_tot=${input.totalHeight.toFixed(1)} ${u.lenLarge} | G=${input.specificGravity.toFixed(2)} | Factor_UT=${res.factorUt.toFixed(4)}`,
  ];

  if (evaluatedSteps[1] || evaluatedSteps[2]) {
    lines.push(
      `Envolvente Sec. 4.3/5/10.5: Estado=${evaluatedSteps[2] ? res.shellStatus : 'PENDIENTE'} (${res.vdpActive ? 'VDP' : '1-Pie'}) | H_max=${res.tankMaxFillHeightHmax.toFixed(2)} ${u.lenLarge} (Anillo #${res.bottleneckCourseByHmax?.courseNumber ?? 1}) | RL_min=${(res.bottleneckCourseByRl?.remainingLife ?? 0).toFixed(1)} anios | Picaduras=${evaluatedSteps[2] ? res.pittingStatus : 'PENDIENTE'} | Distorsiones=${evaluatedSteps[2] ? res.shellDistortionStatus : 'PENDIENTE'} | Fractura Fragil=${evaluatedSteps[1] ? res.brittleStatus : 'PENDIENTE'}`
    );
  }
  if (evaluatedSteps[3]) {
    lines.push(
      `Fondo, PC, Anular y Techo Sec. 4.4/4.2: MRT=${res.mrtProjected.toFixed(3)} ${u.lenSmall} (Min >= ${res.mrtMinRequired.toFixed(3)} ${u.lenSmall}) | PC=${res.cpStatus} (${input.cpPotentialMv.toFixed(0)} mV) | Zona 3 in=${res.criticalZoneStatus} | Anular/Techo=${res.annularRoofStatus}`
    );
  }
  if (evaluatedSteps[4]) {
    lines.push(
      `Asentamientos y Plomada Anexo B / 10.5: Estado=${res.settlementStatus} | R2=${input.cosineR2.toFixed(2)} | S_med=${input.outOfPlaneMeasuredS.toFixed(2)}/${res.outOfPlaneMaxS.toFixed(2)} ${u.lenSmall} | Plomada=${input.plumbnessMeasured.toFixed(2)}/${res.plumbnessMax.toFixed(2)} ${u.lenSmall}`
    );
  }
  if (evaluatedSteps[2] && evaluatedSteps[3]) {
    lines.push(
      `Intervalos Sec. 6: Rutinaria=1 mes | Ext. Formal=${res.externalFormalIntervalYears.toFixed(1)} a | UT Ext=${res.externalUtIntervalYears.toFixed(1)} a | Int. Fondo=${res.internalBottomIntervalYears.toFixed(1)} a`
    );
  }
  if (evaluatedSteps[5]) {
    lines.push(
      `Reparaciones Sec. 9/12 (t_ref=${res.repairRefT.toFixed(3)} ${u.lenSmall}): Boquillas/Prueba=${res.nozzleRepairStatus} | Parche traslapado cuerpo=${res.lapPatchAllowed ? 'PERMITIDO' : 'NO PERMITIDO (inserto a tope)'} | Ruta 1=${res.route1Operative.status} | Ruta 2=${res.route2EngineeringFfs.status} | Ruta 3=${res.route3MechanicalRepair.status}`
    );
  }
  return lines.join('\n');
}

export function buildApi653ReportTableRows(
  record: TankApi653EvaluationRecord,
  link: Api653NormativeLink
): [string, string][] {
  const summary = summarizeTankApi653Status(record);
  const res = summary.evalResult;
  const u = res.unitLabels;
  const { input, evaluatedSteps } = record;

  if (summary.evaluatedCount === 0) {
    return [
      ['Estado Evaluacion API 653', 'PENDIENTE DE INGRESO DE DATOS (0 de 5 pasos confirmados)'],
      ['Normativa y Pasos', `${link.normativeClause} (${link.stepLabels.join(', ')})`],
    ];
  }

  return [
    [
      'Dictamen Integral API 653',
      `${summary.status} (${summary.evaluatedCount}/5 pasos) · Cumple: ${summary.compliantCount} · Advertencia: ${summary.warningCount} · No Cumple: ${summary.nonCompliantCount}`,
    ],
    [
      'Geometria y Factor UT',
      `D=${input.diameter.toFixed(1)} ${u.lenLarge} x H_tot=${input.totalHeight.toFixed(1)} ${u.lenLarge} | H_op=${input.liquidHeight.toFixed(1)} ${u.lenLarge} | G=${input.specificGravity.toFixed(2)} | T_metal=${input.metalTemp.toFixed(0)} ${u.temp} | Factor_UT=${res.factorUt.toFixed(4)}`,
    ],
    [
      'Envolvente y Picaduras (Sec. 4.3)',
      evaluatedSteps[2]
        ? `${res.shellStatus} | H_max=${res.tankMaxFillHeightHmax.toFixed(2)} ${u.lenLarge} (Anillo #${res.bottleneckCourseByHmax?.courseNumber ?? 1}) | RL min=${(res.bottleneckCourseByRl?.remainingLife ?? 0).toFixed(1)} anios | Picaduras=${res.pittingStatus}`
        : 'Pendiente de ingreso (Paso 2)',
    ],
    [
      'Fondo MRT, Franja 3 in y Techo',
      evaluatedSteps[3]
        ? `MRT=${res.mrtProjected.toFixed(3)} ${u.lenSmall} (Min >= ${res.mrtMinRequired.toFixed(3)} ${u.lenSmall}) | Franja 3 in=${res.criticalZoneStatus} | Anular/Techo=${res.annularRoofStatus}`
        : 'Pendiente de ingreso (Paso 3)',
    ],
    [
      'Asentamientos y Verticalidad',
      evaluatedSteps[4]
        ? `${res.settlementStatus} | N=${res.minPerimeterPointsN} pts | R2=${input.cosineR2.toFixed(2)} | S_med=${input.outOfPlaneMeasuredS.toFixed(2)}/${res.outOfPlaneMaxS.toFixed(2)} ${u.lenSmall} | Plomada=${input.plumbnessMeasured.toFixed(2)}/${res.plumbnessMax.toFixed(2)} ${u.lenSmall}`
        : 'Pendiente de ingreso (Paso 4)',
    ],
    [
      'Intervalos Seccion 6 y Rutas Seccion 9/13',
      `${summary.intervalsLabel} | Parche traslapado cuerpo: ${res.lapPatchAllowed ? 'Permitido (t <= 0.50 in / 12.7 mm)' : 'Requiere inserto a tope'} | Ruta 1: ${evaluatedSteps[5] ? res.route1Operative.status : 'Parcial'} | Ruta 3: ${evaluatedSteps[5] ? res.route3MechanicalRepair.status : 'Parcial'}`,
    ],
  ];
}

export function deriveRecommendedActionsFromEvaluations(
  evaluations: TankApi653EvaluationsMap,
  workOrders: WorkOrder[]
): Api653SystemRecommendation[] {
  const recs: Api653SystemRecommendation[] = [];

  INSTITUTIONAL_META.tanques.forEach((tankId) => {
    const record = evaluations[tankId];
    if (!record) return;
    const summary = summarizeTankApi653Status(record);
    if (summary.evaluatedCount === 0) return;

    const res = summary.evalResult;
    const u = res.unitLabels;
    const { evaluatedSteps } = record;
    const findOt = (code: string) =>
      workOrders.find((w) => w.tank === tankId && w.archetypeCode === code)?.otCode ?? code;

    if (
      (evaluatedSteps[1] && res.brittleStatus === 'NO CUMPLE') ||
      (evaluatedSteps[2] &&
        (res.shellStatus === 'NO CUMPLE' ||
          res.pittingStatus === 'NO CUMPLE' ||
          res.shellDistortionStatus === 'NO CUMPLE')) ||
      (evaluatedSteps[3] &&
        (res.bottomMrtStatus === 'NO CUMPLE' ||
          res.criticalZoneStatus === 'NO CUMPLE' ||
          res.annularRoofStatus === 'NO CUMPLE')) ||
      (evaluatedSteps[5] && res.nozzleRepairStatus === 'NO CUMPLE')
    ) {
      recs.push({
        id: `rec-corr-${tankId}`,
        tankId,
        modality: 'Preventivo',
        severity: 'CRITICA',
        title: `${tankId}: Atención Prioritaria Mantenimiento Preventivo (Limpieza e Inspección API 653)`,
        detail: `Desviacion critica detectada en calculadora API 653 (Envolvente: ${res.shellStatus}, Distorsiones: ${res.shellDistortionStatus}, MRT Fondo: ${res.bottomMrtStatus}, Zona 3 in: ${res.criticalZoneStatus}). Programar ${findOt('P11')}, ${findOt('P12')}, ${findOt('P13')} y verificacion Secc. 12 (${findOt('P22')}).`,
        targetArchetypeCodes: ['P11', 'P12', 'P13', 'P22', 'P24'],
        targetFormat: 'FMT-SGM-SOL-653IX',
        normativeRef: 'API 653 Sec. 9 y Sec. 12.3',
      });
    } else if (summary.status === 'ADVERTENCIA') {
      recs.push({
        id: `rec-adv-${tankId}`,
        tankId,
        modality: 'Predictivo',
        severity: 'ALTA',
        title: `${tankId}: Seguimiento Predictivo / Analisis FFS (API 579-1 / Sec. 4)`,
        detail: `Condicion con advertencia tecnica (H_max=${res.tankMaxFillHeightHmax.toFixed(2)} ${u.lenLarge}). Validar en ${findOt('P08')} y ${findOt('P06')} antes de liberacion operativa.`,
        targetArchetypeCodes: ['P06', 'P08', 'P24'],
        targetFormat: 'FMT-SGM-NDT-653',
        normativeRef: 'API 653 Sec. 4 y API 579-1',
      });
    }

    if (evaluatedSteps[2] && evaluatedSteps[3]) {
      recs.push({
        id: `rec-prev-${tankId}`,
        tankId,
        modality: 'Preventivo',
        severity: 'PREVENTIVA',
        title: `${tankId}: Planificacion de Intervalos Vigentes Seccion 6`,
        detail: `Rutinaria mensual (${findOt('RUT-M01')}), Externa Formal cada ${res.externalFormalIntervalYears.toFixed(1)} anios (${findOt('P06')}), UT externa cada ${res.externalUtIntervalYears.toFixed(1)} anios (${findOt('P08')}) e Interna de Fondo cada ${res.internalBottomIntervalYears.toFixed(1)} anios (${findOt('P07')}).`,
        targetArchetypeCodes: ['RUT-M01', 'P06', 'P07', 'P08'],
        targetFormat: 'FMT-SGM-API653-C1',
        normativeRef: 'API 653 Sec. 6.3 y 6.4',
      });
    }
  });

  return recs;
}

export function normalizeLoadedTankApi653Map(
  raw: unknown
): TankApi653EvaluationsMap {
  const defaults = createDefaultTankEvaluationsMap();
  if (!raw || typeof raw !== 'object') return defaults;
  const parsed = raw as Partial<Record<TankId, Partial<TankApi653EvaluationRecord>>>;
  INSTITUTIONAL_META.tanques.forEach((tankId) => {
    const entry = parsed[tankId];
    if (entry) {
      defaults[tankId] = {
        tankId,
        input: normalizeTankInput(tankId, entry.input),
        evaluatedSteps: normalizeEvaluatedSteps(entry.evaluatedSteps),
        updatedAt: typeof entry.updatedAt === 'string' ? entry.updatedAt : null,
        updatedBy:
          typeof entry.updatedBy === 'string' && entry.updatedBy.trim()
            ? entry.updatedBy
            : INSTITUTIONAL_META.residente,
        syncedOtCodes: Array.isArray(entry.syncedOtCodes)
          ? entry.syncedOtCodes.filter((c): c is string => typeof c === 'string')
          : [],
      };
    }
  });
  return defaults;
}

export function isTankInputSameAsDefault(record: TankApi653EvaluationRecord): boolean {
  return (
    JSON.stringify(record.input) ===
    JSON.stringify(createDefaultTankApi653Input(record.tankId, record.input.unitSystem))
  );
}

export interface Api653ThicknessViolation {
  id: string;
  code: 'SHELL_T1' | 'SHELL_T2' | 'PITTING' | 'BOTTOM_MRT' | 'ANNULAR' | 'ROOF';
  componentLabel: string;
  measuredValue: number;
  minRequiredValue: number;
  unit: string;
  normativeRef: string;
  detail: string;
}

export interface Api653OtClosureGateResult {
  isApi653Linked: boolean;
  isBlocked: boolean;
  hasViolations: boolean;
  hasValidOverride: boolean;
  violations: Api653ThicknessViolation[];
  completedRepairOrders: WorkOrder[];
  scheduledRepairOrders: WorkOrder[];
  violationSummaryText: string;
  primaryStep: StepId;
  normativeClause: string;
}

export function evaluateApi653OtClosureGate(params: {
  workOrder: WorkOrder;
  archetype: Pick<ActivityArchetype, 'code' | 'edt' | 'norma' | 'formatoNormativo' | 'name'>;
  tankRecord?: TankApi653EvaluationRecord;
  orderState?: OrderFieldState;
  allWorkOrders?: WorkOrder[];
  fieldStateMap?: FieldStateMap;
}): Api653OtClosureGateResult {
  const {
    workOrder,
    archetype,
    tankRecord,
    orderState,
    allWorkOrders = [],
    fieldStateMap = {},
  } = params;

  const link = resolveApi653LinkForArchetype(archetype);
  if (!link.isApplicable) {
    return {
      isApi653Linked: false,
      isBlocked: false,
      hasViolations: false,
      hasValidOverride: false,
      violations: [],
      completedRepairOrders: [],
      scheduledRepairOrders: [],
      violationSummaryText: '',
      primaryStep: 1,
      normativeClause: '',
    };
  }

  const violations: Api653ThicknessViolation[] = [];

  if (tankRecord) {
    const { evaluatedSteps, input } = tankRecord;
    const hasCustomInput = !isTankInputSameAsDefault(tankRecord);
    const checkShellOrPitting = Boolean(evaluatedSteps[2]) || hasCustomInput;
    const checkBottomOrRoof = Boolean(evaluatedSteps[3]) || hasCustomInput;

    if (checkShellOrPitting || checkBottomOrRoof) {
      const evalRes = evaluateApi653Integrity(input);
      const u = evalRes.unitLabels.lenSmall;

      if (checkShellOrPitting) {
        evalRes.courseResults.forEach((c) => {
          if (!c.passT1 || c.t1Corr < c.tMin) {
            violations.push({
              id: `shell-t1-c${c.courseNumber}`,
              code: 'SHELL_T1',
              componentLabel: `Envolvente Anillo #${c.courseNumber} (t₁ promedio corroído)`,
              measuredValue: c.t1Corr,
              minRequiredValue: c.tMin,
              unit: u,
              normativeRef: 'API 653 Sec. 4.3.2 / 4.3.3',
              detail: `t₁ = ${c.t1Corr.toFixed(3)} ${u} < t_min = ${c.tMin.toFixed(3)} ${u}`,
            });
          }
          const t2Limit = 0.6 * c.tMin;
          if (!c.passT2 || c.t2Corr < t2Limit) {
            violations.push({
              id: `shell-t2-c${c.courseNumber}`,
              code: 'SHELL_T2',
              componentLabel: `Envolvente Anillo #${c.courseNumber} (t₂ puntual mínimo)`,
              measuredValue: c.t2Corr,
              minRequiredValue: Math.round(t2Limit * 1000) / 1000,
              unit: u,
              normativeRef: 'API 653 Sec. 4.3.2.2 (≥ 60% t_min)',
              detail: `t₂ = ${c.t2Corr.toFixed(3)} ${u} < 0.60·t_min = ${t2Limit.toFixed(3)} ${u}`,
            });
          }
        });

        if (!evalRes.pitPassThickness || evalRes.pitRemCorr < evalRes.pitMinReq) {
          violations.push({
            id: 'pitting-tmin',
            code: 'PITTING',
            componentLabel: 'Picaduras Dispersas en Envolvente (t_rem)',
            measuredValue: evalRes.pitRemCorr,
            minRequiredValue: evalRes.pitMinReq,
            unit: u,
            normativeRef: 'API 653 Sec. 4.3.2.2',
            detail: `t_rem = ${evalRes.pitRemCorr.toFixed(3)} ${u} < t_pit_min = ${evalRes.pitMinReq.toFixed(3)} ${u}`,
          });
        }
      }

      if (checkBottomOrRoof) {
        if (
          evalRes.bottomMrtStatus === 'NO CUMPLE' ||
          evalRes.mrtProjected < evalRes.mrtMinRequired
        ) {
          violations.push({
            id: 'bottom-mrt',
            code: 'BOTTOM_MRT',
            componentLabel: 'Fondo del Tanque (MRT Proyectado)',
            measuredValue: evalRes.mrtProjected,
            minRequiredValue: evalRes.mrtMinRequired,
            unit: u,
            normativeRef: 'API 653 Sec. 4.4.5 / Tabla 4-4',
            detail: `MRT = ${evalRes.mrtProjected.toFixed(3)} ${u} < MRT_min = ${evalRes.mrtMinRequired.toFixed(3)} ${u}`,
          });
        }

        if (!evalRes.annularPass || evalRes.annularCorr < evalRes.annularMinReq) {
          violations.push({
            id: 'annular-tmin',
            code: 'ANNULAR',
            componentLabel: 'Placa Anular de Fondo',
            measuredValue: evalRes.annularCorr,
            minRequiredValue: evalRes.annularMinReq,
            unit: u,
            normativeRef: 'API 653 Sec. 4.4.6 / Tabla 4-4',
            detail: `t_anular = ${evalRes.annularCorr.toFixed(3)} ${u} < t_min = ${evalRes.annularMinReq.toFixed(3)} ${u}`,
          });
        }

        if (!evalRes.roofPass || evalRes.roofAvgCorr < evalRes.roofMinReq) {
          violations.push({
            id: 'roof-tmin',
            code: 'ROOF',
            componentLabel: 'Láminas de Techo',
            measuredValue: evalRes.roofAvgCorr,
            minRequiredValue: evalRes.roofMinReq,
            unit: u,
            normativeRef: 'API 653 Sec. 4.2.1.2',
            detail: `t_techo = ${evalRes.roofAvgCorr.toFixed(3)} ${u} < t_min = ${evalRes.roofMinReq.toFixed(3)} ${u}`,
          });
        }
      }
    }
  }

  const tankRepairOrders = allWorkOrders.filter(
    (w) =>
      w.tank === workOrder.tank &&
      w.otCode !== workOrder.otCode &&
      (w.archetypeCode === 'P11' ||
        w.archetypeCode === 'P12' ||
        w.archetypeCode === 'P13')
  );

  const completedRepairOrders = tankRepairOrders.filter(
    (w) => getOrderStatus(fieldStateMap[w.otCode]) === 'Completada'
  );

  const scheduledRepairOrders = tankRepairOrders.filter(
    (w) => getOrderStatus(fieldStateMap[w.otCode]) !== 'Completada'
  );

  const ov = orderState?.api653ClosureOverride;
  const hasValidOverride = Boolean(
    ov &&
      ((ov.mode === 'justificacion_tecnica' && ov.justification.trim().length >= 10) ||
        (ov.mode === 'reparacion_previa' &&
          (Boolean(ov.repairRefOtOrCert?.trim()) || ov.justification.trim().length >= 5)))
  );

  const violationSummaryText = violations
    .map((v) => `${v.componentLabel}: ${v.detail}`)
    .join(' | ');

  return {
    isApi653Linked: true,
    isBlocked: violations.length > 0 && !hasValidOverride,
    hasViolations: violations.length > 0,
    hasValidOverride,
    violations,
    completedRepairOrders,
    scheduledRepairOrders,
    violationSummaryText,
    primaryStep: link.primaryStep,
    normativeClause: link.normativeClause,
  };
}

export { ALL_STEPS_EVALUATED, NO_STEPS_EVALUATED };
